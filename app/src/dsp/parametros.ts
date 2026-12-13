// Parámetros y afinaciones compartidos con el análisis en Python (contrato, sección 2).
// Ningún valor de la cadena se escribe a mano: se leen de compartido/.

import parametrosJson from "../../../compartido/parametros.json" with { type: "json" };
import afinacionesJson from "../../../compartido/afinaciones.json" with { type: "json" };

export interface Parametros {
  referencia_la4_hz: number;
  rango: { f_min_hz: number; f_max_hz: number };
  tramo: { N: number; salto: number; ventana: string };
  preprocesado: { pasa_altas_hz: number; pasa_altas_orden: number; quitar_media: boolean };
  compuerta: { rms_min_dbfs: number; entropia_max: number };
  fft: { factor_zero_padding: number; interpolacion: string };
  hps: { R: number; factor_zero_padding: number };
  yin: { umbral: number };
  nota: { mediana_tramos: number; afinado_cents: number };
  deteccion_cuerda: { histeresis_cents: number };
  evaluacion: { ignorar_inicio_s: number; duracion_max_s: number };
}

export interface Cuerda {
  cuerda: number;
  nota: string;
  midi: number;
}

export interface Afinacion {
  id: string;
  nombre: string;
  cuerdas: Cuerda[];
}

export interface Instrumento {
  id: string;
  nombre: string;
  afinaciones: Afinacion[];
}

export const PARAMETROS: Parametros = parametrosJson;
export const INSTRUMENTOS: Instrumento[] = afinacionesJson.instrumentos;

/** Copia de los parámetros con N cambiado (para el barrido de N y la app). */
export function conN(p: Parametros, N: number): Parametros {
  return { ...p, tramo: { ...p.tramo, N } };
}
