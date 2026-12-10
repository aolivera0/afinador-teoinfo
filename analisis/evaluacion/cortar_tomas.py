"""Corta una grabación de corrido en una toma por archivo, con los nombres del contrato.

Recibe los archivos de un mismo bloque de grabación, uno por cadena de captura,
exportados del mismo proyecto (misma duración y misma frecuencia de muestreo,
alineados entre sí). Para cada bloque:

1. Detecta los ataques en el archivo de la cadena de referencia (por defecto el
   primero): subidas de más de `--subida-db` dB respecto al mínimo de los 300 ms
   anteriores, por encima del piso de ruido más `--sobre-piso-db` dB.
2. Estima la f0 de cada ataque en todas las cadenas (librosa.yin, mediana entre
   0,2 y 2,2 s, como en la evaluación) y la asigna a la cuerda al aire o nota
   pisada más cercana del preset, a menos de 50 cents. Cada cadena vota; gana la
   nota con más votos y, en empate, la de la referencia. Los ataques que no
   coinciden con ninguna nota (aplausos, golpes) se descartan.
3. Numera las repeticiones en orden de aparición y escribe cada toma en todas las
   cadenas con el mismo corte: desde 50 ms antes del ataque hasta 100 ms antes
   del siguiente ataque, con un máximo de `--duracion-max` s.

Además completa datos/grabaciones/lecturas.csv (agrega las filas que falten y la
fecha) y deja la traza de los cortes en datos/grabaciones/cortes.csv.

Uso:
    python analisis/evaluacion/cortar_tomas.py --instrumento guitarra \\
        --archivo datos/grabaciones/crudas/guitarra-003.wav:di \\
        --archivo datos/grabaciones/crudas/guitarra-002.wav:condensador \\
        --archivo datos/grabaciones/crudas/guitarra-001.wav:portatil
"""

from __future__ import annotations

import argparse
import datetime as dt
import warnings
from collections import Counter
from pathlib import Path

import librosa
import numpy as np
import pandas as pd
import soundfile as sf

from comun import DATOS, cargar_afinaciones, cents, f_de_midi
from generar_planilla import COLUMNAS, PISADAS, SESION

warnings.filterwarnings("ignore", message="With fmin=.*less than two periods", category=UserWarning)

SALTO_ENVOLVENTE_S = 0.005
PROMEDIO_ENVOLVENTE_S = 0.05
VENTANA_MINIMO_S = 0.3
SEPARACION_MIN_S = 2.0
ANTES_S = 0.05
MARGEN_FIN_S = 0.1
TOLERANCIA_CENTS = 50


def candidatas(instrumento: str, afinacion: str | None = None) -> list[dict]:
    """Cuerdas al aire del preset más las notas pisadas previstas para el instrumento."""
    if afinacion is None:
        afinacion = next(a for i, a, _ in SESION if i == instrumento)
    inst = next(i for i in cargar_afinaciones()["instrumentos"] if i["id"] == instrumento)
    afin = next(a for a in inst["afinaciones"] if a["id"] == afinacion)
    notas = [{"cuerda": c["cuerda"], "nota": c["nota"], "midi": c["midi"]} for c in afin["cuerdas"]]
    notas += [{"cuerda": c, "nota": n, "midi": m} for i, c, n, m, _ in PISADAS if i == instrumento]
    return notas


def envolvente_db(x: np.ndarray, fs: int) -> tuple[np.ndarray, int]:
    h = int(round(SALTO_ENVOLVENTE_S * fs))
    n = len(x) // h
    potencia = (x[: n * h].reshape(n, h) ** 2).mean(axis=1)
    # Promedio causal de 50 ms: abarca más de un periodo de la nota más grave (E1, 24 ms),
    # para que la envolvente no oscile con la forma de onda.
    m = int(round(PROMEDIO_ENVOLVENTE_S / SALTO_ENVOLVENTE_S))
    acumulada = np.concatenate([np.zeros(m), np.cumsum(potencia)])
    potencia = (acumulada[m:] - acumulada[:-m]) / m
    return 10 * np.log10(np.maximum(potencia, 0) + 1e-18), h


def detectar_ataques(x: np.ndarray, fs: int, subida_db: float = 15.0, sobre_piso_db: float = 15.0) -> list[int]:
    """Muestras donde empieza cada ataque."""
    e, h = envolvente_db(x, fs)
    piso = np.percentile(e, 10)
    w = int(VENTANA_MINIMO_S / SALTO_ENVOLVENTE_S)
    sep = int(SEPARACION_MIN_S / SALTO_ENVOLVENTE_S)
    ataques: list[int] = []
    for k in range(w, len(e)):
        if e[k] > piso + sobre_piso_db and e[k] - e[k - w:k].min() > subida_db:
            if not ataques or k - ataques[-1] > sep:
                ataques.append(k)
    return [k * h for k in ataques]


def f0_mediana(x: np.ndarray, fs: int, inicio: int, fin: int, f_min: float, f_max: float) -> float:
    seg = x[inicio + int(0.2 * fs): min(fin, inicio + int(2.2 * fs))]
    if len(seg) < 4096 + 512:
        return float("nan")
    f0 = librosa.yin(seg, fmin=f_min, fmax=f_max, sr=fs, frame_length=4096, hop_length=512, center=False)
    return float(np.median(f0))


def asignar(f0: float, notas: list[dict]) -> dict | None:
    if not np.isfinite(f0):
        return None
    mejor = min(notas, key=lambda n: abs(cents(f0, f_de_midi(n["midi"]))))
    return mejor if abs(cents(f0, f_de_midi(mejor["midi"]))) <= TOLERANCIA_CENTS else None


def cortar(senales: dict[str, np.ndarray], fs: int, instrumento: str, referencia: str,
           afinacion: str | None = None, duracion_max: float = 6.0,
           subida_db: float = 15.0, sobre_piso_db: float = 15.0) -> list[dict]:
    """Devuelve una entrada por toma reconocida, con el corte y la f0 de cada cadena."""
    notas = candidatas(instrumento, afinacion)
    f_min = f_de_midi(min(n["midi"] for n in notas)) / 1.25
    f_max = f_de_midi(max(n["midi"] for n in notas)) * 1.5
    ataques = detectar_ataques(senales[referencia], fs, subida_db, sobre_piso_db)
    n_muestras = len(senales[referencia])
    reps: Counter = Counter()
    tomas = []
    for j, a in enumerate(ataques):
        inicio = max(0, a - int(ANTES_S * fs))
        siguiente = ataques[j + 1] if j + 1 < len(ataques) else n_muestras
        fin = min(siguiente - int(MARGEN_FIN_S * fs), a + int(duracion_max * fs), n_muestras)
        f0s = {d: f0_mediana(x, fs, a, fin, f_min, f_max) for d, x in senales.items()}
        votos = {d: asignar(f, notas) for d, f in f0s.items()}
        conteo = Counter((v["cuerda"], v["nota"]) for v in votos.values() if v is not None)
        entrada = {"t_ataque_s": a / fs, "inicio": inicio, "fin": fin, "f0": f0s, "votos": votos}
        if not conteo:
            entrada["nota"] = None
            tomas.append(entrada)
            continue
        maximo = max(conteo.values())
        empatadas = [k for k, c in conteo.items() if c == maximo]
        ref = votos[referencia]
        clave = (ref["cuerda"], ref["nota"]) if ref and (ref["cuerda"], ref["nota"]) in empatadas else empatadas[0]
        nota = next(n for n in notas if (n["cuerda"], n["nota"]) == clave)
        reps[clave] += 1
        entrada.update(nota=nota, repeticion=reps[clave],
                       toma=f"{instrumento}_{nota['nota']}_c{nota['cuerda']}_r{reps[clave]}")
        tomas.append(entrada)
    return tomas


def actualizar_lecturas(ruta_csv: Path, instrumento: str, escritos: list[tuple[dict, str]], fecha: str) -> int:
    lect = pd.read_csv(ruta_csv, dtype=str, keep_default_na=False) if ruta_csv.exists() \
        else pd.DataFrame(columns=COLUMNAS)
    nuevas = []
    for t, disp in escritos:
        archivo = f"{t['toma']}_{disp}.wav"
        fila = lect["archivo"] == archivo
        if fila.any():
            lect.loc[fila & (lect["fecha"] == ""), "fecha"] = fecha
            continue
        nuevas.append({c: "" for c in COLUMNAS} | {
            "archivo": archivo, "toma": t["toma"], "instrumento": instrumento, "cuerda": str(t["nota"]["cuerda"]),
            "nota_esperada": t["nota"]["nota"], "midi_esperado": str(t["nota"]["midi"]),
            "repeticion": str(t["repeticion"]), "dispositivo": disp, "fecha": fecha})
    if nuevas:
        lect = pd.concat([lect, pd.DataFrame(nuevas, columns=COLUMNAS)], ignore_index=True)
    lect = lect.sort_values(["instrumento", "toma", "dispositivo"], kind="stable") if nuevas else lect
    lect.to_csv(ruta_csv, index=False)
    return len(nuevas)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--instrumento", required=True)
    ap.add_argument("--afinacion", help="id de la afinación; por defecto la de la sesión")
    ap.add_argument("--archivo", action="append", required=True, metavar="RUTA:DISPOSITIVO",
                    help="archivo de corrido y su código de dispositivo; el primero es la referencia")
    ap.add_argument("--referencia", help="código de la cadena donde se detectan los ataques")
    ap.add_argument("--destino", type=Path, default=DATOS / "grabaciones")
    ap.add_argument("--duracion-max", type=float, default=6.0)
    ap.add_argument("--subida-db", type=float, default=15.0)
    ap.add_argument("--sobre-piso-db", type=float, default=15.0)
    ap.add_argument("--fecha", default=dt.date.today().isoformat())
    ap.add_argument("--simular", action="store_true", help="solo muestra los cortes, sin escribir")
    ap.add_argument("--forzar", action="store_true", help="sobrescribe tomas que ya existan")
    args = ap.parse_args()

    senales, subtipos, fs = {}, {}, None
    for a in args.archivo:
        ruta, disp = a.rsplit(":", 1)
        info = sf.info(ruta)
        if fs is not None and info.samplerate != fs:
            raise SystemExit(f"{ruta}: {info.samplerate} Hz, distinto de los demás ({fs} Hz)")
        fs = info.samplerate
        x, _ = sf.read(ruta, always_2d=True)
        if x.shape[1] > 1:
            raise SystemExit(f"{ruta}: tiene {x.shape[1]} canales; el contrato pide mono")
        senales[disp], subtipos[disp] = x[:, 0], info.subtype
    largos = {d: len(x) for d, x in senales.items()}
    if len(set(largos.values())) > 1:
        print(f"Aviso: duraciones distintas {largos}; se recorta al más corto. Revisa que estén alineados.")
        n = min(largos.values())
        senales = {d: x[:n] for d, x in senales.items()}
    referencia = args.referencia or next(iter(senales))

    tomas = cortar(senales, fs, args.instrumento, referencia, args.afinacion, args.duracion_max,
                   args.subida_db, args.sobre_piso_db)

    dispositivos = list(senales)
    print(f"{'t (s)':>8}  {'toma':<22}" + "".join(f"{d:>22}" for d in dispositivos))
    for t in tomas:
        celdas = []
        for d in dispositivos:
            f, v = t["f0"][d], t["votos"][d]
            ok = "" if t["nota"] is None or (v is not None and v["nota"] == t["nota"]["nota"]) else " ≠"
            c = cents(f, f_de_midi(t["nota"]["midi"])) if t["nota"] is not None and np.isfinite(f) else np.nan
            celdas.append(f"{f:8.2f} Hz {c:+6.1f} c{ok:>2}")
        print(f"{t['t_ataque_s']:8.2f}  {t.get('toma') or '(descartado)':<22}" + "".join(f"{c:>22}" for c in celdas))

    reconocidas = [t for t in tomas if t["nota"] is not None]
    por_nota = Counter(t["toma"].rsplit("_r", 1)[0] for t in reconocidas)
    print(f"\n{len(reconocidas)} tomas reconocidas, {len(tomas) - len(reconocidas)} ataques descartados.")
    for nota in candidatas(args.instrumento, args.afinacion):
        clave = f"{args.instrumento}_{nota['nota']}_c{nota['cuerda']}"
        if por_nota[clave] == 0:
            print(f"Aviso: no hay tomas de {clave}.")
        elif por_nota[clave] != 3:
            print(f"Aviso: {clave} tiene {por_nota[clave]} repeticiones.")
    if args.simular:
        return

    args.destino.mkdir(parents=True, exist_ok=True)
    existentes = [f"{t['toma']}_{d}.wav" for t in reconocidas for d in dispositivos
                  if (args.destino / f"{t['toma']}_{d}.wav").exists()]
    if existentes and not args.forzar:
        raise SystemExit(f"Ya existen {len(existentes)} archivos (p. ej. {existentes[0]}); usa --forzar.")

    escritos, traza = [], []
    for t in reconocidas:
        for d in dispositivos:
            seg = senales[d][t["inicio"]:t["fin"]]
            sf.write(args.destino / f"{t['toma']}_{d}.wav", seg, fs, subtype=subtipos[d])
            escritos.append((t, d))
            traza.append({"archivo": f"{t['toma']}_{d}.wav",
                          "origen": Path(next(a for a in args.archivo if a.endswith(f":{d}")).rsplit(":", 1)[0]).name,
                          "inicio_s": round(t["inicio"] / fs, 4), "fin_s": round(t["fin"] / fs, 4),
                          "f0_estimada_hz": round(t["f0"][d], 3), "saturadas": int((np.abs(seg) >= 0.999).sum())})
    ruta_traza = args.destino / "cortes.csv"
    traza = pd.DataFrame(traza)
    if ruta_traza.exists():
        previa = pd.read_csv(ruta_traza)
        traza = pd.concat([previa[~previa["archivo"].isin(traza["archivo"])], traza], ignore_index=True)
    traza.sort_values("archivo").to_csv(ruta_traza, index=False)
    agregadas = actualizar_lecturas(args.destino / "lecturas.csv", args.instrumento, escritos, args.fecha)
    print(f"{len(escritos)} archivos escritos en {args.destino}; {agregadas} filas nuevas en lecturas.csv.")


if __name__ == "__main__":
    main()
