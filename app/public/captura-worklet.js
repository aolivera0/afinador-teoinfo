// AudioWorklet de captura: junta las muestras del micrófono en bloques de `salto`
// muestras y los manda al hilo principal, que filtra, arma los tramos y estima f0.
// Va en JavaScript plano porque el navegador lo carga tal cual con addModule().

class Captura extends AudioWorkletProcessor {
  constructor(opciones) {
    super();
    this.salto = opciones.processorOptions.salto;
    this.bloque = new Float32Array(this.salto);
    this.lleno = 0;
  }

  process(entradas) {
    const canal = entradas[0] && entradas[0][0];
    if (canal) {
      let i = 0;
      while (i < canal.length) {
        const n = Math.min(canal.length - i, this.salto - this.lleno);
        this.bloque.set(canal.subarray(i, i + n), this.lleno);
        this.lleno += n;
        i += n;
        if (this.lleno === this.salto) {
          this.port.postMessage(this.bloque, [this.bloque.buffer]);
          this.bloque = new Float32Array(this.salto);
          this.lleno = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor("captura", Captura);
