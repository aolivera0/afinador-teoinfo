// Preprocesado y tramos (contrato 4.1 y 4.2).

import type { Parametros } from "./parametros.ts";

export interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

/**
 * Pasa altas Butterworth de orden 2 por transformada bilineal con prewarping,
 * igual que scipy.signal.butter(2, fc, "highpass", fs=fs, output="sos").
 */
export function butterPasaAltas2(fc: number, fs: number): Biquad {
  const K = Math.tan((Math.PI * fc) / fs);
  const r2 = Math.SQRT2;
  const norm = 1 / (1 + r2 * K + K * K);
  return {
    b0: norm,
    b1: -2 * norm,
    b2: norm,
    a1: 2 * (K * K - 1) * norm,
    a2: (1 - r2 * K + K * K) * norm,
  };
}

/**
 * Filtro causal con estado (forma directa II transpuesta, la de scipy.signal.sosfilt).
 * La app lo aplica a la señal continua bloque a bloque; el script de Node, al WAV completo.
 */
export class PasaAltas {
  private readonly c: Biquad;
  private z1 = 0;
  private z2 = 0;

  constructor(fs: number, p: Parametros) {
    if (p.preprocesado.pasa_altas_orden !== 2) {
      throw new Error("Solo está implementado el pasa altas de orden 2 (contrato 4.1)");
    }
    this.c = butterPasaAltas2(p.preprocesado.pasa_altas_hz, fs);
  }

  procesar(x: ArrayLike<number>, salida: Float64Array = new Float64Array(x.length)): Float64Array {
    const { b0, b1, b2, a1, a2 } = this.c;
    let z1 = this.z1;
    let z2 = this.z2;
    for (let i = 0; i < x.length; i++) {
      const xi = x[i];
      const y = b0 * xi + z1;
      z1 = b1 * xi - a1 * y + z2;
      z2 = b2 * xi - a2 * y;
      salida[i] = y;
    }
    this.z1 = z1;
    this.z2 = z2;
    return salida;
  }

  reiniciar(): void {
    this.z1 = 0;
    this.z2 = 0;
  }
}

/** Pasa altas sobre la señal completa (contrato 4.1). */
export function preprocesar(x: ArrayLike<number>, fs: number, p: Parametros): Float64Array {
  return new PasaAltas(fs, p).procesar(x);
}

/** Copia del tramo que empieza en `inicio`, sin la media si `quitar_media` (contrato 4.2). */
export function extraerTramo(x: ArrayLike<number>, inicio: number, N: number, quitarMedia: boolean): Float64Array {
  const t = new Float64Array(N);
  let suma = 0;
  for (let i = 0; i < N; i++) {
    t[i] = x[inicio + i];
    suma += t[i];
  }
  if (quitarMedia) {
    const media = suma / N;
    for (let i = 0; i < N; i++) t[i] -= media;
  }
  return t;
}

/** Número de tramos completos de N muestras con avance `salto`. */
export function numeroTramos(longitud: number, N: number, salto: number): number {
  return longitud < N ? 0 : Math.floor((longitud - N) / salto) + 1;
}

/** Tiempo del centro del tramo k: (k·salto + N/2) / fs. */
export function tiempoTramo(k: number, N: number, salto: number, fs: number): number {
  return (k * salto + N / 2) / fs;
}
