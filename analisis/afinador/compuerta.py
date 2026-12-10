"""Compuerta de actividad por tramo: RMS + entropía espectral (contrato 4.3)."""

from __future__ import annotations

import numpy as np


def _hann_periodica(N: int) -> np.ndarray:
    n = np.arange(N)
    return 0.5 - 0.5 * np.cos(2 * np.pi * n / N)


def compuerta(frame: np.ndarray, fs: float, p: dict) -> tuple[bool, float, float]:
    """Evalúa la compuerta para un tramo individual.

    Returns
    -------
    activa : bool
    rms_dbfs : float  (-inf si señal nula)
    entropia : float  normalizada en [0, 1]
    """
    N = len(frame)

    # RMS en dBFS — sin ventana
    with np.errstate(divide="ignore"):
        rms_dbfs = float(20.0 * np.log10(np.sqrt(np.mean(frame**2))))

    # Entropía espectral normalizada — con Hann periódica, N_fft = N
    win = _hann_periodica(N)
    P = np.abs(np.fft.rfft(frame * win, n=N)) ** 2

    k_min = int(np.ceil(p["rango"]["f_min_hz"] * N / fs))
    k_max = int(np.floor(p["rango"]["f_max_hz"] * N / fs))
    P = P[k_min : k_max + 1]
    K = len(P)
    total = P.sum()

    if total > 0 and K > 1:
        q = P / total
        with np.errstate(divide="ignore", invalid="ignore"):
            plogp = np.where(q > 0, q * np.log2(q), 0.0)
        entropia = float(-plogp.sum() / np.log2(K))
    else:
        entropia = 1.0

    c = p["compuerta"]
    activa = bool((rms_dbfs >= c["rms_min_dbfs"]) and (entropia <= c["entropia_max"]))
    return activa, rms_dbfs, entropia
