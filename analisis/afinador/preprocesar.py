"""Preprocesado de señal y extracción de tramos (contrato 4.1 y 4.2)."""

from __future__ import annotations

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from scipy.signal import butter, sosfilt


def preprocesar(x: np.ndarray, fs: float, p: dict) -> np.ndarray:
    """Pasa altas Butterworth causal sobre la señal completa (contrato 4.1)."""
    pre = p["preprocesado"]
    sos = butter(pre["pasa_altas_orden"], pre["pasa_altas_hz"], "highpass", fs=fs, output="sos")
    return sosfilt(sos, x)


def tramos(x: np.ndarray, N: int, salto: int, quitar_media: bool = True) -> np.ndarray:
    """Matriz (n_tramos, N) con tramos completos; el tramo k empieza en k*salto (contrato 4.2)."""
    if len(x) < N:
        return np.empty((0, N))
    m = sliding_window_view(x, N)[::salto].astype(float, copy=True)
    if quitar_media:
        m -= m.mean(axis=1, keepdims=True)
    return m


def tiempos(n_tramos: int, N: int, salto: int, fs: float) -> np.ndarray:
    """Tiempo del centro de cada tramo: (k*salto + N/2) / fs."""
    return (np.arange(n_tramos) * salto + N / 2) / fs
