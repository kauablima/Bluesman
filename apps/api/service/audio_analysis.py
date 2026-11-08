"""Serviço de extração de metadados de áudio via librosa"""
from __future__ import annotations

import logging
from itertools import groupby
from pathlib import Path

import librosa
import numpy as np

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

# Tamanho do hop em amostras — ~0,5 s para sr=22 050
_HOP_LENGTH = 2048


# Perfis Krumhansl-Kessler (weights empíricos para cada grau da escala)
_KK_MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
_KK_MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])

# Perfis de tom (peso de cada grau a partir da tônica), por modo
PERFIS_TOM = {
    "kk": {  # Krumhansl-Kessler (1982)
        "maior": _KK_MAJOR.tolist(),
        "menor": _KK_MINOR.tolist(),
    },
    "temperley": {  # Temperley (1999)
        "maior": [5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0],
        "menor": [5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 1.5, 4.0],
    },
}

# Abaixo dessa confiança o tom é só uma estimativa (card 31, RF11)
LIMIAR_CONFIANCA_TOM = 0.02


def correlacoes_tom(classes: np.ndarray, perfil: str) -> dict[tuple[int, str], float]:
    """Correlação das 12 classes de altura com o perfil rodado para cada um dos 24 tons (tônica, modo)."""
    return {
        (t, modo): np.corrcoef(classes, np.roll(pesos, t))[0, 1]
        for modo, pesos in PERFIS_TOM[perfil].items() for t in range(12)
    }


def relativo(t: int, modo: str) -> tuple[int, str]:
    return ((t + 9) % 12, "menor") if modo == "maior" else ((t + 3) % 12, "maior")


def detectar_tom(chroma: np.ndarray, perfil: str = "media") -> tuple[str | None, str | None, float]:
    """Tônica (nome em português), modo ("maior"/"menor") e confiança, correlacionando a média do
    chroma com os perfis de tom. "media" (o padrão) faz a média das correlações KK e Temperley em
    cada tom; "kk" e "temperley" usam um perfil só. A confiança é a correlação do melhor tom
    menos a do melhor concorrente com outra armadura (o relativo fica de fora: a armadura é a mesma)."""
    classes = chroma.mean(axis=1)
    if np.ptp(classes) == 0:  # silêncio ou chroma plano: não há tom
        return None, None, 0.0
    if perfil == "media":
        kk, te = correlacoes_tom(classes, "kk"), correlacoes_tom(classes, "temperley")
        corr = {k: (kk[k] + te[k]) / 2 for k in kk}
    else:
        corr = correlacoes_tom(classes, perfil)
    t, modo = max(corr, key=corr.get)
    concorrente = max(r for k, r in corr.items() if k not in ((t, modo), relativo(t, modo)))
    return _NOTAS_PT[t], modo, round(float(corr[(t, modo)] - concorrente), 3)


def _nome_tom(tonica: str | None, modo: str | None) -> str:
    """'Dó#' + 'menor' -> 'Dó#m' (contrato do campo tom); sem tom, string vazia."""
    return "" if tonica is None else tonica + ("m" if modo == "menor" else "")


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


def _detectar_tom_com_confianca(
    y: np.ndarray, sr: int, tuning: float = 0.0, perfil: str = "media"
) -> tuple[str, float]:
    """(tom, confiança) pelo chroma CQT da faixa inteira e detectar_tom. Tom vazio se não há tom."""
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr, tuning=tuning)
    tonica, modo, confianca = detectar_tom(chroma, perfil)
    return _nome_tom(tonica, modo), confianca


def _detectar_tom(y: np.ndarray, sr: int, tuning: float = 0.0, perfil: str = "media") -> str:
    """
    Detecta o tom usando chroma CQT + perfis de tom (padrão: média KK e Temperley).

    Parâmetros:
        y: sinal harmônico (após HPSS) — sem percussão.
        tuning: desvio de afinação em semitons (de estimate_tuning).
        perfil: "media" (padrão), "kk" ou "temperley".
    """
    return _detectar_tom_com_confianca(y, sr, tuning, perfil)[0]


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
    from collections import Counter, defaultdict

    if not acordes: 
        return None

    contagem: Counter = Counter(seg["acorde"] for seg in acordes)

    por_raiz: dict[str, int] = defaultdict(int)
    for acorde, qtd in contagem.items():
        raiz = acorde.rstrip("m")
        if raiz in _NOTAS_PT:
            por_raiz[raiz] += qtd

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
# Reconhecimento de acordes ao longo do tempo (RF09)
# ---------------------------------------------------------------------------
def _detectar_acordes(y: np.ndarray, sr: int, tuning: float = 0.0) -> list[dict]:
    """
    Detecta acordes ao longo do tempo via template matching sobre chroma CQT.

    Algoritmo:
    1. Extrai chroma CQT a cada _HOP_LENGTH amostras (sinal harmônico).
    2. Para cada frame, calcula a correlação (produto interno) com os 24
       templates e escolhe o acorde de maior pontuação.
    3. Agrupa frames consecutivos com o mesmo acorde em segmentos contínuos.
    4. Calcula a confiabilidade média do segmento (0.0–1.0).

    Parâmetros:
        y: sinal harmônico (após HPSS) — sem percussão.
        tuning: desvio de afinação em semitons (de estimate_tuning).

    Retorna:
        Lista de dicts [{inicio, fim, acorde, confiabilidade}].
    """
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=_HOP_LENGTH, tuning=tuning)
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
def analisar_audio(caminho: str | Path, metodo_tom: str = "media") -> dict:
    """
    Extrai metadados completos de um arquivo de áudio (MP3 ou WAV).

    Parâmetros:
        caminho: Caminho absoluto para o arquivo.
        metodo_tom: "media" (padrão), "kk", "temperley" ou "votacao" (só para comparação).

    Retorna:
        {
            "tom": "Lám",                           # nome em português (RF09/RF10)
            "confianca": 0.12,                      # None na votação
            "tom_estimado": False,                  # True se confianca < LIMIAR_CONFIANCA_TOM (RF11)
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
    acordes = _detectar_acordes(y_harm, sr, tuning)
    if metodo_tom == "votacao":
        # Votação dos acordes: só para comparação, sem confiança
        tom, confianca = _tom_por_votacao(acordes) or "", None
    elif metodo_tom in ("media", *PERFIS_TOM):
        tom, confianca = _detectar_tom_com_confianca(y_harm, sr, tuning, metodo_tom)
    else:
        raise ValueError(f"metodo_tom inválido: {metodo_tom!r}")
    tom_estimado = confianca is not None and confianca < LIMIAR_CONFIANCA_TOM

    logger.info(
        "Análise concluída: tom=%s bpm=%.1f dur=%.1fs acordes=%d segmentos",
        tom, bpm, duracao, len(acordes),
    )

    return {
        "tom": tom,
        "confianca": confianca,
        "tom_estimado": tom_estimado,
        "bpm": round(bpm, 2),
        "duracao_segundos": round(duracao, 2),
        "acordes": acordes,
    }
