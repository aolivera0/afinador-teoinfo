// Lectura mínima de WAV (PCM entero de 16, 24 o 32 bits, o flotante de 32/64 bits).
// Escala como soundfile: un entero de b bits se divide entre 2^(b−1). Varios canales se promedian.

export interface Audio {
  fs: number;
  x: Float64Array;
}

export function leerWav(buf: Uint8Array): Audio {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const texto = (o: number) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
  if (texto(0) !== "RIFF" || texto(8) !== "WAVE") throw new Error("No es un WAV RIFF");

  let formato = 0;
  let canales = 0;
  let fs = 0;
  let bits = 0;
  let datos: [number, number] | null = null;
  let o = 12;
  while (o + 8 <= buf.length) {
    const id = texto(o);
    const tam = v.getUint32(o + 4, true);
    const cuerpo = o + 8;
    if (id === "fmt ") {
      formato = v.getUint16(cuerpo, true);
      canales = v.getUint16(cuerpo + 2, true);
      fs = v.getUint32(cuerpo + 4, true);
      bits = v.getUint16(cuerpo + 14, true);
      if (formato === 0xfffe) formato = v.getUint16(cuerpo + 24, true); // WAVE_FORMAT_EXTENSIBLE
    } else if (id === "data") {
      datos = [cuerpo, Math.min(tam, buf.length - cuerpo)];
    }
    o = cuerpo + tam + (tam % 2);
  }
  if (!datos || !fs) throw new Error("WAV sin bloque fmt o data");

  const bytes = bits / 8;
  const n = Math.floor(datos[1] / (bytes * canales));
  const x = new Float64Array(n);
  const leer = (pos: number): number => {
    if (formato === 1) {
      if (bits === 16) return v.getInt16(pos, true) / 32768;
      if (bits === 24) {
        const u = buf[pos] | (buf[pos + 1] << 8) | (buf[pos + 2] << 16);
        return ((u << 8) >> 8) / 8388608;
      }
      if (bits === 32) return v.getInt32(pos, true) / 2147483648;
    } else if (formato === 3) {
      if (bits === 32) return v.getFloat32(pos, true);
      if (bits === 64) return v.getFloat64(pos, true);
    }
    throw new Error(`Formato de WAV no soportado: formato ${formato}, ${bits} bits`);
  };
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < canales; c++) s += leer(datos[0] + (i * canales + c) * bytes);
    x[i] = s / canales;
  }
  return { fs, x };
}
