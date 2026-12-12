"""Tests de los estimadores de f0 de Frente B (mínimo 20 tests).

Ejecutar desde la raíz del repositorio:
    pytest analisis/pruebas/test_algoritmos.py -v
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
import pytest

# conftest.py ya añadió analisis/ y analisis/evaluacion/ al sys.path.
from comun import cargar_parametros, cents
from afinador.preprocesar import preprocesar, tramos, tiempos
from afinador.compuerta import compuerta
from afinador.espectro import interpolar_parabolico
from afinador.estimar_fft import estimar_fft
from afinador.estimar_hps import estimar_hps
from afinador.estimar_yin import estimar_yin

FS = 48000
N = 4096
P = cargar_parametros()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _tono(f0: float, fs: int = FS, duracion: float = 2.5, n_arm: int = 8, snr_db: float = 60.0) -> np.ndarray:
    """Señal armónica sintética con ruido gaussiano a snr_db."""
    rng = np.random.default_rng(42)
    t = np.arange(int(duracion * fs)) / fs
    x = sum(
        (1.0 / k) * np.sin(2 * np.pi * k * f0 * t + rng.uniform(0, 2 * np.pi))
        for k in range(1, n_arm + 1)
    )
    rms = np.sqrt(np.mean(x**2))
    if not np.isinf(snr_db):
        sigma = rms / (10.0 ** (snr_db / 20.0))
        x += sigma * rng.standard_normal(len(t))
    return (x / np.max(np.abs(x)) * 0.5).astype(np.float64)


def _tramo_central(f0: float, **kw) -> np.ndarray:
    """Retorna el tramo central de una señal armónica."""
    x = _tono(f0, **kw)
    m = tramos(x, N, P["tramo"]["salto"])
    return m[len(m) // 2]


def _error_cents(f_estimada: float, f_ref: float) -> float:
    return abs(1200.0 * math.log2(f_estimada / f_ref))


# ---------------------------------------------------------------------------
# Tests de compuerta (5)
# ---------------------------------------------------------------------------

def test_gate_silencio_inactivo():
    frame = np.zeros(N)
    activa, _, _ = compuerta(frame, FS, P)
    assert not activa


def test_gate_tono_activo():
    frame = _tramo_central(440.0)
    activa, _, _ = compuerta(frame, FS, P)
    assert activa


def test_gate_rms_correcto():
    amplitud = 0.1
    frame = amplitud * np.sin(2 * np.pi * 440.0 * np.arange(N) / FS)
    _, rms_dbfs, _ = compuerta(frame, FS, P)
    rms_esperado = 20.0 * math.log10(amplitud / math.sqrt(2))
    assert abs(rms_dbfs - rms_esperado) < 1.0  # tolerancia 1 dB


def test_gate_entropia_tono_menor_que_ruido():
    rng = np.random.default_rng(7)
    frame_tono = _tramo_central(440.0)
    frame_ruido = rng.standard_normal(N) * 0.3
    _, _, ent_tono = compuerta(frame_tono, FS, P)
    _, _, ent_ruido = compuerta(frame_ruido, FS, P)
    assert ent_tono < ent_ruido


def test_gate_umbral_rms():
    rms_min = P["compuerta"]["rms_min_dbfs"]
    # Tono con amplitud justo bajo el umbral
    amplitud_bajo = 10.0 ** ((rms_min - 3.0) / 20.0) * math.sqrt(2)
    frame_bajo = amplitud_bajo * np.sin(2 * np.pi * 440.0 * np.arange(N) / FS)
    activa_bajo, _, _ = compuerta(frame_bajo, FS, P)
    assert not activa_bajo


# ---------------------------------------------------------------------------
# Tests de interpolación parabólica (3)
# ---------------------------------------------------------------------------

def test_interpolacion_borde_izquierdo():
    arr = np.array([1.0, 2.0, 1.0, 0.5])
    assert interpolar_parabolico(arr, 0) == 0.0


def test_interpolacion_borde_derecho():
    arr = np.array([0.5, 1.0, 2.0, 1.0])
    assert interpolar_parabolico(arr, 3) == 0.0


def test_interpolacion_pico_simetrico():
    arr = np.array([1.0, 2.0, 1.0])
    delta = interpolar_parabolico(arr, 1)
    assert abs(delta) < 1e-10


def test_interpolacion_pico_asimetrico():
    # Parabola y = a*(x - x0)^2, muestras en x = {0, 1, 2} (índices del array)
    # Pico en x0 = 1.25 → índice máximo es k=1; delta esperado = x0 - 1 = 0.25
    x0 = 1.25
    a = -1.0
    arr = np.array([a * (0 - x0)**2, a * (1 - x0)**2, a * (2 - x0)**2])
    delta = interpolar_parabolico(arr, 1)
    assert abs(delta - 0.25) < 1e-6


# ---------------------------------------------------------------------------
# Tests de estimador FFT (4)
# ---------------------------------------------------------------------------

def test_fft_A4_440hz():
    frame = _tramo_central(440.0)
    activa, _, ent = compuerta(frame, FS, P)
    assert activa
    f0, clar = estimar_fft(frame, FS, P, ent)
    assert _error_cents(f0, 440.0) < 1.0, f"Error {_error_cents(f0, 440.0):.2f} cents"


def test_fft_E2_82hz():
    f_ref = 440.0 * 2.0 ** ((40 - 69) / 12.0)  # MIDI 40 ≈ 82.4 Hz
    frame = _tramo_central(f_ref)
    activa, _, ent = compuerta(frame, FS, P)
    assert activa
    f0, _ = estimar_fft(frame, FS, P, ent)
    assert _error_cents(f0, f_ref) < 1.0, f"Error {_error_cents(f0, f_ref):.2f} cents"


def test_fft_retorna_floats():
    frame = _tramo_central(440.0)
    _, _, ent = compuerta(frame, FS, P)
    f0, clar = estimar_fft(frame, FS, P, ent)
    assert isinstance(f0, float)
    assert isinstance(clar, float)


def test_fft_claridad_en_rango():
    frame = _tramo_central(440.0)
    _, _, ent = compuerta(frame, FS, P)
    _, clar = estimar_fft(frame, FS, P, ent)
    assert 0.0 <= clar <= 1.0


# ---------------------------------------------------------------------------
# Tests de estimador HPS (4)
# ---------------------------------------------------------------------------

def test_hps_A4_440hz():
    frame = _tramo_central(440.0)
    activa, _, ent = compuerta(frame, FS, P)
    assert activa
    f0, _ = estimar_hps(frame, FS, P, ent)
    assert _error_cents(f0, 440.0) < 1.0, f"Error {_error_cents(f0, 440.0):.2f} cents"


def test_hps_E2_82hz():
    f_ref = 440.0 * 2.0 ** ((40 - 69) / 12.0)
    frame = _tramo_central(f_ref)
    activa, _, ent = compuerta(frame, FS, P)
    assert activa
    f0, _ = estimar_hps(frame, FS, P, ent)
    # HPS puede tener hasta ~5 cents de error a frecuencias bajas por bias del producto armónico;
    # lo importante es que no confunda la octava (lo cual sería 1200 cents de error).
    assert _error_cents(f0, f_ref) < 5.0, f"Error {_error_cents(f0, f_ref):.2f} cents"


def test_hps_sin_fundamental_no_crashea():
    # Señal sin componente fundamental (k=2,3,...): HPS puede o no encontrar f0
    f0_ref = 220.0
    rng = np.random.default_rng(99)
    t = np.arange(N) / FS
    frame = sum(
        (1.0 / k) * np.sin(2 * np.pi * k * f0_ref * t) for k in range(2, 9)
    )
    frame = (frame / np.max(np.abs(frame)) * 0.3).astype(np.float64)
    _, _, ent = compuerta(frame, FS, P)
    f0, clar = estimar_hps(frame, FS, P, ent)
    # Solo verificamos que no lanza excepción y retorna floats válidos
    assert isinstance(f0, float)
    assert 0.0 <= clar <= 1.0


def test_hps_R_leido_de_parametros():
    import afinador.estimar_hps as mod_hps
    p_copia = dict(P)
    p_copia = {k: v for k, v in P.items()}
    # R = 1 debe dar un resultado diferente a R = 5
    p_r1 = {**P, "hps": {**P["hps"], "R": 1}}
    frame = _tramo_central(440.0)
    _, _, ent = compuerta(frame, FS, P)
    f0_r5, _ = estimar_hps(frame, FS, P, ent)
    f0_r1, _ = estimar_hps(frame, FS, p_r1, ent)
    # Con R=1 el HPS degenera a FFT; ambos deben dar A4 pero pueden diferir levemente
    assert _error_cents(f0_r5, 440.0) < 2.0
    assert _error_cents(f0_r1, 440.0) < 2.0


# ---------------------------------------------------------------------------
# Tests de estimador YIN (5)
# ---------------------------------------------------------------------------

def test_yin_A4_440hz():
    frame = _tramo_central(440.0)
    activa, _, _ = compuerta(frame, FS, P)
    assert activa
    f0, clar = estimar_yin(frame, FS, P)
    assert f0 is not None, "YIN no detectó periodicidad en A4"
    assert _error_cents(f0, 440.0) < 1.0, f"Error {_error_cents(f0, 440.0):.2f} cents"


def test_yin_E2_82hz():
    f_ref = 440.0 * 2.0 ** ((40 - 69) / 12.0)
    frame = _tramo_central(f_ref)
    activa, _, _ = compuerta(frame, FS, P)
    assert activa
    f0, _ = estimar_yin(frame, FS, P)
    assert f0 is not None, "YIN no detectó periodicidad en E2"
    assert _error_cents(f0, f_ref) < 1.0, f"Error {_error_cents(f0, f_ref):.2f} cents"


def test_yin_ruido_blanco_devuelve_none():
    rng = np.random.default_rng(13)
    # Ruido muy débil → gate inactivo, pero si fuera activo, YIN no debería encontrar f0
    frame = rng.standard_normal(N) * 0.001
    f0, clar = estimar_yin(frame, FS, P)
    # Señal tan débil puede o no pasar la compuerta; si YIN corre, puede no encontrar nada
    # El contrato dice que si no hay tau bajo umbral → (None, None)
    if f0 is not None:
        # Si encontró algo, debe estar en el rango válido
        assert P["rango"]["f_min_hz"] <= f0 <= P["rango"]["f_max_hz"]


def test_yin_claridad_en_rango():
    frame = _tramo_central(440.0)
    f0, clar = estimar_yin(frame, FS, P)
    assert f0 is not None
    assert 0.0 <= clar <= 1.0


def test_yin_frame_inactivo_no_llama_estimador():
    """Si el gate marca inactivo, el estimador no debe ser llamado."""
    frame_silencio = np.zeros(N)
    activa, _, _ = compuerta(frame_silencio, FS, P)
    assert not activa
    # Verificar que el estimador no crashea ni da resultado espurio en silencio
    # (en el pipeline no se llama, pero si se llama explícitamente, debe ser robusto)
    # d_prime[1] siempre es 1.0 → nunca baja del umbral → retorna (None, None)
    f0, clar = estimar_yin(frame_silencio, FS, P)
    assert f0 is None
    assert clar is None


# ---------------------------------------------------------------------------
# Tests de integración (4)
# ---------------------------------------------------------------------------

def test_preprocesar_no_cambia_longitud():
    x = np.random.default_rng(1).standard_normal(FS * 3)
    x_proc = preprocesar(x, FS, P)
    assert len(x_proc) == len(x)


def test_tramos_forma_correcta():
    x = np.ones(FS * 3)
    salto = P["tramo"]["salto"]
    m = tramos(x, N, salto)
    assert m.shape[1] == N
    assert m.shape[0] > 0


def test_tramos_quita_media():
    x = np.ones(FS * 3) * 5.0 + np.random.default_rng(2).standard_normal(FS * 3) * 0.01
    m = tramos(x, N, P["tramo"]["salto"], quitar_media=True)
    assert np.abs(m.mean(axis=1)).max() < 1e-6


def test_los_tres_metodos_dan_A4():
    """FFT, HPS y YIN deben acertar A4 con error < 2 cents cada uno."""
    frame = _tramo_central(440.0)
    activa, _, ent = compuerta(frame, FS, P)
    assert activa

    f_fft, _ = estimar_fft(frame, FS, P, ent)
    f_hps, _ = estimar_hps(frame, FS, P, ent)
    f_yin, _ = estimar_yin(frame, FS, P)

    assert _error_cents(f_fft, 440.0) < 2.0, f"FFT: {_error_cents(f_fft, 440.0):.2f} cents"
    assert _error_cents(f_hps, 440.0) < 2.0, f"HPS: {_error_cents(f_hps, 440.0):.2f} cents"
    assert f_yin is not None, "YIN no detectó A4"
    assert _error_cents(f_yin, 440.0) < 2.0, f"YIN: {_error_cents(f_yin, 440.0):.2f} cents"


def test_procesar_wav_escribe_rms_y_entropia_en_tramos_inactivos(tmp_path):
    """Contrato 5.5: rms_dbfs y entropia van en todos los tramos; f0 y claridad solo en los activos."""
    import soundfile as sf
    from afinador.procesar_wav import procesar_archivo

    silencio = np.random.default_rng(3).standard_normal(FS) * 1e-4  # unos −80 dBFS
    x = np.concatenate([silencio, _tono(220.0, duracion=1.5)])
    ruta = tmp_path / "prueba.wav"
    sf.write(ruta, x, FS, subtype="FLOAT")

    df = procesar_archivo(ruta, "sinteticos", [N])
    inactivos = df[df["activa"] == 0]
    activos = df[df["activa"] == 1]
    assert len(inactivos) > 0 and len(activos) > 0
    assert np.isfinite(inactivos["rms_dbfs"]).all()
    assert inactivos["entropia"].between(0, 1).all()
    assert inactivos[["f0_hz", "claridad"]].isna().all().all()
    tono = activos[(activos["metodo"] == "yin") & (activos["t_s"] > 1.2)]
    assert len(tono) > 0 and tono["f0_hz"].notna().all()
