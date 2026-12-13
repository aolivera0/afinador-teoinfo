import "./estilos.css";
import { AnalizadorEnVivo } from "./audio/analizador.ts";
import { abrirMicrofono, type Captura } from "./audio/microfono.ts";
import { METODOS, type AnalisisTramo, type Metodo } from "./dsp/estimadores.ts";
import { aNota, afinado, cents, detectarCuerda, frecuenciaMidi, nombreMidi, Suavizador } from "./dsp/nota.ts";
import { INSTRUMENTOS, PARAMETROS as P, type Afinacion, type Cuerda } from "./dsp/parametros.ts";
import { LineaConResorte } from "./ui/carril.ts";
import { BandaEspectro } from "./ui/espectro.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const el = {
  la4: $("la4"),
  selectores: $("selectores"),
  instrumento: $<HTMLSelectElement>("instrumento"),
  afinacion: $<HTMLSelectElement>("afinacion"),
  cuerdas: $<HTMLOListElement>("cuerdas"),
  placa: $("placa"),
  nota: $("nota"),
  objetivo: $("objetivo"),
  carril: $("carril"),
  escala: $("escala"),
  linea: $("linea"),
  cents: $("cents"),
  frecuencia: $("frecuencia"),
  meta: $("meta"),
  estado: $("estado"),
  estadoTexto: $("estado-texto"),
  microfono: $<HTMLButtonElement>("microfono"),
  microfonoTexto: $("microfono-texto"),
  avisos: $<HTMLUListElement>("avisos"),
  espectroPie: $("espectro-pie"),
  detalles: $<HTMLDetailsElement>("detalles"),
  metodo: $<HTMLSelectElement>("metodo"),
  tamano: $<HTMLSelectElement>("tamano"),
};

const LIMITE_CENTS = 50;
const TAMANOS = [2048, 4096, 8192];
const banda = new BandaEspectro($<HTMLCanvasElement>("espectro"), P.rango.f_min_hz, P.rango.f_max_hz);
const linea = new LineaConResorte(el.linea, LIMITE_CENTS);
banda.reposo(true);

type Tono = "apagado" | "espera" | "ok" | "bajo" | "alto";

interface Estado {
  modo: "cromatico" | "instrumento";
  afinacion: Afinacion;
  metodo: Metodo;
  N: number;
  captura: Captura | null;
  analizador: AnalizadorEnVivo | null;
  suavizador: Suavizador;
  cuerda: Cuerda | null;
  /** Cuerdas que llegaron a ±5 cents desde que se eligió la afinación. */
  afinadas: Set<number>;
  ultimo: AnalisisTramo | null;
  lectura: number | null;
  /** Último tramo con nota clara y la lectura de ese momento: los detalles quedan congelados ahí. */
  congelado: { r: AnalisisTramo; lectura: number | null } | null;
  pendiente: boolean;
  tono: Tono;
}

const estado: Estado = {
  modo: "cromatico",
  afinacion: INSTRUMENTOS[0].afinaciones[0],
  metodo: "yin",
  N: P.tramo.N,
  captura: null,
  analizador: null,
  suavizador: new Suavizador(P),
  cuerda: null,
  afinadas: new Set(),
  ultimo: null,
  lectura: null,
  congelado: null,
  pendiente: false,
  tono: "apagado",
};

// ---------- Formato ----------

/** Sostenido dibujado con el grosor de la letra (la fuente no trae U+266F). */
const SOSTENIDO =
  '<svg class="sost" viewBox="0 0 10 16" role="img" aria-label="sostenido"><path d="M3.3 1v14.5M6.7 0.2v14.5" stroke-width="1.5"/><path d="M0.8 6.3l8.4-1.9M0.8 11.1l8.4-1.9" stroke-width="2.3"/></svg>';

const num = (v: number, dec: number) => v.toFixed(dec).replace(".", ",").replace("-", "−");
const conSigno = (v: number, dec: number) => `${v > 0 ? "+" : ""}${num(v, dec)}`;

/** «Do♯3» → nombre y octava por separado, para componer la placa. */
function partes(nombre: string): [string, string] {
  const m = /^(.+?)(-?\d+)$/.exec(nombre);
  return m ? [m[1], m[2]] : [nombre, ""];
}

function ponerNota(nombre: string | null): void {
  if (!nombre) {
    // Placa en reposo: La2, la misma referencia que dibuja el espectro en reposo (no es una lectura).
    el.nota.innerHTML = `<span class="nombre fantasma" aria-hidden="true">La</span><span class="octava fantasma" aria-hidden="true">2</span><span class="sr">Sin nota</span>`;
    return;
  }
  const [n, o] = partes(nombre);
  el.nota.innerHTML = `<span class="nombre">${n.replace("♯", SOSTENIDO)}</span><span class="octava">${o}</span>`;
}

// ---------- Controles ----------

function opciones(select: HTMLSelectElement, items: { valor: string; texto: string }[]): void {
  select.replaceChildren(...items.map(({ valor, texto }) => new Option(texto, valor)));
}

function iniciarControles(): void {
  el.la4.textContent = String(P.referencia_la4_hz);
  opciones(el.instrumento, INSTRUMENTOS.map((i) => ({ valor: i.id, texto: i.nombre })));
  opciones(el.tamano, TAMANOS.map((n) => ({ valor: String(n), texto: `${n}${n === P.tramo.N ? " (por defecto)" : ""}` })));
  el.tamano.value = String(estado.N);
  cambiarInstrumento();

  document.querySelectorAll<HTMLButtonElement>("[data-modo]").forEach((b) =>
    b.addEventListener("click", () => {
      estado.modo = b.dataset.modo as Estado["modo"];
      document.querySelectorAll("[data-modo]").forEach((o) => o.setAttribute("aria-checked", String(o === b)));
      el.selectores.hidden = el.cuerdas.hidden = estado.modo !== "instrumento";
      estado.cuerda = null;
      dibujar();
    }),
  );
  el.instrumento.addEventListener("change", cambiarInstrumento);
  el.afinacion.addEventListener("change", () => {
    const inst = INSTRUMENTOS.find((i) => i.id === el.instrumento.value)!;
    estado.afinacion = inst.afinaciones.find((a) => a.id === el.afinacion.value)!;
    reiniciarCuerdas();
  });
  el.metodo.addEventListener("change", () => {
    estado.metodo = el.metodo.value as Metodo;
    estado.suavizador.vaciar();
  });
  el.tamano.addEventListener("change", () => {
    estado.N = Number(el.tamano.value);
    if (estado.captura) estado.analizador = new AnalizadorEnVivo(estado.captura.fs, P, estado.N);
    estado.suavizador.vaciar();
    dibujarDetalles();
  });
  el.microfono.addEventListener("click", alternarMicrofono);

  for (let c = -LIMITE_CENTS; c <= LIMITE_CENTS; c += 5) {
    const marca = document.createElement("span");
    marca.className = c % 25 === 0 ? "tic mayor" : c % 10 === 0 ? "tic media" : "tic";
    marca.style.left = `${50 + (50 * c) / LIMITE_CENTS}%`;
    if (c % 25 === 0) marca.dataset.etiqueta = c === 0 ? "0" : conSigno(c, 0);
    el.escala.append(marca);
  }
}

function cambiarInstrumento(): void {
  const inst = INSTRUMENTOS.find((i) => i.id === el.instrumento.value) ?? INSTRUMENTOS[0];
  opciones(el.afinacion, inst.afinaciones.map((a) => ({ valor: a.id, texto: a.nombre })));
  estado.afinacion = inst.afinaciones[0];
  reiniciarCuerdas();
}

function reiniciarCuerdas(): void {
  estado.cuerda = null;
  estado.afinadas.clear();
  dibujarCuerdas();
  dibujar();
}

function dibujarCuerdas(): void {
  el.cuerdas.replaceChildren(
    ...estado.afinacion.cuerdas.map((c) => {
      const li = document.createElement("li");
      li.dataset.cuerda = String(c.cuerda);
      const f = frecuenciaMidi(c.midi, P.referencia_la4_hz);
      li.innerHTML = `<span class="num">${c.cuerda}</span><span class="nom">${nombreMidi(c.midi)}</span><span class="hz">${num(f, 1)}</span>`;
      li.setAttribute("aria-label", `Cuerda ${c.cuerda}, ${nombreMidi(c.midi)}, ${num(f, 2)} hercios`);
      return li;
    }),
  );
}

// ---------- Micrófono ----------

async function alternarMicrofono(): Promise<void> {
  if (estado.captura) {
    await estado.captura.detener();
    estado.captura = estado.analizador = null;
    estado.cuerda = null;
    estado.suavizador.vaciar();
    estado.lectura = null;
    estado.ultimo = null;
    el.microfonoTexto.textContent = "Activar micrófono";
    el.microfono.classList.remove("activo");
    el.avisos.replaceChildren();
    banda.reiniciar();
    banda.reposo(true);
    dibujar();
    dibujarDetalles();
    return;
  }
  el.microfono.disabled = true;
  el.microfonoTexto.textContent = "Pidiendo permiso…";
  try {
    const captura = await abrirMicrofono(P.tramo.salto, recibir);
    estado.captura = captura;
    estado.analizador = new AnalizadorEnVivo(captura.fs, P, estado.N);
    banda.reposo(false);
    el.microfonoTexto.textContent = "Detener";
    el.microfono.classList.add("activo");
    el.avisos.replaceChildren(...captura.avisos.map((a) => Object.assign(document.createElement("li"), { textContent: a })));
    dibujar();
  } catch (e) {
    el.microfonoTexto.textContent = "Activar micrófono";
    const nombre = e instanceof DOMException ? e.name : "";
    const msg =
      nombre === "NotAllowedError"
        ? "No se dio permiso para usar el micrófono. Permítelo en el candado de la barra de direcciones y vuelve a intentarlo."
        : nombre === "NotFoundError"
          ? "No se encontró ningún micrófono. Conecta uno y vuelve a intentarlo."
          : `No se pudo abrir el micrófono: ${String((e as Error).message ?? e)}`;
    el.avisos.replaceChildren(Object.assign(document.createElement("li"), { textContent: msg, className: "error" }));
  } finally {
    el.microfono.disabled = false;
  }
}

function recibir(bloque: Float32Array): void {
  const a = estado.analizador;
  if (!a) return;
  const metodos: Metodo[] = el.detalles.open ? METODOS : [estado.metodo];
  const r = a.agregar(bloque, metodos);
  if (!r) return;
  estado.ultimo = r;
  estado.lectura = estado.suavizador.agregar(r.activa, r.f0[estado.metodo]?.f0_hz ?? null);
  if (r.activa && r.f0[estado.metodo]?.f0_hz) estado.congelado = { r, lectura: estado.lectura };
  if (!estado.pendiente) {
    estado.pendiente = true;
    requestAnimationFrame(() => {
      estado.pendiente = false;
      dibujar();
      dibujarDetalles();
    });
  }
}

// ---------- Dibujo ----------

function ponerTono(t: Tono, texto: string): void {
  if (t !== estado.tono) {
    // Un cambio de estado queda encendido un momento, para que se note.
    el.estado.classList.remove("recien");
    if (t === "ok" || t === "bajo" || t === "alto") {
      void el.estado.offsetWidth;
      el.estado.classList.add("recien");
    }
    estado.tono = t;
  }
  el.estado.dataset.tono = t;
  el.placa.dataset.tono = t;
  el.carril.dataset.tono = t;
  if (el.estadoTexto.textContent !== texto) el.estadoTexto.textContent = texto;
}

function dibujar(): void {
  const f0 = estado.lectura;
  el.cuerdas.querySelectorAll("li").forEach((li) => {
    const n = Number(li.dataset.cuerda);
    li.classList.toggle("actual", estado.cuerda?.cuerda === n);
    li.classList.toggle("afinada", estado.afinadas.has(n));
  });

  let objetivoHz: number | null = null;

  if (f0 === null) {
    const esperada = estado.cuerda && estado.modo === "instrumento" ? estado.cuerda : null;
    ponerNota(esperada ? nombreMidi(esperada.midi) : null);
    el.objetivo.innerHTML = esperada ? `<dt>Cuerda</dt><dd>${esperada.cuerda}</dd>` : "";
    el.cents.textContent = el.frecuencia.textContent = "—";
    objetivoHz = esperada ? frecuenciaMidi(esperada.midi, P.referencia_la4_hz) : null;
    el.meta.textContent = objetivoHz ? `${num(objetivoHz, 2)} Hz` : "—";
    el.linea.className = "linea apagada";
    ponerTono(estado.captura ? "espera" : "apagado", estado.captura ? "Toca una nota" : "Activa el micrófono para empezar");
    el.espectroPie.textContent = estado.captura
      ? estado.ultimo && !estado.ultimo.activa
        ? "Sin nota clara: silencio o ruido (compuerta cerrada)"
        : "Escuchando…"
      : "Espectro del micrófono · 25 Hz – 2 kHz";
  } else {
    let nombre: string;
    let desvio: number;
    if (estado.modo === "instrumento") {
      estado.cuerda = detectarCuerda(f0, estado.afinacion, estado.cuerda, P);
      objetivoHz = frecuenciaMidi(estado.cuerda.midi, P.referencia_la4_hz);
      desvio = cents(f0, objetivoHz);
      nombre = nombreMidi(estado.cuerda.midi);
      const oido = aNota(f0, P.referencia_la4_hz).nombre;
      el.objetivo.innerHTML = `<dt>Cuerda</dt><dd>${estado.cuerda.cuerda}</dd><dt>Se oye</dt><dd>${oido}</dd>`;
    } else {
      const n = aNota(f0, P.referencia_la4_hz);
      nombre = n.nombre;
      desvio = n.cents;
      objetivoHz = frecuenciaMidi(n.midi, P.referencia_la4_hz);
      el.objetivo.innerHTML = "";
    }
    const ok = afinado(desvio, P);
    if (ok && estado.modo === "instrumento" && estado.cuerda) {
      estado.afinadas.add(estado.cuerda.cuerda);
      el.cuerdas.querySelector(`[data-cuerda="${estado.cuerda.cuerda}"]`)?.classList.add("afinada");
    }
    ponerNota(nombre);
    linea.ir(desvio);
    el.linea.className = `linea${ok ? " doble" : ""}`;
    el.cents.textContent = conSigno(desvio, 1);
    el.frecuencia.textContent = `${num(f0, 2)} Hz`;
    el.meta.textContent = `${num(objetivoHz, 2)} Hz`;
    if (ok) ponerTono("ok", "Afinado");
    else if (desvio < 0) ponerTono("bajo", "Bajo: sube la afinación");
    else ponerTono("alto", "Alto: baja la afinación");
    el.espectroPie.textContent = `f₀ ${num(f0, 1)} Hz · armónicos 2f₀ … 7f₀`;
  }

  if (estado.captura) banda.dibujar({
    tramo: estado.analizador?.ultimoTramo ?? null,
    fs: estado.captura?.fs ?? 48000,
    activa: estado.ultimo?.activa ?? false,
    f0,
    objetivo: objetivoHz,
  });
}

function medida(id: string, fraccion: number, umbral: number, pasa: boolean): void {
  const m = $(id);
  m.style.setProperty("--v", `${Math.max(0, Math.min(1, fraccion)) * 100}%`);
  m.style.setProperty("--u", `${umbral * 100}%`);
  m.classList.toggle("pasa", pasa);
}

function dibujarDetalles(): void {
  if (!el.detalles.open) return;
  const fs = estado.captura?.fs;
  const r = estado.ultimo;
  $("d-fs").textContent = fs ? `${fs} Hz` : "—";
  $("d-tramo").textContent = fs
    ? `N = ${estado.N} (${num((1000 * estado.N) / fs, 0)} ms) · salto ${P.tramo.salto} (${num((1000 * P.tramo.salto) / fs, 1)} ms)`
    : `N = ${estado.N} · salto ${P.tramo.salto}`;

  const rmsMin = P.compuerta.rms_min_dbfs;
  const hMax = P.compuerta.entropia_max;
  const rmsOk = !!r && Number.isFinite(r.rms_dbfs);
  $("d-rms").textContent = rmsOk ? `${num(r!.rms_dbfs, 1)} dBFS` : "—";
  $("d-rms-umbral").textContent = `Umbral ≥ ${num(rmsMin, 0)} dBFS`;
  medida("m-rms", rmsOk ? (r!.rms_dbfs + 90) / 90 : 0, (rmsMin + 90) / 90, rmsOk && r!.rms_dbfs >= rmsMin);
  $("d-h").textContent = r ? num(r.entropia, 3) : "—";
  $("d-h-umbral").textContent = `Umbral ≤ ${num(hMax, 2)}`;
  medida("m-h", r ? r.entropia : 0, hMax, !!r && r.entropia <= hMax);
  $("d-compuerta").textContent = r ? (r.activa ? "Abierta" : "Cerrada") : "—";
  $("d-compuerta").dataset.abierta = String(!!r?.activa);

  // Estimadores y lectura: se quedan con el último tramo que tuvo nota clara, para poder leerlos.
  const c = estado.congelado;
  const enVivo = !!c && c.r === r;
  const rotulo = !c
    ? "Sin lecturas todavía"
    : enVivo
      ? "En vivo"
      : "Congelado en la última nota clara";
  for (const p of document.querySelectorAll<HTMLElement>(".d-vivo")) {
    p.textContent = rotulo;
    p.dataset.vivo = String(enVivo);
  }
  for (const m of METODOS) {
    const fila = $(`d-${m}`);
    const celdas = fila.querySelectorAll("td");
    const f0 = c?.r.f0[m]?.f0_hz ?? null;
    const claridad = c?.r.f0[m]?.claridad ?? null;
    celdas[0].textContent = f0 ? `${num(f0, 2)} Hz` : "—";
    celdas[1].textContent = f0 ? aNota(f0, P.referencia_la4_hz).nombre : "—";
    celdas[2].textContent = f0 && claridad !== null ? num(claridad, 2) : "—";
    fila.classList.toggle("elegido", m === estado.metodo);
  }
  const crudo = c?.r.f0[estado.metodo]?.f0_hz;
  $("d-crudo").textContent = crudo ? `${num(crudo, 2)} Hz` : "—";
  $("d-mediana").textContent = c?.lectura ? `${num(c.lectura, 2)} Hz` : "—";
}

el.detalles.addEventListener("toggle", dibujarDetalles);
iniciarControles();
dibujar();
dibujarDetalles();
