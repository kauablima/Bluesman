"""Serviço de extração de metadados de áudio via librosa"""
from __future__ import annotations

import logging
from itertools import groupby
from pathlib import Path

import librosa
import numpy as np
import scipy.ndimage

logger = logging.getLogger(__name__)

_NOTAS_PT = ["Dó", "Dó#", "Ré", "Ré#", "Mi", "Fá", "Fá#", "Sol", "Sol#", "Lá", "Lá#", "Si"]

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

# Tamanho do hop em amostras (~93 ms para sr=22 050)
_HOP_LENGTH = 2048

# Limiar de duração mínima para um acorde estável (~0,5 s)
_DURACAO_MINIMA_ACORDE_S = 0.5


# Perfis Krumhansl-Kessler (weights empíricos para cada grau da escala)
_KK_MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
_KK_MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])

def _kk_score(y: np.ndarray, sr: int, tuning: float = 0.0) -> tuple[str, float]:
    """Computa (tom, score) pela correlação Krumhansl-Kessler. Uso interno."""
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr, tuning=tuning)
    energia = chroma.mean(axis=1)
    melhor_tom = ""
    melhor_score = -1.0
    for shift in range(12):
        perfil_rotado = np.roll(energia, -shift)

        corr_major = float(np.corrcoef(perfil_rotado, _KK_MAJOR)[0, 1])
        if np.isfinite(corr_major) and corr_major > melhor_score:
            melhor_score = corr_major
            melhor_tom = _NOTAS_PT[shift]

        corr_minor = float(np.corrcoef(perfil_rotado, _KK_MINOR)[0, 1])
        if np.isfinite(corr_minor) and corr_minor > melhor_score:
            melhor_score = corr_minor
            melhor_tom = f"{_NOTAS_PT[shift]}m"

    return melhor_tom, melhor_score


def _detectar_tom(y: np.ndarray, sr: int, tuning: float = 0.0) -> str:
    """
    Detecta o tom usando chroma CQT + perfis Krumhansl-Kessler.

    Parâmetros:
        y: sinal harmônico (após HPSS) — sem percussão.
        tuning: desvio de afinação em semitons (de estimate_tuning).
    """
    tom, _ = _kk_score(y, sr, tuning)
    return tom


def _tom_por_votacao(acordes: list[dict]) -> str | None:
    """
    Deriva a tonalidade a partir dos acordes detectados frame a frame.

    Lógica:
    1. Agrupa ocorrências por acorde.
    2. Identifica as raízes mais frequentes.
    3. Para cada raiz candidata, avalia a coerência harmônica diatônica:
       - Escala Maior (I, ii, iii, IV, V, vi)
       - Escala Menor (i, III, iv, v, V_harm, VI, VII)
       O modo com maior suporte harmônico global vence.
    """
    from collections import defaultdict

    if not acordes: 
        return None

    # Pondera o suporte harmônico pela duração efetiva de cada segmento
    contagem: dict[str, float] = defaultdict(float)
    for seg in acordes:
        dur = max(seg["fim"] - seg["inicio"], 0.05)
        contagem[seg["acorde"]] += dur

    por_raiz: dict[str, float] = defaultdict(float)
    for acorde, peso in contagem.items():
        raiz = acorde.rstrip("m")
        if raiz in _NOTAS_PT:
            por_raiz[raiz] += peso

    if not por_raiz:
        return None

    raizes_ordenadas = sorted(por_raiz, key=por_raiz.__getitem__, reverse=True)

    melhor_tom = None
    melhor_score = -1

    for raiz in raizes_ordenadas[:3]:
        idx = _NOTAS_PT.index(raiz)

        # Diatônicos de Maior:
        # I (raiz), ii ((idx+2)%12 + m), iii ((idx+4)%12 + m), IV ((idx+5)%12), V ((idx+7)%12), vi ((idx+9)%12 + m)
        acordes_maior = [
            raiz,
            f"{_NOTAS_PT[(idx + 2) % 12]}m",
            f"{_NOTAS_PT[(idx + 4) % 12]}m",
            _NOTAS_PT[(idx + 5) % 12],
            _NOTAS_PT[(idx + 7) % 12],
            f"{_NOTAS_PT[(idx + 9) % 12]}m",
        ]
        score_maior = sum(contagem.get(ac, 0) for ac in acordes_maior)

        # Diatônicos de Menor (natural + harmônica):
        # i (raiz + m), III ((idx+3)%12), iv ((idx+5)%12 + m), v ((idx+7)%12 + m), V ((idx+7)%12), VI ((idx+8)%12), VII ((idx+10)%12)
        acordes_menor = [
            f"{raiz}m",
            _NOTAS_PT[(idx + 3) % 12],
            f"{_NOTAS_PT[(idx + 5) % 12]}m",
            f"{_NOTAS_PT[(idx + 7) % 12]}m",
            _NOTAS_PT[(idx + 7) % 12],
            _NOTAS_PT[(idx + 8) % 12],
            _NOTAS_PT[(idx + 10) % 12],
        ]
        score_menor = sum(contagem.get(ac, 0) for ac in acordes_menor)

        if score_menor > score_maior and score_menor > melhor_score:
            melhor_score = score_menor
            melhor_tom = f"{raiz}m"
        elif score_maior >= score_menor and score_maior > melhor_score:
            melhor_score = score_maior
            melhor_tom = raiz

    return melhor_tom or raizes_ordenadas[0]



# ---------------------------------------------------------------------------
# Reconhecimento e pós-processamento de acordes ao longo do tempo (RF09)
# ---------------------------------------------------------------------------
def _fundir_segmentos_iguais(segmentos: list[dict]) -> list[dict]:
    """Funde segmentos adjacentes com o mesmo acorde, recalculando a confiabilidade ponderada."""
    if not segmentos:
        return []

    fundidos = [dict(segmentos[0])]
    for seg in segmentos[1:]:
        ultimo = fundidos[-1]
        if seg["acorde"] == ultimo["acorde"]:
            dur_ant = max(ultimo["fim"] - ultimo["inicio"], 0.001)
            dur_nov = max(seg["fim"] - seg["inicio"], 0.001)
            dur_total = dur_ant + dur_nov
            conf = (ultimo["confiabilidade"] * dur_ant + seg["confiabilidade"] * dur_nov) / dur_total
            ultimo["fim"] = float(round(seg["fim"], 3))
            ultimo["confiabilidade"] = float(round(conf, 4))
        else:
            fundidos.append(dict(seg))

    return fundidos


def _remover_intrusos(segmentos: list[dict], duracao_minima: float = _DURACAO_MINIMA_ACORDE_S) -> list[dict]:
    """
    Remove acordes intrusos curtos entre dois acordes iguais (padrão A -> B -> A).
    Se B tiver duração < duracao_minima, ele é absorvido em A.
    """
    if len(segmentos) < 3:
        return segmentos

    alterou = True
    atual = segmentos
    while alterou and len(atual) >= 3:
        alterou = False
        novo = [dict(atual[0])]
        i = 1
        while i < len(atual) - 1:
            prev = novo[-1]
            curr = atual[i]
            nxt = atual[i + 1]
            dur_curr = curr["fim"] - curr["inicio"]

            if prev["acorde"] == nxt["acorde"] and dur_curr < duracao_minima:
                # Intruso detectado! Une prev + curr + nxt em um único segmento do acorde prev
                dur_prev = max(prev["fim"] - prev["inicio"], 0.001)
                dur_nxt = max(nxt["fim"] - nxt["inicio"], 0.001)
                dur_total = dur_prev + dur_curr + dur_nxt
                conf = (
                    prev["confiabilidade"] * dur_prev
                    + curr["confiabilidade"] * dur_curr
                    + nxt["confiabilidade"] * dur_nxt
                ) / dur_total
                prev["fim"] = float(round(nxt["fim"], 3))
                prev["confiabilidade"] = float(round(conf, 4))
                i += 2
                alterou = True
            else:
                novo.append(dict(curr))
                i += 1

        if i == len(atual) - 1:
            novo.append(dict(atual[-1]))

        atual = _fundir_segmentos_iguais(novo)

    return atual


def _absorver_segmentos_curtos(segmentos: list[dict], duracao_minima: float = _DURACAO_MINIMA_ACORDE_S) -> list[dict]:
    """
    Descarta trechos menores que duracao_minima e os absorve no acorde vizinho.
    - Se intermediário: absorve no vizinho mais longo.
    - Se no início: absorve no próximo acorde.
    - Se no final: absorve no acorde anterior.
    """
    if len(segmentos) <= 1:
        return segmentos

    alterou = True
    atual = [dict(s) for s in segmentos]
    while alterou and len(atual) > 1:
        alterou = False
        i = 0
        while i < len(atual):
            dur = atual[i]["fim"] - atual[i]["inicio"]
            if dur < duracao_minima:
                alterou = True
                if i == 0:
                    # Início da faixa: absorve no próximo
                    atual[1]["inicio"] = float(round(atual[0]["inicio"], 3))
                    atual.pop(0)
                elif i == len(atual) - 1:
                    # Fim da faixa: absorve no anterior
                    atual[i - 1]["fim"] = float(round(atual[i]["fim"], 3))
                    atual.pop(i)
                else:
                    # Intermediário: absorve no vizinho com maior duração
                    dur_prev = atual[i - 1]["fim"] - atual[i - 1]["inicio"]
                    dur_next = atual[i + 1]["fim"] - atual[i + 1]["inicio"]
                    if dur_prev >= dur_next:
                        atual[i - 1]["fim"] = float(round(atual[i]["fim"], 3))
                    else:
                        atual[i + 1]["inicio"] = float(round(atual[i]["inicio"], 3))
                    atual.pop(i)

                atual = _fundir_segmentos_iguais(atual)
                break
            i += 1

    return atual


def _pos_processar_segmentos(segmentos: list[dict], duracao_minima: float = _DURACAO_MINIMA_ACORDE_S) -> list[dict]:
    """Aplica o pipeline completo de pós-processamento sobre os segmentos."""
    if not segmentos:
        return []

    # 1. Garante fusão inicial de idênticos
    segs = _fundir_segmentos_iguais(segmentos)

    # 2. Remove intrusos do tipo A -> B -> A com duração < duracao_minima
    segs = _remover_intrusos(segs, duracao_minima=duracao_minima)

    # 3. Absorve trechos curtos restantes no vizinho
    segs = _absorver_segmentos_curtos(segs, duracao_minima=duracao_minima)

    # 4. Fusão final de garantia
    return _fundir_segmentos_iguais(segs)


def _detectar_acordes(y: np.ndarray, sr: int, tuning: float = 0.0) -> list[dict]:
    """
    Detecta acordes ao longo do tempo via template matching sobre chroma CQT com pós-processamento.

    Algoritmo:
    1. Extrai chroma CQT a cada _HOP_LENGTH amostras (sinal harmônico).
    2. Suaviza temporalmente o cromagrama via filtro mediano (~0,5 s) para reduzir ruído/transientes.
    3. Para cada frame, calcula a correlação (produto interno) com os 24
       templates e escolhe o acorde de maior pontuação (padrão em português).
    4. Agrupa frames consecutivos com o mesmo acorde em segmentos contínuos.
    5. Pós-processa: funde intrusos curtos e absorve micro-trechos (< 0,5 s) no vizinho.
    6. Calcula a confiabilidade média ponderada do segmento (0.0–1.0).

    Parâmetros:
        y: sinal harmônico (após HPSS) — sem percussão.
        tuning: desvio de afinação em semitons (de estimate_tuning).

    Retorna:
        Lista de dicts [{inicio, fim, acorde, confiabilidade}].
    """
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=_HOP_LENGTH, tuning=tuning)
    n_frames = chroma.shape[1]
    if n_frames == 0:
        return []

    # Suavização temporal do chroma via filtro mediano
    # Frame duration: _HOP_LENGTH / sr ≈ 0.09287s. Janela de 5 frames ≈ 0.46s.
    if n_frames >= 3:
        win_len = min(5, n_frames)
        if win_len % 2 == 0:
            win_len -= 1
        if win_len >= 3:
            chroma = scipy.ndimage.median_filter(chroma, size=(1, win_len))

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

    # Consolidação e eliminação de fragmentação (RF09)
    segmentos = _pos_processar_segmentos(segmentos, duracao_minima=_DURACAO_MINIMA_ACORDE_S)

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
        # sr=22050 normaliza o sample rate para consistência na análise
        y, sr = librosa.load(str(caminho), sr=22050, mono=True)
    except Exception as exc:
        raise RuntimeError(f"Erro ao decodificar '{caminho.name}': {exc}") from exc

    duracao = float(librosa.get_duration(y=y, sr=sr))

    # 1. Afinação dinâmica — alinha bins do chroma com a afinação real da gravação
    tuning = float(librosa.estimate_tuning(y=y, sr=sr))

    # 2. Separação harmônico-percussiva (HPSS)
    #    y_harm → cordas, piano, voz  (entrada para tom e acordes)
    #    y_perc → bateria, percussão  (entrada para BPM — onsets mais nítidos)
    y_harm, y_perc = librosa.effects.hpss(y)

    # 3. BPM via onset do sinal percussivo puro — batidas mais nítidas
    onset_env = librosa.onset.onset_strength(y=y_perc, sr=sr, aggregate=np.median)
    tempo = librosa.feature.tempo(
        onset_envelope=onset_env, sr=sr,
        start_bpm=120.0, ac_size=8.0,
    )
    bpm = float(np.atleast_1d(tempo)[0])

    # 4. Tom e acordes no sinal harmônico + tuning corrigido
    tom_kk  = _detectar_tom(y_harm, sr, tuning)
    acordes = _detectar_acordes(y_harm, sr, tuning)

    # 5. Hibridização: valida o tom KK com votação dos acordes detectados
    tom_votos = _tom_por_votacao(acordes)
    if tom_votos is not None:
        # Prefere o resultado por votação (mais direto e robusto para música real)
        tom = tom_votos
        logger.debug("Tom por votação=%s  Tom KK=%s", tom_votos, tom_kk)
    else:
        tom = tom_kk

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
