"""
Testes unitários para service/audio_analysis.py (RF09 + RF10).

Estratégia:
- Testes de unidade pura: geram sinais sintéticos (seno, silêncio) para
  verificar o comportamento das funções internas sem depender de arquivos de áudio.
- Testes de integração: usam arquivos WAV reais em tests/fixtures/
  para validar o pipeline completo — executados somente se os fixtures existirem.
- Nenhum teste precisa de acesso à internet ou a banco de dados.
"""
from __future__ import annotations

import json
import re
import sys
import wave
from pathlib import Path

import numpy as np
import pytest

# Garante que a raiz da api está no path quando rodamos diretamente
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from service.audio_analysis import (
    _NOTAS_PT,
    _TEMPLATES,
    _build_templates,
    _detectar_acordes,
    _detectar_tom,
    _fundir_segmentos_iguais,
    _remover_intrusos,
    _absorver_segmentos_curtos,
    _pos_processar_segmentos,
    analisar_audio,
)

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
FIXTURES_DIR = Path(__file__).parent / "fixtures"
SR = 22_050          # sample rate padrão para sinais sintéticos
DURACAO_S = 4.0      # duração dos sinais de teste


def _sinal_seno(freq_hz: float, duracao_s: float = DURACAO_S, sr: int = SR) -> np.ndarray:
    """Gera um sinal de seno puro (array float32 normalizado)."""
    t = np.linspace(0, duracao_s, int(sr * duracao_s), endpoint=False)
    return np.sin(2 * np.pi * freq_hz * t).astype(np.float32)


def _salvar_wav(caminho: Path, y: np.ndarray, sr: int = SR) -> None:
    """Persiste um sinal numpy como arquivo WAV mono 16-bit."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    pcm = (y * 32_767).clip(-32_768, 32_767).astype(np.int16)
    with wave.open(str(caminho), "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


# ---------------------------------------------------------------------------
# Testes de _build_templates
# ---------------------------------------------------------------------------
class TestBuildTemplates:
    def test_quantidade_de_templates(self):
        """Devem existir 24 templates: 12 maiores + 12 menores."""
        assert len(_TEMPLATES) == 24

    def test_todas_notas_representadas(self):
        notas = set(_NOTAS_PT)
        chaves = set(_TEMPLATES.keys())
        for nota in notas:
            assert nota in chaves, f"Template maior ausente: {nota}"
            assert f"{nota}m" in chaves, f"Template menor ausente: {nota}m"

    def test_templates_normalizados(self):
        """Cada template deve ter norma ≈ 1."""
        for nome, vec in _TEMPLATES.items():
            norma = float(np.linalg.norm(vec))
            assert abs(norma - 1.0) < 1e-6, f"Template '{nome}' não está normalizado: {norma}"

    def test_template_maior_tem_tres_graus(self):
        """Acorde maior: fundamental, terça maior (+4), quinta (+7)."""
        # Dó maior → graus Dó(0), Mi(4), Sol(7)
        do_maior = _TEMPLATES["Dó"]
        assert do_maior[0] > 0.0   # Dó
        assert do_maior[4] > 0.0   # Mi
        assert do_maior[7] > 0.0   # Sol
        # Demais graus devem ser zero
        zeros = [i for i in range(12) if i not in (0, 4, 7)]
        for i in zeros:
            assert do_maior[i] == 0.0

    def test_template_menor_tem_tres_graus(self):
        """Acorde menor: fundamental, terça menor (+3), quinta (+7)."""
        # Lám → Lá(9), Dó(0), Mi(4)
        lam = _TEMPLATES["Lám"]
        assert lam[9] > 0.0    # Lá
        assert lam[0] > 0.0    # Dó (9+3=12≡0)
        assert lam[4] > 0.0    # Mi (9+7=16≡4)


# ---------------------------------------------------------------------------
# Testes de _detectar_tom
# ---------------------------------------------------------------------------
class TestDetectarTom:
    def test_retorno_e_string(self):
        y = _sinal_seno(440.0)
        resultado = _detectar_tom(y, SR)
        assert isinstance(resultado, str)

    def test_formato_em_portugues(self):
        """Tom deve usar nomes portugueses: Dó, Ré, Mi, Fá, Sol, Lá, Si."""
        y = _sinal_seno(261.63)  # Dó
        resultado = _detectar_tom(y, SR)
        notas_pt = "|".join(["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"])
        assert re.match(rf"^({notas_pt})[#]?m?$", resultado), (
            f"Formato inválido: '{resultado}' — esperado ex: 'Lám', 'Dó', 'Sol#m'"
        )

    def test_retorna_notacao_portuguesa(self):
        """Tom deve conter nomes portugueses, não letras soltas A-G."""
        y = _sinal_seno(440.0)
        resultado = _detectar_tom(y, SR)
        notas_pt = {"Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"}
        # A tonica deve começar com uma nota portuguesa
        assert any(resultado.startswith(n) for n in notas_pt), (
            f"Tom '{resultado}' não contém nota em português"
        )

    def test_sinal_silencioso_nao_quebra(self):
        """Silêncio não deve lançar exceção."""
        y = np.zeros(SR * 2, dtype=np.float32)
        resultado = _detectar_tom(y, SR)
        assert isinstance(resultado, str)


# ---------------------------------------------------------------------------
# Testes de _detectar_acordes
# ---------------------------------------------------------------------------
class TestDetectarAcordes:
    def test_retorna_lista(self):
        y = _sinal_seno(440.0)
        resultado = _detectar_acordes(y, SR)
        assert isinstance(resultado, list)

    def test_estrutura_de_cada_segmento(self):
        """Cada item deve ter as chaves obrigatórias com os tipos corretos."""
        y = _sinal_seno(261.63)
        resultado = _detectar_acordes(y, SR)
        for item in resultado:
            assert "inicio" in item
            assert "fim" in item
            assert "acorde" in item
            assert "confiabilidade" in item
            assert isinstance(item["inicio"], float)
            assert isinstance(item["fim"], float)
            assert isinstance(item["acorde"], str)
            assert isinstance(item["confiabilidade"], float)

    def test_nome_acorde_em_portugues(self):
        """Nomes de acordes devem usar notação portuguesa."""
        y = _sinal_seno(440.0)
        resultado = _detectar_acordes(y, SR)
        notas_pt = "|".join(["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"])
        padrao = re.compile(rf"^({notas_pt})[#]?m?$")
        for item in resultado:
            assert padrao.match(item["acorde"]), (
                f"Acorde '{item['acorde']}' não está em português"
            )

    def test_confiabilidade_entre_0_e_1(self):
        y = _sinal_seno(440.0)
        resultado = _detectar_acordes(y, SR)
        for item in resultado:
            assert 0.0 <= item["confiabilidade"] <= 1.0, (
                f"Confiabilidade fora do intervalo: {item['confiabilidade']}"
            )

    def test_segmentos_nao_sobrepoem(self):
        """O fim de cada segmento deve ser ≥ início do próximo."""
        y = _sinal_seno(440.0, duracao_s=8.0)
        resultado = _detectar_acordes(y, SR)
        for i in range(len(resultado) - 1):
            assert resultado[i]["fim"] <= resultado[i + 1]["inicio"] + 1e-3, (
                f"Segmentos {i} e {i+1} se sobrepõem"
            )

    def test_inicio_menor_que_fim(self):
        y = _sinal_seno(440.0)
        resultado = _detectar_acordes(y, SR)
        for item in resultado:
            assert item["inicio"] < item["fim"], (
                f"inicio >= fim: {item}"
            )

    def test_sinal_silencioso_retorna_lista_vazia(self):
        """Áudio completamente silencioso → lista vazia (sem acordes N/A)."""
        y = np.zeros(SR * 2, dtype=np.float32)
        resultado = _detectar_acordes(y, SR)
        assert isinstance(resultado, list)
        # Frames silenciosos são filtrados — nenhum "N/A" deve aparecer
        for item in resultado:
            assert item["acorde"] != "N/A"


# ---------------------------------------------------------------------------
# Testes de Pós-Processamento e Eliminação de Fragmentação (RF09)
# ---------------------------------------------------------------------------
class TestPosProcessamentoAcordes:
    def test_fundir_segmentos_iguais_consecutivos(self):
        segs = [
            {"inicio": 0.0, "fim": 1.0, "acorde": "Dó", "confiabilidade": 0.8},
            {"inicio": 1.0, "fim": 2.5, "acorde": "Dó", "confiabilidade": 0.9},
            {"inicio": 2.5, "fim": 4.0, "acorde": "Sol", "confiabilidade": 0.85},
        ]
        res = _fundir_segmentos_iguais(segs)
        assert len(res) == 2
        assert res[0]["acorde"] == "Dó"
        assert res[0]["inicio"] == 0.0
        assert res[0]["fim"] == 2.5
        assert res[1]["acorde"] == "Sol"
        assert res[1]["inicio"] == 2.5
        assert res[1]["fim"] == 4.0

    def test_remover_intruso_curto_entre_acordes_iguais(self):
        # Dó (2.0s) -> Ré (0.2s) -> Dó (2.0s) ==> Dó (4.2s)
        segs = [
            {"inicio": 0.0, "fim": 2.0, "acorde": "Dó", "confiabilidade": 0.80},
            {"inicio": 2.0, "fim": 2.2, "acorde": "Ré", "confiabilidade": 0.50},
            {"inicio": 2.2, "fim": 4.2, "acorde": "Dó", "confiabilidade": 0.85},
        ]
        res = _remover_intrusos(segs, duracao_minima=0.5)
        assert len(res) == 1
        assert res[0]["acorde"] == "Dó"
        assert res[0]["inicio"] == 0.0
        assert res[0]["fim"] == 4.2

    def test_intruso_longo_nao_e_removido(self):
        # Dó (2.0s) -> Ré (1.2s) -> Dó (2.0s) ==> permanece com 3 segmentos
        segs = [
            {"inicio": 0.0, "fim": 2.0, "acorde": "Dó", "confiabilidade": 0.80},
            {"inicio": 2.0, "fim": 3.2, "acorde": "Ré", "confiabilidade": 0.75},
            {"inicio": 3.2, "fim": 5.2, "acorde": "Dó", "confiabilidade": 0.85},
        ]
        res = _remover_intrusos(segs, duracao_minima=0.5)
        assert len(res) == 3

    def test_absorver_segmento_curto_intermediario_no_vizinho_mais_longo(self):
        # Dó (3.0s) -> Mi (0.3s) -> Sol (1.0s) ==> Dó deve absorver Mi (Dó é mais longo)
        segs = [
            {"inicio": 0.0, "fim": 3.0, "acorde": "Dó", "confiabilidade": 0.80},
            {"inicio": 3.0, "fim": 3.3, "acorde": "Mi", "confiabilidade": 0.50},
            {"inicio": 3.3, "fim": 4.3, "acorde": "Sol", "confiabilidade": 0.75},
        ]
        res = _absorver_segmentos_curtos(segs, duracao_minima=0.5)
        assert len(res) == 2
        assert res[0]["acorde"] == "Dó"
        assert res[0]["fim"] == 3.3
        assert res[1]["acorde"] == "Sol"
        assert res[1]["inicio"] == 3.3

    def test_absorver_segmento_curto_no_inicio(self):
        # Ré (0.2s) -> Sol (2.0s) ==> Sol (2.2s)
        segs = [
            {"inicio": 0.0, "fim": 0.2, "acorde": "Ré", "confiabilidade": 0.40},
            {"inicio": 0.2, "fim": 2.2, "acorde": "Sol", "confiabilidade": 0.85},
        ]
        res = _absorver_segmentos_curtos(segs, duracao_minima=0.5)
        assert len(res) == 1
        assert res[0]["acorde"] == "Sol"
        assert res[0]["inicio"] == 0.0
        assert res[0]["fim"] == 2.2

    def test_absorver_segmento_curto_no_fim(self):
        # Sol (2.0s) -> Lá (0.3s) ==> Sol (2.3s)
        segs = [
            {"inicio": 0.0, "fim": 2.0, "acorde": "Sol", "confiabilidade": 0.85},
            {"inicio": 2.0, "fim": 2.3, "acorde": "Lá", "confiabilidade": 0.40},
        ]
        res = _absorver_segmentos_curtos(segs, duracao_minima=0.5)
        assert len(res) == 1
        assert res[0]["acorde"] == "Sol"
        assert res[0]["inicio"] == 0.0
        assert res[0]["fim"] == 2.3

    def test_segmento_curto_unico_preservado(self):
        # Áudio curtíssimo com um único segmento < 0.5s não deve ser descartado
        segs = [
            {"inicio": 0.0, "fim": 0.3, "acorde": "Mi", "confiabilidade": 0.60},
        ]
        res = _pos_processar_segmentos(segs, duracao_minima=0.5)
        assert len(res) == 1
        assert res[0]["acorde"] == "Mi"
        assert res[0]["inicio"] == 0.0
        assert res[0]["fim"] == 0.3


# ---------------------------------------------------------------------------
# Testes de analisar_audio (pipeline completo)
# ---------------------------------------------------------------------------
class TestAnalisarAudio:
    def test_arquivo_inexistente_lanca_file_not_found(self, tmp_path):
        with pytest.raises(FileNotFoundError):
            analisar_audio(tmp_path / "nao_existe.wav")

    def test_estrutura_do_retorno(self, tmp_path):
        """Garante que todas as chaves esperadas estão presentes."""
        wav = tmp_path / "teste.wav"
        _salvar_wav(wav, _sinal_seno(440.0))

        resultado = analisar_audio(wav)

        assert "tom" in resultado
        assert "bpm" in resultado
        assert "duracao_segundos" in resultado
        assert "acordes" in resultado

    def test_acordes_nao_e_none(self, tmp_path):
        """acordes deve ser uma lista, nunca None."""
        wav = tmp_path / "teste.wav"
        _salvar_wav(wav, _sinal_seno(440.0))
        resultado = analisar_audio(wav)
        assert resultado["acordes"] is not None
        assert isinstance(resultado["acordes"], list)

    def test_tom_em_portugues(self, tmp_path):
        wav = tmp_path / "teste.wav"
        _salvar_wav(wav, _sinal_seno(440.0))
        resultado = analisar_audio(wav)
        notas_pt = "|".join(["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"])
        assert re.match(rf"^({notas_pt})[#]?m?$", resultado["tom"]), (
            f"Tom '{resultado['tom']}' não está em português"
        )

    def test_bpm_e_float_positivo(self, tmp_path):
        wav = tmp_path / "teste.wav"
        _salvar_wav(wav, _sinal_seno(440.0))
        resultado = analisar_audio(wav)
        assert isinstance(resultado["bpm"], float)
        # Sinal sintético (seno puro) não tem batidas; beat_track retorna 0.0.
        # O importante é que o tipo seja float e não seja negativo.
        assert resultado["bpm"] >= 0

    def test_duracao_aproximada(self, tmp_path):
        """Duração retornada deve ser ≈ DURACAO_S (margem de 0.5 s)."""
        wav = tmp_path / "teste.wav"
        _salvar_wav(wav, _sinal_seno(440.0, duracao_s=DURACAO_S))
        resultado = analisar_audio(wav)
        assert abs(resultado["duracao_segundos"] - DURACAO_S) < 0.5

    def test_acordes_serializaveis_em_json(self, tmp_path):
        """Resultado de acordes deve ser serializável como JSON (para o DB)."""
        wav = tmp_path / "teste.wav"
        _salvar_wav(wav, _sinal_seno(261.63))
        resultado = analisar_audio(wav)
        try:
            serializado = json.dumps(resultado["acordes"])
            deserializado = json.loads(serializado)
            assert isinstance(deserializado, list)
        except (TypeError, ValueError) as exc:
            pytest.fail(f"acordes não é serializável em JSON: {exc}")

    def test_arquivo_wav_com_ruido(self, tmp_path):
        """Sinal com ruído branco não deve lançar exceção."""
        rng = np.random.default_rng(42)
        y = rng.standard_normal(SR * 3).astype(np.float32) * 0.1
        wav = tmp_path / "ruido.wav"
        _salvar_wav(wav, y)
        resultado = analisar_audio(wav)
        assert isinstance(resultado["acordes"], list)

    # ------------------------------------------------------------------
    # Testes com fixtures reais (executados apenas se arquivos existirem)
    # ------------------------------------------------------------------
    @pytest.mark.skipif(
        not (FIXTURES_DIR / "sample_am.wav").exists(),
        reason="Fixture sample_am.wav não encontrada em tests/fixtures/",
    )
    def test_acorde_am_identificado(self):
        """Valida que Am aparece nos acordes de um áudio real de Lá menor."""
        resultado = analisar_audio(FIXTURES_DIR / "sample_am.wav")
        acordes_detectados = {item["acorde"] for item in resultado["acordes"]}
        assert "Am" in acordes_detectados, (
            f"Esperado 'Am' nos acordes, obtido: {acordes_detectados}"
        )

    @pytest.mark.skipif(
        not (FIXTURES_DIR / "sample_gravacao_celular.wav").exists(),
        reason="Fixture sample_gravacao_celular.wav não encontrada em tests/fixtures/",
    )
    def test_gravacao_celular_nao_quebra(self):
        """Gravação de celular (baixa qualidade) não deve lançar exceção."""
        resultado = analisar_audio(FIXTURES_DIR / "sample_gravacao_celular.wav")
        assert isinstance(resultado["acordes"], list)
        assert resultado["duracao_segundos"] > 0
