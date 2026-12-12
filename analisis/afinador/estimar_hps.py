"""Estimador HPS (Harmonic Product Spectrum) con interpolación parabólica (contrato 4.4)."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "evaluacion"))
from comun import f_min_efectiva  # noqa: E402

from .espectro import espectro_hann_zp, interpolar_parabolico


def estimar_hps(
    frame: np.ndarray, fs: float, p: dict, entropia: float
) -> tuple[float, float]:
    """Estima f0 con Harmonic Product Spectrum.

    Parameters
    ----------
    frame    : tramo de audio (1-D)
    fs       : frecuencia de muestreo (Hz)
    p        : diccionario de parámetros
    entropia : entropía espectral del tramo (de compuerta)

    Returns
    -------
    (f0_hz, claridad)
    """
    N = len(frame)
    N_fft = p["hps"]["factor_zero_padding"] * N
    R = p["hps"]["R"]

    Xmag = espectro_hann_zp(frame, N_fft)

    f_min_ef = f_min_efectiva(fs, N)
    k_min = int(np.ceil(f_min_ef * N_fft / fs))
    k_max = int(np.floor(p["rango"]["f_max_hz"] * N_fft / fs))

    # Límite máximo donde todos los R armónicos caben en el espectro
    k_hps_max = (len(Xmag) - 1) // R
    k_max = min(k_max, k_hps_max)

    k_range = np.arange(k_min, k_max + 1)

    # log P_k = Σ_{r=1}^{R} log(|X_{r*k}| + 1e-12)
    log_P = np.zeros(len(k_range))
    for r in range(1, R + 1):
        log_P += np.log(Xmag[r * k_range] + 1e-12)

    local_max = int(np.argmax(log_P))
    # Interpolación parabólica sobre log_P con índice local
    delta = interpolar_parabolico(log_P, local_max)

    k_pico_global = k_min + local_max + delta
    f0_hz = k_pico_global * fs / N_fft
    claridad = 1.0 - entropia
    return float(f0_hz), float(claridad)
