"""Serviço de extração de metadados de áudio via librosa"""
from __future__ import annotations

import logging
from itertools import groupby
from pathlib import Path

import librosa
import numpy as np

logger = logging.getLogger(__name__)

_NOTAS_PT = ["Dó", "Dó#", "Ré", "Ré#", "Mi", "Fá", "Fá#", "Sol", "Sol#", "Lá", "Lá#", "Si"]

# ---------------------------------------------------------------------------
# Templates cromáticos normalizados para os 24 acordes principais
# (12 maiores + 12 menores) — representação binária dos graus do acorde
# ---------------------------------------------------------------------------
def _build_templates() -> dict[str, np.ndarray]:
    """Constrói um dicionário {nome_acorde: vetor_chroma_12} normalizado."""
    # Graus (semitons a partir da fundamental): maior = [0,4,7] | menor = [0,3,7]
    graus_maior = [0, 4, 7]
    graus_menor = [0, 3, 7]

    templates: dict[str, np.ndarray] = {}
    for i, nota in enumerate(_NOTAS_PT):
        # Acorde maior
        vec_maior = np.zeros(12)
        for g in graus_maior:
            vec_maior[(i + g) % 12] = 1.0
        templates[nota] = vec_maior / np.linalg.norm(vec_maior)

        # Acorde menor (sufixo 'm': ex. Lám, Dóm, Rém)
        vec_menor = np.zeros(12)
        for g in graus_menor:
            vec_menor[(i + g) % 12] = 1.0
        templates[f"{nota}m"] = vec_menor / np.linalg.norm(vec_menor)

    return templates


_TEMPLATES = _build_templates()

# Tamanho do hop em amostras — ~0,5 s para sr=22 050
_HOP_LENGTH = 2048


def _detectar_tom(y: np.ndarray, sr: int) -> str:
    """
    Detecta o tom dominante usando o chromagrama CQT.

    Heurística:
    - Nota com maior energia acumulada é a tônica.
    - Compara 3ª maior (4 semitons) vs 3ª menor (3 semitons) para definir modo.

    Retorna a tonalidade com nome em português, ex: 'Lám', 'Dó', 'Sol#m'.
    """
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
    energia = chroma.mean(axis=1)          # (12,) — média por nota
    idx = int(np.argmax(energia))

    terça_maior = energia[(idx + 4) % 12]
    terça_menor = energia[(idx + 3) % 12]
    sufixo = "" if terça_maior >= terça_menor else "m"

    return f"{_NOTAS_PT[idx]}{sufixo}"


# ---------------------------------------------------------------------------
# Reconhecimento de acordes ao longo do tempo (RF09)
# ---------------------------------------------------------------------------
def _detectar_acordes(y: np.ndarray, sr: int) -> list[dict]:
    """
    Detecta acordes ao longo do tempo via template matching sobre chroma CQT.

    Algoritmo:
    1. Extrai chroma CQT a cada _HOP_LENGTH amostras.
    2. Para cada frame, calcula a correlação (produto interno) com os 24
       templates e escolhe o acorde de maior pontuação.
    3. Agrupa frames consecutivos com o mesmo acorde em segmentos contínuos.
    4. Calcula a confiabilidade média do segmento (0.0–1.0).

    Retorna:
        Lista de dicts [{inicio, fim, acorde, confiabilidade}].
    """
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=_HOP_LENGTH)
    n_frames = chroma.shape[1]
    times = librosa.frames_to_time(
        np.arange(n_frames), sr=sr, hop_length=_HOP_LENGTH
    )

    acordes_por_frame: list[tuple[str, float]] = []
    for frame in chroma.T:
        norma = np.linalg.norm(frame)
        if norma < 1e-6:
            # Frame silencioso — sem acorde detectável
            acordes_por_frame.append(("N/A", 0.0))
            continue

        frame_norm = frame / norma
        scores = {nome: float(np.dot(frame_norm, tmpl)) for nome, tmpl in _TEMPLATES.items()}
        melhor = max(scores, key=scores.__getitem__)
        acordes_por_frame.append((melhor, scores[melhor]))

    # Agrupa frames consecutivos do mesmo acorde em segmentos
    segmentos: list[dict] = []
    idx = 0
    for acorde, grupo in groupby(acordes_por_frame, key=lambda x: x[0]):
        frames_grupo = list(grupo)
        fim_idx = idx + len(frames_grupo)

        inicio = float(round(times[idx], 3))
        # Fim = início do próximo frame (ou tempo do último frame + 1 hop)
        ultimo_frame = min(fim_idx, n_frames) - 1
        fim = float(round(times[ultimo_frame] + _HOP_LENGTH / sr, 3))

        confiabilidade = float(round(
            sum(s for _, s in frames_grupo) / len(frames_grupo), 4
        ))

        if acorde != "N/A":
            segmentos.append({
                "inicio": inicio,
                "fim": fim,
                "acorde": acorde,
                "confiabilidade": confiabilidade,
            })

        idx = fim_idx

    return segmentos


# ---------------------------------------------------------------------------
# Função pública
# ---------------------------------------------------------------------------
def analisar_audio(caminho: str | Path) -> dict:
    """
    Extrai metadados completos de um arquivo de áudio (MP3 ou WAV).

    Parâmetros:
        caminho: Caminho absoluto para o arquivo.

    Retorna:
        {
            "tom": "Lám",                           # nome em português (RF09/RF10)
            "bpm": 120.5,
            "duracao_segundos": 183.2,
            "acordes": [                            # RF09
                {"inicio": 0.0, "fim": 2.3, "acorde": "Lám", "confiabilidade": 0.87},
                ...
            ]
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
    acordes = _detectar_acordes(y, sr)

    logger.info(
        "Análise concluída: tom=%s bpm=%.1f dur=%.1fs acordes=%d segmentos",
        tom, bpm, duracao, len(acordes),
    )

    return {
        "tom": tom,
        "bpm": round(bpm, 2),
        "duracao_segundos": round(duracao, 2),
        "acordes": acordes,
    }
