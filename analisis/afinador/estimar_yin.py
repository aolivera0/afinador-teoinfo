"""Estimador YIN basado en autocorrelación normalizada acumulativa (contrato 4.4)."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "evaluacion"))
from comun import f_min_efectiva  # noqa: E402

from .espectro import interpolar_parabolico


def estimar_yin(
    frame: np.ndarray, fs: float, p: dict
) -> tuple[float | None, float | None]:
    """Estima f0 con el algoritmo YIN (de Cheveigné & Kawahara, 2002).

    Usa el tramo SIN ventana (diferencia crítica frente a FFT/HPS).

    Parameters
    ----------
    frame : tramo de audio (1-D), sin ventana
    fs    : frecuencia de muestreo (Hz)
    p     : diccionario de parámetros

    Returns
    -------
    (f0_hz, claridad) o (None, None) si no se detecta periodicidad
    """
    N = len(frame)
    f_min_ef = f_min_efectiva(fs, N)
    tau_max = int(np.floor(fs / f_min_ef))
    tau_min = int(np.ceil(fs / p["rango"]["f_max_hz"]))
    threshold = p["yin"]["umbral"]

    if tau_max >= N:
        return None, None

    W = N - tau_max  # ventana de integración

    # Paso 1: función de diferencia d[tau]
    d = np.zeros(tau_max + 1)
    for tau in range(1, tau_max + 1):
        diff = frame[:W] - frame[tau : tau + W]
        d[tau] = float(np.dot(diff, diff))

    # Paso 2: normalización acumulativa d'[tau]
    d_prime = np.ones(tau_max + 1)
    running_sum = 0.0
    for tau in range(1, tau_max + 1):
        running_sum += d[tau]
        mean = running_sum / tau
        d_prime[tau] = d[tau] / mean if mean > 0.0 else 1.0

    # Paso 3: buscar primer tau >= tau_min donde d'[tau] < umbral
    tau_star = None
    tau = tau_min
    while tau <= tau_max:
        if d_prime[tau] < threshold:
            # avanzar hasta el mínimo local
            while tau + 1 <= tau_max and d_prime[tau + 1] < d_prime[tau]:
                tau += 1
            tau_star = tau
            break
        tau += 1

    if tau_star is None:
        return None, None

    # Paso 4: refinamiento parabólico sobre d'[tau*]
    delta = interpolar_parabolico(d_prime, tau_star)
    tau_interp = tau_star + delta
    if tau_interp <= 0:
        return None, None

    f0_hz = fs / tau_interp
    claridad = max(0.0, min(1.0, 1.0 - d_prime[tau_star]))
    return float(f0_hz), float(claridad)
