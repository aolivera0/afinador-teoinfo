import { describe, expect, it } from "vitest";
import { FFT, magnitudRfft } from "../src/dsp/fft.ts";
import { compuerta, diferenciaYin, estimarFft, estimarHps, estimarYin, hannPeriodica } from "../src/dsp/estimadores.ts";
import { aNota, cents, detectarCuerda, frecuenciaMidi, nombreMidi, Suavizador } from "../src/dsp/nota.ts";
import { INSTRUMENTOS, PARAMETROS as p } from "../src/dsp/parametros.ts";
import { butterPasaAltas2, extraerTramo, numeroTramos, PasaAltas, tiempoTramo } from "../src/dsp/preprocesar.ts";

const FS = 48000;

/** Tono armónico con amplitudes 1/k y fases fijas, sin ruido. */
function tono(f0: number, n: number, fs = FS, armonicos = 6, sinFundamental = false): Float64Array {
  const x = new Float64Array(n);
  for (let k = sinFundamental ? 2 : 1; k <= armonicos; k++) {
    for (let i = 0; i < n; i++) x[i] += (0.3 / k) * Math.sin((2 * Math.PI * k * f0 * i) / fs + 0.7 * k);
  }
  return x;
}

function ruido(n: number, amp: number, semilla = 1): Float64Array {
  let s = semilla;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    x[i] = amp * (s / 2147483648 - 0.5);
  }
  return x;
}

describe("FFT", () => {
  it("coincide con la DFT directa", () => {
    const n = 64;
    const x = ruido(n, 1, 7);
    const re = Float64Array.from(x);
    const im = new Float64Array(n);
    FFT.de(n).directa(re, im);
    for (const k of [0, 1, 5, 31, 32, 63]) {
      let sr = 0;
      let si = 0;
      for (let i = 0; i < n; i++) {
        sr += x[i] * Math.cos((-2 * Math.PI * k * i) / n);
        si += x[i] * Math.sin((-2 * Math.PI * k * i) / n);
      }
      expect(re[k]).toBeCloseTo(sr, 10);
      expect(im[k]).toBeCloseTo(si, 10);
    }
  });

  it("la inversa recupera la señal", () => {
    const n = 256;
    const x = ruido(n, 1, 3);
    const re = Float64Array.from(x);
    const im = new Float64Array(n);
    const f = FFT.de(n);
    f.directa(re, im);
    f.inversa(re, im);
    for (let i = 0; i < n; i++) expect(re[i]).toBeCloseTo(x[i], 12);
  });

  it("magnitudRfft rellena con ceros", () => {
    const m = magnitudRfft([1, 1, 1, 1], 8);
    expect(m.length).toBe(5);
    expect(m[0]).toBeCloseTo(4, 12);
    expect(m[4]).toBeCloseTo(0, 12);
  });
});

describe("preprocesado", () => {
  it("el pasa altas tiene los coeficientes de scipy.signal.butter", () => {
    // scipy.signal.butter(2, 20, "highpass", fs=fs, output="sos")[0]
    const scipy: Record<number, number[]> = {
      48000: [0.9981505111904518, -1.9963010223809037, 0.9981505111904518, -1.996297601769122, 0.9963044429926857],
      44100: [0.997987115675119, -1.995974231350238, 0.997987115675119, -1.9959701796428286, 0.9959782830576475],
      16000: [0.9944617889581948, -1.9889235779163896, 0.9944617889581948, -1.9888929058996532, 0.9889542499331266],
    };
    for (const [fs, ref] of Object.entries(scipy)) {
      const c = butterPasaAltas2(20, Number(fs));
      [c.b0, c.b1, c.b2, c.a1, c.a2].forEach((v, i) => expect(v).toBeCloseTo(ref[i], 14));
    }
  });

  it("filtrar por bloques da lo mismo que la señal completa", () => {
    const x = Float64Array.from(tono(110, 5000), (v, i) => v + 0.2 + 1e-5 * i);
    const completa = new PasaAltas(FS, p).procesar(x);
    const f = new PasaAltas(FS, p);
    const partes: number[] = [];
    for (let i = 0; i < x.length; i += 128) partes.push(...f.procesar(x.subarray(i, i + 128)));
    partes.forEach((v, i) => expect(v).toBeCloseTo(completa[i], 14));
  });

  it("tramos y tiempos siguen el contrato 4.2", () => {
    expect(numeroTramos(4095, 4096, 512)).toBe(0);
    expect(numeroTramos(4096, 4096, 512)).toBe(1);
    expect(numeroTramos(4096 + 1023, 4096, 512)).toBe(2);
    expect(tiempoTramo(0, 4096, 512, FS)).toBeCloseTo(4096 / 2 / FS, 15);
    const t = extraerTramo([1, 2, 3, 4, 5], 1, 3, true);
    expect(Array.from(t)).toEqual([-1, 0, 1]);
  });

  it("Hann periódica", () => {
    const w = hannPeriodica(8);
    expect(w[0]).toBe(0);
    expect(w[4]).toBeCloseTo(1, 15);
    expect(w[2]).toBeCloseTo(0.5, 15);
  });
});

describe("compuerta", () => {
  it("abre con un tono y cierra con silencio o ruido blanco", () => {
    const N = p.tramo.N;
    const g = compuerta(tono(220, N), FS, p);
    expect(g.activa).toBe(true);
    expect(g.entropia).toBeLessThan(p.compuerta.entropia_max);

    const silencio = compuerta(new Float64Array(N), FS, p);
    expect(silencio.activa).toBe(false);
    expect(silencio.rms_dbfs).toBe(-Infinity);
    expect(silencio.entropia).toBe(1);

    const blanco = compuerta(ruido(N, 0.5), FS, p);
    expect(blanco.activa).toBe(false);
    expect(blanco.entropia).toBeGreaterThan(0.9);
  });
});

describe("estimadores", () => {
  const N = p.tramo.N;
  const casos = [41.2034, 82.4069, 110, 196, 329.628, 440, 987.767];

  for (const f0 of casos) {
    it(`YIN, FFT y HPS a ${f0} Hz`, () => {
      const x = tono(f0, N);
      const g = compuerta(x, FS, p);
      const yin = estimarYin(x, FS, p);
      expect(Math.abs(cents(yin.f0_hz!, f0))).toBeLessThan(0.5);
      expect(yin.claridad!).toBeGreaterThan(0.9);
      const fft = estimarFft(x, FS, p, g.entropia);
      expect(Math.abs(cents(fft.f0_hz!, f0))).toBeLessThan(f0 < 60 ? 15 : 3);
      if (f0 < 600) {
        // HPS: interpola sobre un producto de bins, así que su precisión es más gruesa
        // (observación 17 del notebook); aquí solo se pide la nota correcta.
        const hps = estimarHps(x, FS, p, g.entropia);
        expect(Math.abs(cents(hps.f0_hz!, f0))).toBeLessThan(30);
      }
    });
  }

  it("YIN no estima sin periodicidad (contrato 4.4, paso 4)", () => {
    expect(estimarYin(ruido(N, 0.5), FS, p).f0_hz).toBeNull();
  });

  it("YIN encuentra la fundamental ausente; la FFT no", () => {
    const x = tono(110, N, FS, 8, true);
    expect(Math.abs(cents(estimarYin(x, FS, p).f0_hz!, 110))).toBeLessThan(1);
    const fft = estimarFft(x, FS, p, compuerta(x, FS, p).entropia);
    expect(Math.abs(cents(fft.f0_hz!, 220))).toBeLessThan(5);
  });

  it("la diferencia de YIN por FFT coincide con la suma directa", () => {
    const x = Float64Array.from(tono(147, 1024), (v, i) => v + ruido(1024, 0.05)[i]);
    const tauMax = 400;
    const W = x.length - tauMax;
    const d = diferenciaYin(x, tauMax);
    for (const tau of [1, 2, 50, 163, 326, 399, 400]) {
      let s = 0;
      for (let j = 0; j < W; j++) s += (x[j] - x[j + tau]) ** 2;
      expect(d[tau]).toBeCloseTo(s, 9);
    }
  });

  it("funciona a 44,1 kHz", () => {
    const x = tono(196, N, 44100);
    expect(Math.abs(cents(estimarYin(x, 44100, p).f0_hz!, 196))).toBeLessThan(0.5);
  });
});

describe("nota y cuerda", () => {
  it("a_nota da solfeo con sostenidos y octava científica", () => {
    expect(nombreMidi(40)).toBe("Mi2");
    expect(nombreMidi(69)).toBe("La4");
    expect(nombreMidi(61)).toBe("Do♯4");
    expect(nombreMidi(23)).toBe("Si0");
    const n = aNota(frecuenciaMidi(57, 440) * 2 ** (12 / 1200), 440);
    expect(n.midi).toBe(57);
    expect(n.nombre).toBe("La3");
    expect(n.cents).toBeCloseTo(12, 10);
  });

  it("detectar_cuerda respeta la histéresis", () => {
    const guitarra = INSTRUMENTOS.find((i) => i.id === "guitarra")!.afinaciones[0];
    const [mi2, la2] = guitarra.cuerdas;
    // A medio camino entre Mi2 y La2 (250 cents de cada una): sin cuerda previa gana la más cercana
    const entre = frecuenciaMidi(40, 440) * 2 ** (240 / 1200);
    expect(detectarCuerda(entre, guitarra, null, p)).toBe(mi2);
    // Con La2 como actual, Mi2 está solo 20 cents más cerca: no alcanza la histéresis de 30
    expect(detectarCuerda(entre, guitarra, la2, p)).toBe(la2);
    // Bien cerca de Mi2 sí cambia
    expect(detectarCuerda(frecuenciaMidi(40, 440), guitarra, la2, p)).toBe(mi2);
  });

  it("el suavizado usa la mediana y se vacía con un tramo inactivo", () => {
    const s = new Suavizador(p);
    expect(s.agregar(true, 100)).toBe(100);
    s.agregar(true, 300);
    expect(s.agregar(true, 110)).toBe(110);
    expect(s.agregar(true, null)).toBe(110);
    for (const v of [120, 130, 140]) s.agregar(true, v);
    expect(s.lectura()).toBe(130); // últimos 5: 300, 110, 120, 130, 140
    expect(s.agregar(false, null)).toBeNull();
    expect(s.lectura()).toBeNull();
  });
});
