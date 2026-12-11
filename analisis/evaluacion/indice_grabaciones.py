"""Deriva el índice de las grabaciones propias a partir de datos/grabaciones/lecturas.csv.

Escribe datos/indice_grabaciones.csv con una fila por WAV existente y las columnas
que usan procesar_librosa.py (archivo sin extensión) y metricas.py (f_ref_hz),
más las que sirven para agrupar los resultados. La referencia es la nota nominal
de la cuerda (La4 = 440 Hz), como en NSynth: el error en cents mezcla la
afinación real del instrumento con el error del estimador.

Uso:
    python analisis/evaluacion/indice_grabaciones.py
"""

from __future__ import annotations

import pandas as pd

from comun import DATOS, f_de_midi

COLUMNAS = ["archivo", "toma", "instrumento", "cuerda", "nota_esperada", "midi", "f_ref_hz", "repeticion", "dispositivo"]


def construir(lecturas: pd.DataFrame) -> pd.DataFrame:
    carpeta = DATOS / "grabaciones"
    df = lecturas[[(carpeta / a).exists() for a in lecturas["archivo"]]].copy()
    df["archivo"] = df["archivo"].str.removesuffix(".wav")
    df["midi"] = df["midi_esperado"].astype(int)
    df["f_ref_hz"] = df["midi"].map(f_de_midi).round(4)
    return df[COLUMNAS].sort_values("archivo").reset_index(drop=True)


def main() -> None:
    lecturas = pd.read_csv(DATOS / "grabaciones" / "lecturas.csv")
    indice = construir(lecturas)
    faltan = len(lecturas) - len(indice)
    ruta = DATOS / "indice_grabaciones.csv"
    indice.to_csv(ruta, index=False)
    print(f"{len(indice)} archivos -> {ruta}" + (f" ({faltan} filas de lecturas.csv sin WAV)" if faltan else ""))


if __name__ == "__main__":
    main()
