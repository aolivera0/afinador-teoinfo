import { describe, expect, it } from "vitest";
import { AnalizadorEnVivo } from "../src/audio/analizador.ts";
import { analizarTramo, METODOS, type AnalisisTramo } from "../src/dsp/estimadores.ts";
import { conN, PARAMETROS } from "../src/dsp/parametros.ts";
import { extraerTramo, numeroTramos, preprocesar } from "../src/dsp/preprocesar.ts";

describe("cadena en vivo", () => {
  it("da los mismos tramos que el procesado del archivo completo", () => {
    const fs = 44100;
    const N = 4096;
    const salto = PARAMETROS.tramo.salto;
    const p = conN(PARAMETROS, N);
    const n = salto * 40;
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const env = Math.exp(-i / fs);
      x[i] = env * (0.3 * Math.sin((2 * Math.PI * 146.83 * i) / fs) + 0.2 * Math.sin((2 * Math.PI * 293.66 * i) / fs + 1)) + 0.05;
    }
    // Referencia: como el script de Node, sobre la señal completa
    const y = preprocesar(x, fs, p);
    const ref: AnalisisTramo[] = [];
    for (let k = 0; k < numeroTramos(n, N, salto); k++) {
      ref.push(analizarTramo(extraerTramo(y, k * salto, N, true), fs, p, METODOS));
    }
    // En vivo: bloques de `salto` muestras, como los manda el AudioWorklet
    const vivo = new AnalizadorEnVivo(fs, PARAMETROS, N);
    const obtenidos: AnalisisTramo[] = [];
    for (let i = 0; i < n; i += salto) {
      const r = vivo.agregar(x.subarray(i, i + salto), METODOS);
      if (r) obtenidos.push(r);
    }
    expect(obtenidos.length).toBe(ref.length);
    obtenidos.forEach((r, k) => {
      expect(r.activa).toBe(ref[k].activa);
      expect(r.rms_dbfs).toBeCloseTo(ref[k].rms_dbfs, 9);
      for (const m of METODOS) {
        const a = r.f0[m]?.f0_hz ?? null;
        const b = ref[k].f0[m]?.f0_hz ?? null;
        if (a === null || b === null) expect(a).toBe(b);
        else expect(a).toBeCloseTo(b, 9);
      }
    });
  });
});
