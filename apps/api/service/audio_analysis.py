"""Serviço de extração de metadados de áudio via librosa (RF10)."""
from __future__ import annotations

import logging
from pathlib import Path

import librosa
import numpy as np

logger = logging.getLogger(__name__)

# Índice cromático → nota musical em português
_NOTAS = ["Dó", "Dó#", "Ré", "Ré#", "Mi", "Fá", "Fá#", "Sol", "Sol#", "Lá", "Lá#", "Si"]


def _detectar_tom(y: np.ndarray, sr: int) -> str:
    """
    Detecta o tom dominante usando o chromagrama CQT.

    Heurística simples:
    - A nota com maior energia acumulada é a tônica.
    - Compara a 3ª maior (4 semitons) vs 3ª menor (3 semitons) para definir modo.
    """
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
    energia = chroma.mean(axis=1)          # (12,) — média por nota
    idx = int(np.argmax(energia))
    nota = _NOTAS[idx]

    terça_maior = energia[(idx + 4) % 12]
    terça_menor = energia[(idx + 3) % 12]
    modo = "Maior" if terça_maior >= terça_menor else "Menor"

    return f"{nota} {modo}"


def analisar_audio(caminho: str | Path) -> dict:
    """
    Extrai metadados de um arquivo de áudio (MP3 ou WAV).

    Parâmetros:
        caminho: Caminho absoluto para o arquivo.

    Retorna:
        {
            "tom": "A minor",
            "bpm": 120.5,
            "duracao_segundos": 183.2,
            "acordes": None   # reservado para a etapa de transcrição (music21)
        }

    Lança:
        FileNotFoundError: Se o arquivo não existir no caminho informado.
        RuntimeError: Se o librosa não conseguir decodificar o áudio.
    """
    caminho = Path(caminho)
    if not caminho.exists():
        raise FileNotFoundError(f"Arquivo não encontrado: {caminho}")

    try:
        # sr=None preserva o sample rate original do arquivo
        y, sr = librosa.load(str(caminho), sr=None, mono=True)
    except Exception as exc:
        raise RuntimeError(f"Erro ao decodificar '{caminho.name}': {exc}") from exc

    duracao = float(librosa.get_duration(y=y, sr=sr))

    # beat_track retorna (tempo_escalar_ou_array, beats)
    tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
    bpm = float(np.atleast_1d(tempo)[0])

    tom = _detectar_tom(y, sr)

    return {
        "tom": tom,
        "bpm": round(bpm, 2),
        "duracao_segundos": round(duracao, 2),
        "acordes": None,
    }
