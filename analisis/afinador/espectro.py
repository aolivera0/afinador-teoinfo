"""Helpers compartidos para los estimadores FFT y HPS."""

from __future__ import annotations

import numpy as np


def _hann_periodica(N: int) -> np.ndarray:
    n = np.arange(N)
    return 0.5 - 0.5 * np.cos(2 * np.pi * n / N)


def espectro_hann_zp(frame: np.ndarray, N_fft: int) -> np.ndarray:
    """Aplica ventana Hann periódica y zero-padding. Retorna |X_k| de longitud N_fft//2+1."""
    N = len(frame)
    win = _hann_periodica(N)
    return np.abs(np.fft.rfft(frame * win, n=N_fft))


def interpolar_parabolico(arr: np.ndarray, k: int) -> float:
    """Interpolación parabólica en arr[k]. Retorna el offset fraccionario delta.

    delta = 0.5 * (arr[k-1] - arr[k+1]) / (arr[k-1] - 2*arr[k] + arr[k+1])
    Si k está en el borde o el denominador es cero, retorna 0.
    """
    if k <= 0 or k >= len(arr) - 1:
        return 0.0
    num = arr[k - 1] - arr[k + 1]
    den = arr[k - 1] - 2.0 * arr[k] + arr[k + 1]
    if den == 0.0:
        return 0.0
    return 0.5 * num / den
