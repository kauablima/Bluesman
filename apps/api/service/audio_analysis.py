"""Serviço de extração de metadados de áudio via librosa.

Padrões de projeto aplicados:
- Strategy (Comportamental) na detecção de tom — interface ``PerfilTom``,
  estratégias concretas ``PerfilKK``, ``PerfilTemperley`` e ``PerfilMedia``,
  e contexto ``AnalisadorTom``.
- Chain of Responsibility (Comportamental) no pós-processamento dos segmentos
  de acordes — classe abstrata ``ProcessadorSegmentos``, elos concretos
  ``FundirIguais``, ``RemoverIntrusos`` e ``AbsorverCurtos``, montagem em
  ``_montar_cadeia`` e execução em ``_pos_processar_segmentos``.
"""
from __future__ import annotations

import logging
from abc import ABC, abstractmethod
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


class PerfilTom(ABC):
    """Interface (Strategy) para cálculo das correlações nos 24 tons."""

    @abstractmethod
    def correlacoes(self, classes: np.ndarray) -> dict[tuple[int, str], float]:
        """Retorna ``{(tonica_idx, modo): correlacao}`` para os 24 tons."""


class _PerfilPesos(PerfilTom):
    """Base interna para perfis definidos por tabelas de pesos maior/menor."""

    _pesos: dict[str, list[float]]

    def correlacoes(self, classes: np.ndarray) -> dict[tuple[int, str], float]:
        return {
            (t, modo): np.corrcoef(classes, np.roll(pesos, t))[0, 1]
            for modo, pesos in self._pesos.items()
            for t in range(12)
        }


class PerfilKK(_PerfilPesos):
    """Estratégia concreta: perfil Krumhansl-Kessler (1982)."""

    _pesos = PERFIS_TOM["kk"]


class PerfilTemperley(_PerfilPesos):
    """Estratégia concreta: perfil Temperley (1999)."""

    _pesos = PERFIS_TOM["temperley"]


class PerfilMedia(PerfilTom):
    """Estratégia concreta: média das correlações KK e Temperley."""

    def __init__(
        self,
        kk: PerfilTom | None = None,
        temperley: PerfilTom | None = None,
    ) -> None:
        self._kk = kk or PerfilKK()
        self._temperley = temperley or PerfilTemperley()

    def correlacoes(self, classes: np.ndarray) -> dict[tuple[int, str], float]:
        kk = self._kk.correlacoes(classes)
        te = self._temperley.correlacoes(classes)
        return {k: (kk[k] + te[k]) / 2 for k in kk}


ESTRATEGIAS_TOM: dict[str, PerfilTom] = {
    "kk": PerfilKK(),
    "temperley": PerfilTemperley(),
    "media": PerfilMedia(),
}


def correlacoes_tom(classes: np.ndarray, perfil: str) -> dict[tuple[int, str], float]:
    """Correlação das 12 classes de altura com o perfil rodado para cada um dos 24 tons (tônica, modo)."""
    return ESTRATEGIAS_TOM[perfil].correlacoes(classes)


def relativo(t: int, modo: str) -> tuple[int, str]:
    return ((t + 9) % 12, "menor") if modo == "maior" else ((t + 3) % 12, "maior")


class AnalisadorTom:
    """Contexto do padrão Strategy: executa a detecção de tom usando um ``PerfilTom``."""

    def __init__(self, perfil: PerfilTom) -> None:
        self._perfil = perfil

    def detectar(self, chroma: np.ndarray) -> tuple[str | None, str | None, float]:
        """Calcula tônica, modo e confiança usando a estratégia de perfil configurada."""
        classes = chroma.mean(axis=1)
        if np.ptp(classes) == 0:  # silêncio ou chroma plano: não há tom
            return None, None, 0.0
        corr = self._perfil.correlacoes(classes)
        t, modo = max(corr, key=corr.get)
        concorrente = max(r for k, r in corr.items() if k not in ((t, modo), relativo(t, modo)))
        return _NOTAS_PT[t], modo, round(float(corr[(t, modo)] - concorrente), 3)


def detectar_tom(chroma: np.ndarray, perfil: str = "media") -> tuple[str | None, str | None, float]:
    """Tônica (nome em português), modo ("maior"/"menor") e confiança, correlacionando a média do
    chroma com os perfis de tom. "media" (o padrão) faz a média das correlações KK e Temperley em
    cada tom; "kk" e "temperley" usam um perfil só. A confiança é a correlação do melhor tom
    menos a do melhor concorrente com outra armadura (o relativo fica de fora: a armadura é a mesma)."""
    estrategia = ESTRATEGIAS_TOM.get(perfil)
    if estrategia is None:
        raise ValueError(f"Perfil de tom inválido: {perfil!r}")
    return AnalisadorTom(estrategia).detectar(chroma)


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


class ProcessadorSegmentos(ABC):
    """Handler abstrato (Chain of Responsibility) para pós-processamento de segmentos de acordes."""

    def __init__(self) -> None:
        self._proximo: ProcessadorSegmentos | None = None

    def encadearCom(self, proximo: ProcessadorSegmentos) -> ProcessadorSegmentos:
        """Define o próximo elo da cadeia e o retorna para encadeamento fluente."""
        self._proximo = proximo
        return proximo

    @abstractmethod
    def processar(self, segmentos: list[dict]) -> list[dict]:
        """Processa os segmentos na etapa atual e repassa para o próximo elo."""
        pass

    def _encaminhar(self, segmentos: list[dict]) -> list[dict]:
        """Encaminha os segmentos tratados ao próximo elo, se existir."""
        if self._proximo is not None:
            return self._proximo.processar(segmentos)
        return segmentos


class FundirIguais(ProcessadorSegmentos):
    """Elo da cadeia responsável por fundir segmentos adjacentes com o mesmo acorde."""

    def processar(self, segmentos: list[dict]) -> list[dict]:
        resultado = _fundir_segmentos_iguais(segmentos)
        return self._encaminhar(resultado)


class RemoverIntrusos(ProcessadorSegmentos):
    """Elo da cadeia responsável por remover intrusos curtos (A -> B -> A)."""

    def __init__(self, duracao_minima: float = _DURACAO_MINIMA_ACORDE_S) -> None:
        super().__init__()
        self._duracao_minima = duracao_minima

    def processar(self, segmentos: list[dict]) -> list[dict]:
        resultado = _remover_intrusos(segmentos, duracao_minima=self._duracao_minima)
        return self._encaminhar(resultado)


class AbsorverCurtos(ProcessadorSegmentos):
    """Elo da cadeia responsável por absorver segmentos curtos no vizinho."""

    def __init__(self, duracao_minima: float = _DURACAO_MINIMA_ACORDE_S) -> None:
        super().__init__()
        self._duracao_minima = duracao_minima

    def processar(self, segmentos: list[dict]) -> list[dict]:
        resultado = _absorver_segmentos_curtos(segmentos, duracao_minima=self._duracao_minima)
        return self._encaminhar(resultado)


def _montar_cadeia(duracao_minima: float = _DURACAO_MINIMA_ACORDE_S) -> ProcessadorSegmentos:
    """Monta a cadeia de pós-processamento: fundir -> remover intrusos -> absorver curtos -> fundir."""
    # 1. Garante fusão inicial de idênticos
    inicio = FundirIguais()
    (
        inicio
        # 2. Remove intrusos do tipo A -> B -> A com duração < duracao_minima
        .encadearCom(RemoverIntrusos(duracao_minima=duracao_minima))
        # 3. Absorve trechos curtos restantes no vizinho
        .encadearCom(AbsorverCurtos(duracao_minima=duracao_minima))
        # 4. Fusão final de garantia
        .encadearCom(FundirIguais())
    )
    return inicio


def _pos_processar_segmentos(segmentos: list[dict], duracao_minima: float = _DURACAO_MINIMA_ACORDE_S) -> list[dict]:
    """Aplica o pipeline completo de pós-processamento sobre os segmentos."""
    if not segmentos:
        return []

    cadeia = _montar_cadeia(duracao_minima=duracao_minima)
    return cadeia.processar(segmentos)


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
# Estruturação e agrupamento em compassos (RF13)
# ---------------------------------------------------------------------------
def _gerar_compassos(
    beat_times: np.ndarray | list[float],
    bpm: float,
    duracao_segundos: float,
    acordes: list[dict],
    compasso_beats: int = 4,
) -> list[dict]:
    """
    Monta a grade de compassos (padrão 4/4) e agrupa os acordes pertencentes a cada um (RF13).

    Algoritmo:
1. Agrupa as batidas reais (beat_track) de 4 em 4 para definir as fronteiras dos compassos.
2. Se houver poucas batidas detectadas (< 4), utiliza fallback aritmético baseado no BPM.
3. Para cada compasso [inicio, fim], identifica os acordes que soam no intervalo
       e recorta seus timestamps de atuação dentro das fronteiras do compasso.
4. Garante que os tempos de início e fim sejam preservados para uso na reprodução sincronizada.
    """
    duracao = float(round(duracao_segundos, 3))
    if duracao <= 0:
        return []

    # Determina fronteiras temporais dos compassos
    if beat_times is not None and len(beat_times) >= compasso_beats:
        fronteiras = [0.0]
        # Pega a cada 4 batidas (índices 3, 7, 11... para fechar compassos de 4 tempos)
        for i in range(compasso_beats - 1, len(beat_times), compasso_beats):
            tempo_batida = float(round(beat_times[i], 3))
            if tempo_batida > fronteiras[-1]:
                fronteiras.append(tempo_batida)

        # Garante que o último compasso vá até o final da faixa
        if fronteiras[-1] < duracao:
            fronteiras.append(duracao)
        elif len(fronteiras) == 1:
            fronteiras.append(duracao)
    else:
        # Fallback aritmético baseado em BPM (ex: 120 BPM -> 2.0s por compasso em 4/4)
        bpm_val = float(bpm) if (bpm and np.isfinite(bpm) and bpm > 0) else 120.0
        dur_comp = float(round((60.0 / bpm_val) * compasso_beats, 3))
        if dur_comp <= 0:
            dur_comp = 2.0

        n_comp = max(1, int(np.ceil(duracao / dur_comp)))
        fronteiras = [float(round(i * dur_comp, 3)) for i in range(n_comp + 1)]
        fronteiras[-1] = duracao

    compassos: list[dict] = []
    for num, (ini, fim) in enumerate(zip(fronteiras[:-1], fronteiras[1:]), start=1):
        if fim <= ini:
            continue

        acordes_no_compasso: list[dict] = []
        for ac in acordes:
            # Verifica sobreposição temporal [inicio, fim] do acorde com o compasso [ini, fim]
            if ac["fim"] > ini and ac["inicio"] < fim:
                ini_corte = float(round(max(ac["inicio"], ini), 3))
                fim_corte = float(round(min(ac["fim"], fim), 3))
                # Ignora resíduos milimétricos (< 50ms) que cruzam a barra de compasso por arredondamento
                if round(fim_corte - ini_corte, 3) >= 0.05:
                    acordes_no_compasso.append({
                        "acorde": ac["acorde"],
                        "inicio": ini_corte,
                        "fim": fim_corte,
                        "confiabilidade": float(round(ac.get("confiabilidade", 1.0), 4)),
                    })

        compassos.append({
            "numero": num,
            "inicio": float(round(ini, 3)),
            "fim": float(round(fim, 3)),
            "acordes": acordes_no_compasso,
        })

    return compassos


def gerar_compassos_fallback(
    acordes: list[dict],
    bpm: float,
    duracao: float,
    compasso_beats: int = 4,
) -> list[dict]:
    """Gera compassos a partir de BPM e acordes existentes (para retrocompatibilidade)."""
    return _gerar_compassos(
        beat_times=np.array([]),
        bpm=bpm,
        duracao_segundos=duracao,
        acordes=acordes,
        compasso_beats=compasso_beats,
    )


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
            ],
            "compassos": [                          # RF13
                {"numero": 1, "inicio": 0.0, "fim": 2.0, "acordes": [...]},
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

    # 3. BPM e detecção de batidas via onset do sinal percussivo puro (RF10 e RF13)
    onset_env = librosa.onset.onset_strength(y=y_perc, sr=sr, aggregate=np.median)
    tempo, beat_frames = librosa.beat.beat_track(
        onset_envelope=onset_env, sr=sr,
        start_bpm=120.0,
    )
    bpm = float(np.atleast_1d(tempo)[0]) if np.atleast_1d(tempo).size > 0 else 120.0
    beat_times = librosa.frames_to_time(beat_frames, sr=sr)

    # 4. Tom e acordes no sinal harmônico + tuning corrigido
    acordes = _detectar_acordes(y_harm, sr, tuning)
    if metodo_tom == "votacao":
        # Votação dos acordes: só para comparação, sem confiança
        tom, confianca = _tom_por_votacao(acordes) or "", None
    elif metodo_tom in ESTRATEGIAS_TOM:
        tom, confianca = _detectar_tom_com_confianca(y_harm, sr, tuning, metodo_tom)
    else:
        raise ValueError(f"metodo_tom inválido: {metodo_tom!r}")
    tom_estimado = confianca is not None and confianca < LIMIAR_CONFIANCA_TOM

    # 5. Agrupamento em compassos (RF13 - padrão 4/4)
    compassos = _gerar_compassos(
        beat_times=beat_times,
        bpm=bpm,
        duracao_segundos=duracao,
        acordes=acordes,
        compasso_beats=4,
    )

    logger.info(
        "Análise concluída: tom=%s bpm=%.1f dur=%.1fs acordes=%d segmentos compassos=%d",
        tom, bpm, duracao, len(acordes), len(compassos),
    )

    return {
        "tom": tom,
        "confianca": confianca,
        "tom_estimado": tom_estimado,
        "bpm": round(bpm, 2),
        "duracao_segundos": round(duracao, 2),
        "acordes": acordes,
        "compassos": compassos,
    }
