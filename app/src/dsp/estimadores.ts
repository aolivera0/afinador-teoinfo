// Compuerta y estimadores de f0 (contrato 4.3 y 4.4).
// Los campos de los objetos que se devuelven usan los mismos nombres que en Python,
// porque terminan como columnas del CSV por tramo (contrato 5.5).

import { FFT, magnitudRfft, potencia2 } from "./fft.ts";
import type { Parametros } from "./parametros.ts";

export type Metodo = "fft" | "hps" | "yin";
export const METODOS: Metodo[] = ["fft", "hps", "yin"];

export interface ResultadoCompuerta {
  activa: boolean;
  rms_dbfs: number;
  entropia: number;
}

export interface ResultadoF0 {
  f0_hz: number | null;
  claridad: number | null;
}

const ventanas = new Map<number, Float64Array>();

/** Hann periódica: w[n] = 0,5 − 0,5·cos(2πn/N), como scipy.signal.get_window("hann", N). */
export function hannPeriodica(N: number): Float64Array {
  let w = ventanas.get(N);
  if (!w) {
    w = new Float64Array(N);
    for (let n = 0; n < N; n++) w[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N);
    ventanas.set(N, w);
  }
  return w;
}

function conVentana(tramo: Float64Array): Float64Array {
  const w = hannPeriodica(tramo.length);
  const y = new Float64Array(tramo.length);
  for (let i = 0; i < tramo.length; i++) y[i] = tramo[i] * w[i];
  return y;
}

/** f_min,ef = max(f_min, 2 fs / N) (contrato 4.4). */
export function fMinEfectiva(fs: number, N: number, p: Parametros): number {
  return Math.max(p.rango.f_min_hz, (2.0 * fs) / N);
}

/** Compuerta: RMS sin ventana y entropía espectral normalizada con Hann y N_fft = N (contrato 4.3). */
export function compuerta(tramo: Float64Array, fs: number, p: Parametros): ResultadoCompuerta {
  const N = tramo.length;
  let suma2 = 0;
  for (let i = 0; i < N; i++) suma2 += tramo[i] * tramo[i];
  const rms_dbfs = 20 * Math.log10(Math.sqrt(suma2 / N));

  const mag = magnitudRfft(conVentana(tramo), N);
  const kMin = Math.ceil((p.rango.f_min_hz * N) / fs);
  const kMax = Math.min(Math.floor((p.rango.f_max_hz * N) / fs), N / 2);
  const K = kMax - kMin + 1;
  let total = 0;
  for (let k = kMin; k <= kMax; k++) total += mag[k] * mag[k];

  let entropia = 1.0;
  if (total > 0 && K > 1) {
    let h = 0;
    for (let k = kMin; k <= kMax; k++) {
      const q = (mag[k] * mag[k]) / total;
      if (q > 0) h -= q * Math.log2(q);
    }
    entropia = h / Math.log2(K);
  }

  const c = p.compuerta;
  const activa = rms_dbfs >= c.rms_min_dbfs && entropia <= c.entropia_max;
  return { activa, rms_dbfs, entropia };
}

/**
 * Desplazamiento δ del vértice de la parábola por (k−1, k, k+1) (contrato 4.4).
 * En los bordes del rango [inicio, fin] δ = 0.
 */
export function interpolarParabolico(a: ArrayLike<number>, k: number, inicio: number, fin: number): number {
  if (k <= inicio || k >= fin) return 0;
  const num = a[k - 1] - a[k + 1];
  const den = a[k - 1] - 2 * a[k] + a[k + 1];
  return den === 0 ? 0 : (0.5 * num) / den;
}

/** |X_k| del tramo con Hann y relleno de ceros hasta factor·N (lo comparten fft y hps). */
export function espectroZp(tramo: Float64Array, factor: number): Float64Array {
  return magnitudRfft(conVentana(tramo), factor * tramo.length);
}

function rangoBins(N: number, nFft: number, fs: number, p: Parametros): [number, number] {
  const kMin = Math.ceil((fMinEfectiva(fs, N, p) * nFft) / fs);
  const kMax = Math.min(Math.floor((p.rango.f_max_hz * nFft) / fs), nFft / 2);
  return [kMin, kMax];
}

/** Pico de la FFT con interpolación parabólica sobre la magnitud en dB. */
export function estimarFft(tramo: Float64Array, fs: number, p: Parametros, entropia: number, mag?: Float64Array): ResultadoF0 {
  const N = tramo.length;
  const factor = p.fft.factor_zero_padding;
  const nFft = factor * N;
  const X = mag ?? espectroZp(tramo, factor);
  const [kMin, kMax] = rangoBins(N, nFft, fs, p);
  if (kMax < kMin) return { f0_hz: null, claridad: null };

  const L = new Float64Array(X.length);
  for (let k = Math.max(kMin - 1, 0); k <= Math.min(kMax + 1, X.length - 1); k++) L[k] = 20 * Math.log10(X[k] + 1e-12);

  let kPico = kMin;
  for (let k = kMin + 1; k <= kMax; k++) if (L[k] > L[kPico]) kPico = k;
  const delta = interpolarParabolico(L, kPico, kMin, kMax);
  return { f0_hz: ((kPico + delta) * fs) / nFft, claridad: 1 - entropia };
}

/** Producto espectral de armónicos (HPS) con R armónicos, en logaritmo. */
export function estimarHps(tramo: Float64Array, fs: number, p: Parametros, entropia: number, mag?: Float64Array): ResultadoF0 {
  const N = tramo.length;
  const factor = p.hps.factor_zero_padding;
  const nFft = factor * N;
  const R = p.hps.R;
  const X = mag ?? espectroZp(tramo, factor);
  let [kMin, kMax] = rangoBins(N, nFft, fs, p);
  kMax = Math.min(kMax, Math.floor((nFft / 2 - 1) / R)); // R·k < N_fft/2
  if (kMax < kMin) return { f0_hz: null, claridad: null };

  const logP = new Float64Array(kMax + 1);
  for (let k = kMin; k <= kMax; k++) {
    let s = 0;
    for (let r = 1; r <= R; r++) s += Math.log(X[r * k] + 1e-12);
    logP[k] = s;
  }
  let kPico = kMin;
  for (let k = kMin + 1; k <= kMax; k++) if (logP[k] > logP[kPico]) kPico = k;
  const delta = interpolarParabolico(logP, kPico, kMin, kMax);
  return { f0_hz: ((kPico + delta) * fs) / nFft, claridad: 1 - entropia };
}

/**
 * Función de diferencia de YIN, d(τ) = Σ_{j<W} (x_j − x_{j+τ})², para τ = 0..τmax.
 *
 * Se calcula como d(τ) = E₀ + E(τ) − 2 r(τ), con E₀ = Σ_{j<W} x_j², E(τ) = Σ_{j<W} x_{j+τ}²
 * (por sumas acumuladas) y la correlación cruzada r(τ) = Σ_{j<W} x_j x_{j+τ} por FFT.
 * Es la misma suma que la definición del contrato, en O(N log N) en vez de O(N·τmax).
 */
export function diferenciaYin(x: Float64Array, tauMax: number): Float64Array {
  const N = x.length;
  const W = N - tauMax;
  const M = potencia2(N); // j + τ ≤ W − 1 + τmax = N − 1 < M: la correlación circular no se envuelve
  const fft = FFT.de(M);
  const aRe = new Float64Array(M);
  const aIm = new Float64Array(M);
  const bRe = new Float64Array(M);
  const bIm = new Float64Array(M);
  for (let j = 0; j < W; j++) aRe[j] = x[j];
  for (let j = 0; j < N; j++) bRe[j] = x[j];
  fft.directa(aRe, aIm);
  fft.directa(bRe, bIm);
  // conj(A)·B
  for (let k = 0; k < M; k++) {
    const re = aRe[k] * bRe[k] + aIm[k] * bIm[k];
    const im = aRe[k] * bIm[k] - aIm[k] * bRe[k];
    aRe[k] = re;
    aIm[k] = im;
  }
  fft.inversa(aRe, aIm);

  const acum = new Float64Array(N + 1);
  for (let j = 0; j < N; j++) acum[j + 1] = acum[j] + x[j] * x[j];
  const E0 = acum[W];
  const d = new Float64Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    const v = E0 + (acum[tau + W] - acum[tau]) - 2 * aRe[tau];
    d[tau] = v > 0 ? v : 0;
  }
  return d;
}

/** YIN sobre el tramo sin ventana (contrato 4.4). */
export function estimarYin(tramo: Float64Array, fs: number, p: Parametros): ResultadoF0 {
  const N = tramo.length;
  const tauMax = Math.floor(fs / fMinEfectiva(fs, N, p));
  const tauMin = Math.ceil(fs / p.rango.f_max_hz);
  if (tauMax >= N || tauMin > tauMax) return { f0_hz: null, claridad: null };

  const d = diferenciaYin(tramo, tauMax);
  const dp = new Float64Array(tauMax + 1);
  dp[0] = 1;
  let acumulado = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    acumulado += d[tau];
    const media = acumulado / tau;
    dp[tau] = media > 0 ? d[tau] / media : 1;
  }

  const umbral = p.yin.umbral;
  let tauEstrella = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (dp[tau] < umbral) {
      while (tau + 1 <= tauMax && dp[tau + 1] < dp[tau]) tau++;
      tauEstrella = tau;
      break;
    }
  }
  if (tauEstrella < 0) return { f0_hz: null, claridad: null };

  const delta = interpolarParabolico(dp, tauEstrella, 0, tauMax);
  const tauInterp = tauEstrella + delta;
  if (tauInterp <= 0) return { f0_hz: null, claridad: null };
  const claridad = Math.min(1, Math.max(0, 1 - dp[tauEstrella]));
  return { f0_hz: fs / tauInterp, claridad };
}

/** estimar_f0 del contrato: despacha al método pedido. */
export function estimarF0(tramo: Float64Array, fs: number, metodo: Metodo, p: Parametros, entropia: number): ResultadoF0 {
  switch (metodo) {
    case "fft":
      return estimarFft(tramo, fs, p, entropia);
    case "hps":
      return estimarHps(tramo, fs, p, entropia);
    case "yin":
      return estimarYin(tramo, fs, p);
  }
}

export interface AnalisisTramo extends ResultadoCompuerta {
  f0: Partial<Record<Metodo, ResultadoF0>>;
}

/**
 * Compuerta y los métodos pedidos sobre un tramo ya preprocesado y sin media.
 * Si el tramo no está activo, no se llama a ningún estimador (contrato 4.3).
 * fft y hps comparten el espectro cuando usan el mismo relleno de ceros.
 */
export function analizarTramo(tramo: Float64Array, fs: number, p: Parametros, metodos: Metodo[]): AnalisisTramo {
  const g = compuerta(tramo, fs, p);
  const f0: Partial<Record<Metodo, ResultadoF0>> = {};
  if (!g.activa) return { ...g, f0 };
  let mag: Float64Array | undefined;
  if ((metodos.includes("fft") || metodos.includes("hps")) && p.fft.factor_zero_padding === p.hps.factor_zero_padding) {
    mag = espectroZp(tramo, p.fft.factor_zero_padding);
  }
  for (const m of metodos) {
    if (m === "fft") f0.fft = estimarFft(tramo, fs, p, g.entropia, mag);
    else if (m === "hps") f0.hps = estimarHps(tramo, fs, p, g.entropia, mag);
    else f0.yin = estimarYin(tramo, fs, p);
  }
  return { ...g, f0 };
}
