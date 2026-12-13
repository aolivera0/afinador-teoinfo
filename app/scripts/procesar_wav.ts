// Procesa un conjunto de WAV con el código de la app y escribe el CSV por tramo
// (contrato 5.5, implementacion = "ts"), para la validación cruzada con Python (contrato 6).
//
// Uso, desde la raíz del repositorio (Node ≥ 22.18 ejecuta TypeScript directamente):
//   node app/scripts/procesar_wav.ts --conjunto grabaciones \
//       --indice datos/indice_grabaciones.csv --audio datos/grabaciones --N 2048 4096 8192

import { availableParallelism } from "node:os";
import { closeSync, mkdirSync, openSync, readFileSync, writeSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { analizarTramo, METODOS } from "../src/dsp/estimadores.ts";
import { conN, PARAMETROS } from "../src/dsp/parametros.ts";
import { extraerTramo, numeroTramos, preprocesar, tiempoTramo } from "../src/dsp/preprocesar.ts";
import { leerWav } from "./wav.ts";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const COLUMNAS = "implementacion,conjunto,archivo,metodo,N,tramo,t_s,activa,rms_dbfs,entropia,f0_hz,claridad";

function num(v: number | null | undefined, decimales: number): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "";
  if (v === -Infinity) return "-inf";
  if (v === Infinity) return "inf";
  return String(Number(v.toFixed(decimales)));
}

/** Filas del CSV por tramo de un archivo, para todos los N y los tres métodos. */
export function procesarArchivo(ruta: string, conjunto: string, Ns: number[]): string[] {
  const { fs, x: crudo } = leerWav(readFileSync(ruta));
  const x = preprocesar(crudo, fs, PARAMETROS);
  const archivo = basename(ruta).replace(/\.wav$/i, "");
  const salto = PARAMETROS.tramo.salto;
  const filas: string[] = [];
  for (const N of Ns) {
    const p = conN(PARAMETROS, N);
    const n = numeroTramos(x.length, N, salto);
    for (let k = 0; k < n; k++) {
      const tramo = extraerTramo(x, k * salto, N, p.preprocesado.quitar_media);
      const a = analizarTramo(tramo, fs, p, METODOS);
      const t = num(tiempoTramo(k, N, salto, fs), 6);
      for (const m of METODOS) {
        const r = a.f0[m];
        filas.push(
          ["ts", conjunto, archivo, m, N, k, t, a.activa ? 1 : 0, num(a.rms_dbfs, 3), num(a.entropia, 5),
            num(r?.f0_hz, 5), num(r?.claridad, 5)].join(","),
        );
      }
    }
  }
  return filas;
}

function argumentos(argv: string[]): Record<string, string[]> {
  const r: Record<string, string[]> = {};
  let clave = "";
  for (const a of argv) {
    if (a.startsWith("--")) r[(clave = a.slice(2))] = [];
    else if (clave) r[clave].push(a);
  }
  return r;
}

async function principal(): Promise<void> {
  const args = argumentos(process.argv.slice(2));
  const conjunto = args.conjunto?.[0];
  if (!conjunto || !args.indice || !args.audio) {
    console.error("Uso: node app/scripts/procesar_wav.ts --conjunto C --indice INDICE.csv --audio CARPETA [--N 4096 ...] [--salida CSV] [--procesos P]");
    process.exit(2);
  }
  const Ns = args.N?.map(Number) ?? [PARAMETROS.tramo.N];
  const salida = resolve(args.salida?.[0] ?? join(RAIZ, "analisis/resultados/tramos", `ts_${conjunto}.csv`));
  const procesos = Number(args.procesos?.[0] ?? Math.max(1, availableParallelism() - 1));

  const lineas = readFileSync(resolve(args.indice[0]), "utf8").trim().split(/\r?\n/);
  const col = lineas[0].split(",").indexOf("archivo");
  const rutas = lineas.slice(1).map((l) => join(resolve(args.audio[0]), `${l.split(",")[col].replace(/\.wav$/, "")}.wav`));

  // Reparte los archivos entre hilos; cada hilo devuelve sus filas en el orden del índice.
  const porHilo: string[][] = Array.from({ length: Math.min(procesos, rutas.length) }, () => []);
  rutas.forEach((r, i) => porHilo[i % porHilo.length].push(r));
  const resultados = await Promise.all(
    porHilo.map(
      (lote) =>
        new Promise<string[][]>((ok, mal) => {
          const w = new Worker(fileURLToPath(import.meta.url), { workerData: { lote, conjunto, Ns } });
          w.once("message", ok);
          w.once("error", mal);
        }),
    ),
  );
  // Se escribe archivo por archivo: el CSV de NSynth no cabe en una sola cadena.
  mkdirSync(dirname(salida), { recursive: true });
  const fd = openSync(salida, "w");
  writeSync(fd, `${COLUMNAS}\n`);
  let total = 0;
  rutas.forEach((_, i) => {
    const filas = resultados[i % porHilo.length][Math.floor(i / porHilo.length)];
    if (filas.length) writeSync(fd, `${filas.join("\n")}\n`);
    total += filas.length;
  });
  closeSync(fd);
  console.log(`${rutas.length} archivos, ${total} filas -> ${salida}`);
}

if (isMainThread) {
  await principal();
} else {
  const { lote, conjunto, Ns } = workerData as { lote: string[]; conjunto: string; Ns: number[] };
  parentPort!.postMessage(lote.map((r) => procesarArchivo(r, conjunto, Ns)));
}
