// Cadena en vivo: recibe bloques de `salto` muestras, aplica el pasa altas a la señal
// continua (contrato 4.1), arma un tramo de N muestras por bloque (contrato 4.2) y lo analiza.
// No depende de Web Audio, así que se puede probar con señales sintéticas.

import { analizarTramo, type AnalisisTramo, type Metodo } from "../dsp/estimadores.ts";
import { conN, type Parametros } from "../dsp/parametros.ts";
import { extraerTramo, PasaAltas } from "../dsp/preprocesar.ts";

export class AnalizadorEnVivo {
  readonly fs: number;
  readonly p: Parametros;
  private readonly filtro: PasaAltas;
  private readonly historia: Float64Array;
  private llenas = 0;
  /** Último tramo analizado (filtrado y sin media), para dibujar su espectro. */
  ultimoTramo: Float64Array | null = null;

  constructor(fs: number, p: Parametros, N: number) {
    this.fs = fs;
    this.p = conN(p, N);
    this.filtro = new PasaAltas(fs, this.p);
    this.historia = new Float64Array(N);
  }

  get N(): number {
    return this.p.tramo.N;
  }

  /**
   * Agrega un bloque de muestras crudas. Cuando ya hay N muestras, devuelve el análisis del
   * tramo que termina en la última muestra; antes devuelve null.
   */
  agregar(bloque: Float32Array, metodos: Metodo[]): AnalisisTramo | null {
    const N = this.N;
    const y = this.filtro.procesar(bloque);
    const n = y.length;
    if (n >= N) {
      this.historia.set(y.subarray(n - N));
    } else {
      this.historia.copyWithin(0, n);
      this.historia.set(y, N - n);
    }
    this.llenas = Math.min(N, this.llenas + n);
    if (this.llenas < N) return null;
    const tramo = extraerTramo(this.historia, 0, N, this.p.preprocesado.quitar_media);
    this.ultimoTramo = tramo;
    return analizarTramo(tramo, this.fs, this.p, metodos);
  }
}
