// FFT compleja radix-2 iterativa en doble precisión.
// Se precalculan los factores de giro y la permutación de bits para cada tamaño.

const cache = new Map<number, FFT>();

export class FFT {
  readonly n: number;
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly rev: Uint32Array;

  constructor(n: number) {
    if (n < 2 || (n & (n - 1)) !== 0) throw new Error(`El tamaño de la FFT debe ser potencia de 2: ${n}`);
    this.n = n;
    this.cos = new Float64Array(n / 2);
    this.sin = new Float64Array(n / 2);
    for (let k = 0; k < n / 2; k++) {
      // Se calcula cada ángulo directamente (no por recurrencia) para no acumular error.
      this.cos[k] = Math.cos((2 * Math.PI * k) / n);
      this.sin[k] = Math.sin((2 * Math.PI * k) / n);
    }
    this.rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
  }

  static de(n: number): FFT {
    let f = cache.get(n);
    if (!f) {
      f = new FFT(n);
      cache.set(n, f);
    }
    return f;
  }

  /** Transformada directa en el lugar: X_k = sum_n x_n e^{-j 2 pi k n / N}. */
  directa(re: Float64Array, im: Float64Array): void {
    this.transformar(re, im, -1);
  }

  /** Transformada inversa en el lugar, con el factor 1/N. */
  inversa(re: Float64Array, im: Float64Array): void {
    this.transformar(re, im, 1);
    const n = this.n;
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }

  private transformar(re: Float64Array, im: Float64Array, signo: number): void {
    const n = this.n;
    const rev = this.rev;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    for (let tam = 2; tam <= n; tam <<= 1) {
      const mitad = tam >> 1;
      const paso = n / tam;
      for (let inicio = 0; inicio < n; inicio += tam) {
        for (let k = 0; k < mitad; k++) {
          const wr = this.cos[k * paso];
          const wi = signo * this.sin[k * paso];
          const a = inicio + k;
          const b = a + mitad;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  }
}

/**
 * Magnitud |X_k| de la FFT real de x rellenada con ceros hasta nFft, para k = 0..nFft/2
 * (lo mismo que numpy.abs(numpy.fft.rfft(x, n=nFft))).
 */
export function magnitudRfft(x: ArrayLike<number>, nFft: number): Float64Array {
  const re = new Float64Array(nFft);
  const im = new Float64Array(nFft);
  for (let i = 0; i < x.length; i++) re[i] = x[i];
  FFT.de(nFft).directa(re, im);
  const mag = new Float64Array(nFft / 2 + 1);
  for (let k = 0; k <= nFft / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
  return mag;
}

/** Siguiente potencia de 2 mayor o igual que n. */
export function potencia2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}
