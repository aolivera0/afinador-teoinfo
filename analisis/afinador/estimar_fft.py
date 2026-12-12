"""Estimador FFT con interpolación parabólica logarítmica (contrato 4.4)."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "evaluacion"))
from comun import f_min_efectiva  # noqa: E402

from .espectro import espectro_hann_zp, interpolar_parabolico


def estimar_fft(
    frame: np.ndarray, fs: float, p: dict, entropia: float
) -> tuple[float, float]:
    """Estima f0 con FFT y refinamiento parabólico sobre magnitud logarítmica.

    Parameters
    ----------
    frame    : tramo de audio (1-D)
    fs       : frecuencia de muestreo (Hz)
    p        : diccionario de parámetros (compartido/parametros.json)
    entropia : entropía espectral del tramo (de compuerta), para calcular claridad

    Returns
    -------
    (f0_hz, claridad)
    """
    N = len(frame)
    N_fft = p["fft"]["factor_zero_padding"] * N

    Xmag = espectro_hann_zp(frame, N_fft)
    L = 20.0 * np.log10(Xmag + 1e-12)

    f_min_ef = f_min_efectiva(fs, N)
    k_min = int(np.ceil(f_min_ef * N_fft / fs))
    k_max = int(np.floor(p["rango"]["f_max_hz"] * N_fft / fs))
    k_max = min(k_max, len(L) - 1)

    k_pico = k_min + int(np.argmax(L[k_min : k_max + 1]))
    delta = interpolar_parabolico(L, k_pico)

    f0_hz = (k_pico + delta) * fs / N_fft
    claridad = 1.0 - entropia
    return float(f0_hz), float(claridad)
