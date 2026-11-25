"""Compara a detecção de tom do Chords: votação dos acordes (antiga), só KK, só Temperley e media
(média das correlações KK e Temperley em cada um dos 24 tons, o padrão). Usa o mesmo pipeline de
analisar_audio (tuning + HPSS + chroma CQT da faixa inteira).

Uso (dentro de apps/api/):
    python scripts/benchmark_tom.py ~/Músicas/musicas_teste/benchmark_tom.csv

Cabeçalho do CSV: audio,tonica,modo (caminho relativo à pasta do CSV; tônica com # ou b;
modo maior ou menor). O CSV e os áudios ficam fora do repositório (direitos autorais).

Cada resultado vira certo, quinta (tônica a uma quinta acima ou abaixo), relativo, paralelo
(mesma tônica, modo trocado) ou grosseiro. O resumo mostra a confiança por categoria e, para
limiares candidatos, quantas armaduras certas (certo ou relativo) e erradas ficariam como estimativa.
"""
import csv
import sys
from collections import Counter
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

import librosa
import numpy as np

from service.audio_analysis import (
    _NOTAS_PT,
    LIMIAR_CONFIANCA_TOM,
    _detectar_acordes,
    _tom_por_votacao,
    detectar_tom,
    relativo,
)

CATEGORIAS = ["certo", "relativo", "quinta", "paralelo", "grosseiro"]
LIMIARES = [0.0, 0.01, 0.02, 0.03, 0.05, 0.08, 0.1, 0.15]
METODOS = ["votacao", "kk", "temperley", "media"]


def _classe(tonica: str) -> int:
    return librosa.note_to_midi(tonica.strip() + "0") % 12


def _separar(tom: str) -> tuple[int, str]:
    """'Dó#m' -> (1, 'menor')"""
    menor = tom.endswith("m")
    return _NOTAS_PT.index(tom[:-1] if menor else tom), "menor" if menor else "maior"


def _categoria(ref: int, modo_ref: str, tonica: int, modo: str) -> str:
    if tonica == ref:
        return "certo" if modo == modo_ref else "paralelo"
    if (tonica, modo) == relativo(ref, modo_ref):
        return "relativo"
    if (tonica - ref) % 12 in (5, 7):
        return "quinta"
    return "grosseiro"


def _resumo_confianca(valores: list[float]) -> str:
    if not valores:
        return "-"
    q = np.percentile(valores, [0, 25, 50, 75, 100])
    return "min {:.3f}  p25 {:.3f}  med {:.3f}  p75 {:.3f}  max {:.3f}".format(*q)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    caminho_csv = Path(sys.argv[1]).expanduser()
    with caminho_csv.open(encoding="utf-8") as f:
        linhas = list(csv.DictReader(f))

    resultados = {m: [] for m in METODOS}  # (categoria, confiança)
    print(f"{'música':30} {'ref':7} " + " ".join(f"{m:22}" for m in METODOS))
    for linha in linhas:
        audio = caminho_csv.parent / Path(linha["audio"].strip()).expanduser()
        ref, modo_ref = _classe(linha["tonica"]), linha["modo"].strip().lower()
        y, sr = librosa.load(str(audio), sr=22050, mono=True)  # igual a analisar_audio
        tuning = float(librosa.estimate_tuning(y=y, sr=sr))
        y_harm, _ = librosa.effects.hpss(y)
        chroma = librosa.feature.chroma_cqt(y=y_harm, sr=sr, tuning=tuning)

        celulas = []
        for metodo in METODOS:
            if metodo == "votacao":
                tom, confianca = _tom_por_votacao(_detectar_acordes(y_harm, sr, tuning)), None
                tonica, modo = _separar(tom)
            else:
                nome, modo, confianca = detectar_tom(chroma, metodo)
                tonica = _NOTAS_PT.index(nome)
                tom = nome + ("m" if modo == "menor" else "")
            cat = _categoria(ref, modo_ref, tonica, modo)
            resultados[metodo].append((cat, confianca))
            conf = "-" if confianca is None else f"{confianca:5.3f}"
            celulas.append(f"{tom:6} {conf:5}  {cat:9}")
        print(f"{audio.stem[:30]:30} {_NOTAS_PT[ref] + ('m' if modo_ref == 'menor' else ''):7} " + " ".join(celulas))

    total = len(linhas)
    print(f"\nResumo ({total} músicas)")
    for m in METODOS:
        contagem = Counter(c for c, _ in resultados[m])
        print(f"  {m:10} " + "  ".join(f"{c} {contagem[c]}/{total}" for c in CATEGORIAS))

    for metodo in METODOS[1:]:
        print(f"\nConfiança ({metodo})")
        for c in CATEGORIAS:
            valores = [conf for cat, conf in resultados[metodo] if cat == c]
            print(f"  {c:10} n={len(valores):<4} {_resumo_confianca(valores)}")
        print(f"  estimativa por limiar (atual {LIMIAR_CONFIANCA_TOM}):")
        certas = [conf for cat, conf in resultados[metodo] if cat in ("certo", "relativo")]
        erradas = [conf for cat, conf in resultados[metodo] if cat not in ("certo", "relativo")]
        for limiar in LIMIARES:
            print(f"    {limiar:5.2f}  certas marcadas {sum(c < limiar for c in certas)}/{len(certas)}"
                  f"  erradas marcadas {sum(c < limiar for c in erradas)}/{len(erradas)}")


if __name__ == "__main__":
    main()
