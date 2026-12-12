"""Procesa WAV con los tres estimadores de Frente B y escribe el CSV por tramo.

El CSV sigue docs/contratos.md, sección 5.5, con implementacion = "python".

Uso:
    python analisis/afinador/procesar_wav.py --conjunto sinteticos \\
        --indice datos/sinteticos/indice.csv --audio datos/sinteticos \\
        --N 2048 4096 8192 16384
"""

from __future__ import annotations

import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import soundfile as sf

# Resolver rutas de importación
_ANALISIS = Path(__file__).resolve().parents[1]
_EVALUACION = _ANALISIS / "evaluacion"
for _p in [str(_ANALISIS), str(_EVALUACION)]:
    if _p not in sys.path:
        sys.path.insert(0, _p)

from comun import RESULTADOS, cargar_parametros, f_min_efectiva  # noqa: E402
from afinador.preprocesar import preprocesar, tiempos, tramos  # noqa: E402
from afinador.compuerta import compuerta  # noqa: E402
from afinador.estimar_fft import estimar_fft  # noqa: E402
from afinador.estimar_hps import estimar_hps  # noqa: E402
from afinador.estimar_yin import estimar_yin  # noqa: E402

COLUMNAS = [
    "implementacion", "conjunto", "archivo", "metodo", "N", "tramo",
    "t_s", "activa", "rms_dbfs", "entropia", "f0_hz", "claridad",
]

METODOS = ["fft", "hps", "yin"]


def procesar_archivo(ruta: Path, conjunto: str, Ns: list[int]) -> pd.DataFrame:
    p = cargar_parametros()
    x, fs = sf.read(str(ruta), dtype="float64")
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = preprocesar(x, fs, p)
    salto = p["tramo"]["salto"]
    partes = []

    for N in Ns:
        m = tramos(x, N, salto, p["preprocesado"]["quitar_media"])
        if len(m) == 0:
            continue
        t_s = np.round(tiempos(len(m), N, salto, fs), 6)

        filas: list[dict] = []
        for k, frame in enumerate(m):
            activa, rms_dbfs, entropia = compuerta(frame, fs, p)

            if activa:
                f0_fft, clar_fft = estimar_fft(frame, fs, p, entropia)
                f0_hps, clar_hps = estimar_hps(frame, fs, p, entropia)
                f0_yin, clar_yin = estimar_yin(frame, fs, p)
            else:
                # rms_dbfs y entropia se escriben también en los tramos inactivos
                # (contrato 5.5): hacen falta para calibrar la compuerta.
                f0_fft = clar_fft = np.nan
                f0_hps = clar_hps = np.nan
                f0_yin = clar_yin = np.nan

            # YIN puede retornar None si no detecta periodicidad en trama activa
            if f0_yin is None:
                f0_yin = np.nan
            if clar_yin is None:
                clar_yin = np.nan

            rms_r = round(rms_dbfs, 3) if not np.isnan(rms_dbfs) else np.nan
            ent_r = round(entropia, 5) if not np.isnan(entropia) else np.nan

            for metodo, f0, clar in [("fft", f0_fft, clar_fft), ("hps", f0_hps, clar_hps), ("yin", f0_yin, clar_yin)]:
                filas.append({
                    "implementacion": "python",
                    "conjunto": conjunto,
                    "archivo": ruta.stem,
                    "metodo": metodo,
                    "N": N,
                    "tramo": k,
                    "t_s": t_s[k],
                    "activa": int(activa),
                    "rms_dbfs": rms_r,
                    "entropia": ent_r,
                    "f0_hz": round(f0, 5) if not np.isnan(f0) else np.nan,
                    "claridad": round(clar, 5) if not np.isnan(clar) else np.nan,
                })

        if filas:
            partes.append(pd.DataFrame(filas))

    return pd.concat(partes, ignore_index=True) if partes else pd.DataFrame(columns=COLUMNAS)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--conjunto", required=True, choices=["sinteticos", "nsynth", "grabaciones"])
    ap.add_argument("--indice", type=Path, required=True, help="CSV con columna 'archivo'")
    ap.add_argument("--audio", type=Path, required=True, help="Carpeta con los WAV")
    ap.add_argument("--N", type=int, nargs="+", default=None)
    ap.add_argument("--salida", type=Path, default=None)
    ap.add_argument("--procesos", type=int, default=None)
    args = ap.parse_args()

    Ns = args.N or [cargar_parametros()["tramo"]["N"]]
    salida = args.salida or RESULTADOS / "tramos" / f"python_{args.conjunto}.csv"
    salida.parent.mkdir(parents=True, exist_ok=True)

    indice = pd.read_csv(args.indice)
    # Soportar columna 'archivo' con o sin extensión .wav
    archivos = indice["archivo"].str.replace(r"\.wav$", "", regex=True).tolist()
    rutas = [args.audio / f"{a}.wav" for a in archivos]
    rutas_existentes = [r for r in rutas if r.exists()]

    if len(rutas_existentes) < len(rutas):
        faltantes = len(rutas) - len(rutas_existentes)
        print(f"Advertencia: {faltantes} archivos WAV no encontrados, se omiten.", file=sys.stderr)

    with ProcessPoolExecutor(max_workers=args.procesos) as ex:
        partes = list(ex.map(
            procesar_archivo,
            rutas_existentes,
            [args.conjunto] * len(rutas_existentes),
            [Ns] * len(rutas_existentes),
            chunksize=4,
        ))

    df = pd.concat(partes, ignore_index=True)[COLUMNAS]
    df.to_csv(salida, index=False)
    print(f"{len(rutas_existentes)} archivos, {len(df)} filas -> {salida}")


if __name__ == "__main__":
    main()
