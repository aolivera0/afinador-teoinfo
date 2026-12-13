// Banda de espectro: el |X(f)| del último tramo como un continuo gris (eje logarítmico de
// f_min a f_max) y, encima, la fundamental y sus armónicos como líneas de emisión.
// Los colores siguen las longitudes de onda de la luz: a mayor armónico, mayor frecuencia,
// del rojo (656 nm) al violeta (405 nm). La fundamental va doble, en amarillo sodio (589 nm).
// Sin micrófono, la banda queda en reposo: líneas discontinuas en los armónicos de La2
// (referencia), que respiran despacio; con prefers-reduced-motion quedan quietas.

import { espectroZp } from "../dsp/estimadores.ts";

export const SODIO = "#ffd200";
/** Colores de 2f0 a 7f0. */
const ARMONICOS = ["#ff2a2a", "#ff7a00", "#3cff5a", "#00b7ff", "#4d5cff", "#9a4dff"];
const HUESO = "232, 226, 211";
const RANGO_DB = 72;
const ALTO_EJE = 20;
const ALTO_EJE_ANCHO = 24;
const REFERENCIA_REPOSO = 110;

export interface CuadroEspectro {
  tramo: Float64Array | null;
  fs: number;
  activa: boolean;
  f0: number | null;
  /** Frecuencia de la nota o cuerda objetivo, marcada en el eje. */
  objetivo: number | null;
}

const VACIO: CuadroEspectro = { tramo: null, fs: 48000, activa: false, f0: null, objetivo: null };
const fmt = (v: number, d: number) => v.toFixed(d).replace(".", ",");

export class BandaEspectro {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly fMin: number;
  private readonly fMax: number;
  private ancho = 0;
  private alto = 0;
  private dpr = 1;
  /** Brillo suavizado por columna (0..1) y textura fija de bandas. */
  private brillo = new Float32Array(0);
  private bandas = new Float32Array(0);
  private readonly fuente = '"Sofia Sans Condensed", sans-serif';
  private enReposo = false;
  private readonly quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly proyector = window.matchMedia("(min-width: 60rem)");

  constructor(canvas: HTMLCanvasElement, fMin: number, fMax: number) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.fMin = fMin;
    this.fMax = fMax;
    new ResizeObserver(() => this.medir()).observe(canvas);
    this.medir();
    document.fonts?.ready.then(() => this.enReposo && this.dibujarReposo(performance.now()));
  }

  private medir(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.ancho = Math.max(1, Math.round(r.width * this.dpr));
    this.alto = Math.max(1, Math.round(r.height * this.dpr));
    this.canvas.width = this.ancho;
    this.canvas.height = this.alto;
    this.brillo = new Float32Array(this.ancho);
    this.bandas = new Float32Array(this.ancho);
    // Textura de placa: bandas verticales irregulares, fijas, a partir de una semilla.
    let s = 2463534242;
    let v = 0;
    for (let x = 0; x < this.ancho; x++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      v = 0.82 * v + 0.18 * ((s >>> 0) / 4294967296);
      this.bandas[x] = v;
    }
    if (this.enReposo) this.dibujarReposo(performance.now());
    else this.dibujar(VACIO);
  }

  /** Reposo (sin micrófono): líneas de referencia discontinuas que respiran despacio. */
  reposo(activo: boolean): void {
    if (activo === this.enReposo) return;
    this.enReposo = activo;
    if (!activo) return;
    this.brillo.fill(0);
    const ciclo = (t: number) => {
      if (!this.enReposo) return;
      this.dibujarReposo(t);
      if (!this.quieto.matches) setTimeout(() => requestAnimationFrame(ciclo), 50);
    };
    requestAnimationFrame(ciclo);
  }

  private dibujarReposo(t: number): void {
    const { ctx, dpr } = this;
    const altoBanda = this.alto - (this.proyector.matches ? ALTO_EJE_ANCHO : ALTO_EJE) * dpr;
    this.continuo(altoBanda, null, 0, -Infinity);
    const quieto = this.quieto.matches;
    ctx.save();
    ctx.setLineDash([5 * dpr, 4 * dpr]);
    ctx.lineWidth = 1.5 * dpr;
    for (let h = 1; h <= 7; h++) {
      const f = h * REFERENCIA_REPOSO;
      if (f > this.fMax) break;
      const x = Math.round(this.x(f)) + 0.5;
      const fase = quieto ? 0 : Math.sin(t / 1900 + h * 1.3);
      const alto = altoBanda * ((h === 1 ? 0.78 : 0.62 - h * 0.05) + 0.08 * fase);
      ctx.strokeStyle = h === 1 ? SODIO : ARMONICOS[h - 2];
      ctx.globalAlpha = 0.55 + 0.15 * fase;
      ctx.beginPath();
      if (h === 1) {
        ctx.moveTo(x - 2 * dpr, altoBanda); ctx.lineTo(x - 2 * dpr, altoBanda - alto);
        ctx.moveTo(x + 2 * dpr, altoBanda); ctx.lineTo(x + 2 * dpr, altoBanda - alto);
      } else {
        ctx.moveTo(x, altoBanda); ctx.lineTo(x, altoBanda - alto);
      }
      ctx.stroke();
      if (h === 1) this.etiqueta("La2 · 110 Hz y sus armónicos", x, altoBanda - alto, 0.7);
    }
    ctx.restore();
    this.eje(altoBanda, VACIO);
  }

  /** Borra la memoria del continuo (al apagar el micrófono). */
  reiniciar(): void {
    this.brillo.fill(0);
    if (!this.enReposo) this.dibujar(VACIO);
  }

  /** Letra de las etiquetas: más grande en pantallas anchas, para leerse en el proyector. */
  private tamLetra(): number {
    return this.proyector.matches ? 15 : 11;
  }

  /** Posición x (px de dispositivo) de una frecuencia en el eje logarítmico. */
  private x(f: number): number {
    return (Math.log(f / this.fMin) / Math.log(this.fMax / this.fMin)) * this.ancho;
  }

  /** Continuo gris: brillo por columna con subida rápida y caída lenta. */
  private continuo(altoBanda: number, db: Float64Array | null, kHz: number, ref: number): void {
    const { ctx, ancho } = this;
    const lnR = Math.log(this.fMax / this.fMin);
    for (let x = 0; x < ancho; x++) {
      let objetivo = 0;
      if (db && Number.isFinite(ref)) {
        const fa = this.fMin * Math.exp((x / ancho) * lnR);
        const fb = this.fMin * Math.exp(((x + 1) / ancho) * lnR);
        let m: number;
        if ((fb - fa) * kHz < 1) {
          // Graves: varios píxeles por bin; se interpola entre bins para que sea un continuo.
          const kf = Math.max(1, 0.5 * (fa + fb) * kHz);
          const k0 = Math.min(db.length - 2, Math.floor(kf));
          const u = kf - k0;
          m = db[k0] * (1 - u) + db[k0 + 1] * u;
        } else {
          const ka = Math.max(1, Math.floor(fa * kHz));
          const kb = Math.max(ka, Math.min(db.length - 1, Math.ceil(fb * kHz)));
          m = -Infinity;
          for (let k = ka; k <= kb; k++) if (db[k] > m) m = db[k];
        }
        objetivo = Math.max(0, Math.min(1, (m - (ref - RANGO_DB)) / RANGO_DB)) ** 1.8;
      }
      const b = this.brillo[x];
      this.brillo[x] = objetivo > b ? b + 0.6 * (objetivo - b) : b + 0.12 * (objetivo - b);
      const lum = 0.05 + 0.05 * this.bandas[x] + 0.42 * this.brillo[x];
      ctx.fillStyle = `rgb(${Math.round(27 + 189 * lum)},${Math.round(28 + 182 * lum)},${Math.round(30 + 167 * lum)})`;
      ctx.fillRect(x, 0, 1, altoBanda);
    }
  }

  private etiqueta(texto: string, x: number, yTope: number, alfa: number): void {
    const { ctx, dpr } = this;
    ctx.save();
    ctx.setLineDash([]);
    ctx.globalAlpha = alfa;
    ctx.font = `500 ${this.tamLetra() * dpr}px ${this.fuente}`;
    ctx.textBaseline = "bottom";
    ctx.fillStyle = `rgb(${HUESO})`;
    const w = ctx.measureText(texto).width;
    const tx = Math.min(Math.max(x + 4 * dpr, 2 * dpr), this.ancho - w - 2 * dpr);
    ctx.fillText(texto, tx, Math.max(yTope + (this.tamLetra() + 1) * dpr, (this.tamLetra() + 2) * dpr));
    ctx.restore();
  }

  dibujar(c: CuadroEspectro): void {
    const { ctx, dpr } = this;
    const altoBanda = this.alto - (this.proyector.matches ? ALTO_EJE_ANCHO : ALTO_EJE) * dpr;

    let db: Float64Array | null = null;
    let kHz = 0;
    let ref = -Infinity;
    if (c.tramo) {
      const mag = espectroZp(c.tramo, 2);
      kHz = mag.length > 1 ? (2 * (mag.length - 1)) / c.fs : 0; // bins por Hz
      db = new Float64Array(mag.length);
      for (let k = 0; k < mag.length; k++) db[k] = 20 * Math.log10(mag[k] + 1e-12);
      const k0 = Math.floor(this.fMin * kHz);
      const k1 = Math.min(mag.length - 1, Math.ceil(this.fMax * kHz));
      for (let k = k0; k <= k1; k++) if (db[k] > ref) ref = db[k];
    }
    this.continuo(altoBanda, db, kHz, ref);

    // Líneas de emisión: fundamental y armónicos donde la señal tiene energía.
    if (c.activa && c.f0 && db && Number.isFinite(ref)) {
      for (let h = 7; h >= 1; h--) {
        const fh = h * c.f0;
        if (fh > this.fMax) continue;
        // Pico real cerca de h·f0 (±3 %).
        const ka = Math.max(1, Math.floor(fh * 0.97 * kHz));
        const kb = Math.min(db.length - 2, Math.ceil(fh * 1.03 * kHz));
        let kp = ka;
        for (let k = ka; k <= kb; k++) if (db[k] > db[kp]) kp = k;
        const nivel = Math.max(0, Math.min(1, (db[kp] - (ref - RANGO_DB)) / RANGO_DB));
        if (h > 1 && nivel < 0.25) continue;
        const x = this.x(fh);
        const alto = altoBanda * (h === 1 ? 0.92 : 0.25 + 0.6 * nivel);
        const y = altoBanda - alto;
        if (h === 1) {
          ctx.save();
          ctx.shadowColor = SODIO;
          ctx.shadowBlur = 10 * dpr;
          ctx.fillStyle = SODIO;
          ctx.fillRect(x - 3 * dpr, y, 1.5 * dpr, alto);
          ctx.fillRect(x + 1.5 * dpr, y, 1.5 * dpr, alto);
          ctx.restore();
          this.etiqueta(`f₀ ${fmt(c.f0, 1)} Hz`, x + 2 * dpr, y, 1);
        } else {
          ctx.globalAlpha = 0.45 + 0.55 * nivel;
          ctx.fillStyle = ARMONICOS[h - 2];
          ctx.fillRect(x - 0.75 * dpr, y, 1.5 * dpr, alto);
          ctx.globalAlpha = 1;
          if (h <= 4) this.etiqueta(`${h}f₀`, x, y, 0.75);
        }
      }
    }

    this.eje(altoBanda, c);
  }

  private eje(y0: number, c: CuadroEspectro): void {
    const { ctx, dpr, ancho } = this;
    ctx.fillStyle = "#1b1c1e";
    ctx.fillRect(0, y0, ancho, this.alto - y0);
    ctx.fillStyle = `rgba(${HUESO}, 0.85)`;
    ctx.fillRect(0, y0, ancho, Math.max(1, Math.round(dpr)));
    ctx.font = `500 ${this.tamLetra() * dpr}px ${this.fuente}`;
    ctx.textBaseline = "top";
    const marcas: [number, string][] = [[30, "30"], [50, "50"], [100, "100"], [200, "200"], [500, "500"], [1000, "1 k"], [2000, "2 kHz"]];
    for (const [f, t] of marcas) {
      const x = Math.round(this.x(f));
      ctx.fillStyle = `rgba(${HUESO}, 0.85)`;
      ctx.fillRect(x, y0, Math.max(1, Math.round(dpr)), 5 * dpr);
      ctx.fillStyle = `rgba(${HUESO}, 0.6)`;
      const w = ctx.measureText(t).width;
      ctx.fillText(t, Math.min(Math.max(x - w / 2, 2 * dpr), ancho - w - 2 * dpr), y0 + 7 * dpr);
    }
    if (c.objetivo && c.objetivo >= this.fMin && c.objetivo <= this.fMax) {
      const x = this.x(c.objetivo);
      ctx.fillStyle = `rgb(${HUESO})`;
      ctx.beginPath();
      ctx.moveTo(x, y0 + 1 * dpr);
      ctx.lineTo(x - 5 * dpr, y0 + 9 * dpr);
      ctx.lineTo(x + 5 * dpr, y0 + 9 * dpr);
      ctx.closePath();
      ctx.fill();
    }
  }
}
