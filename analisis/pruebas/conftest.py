import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "analisis" / "evaluacion"))  # comun.py
sys.path.insert(0, str(RAIZ / "analisis"))                 # para import afinador.*
