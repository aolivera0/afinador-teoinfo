"""Generador de señales armónicas sintéticas para pruebas de estimadores (contrato 5.3)."""

from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

RAIZ = Path(__file__).resolve().parents[2]
DIRECTORIO_SINTETICOS = RAIZ / "datos" / "sinteticos"
INDICE_CSV = DIRECTORIO_SINTETICOS / "indice.csv"

COLUMNAS_INDICE = [
    "archivo",
    "fs_hz",
    "duracion_s",
    "f0_hz",
    "n_armonicos",
    "decaimiento_db_por_armonico",
    "sin_fundamental",
    "B",
    "snr_db",
    "semilla",
]


def generar_sintetico(
    f0: float,
    fs: int = 48000,
    duracion: float = 2.5,
    snr_db: float = 40.0,
    n_armonicos: int = 8,
    decaimiento_db_por_armonico: float = 0.0,
    sin_fundamental: bool = False,
    B: float = 0.0,
    semilla: int | None = None,
) -> np.ndarray:
    """Genera una señal armónica con ruido gaussiano.

    Parciales en f_k = k * f0 * sqrt(1 + B*k²), amplitud A_k = 10^(-decaimiento*(k-1)/20).
    Si sin_fundamental=True, el primer parcial (k=1) se omite.

    Returns
    -------
    x : array float64, normalizado a amplitud pico ≤ 0.5
    """
    rng = np.random.default_rng(semilla)
    t = np.arange(int(duracion * fs)) / fs

    k_inicio = 2 if sin_fundamental else 1
    x = np.zeros(len(t))
    for k in range(k_inicio, n_armonicos + 1):
        f_k = k * f0 * np.sqrt(1.0 + B * k**2)
        if f_k >= fs / 2:
            break
        A_k = 10.0 ** (-decaimiento_db_por_armonico * (k - 1) / 20.0)
        phi_k = rng.uniform(0.0, 2.0 * np.pi)
        x += A_k * np.sin(2.0 * np.pi * f_k * t + phi_k)

    # Añadir ruido blanco gaussiano a snr_db
    rms_signal = np.sqrt(np.mean(x**2))
    if rms_signal > 0 and not np.isinf(snr_db):
        rms_ruido_target = rms_signal / (10.0 ** (snr_db / 20.0))
        ruido = rng.standard_normal(len(t))
        rms_ruido = np.sqrt(np.mean(ruido**2))
        if rms_ruido > 0:
            ruido *= rms_ruido_target / rms_ruido
        x += ruido

    # Normalizar a pico ≤ 0.5
    pico = np.max(np.abs(x))
    if pico > 0:
        x *= 0.5 / pico

    return x.astype(np.float32)


def guardar_y_registrar(
    x: np.ndarray,
    nombre: str,
    f0: float,
    fs: int,
    duracion: float,
    n_armonicos: int,
    decaimiento_db_por_armonico: float,
    sin_fundamental: bool,
    B: float,
    snr_db: float,
    semilla: int | None,
) -> None:
    """Guarda el WAV y añade una fila al índice CSV."""
    DIRECTORIO_SINTETICOS.mkdir(parents=True, exist_ok=True)
    ruta_wav = DIRECTORIO_SINTETICOS / f"{nombre}.wav"
    sf.write(str(ruta_wav), x, fs, subtype="PCM_16")

    existe = INDICE_CSV.exists()
    with INDICE_CSV.open("a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNAS_INDICE, lineterminator="\n")
        if not existe:
            writer.writeheader()
        writer.writerow(
            {
                "archivo": nombre,
                "fs_hz": fs,
                "duracion_s": duracion,
                "f0_hz": f0,
                "n_armonicos": n_armonicos,
                "decaimiento_db_por_armonico": decaimiento_db_por_armonico,
                "sin_fundamental": int(sin_fundamental),
                "B": B,
                "snr_db": snr_db,
                "semilla": semilla if semilla is not None else "",
            }
        )


def _nombre_archivo(f0: float, snr_db: float, sin_fundamental: bool, B: float, semilla: int) -> str:
    tag_sf = "_sinfund" if sin_fundamental else ""
    tag_b = f"_B{B:.4f}".rstrip("0").rstrip(".") if B != 0.0 else ""
    return f"sint_f{int(round(f0))}hz_snr{int(snr_db)}db{tag_sf}{tag_b}_s{semilla}"


def generar_bateria(fs: int = 48000) -> None:
    """Genera la batería mínima de señales sintéticas para el artículo."""
    # MIDI {40=E2, 45=A2, 50=D3, 55=G3, 59=B3, 64=E4} → frecuencias en temperamento igual
    midis = [40, 45, 50, 55, 59, 64]
    snrs = [40, 20, 10, 0, -5]
    semilla_base = 42

    INDICE_CSV.unlink(missing_ok=True)  # reiniciar índice en cada generación

    contador = 0
    for midi in midis:
        f0 = 440.0 * 2.0 ** ((midi - 69) / 12.0)
        for snr in snrs:
            semilla = semilla_base + contador
            # Señal normal
            nombre = _nombre_archivo(f0, snr, False, 0.0, semilla)
            x = generar_sintetico(f0, fs=fs, snr_db=snr, semilla=semilla)
            guardar_y_registrar(x, nombre, f0, fs, 2.5, 8, 0.0, False, 0.0, snr, semilla)
            contador += 1

        # Sin fundamental (solo SNR 40)
        semilla = semilla_base + contador
        nombre = _nombre_archivo(f0, 40.0, True, 0.0, semilla)
        x = generar_sintetico(f0, fs=fs, snr_db=40.0, sin_fundamental=True, semilla=semilla)
        guardar_y_registrar(x, nombre, f0, fs, 2.5, 8, 0.0, True, 0.0, 40.0, semilla)
        contador += 1

        # Inarmónica (B = 0.0001, SNR 40)
        B = 0.0001
        semilla = semilla_base + contador
        nombre = _nombre_archivo(f0, 40.0, False, B, semilla)
        x = generar_sintetico(f0, fs=fs, snr_db=40.0, B=B, semilla=semilla)
        guardar_y_registrar(x, nombre, f0, fs, 2.5, 8, 0.0, False, B, 40.0, semilla)
        contador += 1

    print(f"Generadas {contador} señales en {DIRECTORIO_SINTETICOS}/")
    print(f"Índice: {INDICE_CSV}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Genera batería de señales sintéticas.")
    parser.add_argument("--fs", type=int, default=48000, help="Frecuencia de muestreo (Hz)")
    args = parser.parse_args()
    generar_bateria(fs=args.fs)
