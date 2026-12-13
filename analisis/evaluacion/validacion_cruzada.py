"""Validación cruzada TypeScript ↔ Python (docs/contratos.md, sección 6).

Compara, tramo a tramo, los CSV por tramo de `ts` (app/scripts/procesar_wav.ts) y de
`python` (analisis/afinador/procesar_wav.py) para el mismo archivo, método, N y tramo:

- `activa` debe coincidir en al menos el 99 % de los tramos;
- donde las dos tienen f0, la diferencia debe ser menor que 0,1 cents.

Además separa las discrepancias de `fft` en las que la estimación de TS cae exactamente en el
primer o el último bin del rango de búsqueda: el contrato pide δ = 0 en esos bordes.

Uso, desde la raíz del repositorio:
    analisis/.venv/bin/python analisis/evaluacion/validacion_cruzada.py sinteticos grabaciones nsynth

Termina con código 1 si algún conjunto no cumple.
"""

from __future__ import annotations

import argparse
import sys

import numpy as np
import pandas as pd

from comun import RESULTADOS, cargar_parametros

CLAVES = ["archivo", "metodo", "N", "tramo"]
UMBRAL_CENTS = 0.1
UMBRAL_ACTIVA_PCT = 99.0


def unir(python: pd.DataFrame, ts: pd.DataFrame) -> pd.DataFrame:
    """Une los dos CSV por tramo; falla si no tienen exactamente los mismos tramos."""
    m = python.merge(ts, on=CLAVES, how="outer", suffixes=("_py", "_ts"), indicator=True, validate="one_to_one")
    faltan = m[m["_merge"] != "both"]
    if len(faltan):
        raise ValueError(f"{len(faltan)} tramos están en un solo CSV; por ejemplo:\n{faltan[CLAVES].head()}")
    return m.drop(columns="_merge")


def en_borde_fft(m: pd.DataFrame, fs: float, p: dict) -> pd.Series:
    """True si la f0 de TS del método fft cae justo en el primer o el último bin del rango."""
    n_fft = p["fft"]["factor_zero_padding"] * m["N"]
    k_min = np.ceil(np.maximum(p["rango"]["f_min_hz"], 2.0 * fs / m["N"]) * n_fft / fs)
    k_max = np.minimum(np.floor(p["rango"]["f_max_hz"] * n_fft / fs), n_fft // 2)
    k = m["f0_hz_ts"] * n_fft / fs
    return (m["metodo"] == "fft") & (np.isclose(k, k_min) | np.isclose(k, k_max))


def comparar(m: pd.DataFrame, fs: float, p: dict) -> pd.DataFrame:
    """Una fila por método con las cifras del contrato 6."""
    with np.errstate(invalid="ignore", divide="ignore"):
        dif = (1200 * np.log2(m["f0_hz_ts"] / m["f0_hz_py"])).abs()
    ambas = m["f0_hz_py"].notna() & m["f0_hz_ts"].notna()
    # Una f0 no positiva de un lado cuenta como discrepancia, no como NaN.
    dif = dif.where(~ambas | ((m["f0_hz_py"] > 0) & (m["f0_hz_ts"] > 0)), np.inf)
    fuera = ambas & (dif >= UMBRAL_CENTS)
    borde = fuera & en_borde_fft(m, fs, p)
    d = m.assign(dif=dif, ambas=ambas, fuera=fuera, borde=borde)
    return d.groupby("metodo").apply(
        lambda g: pd.Series({
            "tramos": len(g),
            "activa_coincide_pct": 100 * (g["activa_py"] == g["activa_ts"]).mean(),
            "con_f0_ambas": int(g["ambas"].sum()),
            "f0_solo_python": int((g["f0_hz_py"].notna() & g["f0_hz_ts"].isna()).sum()),
            "f0_solo_ts": int((g["f0_hz_ts"].notna() & g["f0_hz_py"].isna()).sum()),
            "dif_max_cents": g.loc[g["ambas"], "dif"].max(),
            "dif_p999_cents": g.loc[g["ambas"], "dif"].quantile(0.999),
            "sobre_umbral": int(g["fuera"].sum()),
            "sobre_umbral_en_borde_fft": int(g["borde"].sum()),
        }),
        include_groups=False,
    ).astype({c: int for c in ["tramos", "con_f0_ambas", "f0_solo_python", "f0_solo_ts", "sobre_umbral",
                               "sobre_umbral_en_borde_fft"]})


def cumple(t: pd.DataFrame) -> bool:
    return bool(
        (t["activa_coincide_pct"] >= UMBRAL_ACTIVA_PCT).all()
        and (t["sobre_umbral"] == 0).all()
        and (t["f0_solo_python"] == 0).all()
        and (t["f0_solo_ts"] == 0).all()
    )


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("conjuntos", nargs="+", choices=["sinteticos", "nsynth", "grabaciones"])
    ap.add_argument("--fs", type=float, default=48000.0, help="Frecuencia de muestreo de los WAV")
    args = ap.parse_args()
    p = cargar_parametros()

    todo_bien = True
    for c in args.conjuntos:
        py = pd.read_csv(RESULTADOS / "tramos" / f"python_{c}.csv")
        ts = pd.read_csv(RESULTADOS / "tramos" / f"ts_{c}.csv")
        t = comparar(unir(py, ts), args.fs, p)
        ok = cumple(t)
        todo_bien &= ok
        print(f"\n== {c}: {'cumple' if ok else 'NO cumple'} el contrato 6 ==")
        with pd.option_context("display.width", 200, "display.float_format", "{:.4g}".format):
            print(t.to_string())
    sys.exit(0 if todo_bien else 1)


if __name__ == "__main__":
    main()
