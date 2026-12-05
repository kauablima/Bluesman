"""Detecção de tom (tônica, modo e confiança) por perfis de tom, em áudio sintético gerado aqui,
e o contrato de analisar_audio (tom, confiança e tom_estimado)."""
from __future__ import annotations

import sys
import wave
from functools import lru_cache
from pathlib import Path

import librosa
import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from service.audio_analysis import (
    _NOTAS_PT,
    LIMIAR_CONFIANCA_TOM,
    PERFIS_TOM,
    AnalisadorTom,
    PerfilKK,
    PerfilMedia,
    PerfilTemperley,
    PerfilTom,
    analisar_audio,
    correlacoes_tom,
    detectar_tom,
)

SR = 22050

# cadências I-IV-V-I e i-iv-V-i (V maior, com a sensível), em semitons acima da tônica
CADENCIAS = {
    "maior": [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],
    "menor": [[0, 3, 7], [5, 8, 12], [7, 11, 14], [0, 3, 7]],
}


def _sintetizar(tonica: int, acordes: list[list[int]], dur: float = 0.5) -> np.ndarray:
    """Cada acorde com a fundamental dobrada uma oitava abaixo, três harmônicos e decaimento."""
    t = np.arange(int(SR * dur)) / SR
    partes = []
    for acorde in acordes:
        s = np.zeros_like(t)
        for grau in acorde + [acorde[0] - 12]:
            f = 440 * 2 ** ((48 + tonica + grau - 69) / 12)
            for h in (1, 2, 3):
                s += np.sin(2 * np.pi * f * h * t) / h
        partes.append(s * np.exp(-t))
    return np.concatenate(partes) / 10


@lru_cache
def _chroma(tonica: int, modo: str) -> np.ndarray:
    return librosa.feature.chroma_cqt(y=_sintetizar(tonica, CADENCIAS[modo]), sr=SR)


@pytest.mark.parametrize("perfil", [*PERFIS_TOM, "media"])
@pytest.mark.parametrize("modo", CADENCIAS)
@pytest.mark.parametrize("tonica", range(12))
def test_cadencia_sintetica_da_tonica_e_o_modo(tonica, modo, perfil):
    tom, modo_detectado, confianca = detectar_tom(_chroma(tonica, modo), perfil)

    assert (tom, modo_detectado) == (_NOTAS_PT[tonica], modo)
    assert confianca > 0


@pytest.mark.parametrize("tonica, modo, acordes, nota_mais_forte", [
    # Dó# menor com a quinta (Sol#) mais forte que a tônica
    (1, "menor", [[-5, 0, 3, 7], [8, 12, 15, 19], [5, 8, 12, 19], [7, 11, 14, 19], [0, 3, 7, 19]], 8),
    # Dó maior com a terça (Mi) mais forte que a tônica
    (0, "maior", [[0, 4, 7, 16], [5, 9, 12, 16], [7, 11, 14], [4, 7, 12, 16]], 4),
])
def test_tonica_certa_quando_outra_nota_e_mais_forte(tonica, modo, acordes, nota_mais_forte):
    chroma = librosa.feature.chroma_cqt(y=_sintetizar(tonica, acordes), sr=SR)

    assert chroma.mean(axis=1).argmax() == nota_mais_forte  # a nota mais forte do chroma erraria
    assert detectar_tom(chroma)[:2] == (_NOTAS_PT[tonica], modo)


def test_padrao_e_a_media_das_correlacoes_kk_e_temperley():
    # KK dá Mi menor e Temperley dá Dó maior: a média decide entre os dois
    chroma = np.array([[3.0, 0.5, 2.0, 0.6, 4.0, 0.8, 1.5, 3.5, 1.2, 0.9, 1.0, 3.2]]).T
    classes = chroma.mean(axis=1)
    kk, te = correlacoes_tom(classes, "kk"), correlacoes_tom(classes, "temperley")
    melhor = max(kk, key=lambda k: kk[k] + te[k])

    assert detectar_tom(chroma, "kk")[:2] != detectar_tom(chroma, "temperley")[:2]
    assert detectar_tom(chroma) == detectar_tom(chroma, "media")
    assert detectar_tom(chroma)[:2] == (_NOTAS_PT[melhor[0]], melhor[1])


def test_chroma_plano_nao_tem_tom():
    assert detectar_tom(np.ones((12, 8))) == (None, None, 0.0)


def _wav(caminho: Path, y: np.ndarray) -> Path:
    pcm = (y * 32_767).clip(-32_768, 32_767).astype(np.int16)
    with wave.open(str(caminho), "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    return caminho


def test_analisar_audio_devolve_tom_no_contrato_com_confianca(tmp_path):
    wav = _wav(tmp_path / "cadencia.wav", _sintetizar(9, CADENCIAS["menor"]))  # Lá menor

    r = analisar_audio(wav)

    assert r["tom"] == "Lám"
    assert r["confianca"] >= LIMIAR_CONFIANCA_TOM
    assert r["tom_estimado"] is False


def test_analisar_audio_marca_estimativa_quando_confianca_abaixo_do_limiar(tmp_path, monkeypatch):
    import service.audio_analysis as aa

    monkeypatch.setattr(aa, "detectar_tom", lambda chroma, perfil="media": ("Sol", "maior", LIMIAR_CONFIANCA_TOM - 0.001))
    wav = _wav(tmp_path / "cadencia.wav", _sintetizar(7, CADENCIAS["maior"]))

    r = aa.analisar_audio(wav)

    assert r["tom"] == "Sol"
    assert r["confianca"] == LIMIAR_CONFIANCA_TOM - 0.001
    assert r["tom_estimado"] is True


def test_analisar_audio_votacao_e_so_opcao_de_comparacao(tmp_path):
    wav = _wav(tmp_path / "cadencia.wav", _sintetizar(0, CADENCIAS["maior"]))

    r = analisar_audio(wav, metodo_tom="votacao")

    assert r["confianca"] is None and r["tom_estimado"] is False
    with pytest.raises(ValueError):
        analisar_audio(wav, metodo_tom="inexistente")


@pytest.mark.parametrize("nome, estrategia_cls", [
    ("kk", PerfilKK),
    ("temperley", PerfilTemperley),
    ("media", PerfilMedia),
])
def test_estrategias_equivalem_a_detectar_tom(nome, estrategia_cls):
    chroma = _chroma(4, "maior")
    assert AnalisadorTom(estrategia_cls()).detectar(chroma) == detectar_tom(chroma, nome)


def test_analisador_tom_aceita_nova_estrategia_sem_alteracao():
    class PerfilCustomizado(PerfilTom):
        def correlacoes(self, classes: np.ndarray) -> dict[tuple[int, str], float]:
            resultado = {
                (t, modo): 0.2
                for modo in ("maior", "menor")
                for t in range(12)
            }
            resultado[(6, "menor")] = 1.0  # Fá#m
            resultado[(9, "maior")] = 0.95  # relativo (Lá maior) fica fora do concorrente
            return resultado

    chroma = np.arange(12, dtype=float).reshape(12, 1)
    assert AnalisadorTom(PerfilCustomizado()).detectar(chroma) == ("Fá#", "menor", 0.8)


def test_detectar_tom_perfil_invalido_lanca_value_error():
    chroma = np.arange(12, dtype=float).reshape(12, 1)
    with pytest.raises(ValueError):
        detectar_tom(chroma, "inexistente")
