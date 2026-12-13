import "./estilos.css";
import { AnalizadorEnVivo } from "./audio/analizador.ts";
import { abrirMicrofono, type Captura } from "./audio/microfono.ts";
import { METODOS, type AnalisisTramo, type Metodo } from "./dsp/estimadores.ts";
import { aNota, afinado, cents, detectarCuerda, frecuenciaMidi, nombreMidi, Suavizador } from "./dsp/nota.ts";
import { INSTRUMENTOS, PARAMETROS as P, type Afinacion, type Cuerda } from "./dsp/parametros.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const el = {
  la4: $("la4"),
  selectores: $("selectores"),
  instrumento: $<HTMLSelectElement>("instrumento"),
  afinacion: $<HTMLSelectElement>("afinacion"),
  cuerdas: $<HTMLOListElement>("cuerdas"),
  nota: $("nota"),
  objetivo: $("objetivo"),
  medidor: $("medidor"),
  escala: $("escala"),
  aguja: $("aguja"),
  cents: $("cents"),
  frecuencia: $("frecuencia"),
  estado: $("estado"),
  microfono: $<HTMLButtonElement>("microfono"),
  avisos: $<HTMLUListElement>("avisos"),
  detalles: $<HTMLDetailsElement>("detalles"),
  metodo: $<HTMLSelectElement>("metodo"),
  tamano: $<HTMLSelectElement>("tamano"),
};

const LIMITE_CENTS = 50;
const TAMANOS = [2048, 4096, 8192];

interface Estado {
  modo: "cromatico" | "instrumento";
  afinacion: Afinacion;
  metodo: Metodo;
  N: number;
  captura: Captura | null;
  analizador: AnalizadorEnVivo | null;
  suavizador: Suavizador;
  cuerda: Cuerda | null;
  ultimo: AnalisisTramo | null;
  lectura: number | null;
  pendiente: boolean;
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
  ultimo: null,
  lectura: null,
  pendiente: false,
};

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
    estado.cuerda = null;
    dibujarCuerdas();
    dibujar();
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

  for (let c = -LIMITE_CENTS; c <= LIMITE_CENTS; c += 10) {
    const marca = document.createElement("span");
    marca.className = c === 0 ? "marca cero" : "marca";
    marca.style.left = `${posicion(c)}%`;
    marca.dataset.etiqueta = c === 0 ? "0" : c % 50 === 0 ? (c > 0 ? `+${c}` : String(c)) : "";
    el.escala.append(marca);
  }
}

function cambiarInstrumento(): void {
  const inst = INSTRUMENTOS.find((i) => i.id === el.instrumento.value) ?? INSTRUMENTOS[0];
  opciones(el.afinacion, inst.afinaciones.map((a) => ({ valor: a.id, texto: a.nombre })));
  estado.afinacion = inst.afinaciones[0];
  estado.cuerda = null;
  dibujarCuerdas();
  dibujar();
}

function dibujarCuerdas(): void {
  el.cuerdas.replaceChildren(
    ...estado.afinacion.cuerdas.map((c) => {
      const li = document.createElement("li");
      li.dataset.cuerda = String(c.cuerda);
      li.innerHTML = `<span class="num">${c.cuerda}</span><span class="nom">${nombreMidi(c.midi)}</span>`;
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
    el.microfono.textContent = "Activar micrófono";
    el.microfono.classList.remove("activo");
    el.avisos.replaceChildren();
    dibujar();
    dibujarDetalles();
    return;
  }
  el.microfono.disabled = true;
  try {
    const captura = await abrirMicrofono(P.tramo.salto, recibir);
    estado.captura = captura;
    estado.analizador = new AnalizadorEnVivo(captura.fs, P, estado.N);
    el.microfono.textContent = "Detener";
    el.microfono.classList.add("activo");
    el.avisos.replaceChildren(...captura.avisos.map((a) => Object.assign(document.createElement("li"), { textContent: a })));
    dibujar();
  } catch (e) {
    const msg = e instanceof DOMException && e.name === "NotAllowedError" ? "No se dio permiso para usar el micrófono." : String((e as Error).message ?? e);
    el.avisos.replaceChildren(Object.assign(document.createElement("li"), { textContent: msg }));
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

function posicion(c: number): number {
  const recortado = Math.max(-LIMITE_CENTS, Math.min(LIMITE_CENTS, c));
  return 50 + (50 * recortado) / LIMITE_CENTS;
}

function dibujar(): void {
  const f0 = estado.lectura;
  const marcadas = el.cuerdas.querySelectorAll("li");
  marcadas.forEach((li) => li.classList.remove("actual"));

  if (f0 === null) {
    el.nota.textContent = estado.cuerda && estado.modo === "instrumento" ? nombreMidi(estado.cuerda.midi) : "—";
    el.nota.className = "nota apagada";
    el.cents.textContent = el.frecuencia.innerHTML = " ";
    el.objetivo.innerHTML = "&nbsp;";
    el.medidor.className = "medidor apagado";
    el.estado.textContent = estado.captura ? "Toca una nota" : "Activa el micrófono para empezar";
    el.estado.className = "estado";
    if (estado.cuerda) el.cuerdas.querySelector(`[data-cuerda="${estado.cuerda.cuerda}"]`)?.classList.add("actual");
    return;
  }

  let nombre: string;
  let desvio: number;
  if (estado.modo === "instrumento") {
    estado.cuerda = detectarCuerda(f0, estado.afinacion, estado.cuerda, P);
    const fCuerda = frecuenciaMidi(estado.cuerda.midi, P.referencia_la4_hz);
    desvio = cents(f0, fCuerda);
    nombre = nombreMidi(estado.cuerda.midi);
    el.objetivo.textContent = `Cuerda ${estado.cuerda.cuerda} · ${fCuerda.toFixed(2)} Hz · se oye ${aNota(f0, P.referencia_la4_hz).nombre}`;
    el.cuerdas.querySelector(`[data-cuerda="${estado.cuerda.cuerda}"]`)?.classList.add("actual");
  } else {
    const n = aNota(f0, P.referencia_la4_hz);
    nombre = n.nombre;
    desvio = n.cents;
    el.objetivo.textContent = `${frecuenciaMidi(n.midi, P.referencia_la4_hz).toFixed(2)} Hz`;
  }

  const ok = afinado(desvio, P);
  const fuera = Math.abs(desvio) > LIMITE_CENTS;
  el.nota.textContent = nombre;
  el.nota.className = ok ? "nota afinada" : "nota";
  el.aguja.style.left = `${posicion(desvio)}%`;
  el.medidor.className = `medidor${ok ? " afinado" : ""}${fuera ? " fuera" : ""}`;
  el.cents.textContent = `${desvio > 0 ? "+" : desvio < 0 ? "−" : ""}${Math.abs(desvio).toFixed(1)} cents`;
  el.frecuencia.textContent = `${f0.toFixed(2)} Hz`;
  el.estado.textContent = ok ? "Afinado" : desvio < 0 ? "Bajo: sube la afinación" : "Alto: baja la afinación";
  el.estado.className = `estado ${ok ? "ok" : desvio < 0 ? "bajo" : "alto"}`;
}

function texto(v: number | null | undefined, unidad: string, dec: number): string {
  return v === null || v === undefined || !Number.isFinite(v) ? "—" : `${v.toFixed(dec)} ${unidad}`;
}

function dibujarDetalles(): void {
  if (!el.detalles.open) return;
  const fs = estado.captura?.fs;
  const r = estado.ultimo;
  $("d-fs").textContent = fs ? `${fs} Hz` : "—";
  $("d-tramo").textContent = fs
    ? `N = ${estado.N} (${((1000 * estado.N) / fs).toFixed(0)} ms), salto ${P.tramo.salto} (${((1000 * P.tramo.salto) / fs).toFixed(1)} ms)`
    : `N = ${estado.N}`;
  $("d-rms").textContent = r ? texto(r.rms_dbfs, "dBFS", 1) : "—";
  $("d-h").textContent = r ? r.entropia.toFixed(3) : "—";
  $("d-compuerta").textContent = r
    ? `${r.activa ? "abierta" : "cerrada"} (RMS ≥ ${P.compuerta.rms_min_dbfs} dBFS y H ≤ ${P.compuerta.entropia_max})`
    : "—";
  for (const m of METODOS) {
    const f = r?.f0[m];
    $(`d-${m}`).textContent = f?.f0_hz ? `${texto(f.f0_hz, "Hz", 2)} · ${aNota(f.f0_hz, P.referencia_la4_hz).nombre} · claridad ${f.claridad?.toFixed(2)}` : "—";
  }
}

el.detalles.addEventListener("toggle", dibujarDetalles);
iniciarControles();
dibujar();
dibujarDetalles();
