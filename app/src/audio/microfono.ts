// Captura del micrófono con Web Audio y AudioWorklet.

export interface Captura {
  fs: number;
  avisos: string[];
  detener: () => Promise<void>;
}

const RESTRICCIONES = ["echoCancellation", "noiseSuppression", "autoGainControl"] as const;

const NOMBRES: Record<(typeof RESTRICCIONES)[number], string> = {
  echoCancellation: "cancelación de eco",
  noiseSuppression: "supresión de ruido",
  autoGainControl: "control automático de ganancia",
};

/**
 * Abre el micrófono con el procesado del navegador desactivado y llama a `alRecibir`
 * con bloques de `salto` muestras. Si el navegador no respeta las restricciones, lo avisa.
 */
export async function abrirMicrofono(salto: number, alRecibir: (bloque: Float32Array) => void): Promise<Captura> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Este navegador no permite usar el micrófono (hace falta HTTPS o localhost).");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  const pista = stream.getAudioTracks()[0];
  const ajustes = pista.getSettings() as MediaTrackSettings & Record<string, unknown>;
  const avisos = RESTRICCIONES.filter((r) => ajustes[r] === true).map(
    (r) => `El navegador dejó activada la ${NOMBRES[r]}: la lectura puede ser menos estable.`,
  );

  const ctx = new AudioContext({ latencyHint: "interactive" });
  await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}captura-worklet.js`);
  const fuente = ctx.createMediaStreamSource(stream);
  const nodo = new AudioWorkletNode(ctx, "captura", {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    channelCount: 1,
    channelCountMode: "explicit",
    processorOptions: { salto },
  });
  nodo.port.onmessage = (e: MessageEvent<Float32Array>) => alRecibir(e.data);
  // Algunos navegadores solo ejecutan los nodos que llegan al destino: se conecta con ganancia 0.
  const silencio = ctx.createGain();
  silencio.gain.value = 0;
  fuente.connect(nodo).connect(silencio).connect(ctx.destination);
  if (ctx.state === "suspended") await ctx.resume();

  return {
    fs: ctx.sampleRate,
    avisos,
    detener: async () => {
      nodo.port.onmessage = null;
      fuente.disconnect();
      nodo.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      await ctx.close();
    },
  };
}
