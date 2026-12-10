"""Arma una pista para leer los afinadores del celular reproduciendo las tomas ya cortadas.

Concatena las tomas de un instrumento grabadas con una cadena (por defecto la de
referencia: `condensador` para instrumentos acústicos, `di` para el bajo), en el
orden de la planilla, con silencio entre ellas para anotar. Escribe en
datos/grabaciones/reproduccion/ (no se versiona):

  - <instrumento>_<dispositivo>.wav, la pista para reproducir;
  - <instrumento>_<dispositivo>.md, la hoja con el minuto de cada toma y las
    columnas de lectura vacías.

Las lecturas se pasan después a lecturas.csv, una por toma, y en `observaciones`
se anota que son sobre reproducción (README, protocolo de grabación).

Uso:
    python analisis/evaluacion/lista_reproduccion.py --instrumento guitarra --dispositivo condensador
"""

from __future__ import annotations

import argparse

import numpy as np
import pandas as pd
import soundfile as sf

from comun import DATOS

ENTRADA_S = 2.0
SILENCIO_S = 4.0


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--instrumento", required=True)
    ap.add_argument("--dispositivo", required=True)
    ap.add_argument("--silencio", type=float, default=SILENCIO_S, help="segundos de silencio entre tomas")
    args = ap.parse_args()

    carpeta = DATOS / "grabaciones"
    lect = pd.read_csv(carpeta / "lecturas.csv", dtype=str, keep_default_na=False)
    filas = lect[(lect["instrumento"] == args.instrumento) & (lect["dispositivo"] == args.dispositivo)]
    filas = filas[[(carpeta / a).exists() for a in filas["archivo"]]]
    # Orden de la planilla: de la cuerda más grave a la más aguda, luego por repetición.
    filas = filas.assign(_c=filas["cuerda"].astype(int), _m=filas["midi_esperado"].astype(int),
                         _r=filas["repeticion"].astype(int)).sort_values(["_m", "_c", "_r"])
    if filas.empty:
        raise SystemExit(f"No hay archivos de {args.instrumento} con {args.dispositivo} en {carpeta}.")

    partes, hoja, fs, t = [], [], None, ENTRADA_S
    for _, f in filas.iterrows():
        x, fs_i = sf.read(carpeta / f["archivo"])
        if fs is None:
            fs = fs_i
            partes.append(np.zeros(int(ENTRADA_S * fs)))
        partes += [x, np.zeros(int(args.silencio * fs))]
        hoja.append(f"| {int(t // 60)}:{t % 60:04.1f} | `{f['toma']}` | {f['nota_esperada']} |  |  |  |  |  |")
        t += len(x) / fs + args.silencio

    destino = carpeta / "reproduccion"
    destino.mkdir(exist_ok=True)
    nombre = f"{args.instrumento}_{args.dispositivo}"
    sf.write(destino / f"{nombre}.wav", np.concatenate(partes), fs, subtype="PCM_16")
    (destino / f"{nombre}.md").write_text(
        f"# Lecturas sobre reproducción: {args.instrumento}, cadena `{args.dispositivo}`\n\n"
        "Afinadores en modo cromático, celular a unos 30 cm del monitor, volumen fijo durante toda la pista.\n"
        "Leer cuando el valor se estabilice, cerca de 1 s después del ataque. Si un solo celular no corre las\n"
        "dos apps a la vez, reproducir la pista una vez por app.\n\n"
        "| Minuto | Toma | Nota | GuitarTuna nota | GuitarTuna cents | DaTuner nota | DaTuner cents | DaTuner Hz |\n"
        "|---|---|---|---|---|---|---|---|\n" + "\n".join(hoja) + "\n",
        encoding="utf-8")
    print(f"{len(filas)} tomas, {t / 60:.1f} min -> {destino / nombre}.wav y .md")


if __name__ == "__main__":
    main()
