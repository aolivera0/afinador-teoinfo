// Nota, cents, suavizado y detección de cuerda (contrato 4.5 y 4.6).

import type { Afinacion, Cuerda, Parametros } from "./parametros.ts";

export const SOLFEO = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];

export interface Nota {
  midi: number;
  nombre: string;
  cents: number;
}

/** f = La4 · 2^((m − 69)/12). */
export function frecuenciaMidi(midi: number, la4: number): number {
  return la4 * 2 ** ((midi - 69) / 12);
}

export function cents(f: number, fRef: number): number {
  return 1200 * Math.log2(f / fRef);
}

/** Nombre en solfeo con sostenidos y octava científica: MIDI 40 → «Mi2». */
export function nombreMidi(midi: number): string {
  const clase = ((midi % 12) + 12) % 12;
  return `${SOLFEO[clase]}${Math.floor(midi / 12) - 1}`;
}

/** a_nota: nota temperada más cercana y desviación en cents. */
export function aNota(f0_hz: number, la4: number): Nota {
  const midi = Math.round(69 + 12 * Math.log2(f0_hz / la4));
  return { midi, nombre: nombreMidi(midi), cents: cents(f0_hz, frecuenciaMidi(midi, la4)) };
}

/**
 * detectar_cuerda: la cuerda más cercana en cents, con histéresis.
 * Solo se cambia de cuerda si la candidata está al menos `histeresis_cents` más cerca que la actual.
 */
export function detectarCuerda(f0_hz: number, afinacion: Afinacion, cuerdaActual: Cuerda | null, p: Parametros): Cuerda {
  const la4 = p.referencia_la4_hz;
  const dist = (c: Cuerda) => Math.abs(cents(f0_hz, frecuenciaMidi(c.midi, la4)));
  let candidata = afinacion.cuerdas[0];
  for (const c of afinacion.cuerdas) if (dist(c) < dist(candidata)) candidata = c;
  if (cuerdaActual === null) return candidata;
  return dist(candidata) + p.deteccion_cuerda.histeresis_cents < dist(cuerdaActual) ? candidata : cuerdaActual;
}

export function afinado(centsDesvio: number, p: Parametros): boolean {
  return Math.abs(centsDesvio) <= p.nota.afinado_cents;
}

/**
 * Lectura mostrada: mediana de f0 de los últimos `mediana_tramos` tramos activos.
 * La memoria se vacía en cuanto llega un tramo inactivo (contrato 4.5).
 */
export class Suavizador {
  private readonly tam: number;
  private valores: number[] = [];

  constructor(p: Parametros) {
    this.tam = p.nota.mediana_tramos;
  }

  /** Agrega la estimación de un tramo; null o un tramo inactivo vacían la memoria. */
  agregar(activa: boolean, f0_hz: number | null): number | null {
    if (!activa) {
      this.valores = [];
      return null;
    }
    if (f0_hz !== null) {
      this.valores.push(f0_hz);
      if (this.valores.length > this.tam) this.valores.shift();
    }
    return this.lectura();
  }

  lectura(): number | null {
    const n = this.valores.length;
    if (n === 0) return null;
    const v = [...this.valores].sort((a, b) => a - b);
    return n % 2 ? v[(n - 1) / 2] : 0.5 * (v[n / 2 - 1] + v[n / 2]);
  }

  vaciar(): void {
    this.valores = [];
  }
}
