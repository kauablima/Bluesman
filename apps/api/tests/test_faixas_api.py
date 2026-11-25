"""
Testes de contrato e endpoints da API para RF12.

Cobre:
1. Contrato da análise de acordes (GET /faixas/{id_faixa}/analise):
   - Campos inicio e fim em segundos (float).
   - Tipos dos campos acorde e confiabilidade.
   - Consistência temporal dos segmentos.
   - Reutilização direta da tabela analises persistida.
2. Endpoint de streaming de áudio (GET /faixas/{id_faixa}/audio):
   - Status 200 e Content-Type correto para WAV e MP3.
   - Autenticação via Header Bearer e via Query Parameter (?token=...).
   - Suporte a HTTP Range Requests (206 Partial Content).
   - Casos de erro: 401 (não autenticado), 404 (faixa inexistente, áudio ausente no disco, acesso não autorizado).
3. Background task de persistência:
   - _processar_metadados popula tanto faixas quanto analises com JSON válido.
"""
from __future__ import annotations

import json
import sys
import uuid
from pathlib import Path

# Garante acesso à raiz da API
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from main import app
from database.connection import Base
from database.models import Usuario, Faixa, Analise
from depedencies import get_db
from core.security import criar_access_token
from models.faixa import _processar_metadados


# ---------------------------------------------------------------------------
# Fixtures de banco de dados em memória e TestClient
# ---------------------------------------------------------------------------

@pytest.fixture(scope="function")
def db_session(tmp_path):
    """Cria um banco SQLite temporário isolado para cada teste."""
    db_file = tmp_path / f"test_{uuid.uuid4().hex}.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    # Migração compassos se necessário
    with engine.connect() as conn:
        res = conn.exec_driver_sql("PRAGMA table_info(analises)").fetchall()
        cols = [r[1] for r in res]
        if "compassos" not in cols:
            conn.exec_driver_sql("ALTER TABLE analises ADD COLUMN compassos TEXT DEFAULT '[]'")

    session = TestingSessionLocal()
    try:
        yield session, TestingSessionLocal
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="function")
def client(db_session):
    """Cliente HTTP com injeção do banco temporário."""
    session, session_factory = db_session

    def override_get_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    try:
        yield test_client, session
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def usuario_teste(db_session):
    """Cria um usuário padrão no banco e retorna seu objeto e token JWT."""
    session, _ = db_session
    user = Usuario(
        nome="Musico Teste",
        email=f"musico_{uuid.uuid4().hex[:8]}@bluesman.com",
        senha_hash="hash_dummy",
        instrumento_principal="violão",
        nivel_maestria="intermediario",
    )
    session.add(user)
    session.commit()
    session.refresh(user)

    token = criar_access_token(dados={"sub": str(user.id_usuario), "email": user.email})
    return user, token


@pytest.fixture
def outro_usuario_teste(db_session):
    """Cria um segundo usuário para testes de isolamento de dados."""
    session, _ = db_session
    user = Usuario(
        nome="Outro Musico",
        email=f"outro_{uuid.uuid4().hex[:8]}@bluesman.com",
        senha_hash="hash_dummy",
        instrumento_principal="piano",
        nivel_maestria="avancado",
    )
    session.add(user)
    session.commit()
    session.refresh(user)

    token = criar_access_token(dados={"sub": str(user.id_usuario), "email": user.email})
    return user, token


# ---------------------------------------------------------------------------
# Testes do Contrato de Análise (GET /faixas/{id}/analise)
# ---------------------------------------------------------------------------

class TestContratoAnalise:
    def test_analise_retorna_tempos_inicio_fim_em_segundos(self, client, usuario_teste, tmp_path):
        """Verifica se a API retorna inicio e fim como float em segundos para cada acorde."""
        test_client, session = client
        user, token = usuario_teste

        # Cria arquivo fake no disco
        audio_file = tmp_path / "song.mp3"
        audio_file.write_bytes(b"dummy mp3 data")

        acordes_exemplo = [
            {"inicio": 0.0, "fim": 2.5, "acorde": "Am", "confiabilidade": 0.92},
            {"inicio": 2.5, "fim": 5.0, "acorde": "Dm", "confiabilidade": 0.88},
            {"inicio": 5.0, "fim": 7.55, "acorde": "E7", "confiabilidade": 0.85},
        ]

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="song.mp3",
            caminho_arquivo=str(audio_file),
            instrumento="violão",
            formato="mp3",
            status="processado",
            tom="Am",
            bpm=120.0,
            duracao_segundos=7.55,
            acordes=json.dumps(acordes_exemplo),
        )
        session.add(faixa)
        session.commit()
        session.refresh(faixa)

        analise = Analise(
            id_faixa=faixa.id_faixa,
            tom="Am",
            bpm=120.0,
            duracao_segundos=7.55,
            acordes=json.dumps(acordes_exemplo),
        )
        session.add(analise)
        session.commit()

        # Requisição autenticada
        resp = test_client.get(
            f"/faixas/{faixa.id_faixa}/analise",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200
        dados = resp.json()

        # Contrato de campos no nível da resposta
        assert dados["id_faixa"] == faixa.id_faixa
        assert dados["instrumento"] == "violão"
        assert dados["tom"] == "Am"
        assert dados["bpm"] == 120.0
        assert dados["duracao_segundos"] == 7.55
        assert dados["status"] == "processado"
        assert isinstance(dados["acordes"], list)
        assert len(dados["acordes"]) == 3

        # Validação estrita do contrato de cada acorde (RF12)
        tempo_anterior = 0.0
        for item in dados["acordes"]:
            assert "inicio" in item
            assert "fim" in item
            assert "acorde" in item
            assert "confiabilidade" in item

            assert isinstance(item["inicio"], (int, float))
            assert isinstance(item["fim"], (int, float))
            assert isinstance(item["acorde"], str)

            # Invariantes temporais
            assert item["inicio"] >= 0.0
            assert item["fim"] >= item["inicio"]
            assert item["inicio"] >= tempo_anterior
            assert item["fim"] <= dados["duracao_segundos"] + 0.1

            tempo_anterior = item["inicio"]

    def test_analise_requer_autenticacao(self, client):
        test_client, _ = client
        resp = test_client.get("/faixas/1/analise")
        assert resp.status_code == 401

    def test_analise_nao_permite_acesso_a_faixa_de_outro_usuario(self, client, usuario_teste, outro_usuario_teste, tmp_path):
        test_client, session = client
        user1, _ = usuario_teste
        _, token2 = outro_usuario_teste

        audio_file = tmp_path / "privado.mp3"
        audio_file.write_bytes(b"dados")

        faixa = Faixa(
            id_usuario=user1.id_usuario,
            nome_arquivo="privado.mp3",
            caminho_arquivo=str(audio_file),
            instrumento="piano",
            formato="mp3",
            status="processado",
        )
        session.add(faixa)
        session.commit()

        resp = test_client.get(
            f"/faixas/{faixa.id_faixa}/analise",
            headers={"Authorization": f"Bearer {token2}"},
        )
        assert resp.status_code == 404


# ---------------------------------------------------------------------------
# Testes do Endpoint de Áudio (GET /faixas/{id}/audio)
# ---------------------------------------------------------------------------

class TestEndpointAudio:
    def test_obter_audio_sucesso_com_header_bearer(self, client, usuario_teste, tmp_path):
        """Streaming de arquivo MP3 com autenticação Bearer padrão."""
        test_client, session = client
        user, token = usuario_teste

        conteudo_original = b"RIFF1234WAVEfmt mock_audio_payload"
        arquivo = tmp_path / "faixa_teste.wav"
        arquivo.write_bytes(conteudo_original)

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="faixa_teste.wav",
            caminho_arquivo=str(arquivo),
            instrumento="violão",
            formato="wav",
            status="processado",
        )
        session.add(faixa)
        session.commit()

        resp = test_client.get(
            f"/faixas/{faixa.id_faixa}/audio",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("audio/wav")
        assert resp.content == conteudo_original

    def test_obter_audio_sucesso_com_query_token(self, client, usuario_teste, tmp_path):
        """Streaming de MP3 usando ?token=... (útil para tags nativas <audio src>)."""
        test_client, session = client
        user, token = usuario_teste

        conteudo_mp3 = b"\xff\xfb\x90\x44" + b"\x00" * 100
        arquivo = tmp_path / "musica.mp3"
        arquivo.write_bytes(conteudo_mp3)

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="musica.mp3",
            caminho_arquivo=str(arquivo),
            instrumento="violão",
            formato="mp3",
            status="processado",
        )
        session.add(faixa)
        session.commit()

        # Sem header Authorization, passando token como query param
        resp = test_client.get(f"/faixas/{faixa.id_faixa}/audio?token={token}")
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("audio/mpeg")
        assert resp.content == conteudo_mp3

    def test_obter_audio_suporte_range_requests(self, client, usuario_teste, tmp_path):
        """Garante suporte a Range Requests (HTTP 206) para avanço/retrocesso (seek) no player."""
        test_client, session = client
        user, token = usuario_teste

        conteudo = bytes(range(256)) * 10  # 2560 bytes
        arquivo = tmp_path / "longo.mp3"
        arquivo.write_bytes(conteudo)

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="longo.mp3",
            caminho_arquivo=str(arquivo),
            instrumento="piano",
            formato="mp3",
            status="processado",
        )
        session.add(faixa)
        session.commit()

        # Solicita intervalo de bytes 100 a 199
        resp = test_client.get(
            f"/faixas/{faixa.id_faixa}/audio",
            headers={
                "Authorization": f"Bearer {token}",
                "Range": "bytes=100-199",
            },
        )
        assert resp.status_code == 206
        assert len(resp.content) == 100
        assert resp.content == conteudo[100:200]
        assert "content-range" in resp.headers
        assert resp.headers["content-range"].startswith("bytes 100-199/")

    def test_obter_audio_404_quando_arquivo_fisico_ausente(self, client, usuario_teste, tmp_path):
        test_client, session = client
        user, token = usuario_teste

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="fantasma.mp3",
            caminho_arquivo=str(tmp_path / "nao_existe.mp3"),
            instrumento="violão",
            formato="mp3",
            status="processado",
        )
        session.add(faixa)
        session.commit()

        resp = test_client.get(
            f"/faixas/{faixa.id_faixa}/audio",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 404
        assert "não encontrado no servidor" in resp.json()["detail"]

    def test_obter_audio_404_quando_faixa_pertence_a_outro_usuario(self, client, usuario_teste, outro_usuario_teste, tmp_path):
        test_client, session = client
        user1, _ = usuario_teste
        _, token2 = outro_usuario_teste

        arquivo = tmp_path / "segredo.wav"
        arquivo.write_bytes(b"RIFF secret")

        faixa = Faixa(
            id_usuario=user1.id_usuario,
            nome_arquivo="segredo.wav",
            caminho_arquivo=str(arquivo),
            instrumento="piano",
            formato="wav",
            status="processado",
        )
        session.add(faixa)
        session.commit()

        resp = test_client.get(
            f"/faixas/{faixa.id_faixa}/audio",
            headers={"Authorization": f"Bearer {token2}"},
        )
        assert resp.status_code == 404


# ---------------------------------------------------------------------------
# Teste da Background Task de Persistência (_processar_metadados)
# ---------------------------------------------------------------------------

class TestProcessarMetadadosBackground:
    def test_processar_metadados_persiste_em_analises(self, db_session, monkeypatch, tmp_path):
        """Verifica se a tarefa em background persiste os metadados e acordes na tabela analises."""
        session, session_factory = db_session

        user = Usuario(
            nome="User BG",
            email="bg@bluesman.com",
            senha_hash="dummy",
            instrumento_principal="violão",
            nivel_maestria="iniciante",
        )
        session.add(user)
        session.commit()

        fake_audio = tmp_path / "bg_test.mp3"
        fake_audio.write_bytes(b"dummy")

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="bg_test.mp3",
            caminho_arquivo=str(fake_audio),
            instrumento="violão",
            formato="mp3",
            status="enviado",
        )
        session.add(faixa)
        session.commit()
        session.refresh(faixa)

        # Mock da função pesada analisar_audio
        acordes_mock = [
            {"inicio": 0.0, "fim": 3.0, "acorde": "C", "confiabilidade": 0.95},
            {"inicio": 3.0, "fim": 6.0, "acorde": "G", "confiabilidade": 0.91},
        ]
        monkeypatch.setattr(
            "models.faixa.analisar_audio",
            lambda caminho: {
                "tom": "C",
                "bpm": 100.0,
                "duracao_segundos": 6.0,
                "acordes": acordes_mock,
                "compassos": [],
            },
        )

        # Executa a background task
        _processar_metadados(faixa.id_faixa, faixa.caminho_arquivo, session_factory)

        # Verifica resultados no banco
        session.expire_all()
        faixa_atualizada = session.query(Faixa).filter(Faixa.id_faixa == faixa.id_faixa).first()
        assert faixa_atualizada.status == "processado"
        assert faixa_atualizada.tom == "C"
        assert faixa_atualizada.bpm == 100.0

        # Verifica que faixa.acordes é um JSON válido
        acordes_faixa = json.loads(faixa_atualizada.acordes)
        assert len(acordes_faixa) == 2
        assert acordes_faixa[0]["inicio"] == 0.0
        assert acordes_faixa[0]["fim"] == 3.0

        # Verifica que o registro em Analise foi criado e persistido
        analise = session.query(Analise).filter(Analise.id_faixa == faixa.id_faixa).first()
        assert analise is not None
        assert analise.tom == "C"
        assert analise.bpm == 100.0
        assert analise.duracao_segundos == 6.0
        acordes_analise = json.loads(analise.acordes)
        assert len(acordes_analise) == 2
        assert acordes_analise[1]["acorde"] == "G"

    def test_processar_metadados_erro_faz_rollback_e_marca_status_erro(self, db_session, monkeypatch, tmp_path):
        """Se ocorrer falha na análise, deve atualizar status para 'erro' sem travar em 'processando'."""
        session, session_factory = db_session

        user = Usuario(
            nome="User Erro",
            email="erro@bluesman.com",
            senha_hash="dummy",
            instrumento_principal="piano",
            nivel_maestria="iniciante",
        )
        session.add(user)
        session.commit()

        fake_audio = tmp_path / "corrompido.mp3"
        fake_audio.write_bytes(b"corrupted")

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="corrompido.mp3",
            caminho_arquivo=str(fake_audio),
            instrumento="piano",
            formato="mp3",
            status="enviado",
        )
        session.add(faixa)
        session.commit()
        session.refresh(faixa)

        def _falhar(_caminho):
            raise RuntimeError("Erro simulado ao decodificar áudio")

        monkeypatch.setattr("models.faixa.analisar_audio", _falhar)

        _processar_metadados(faixa.id_faixa, faixa.caminho_arquivo, session_factory)

        session.expire_all()
        faixa_atualizada = session.query(Faixa).filter(Faixa.id_faixa == faixa.id_faixa).first()
        assert faixa_atualizada.status == "erro"
        assert faixa_atualizada.tom is None
        assert faixa_atualizada.bpm is None
        assert faixa_atualizada.duracao_segundos is None


# ---------------------------------------------------------------------------
# Testes do Endpoint de Histórico (GET /faixas) — Card 49
# ---------------------------------------------------------------------------

class TestHistoricoFaixas:
    def test_listar_faixas_retorna_tom_bpm_duracao_para_faixas_analisadas(self, client, usuario_teste, tmp_path):
        """GET /faixas deve devolver tom, bpm e duracao_segundos preenchidos para faixas analisadas."""
        test_client, session = client
        user, token = usuario_teste

        arquivo = tmp_path / "analisada.mp3"
        arquivo.write_bytes(b"dummy")

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="analisada.mp3",
            caminho_arquivo=str(arquivo),
            instrumento="violão",
            formato="mp3",
            status="processado",
            tom="Lám",
            bpm=118.5,
            duracao_segundos=240.3,
            acordes="[]",
        )
        session.add(faixa)
        session.commit()

        resp = test_client.get(
            "/faixas",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200
        lista = resp.json()
        assert len(lista) == 1

        item = lista[0]
        assert item["id_faixa"] == faixa.id_faixa
        assert item["tom"] == "Lám"
        assert item["bpm"] == 118.5
        assert item["duracao_segundos"] == 240.3
        assert isinstance(item["tom"], str)
        assert isinstance(item["bpm"], float)
        assert isinstance(item["duracao_segundos"], float)

    def test_listar_faixas_retorna_nulo_para_faixas_antigas_sem_analise(self, client, usuario_teste, tmp_path):
        """Faixas antigas sem tom, bpm ou duracao_segundos devem retornar null sem erro."""
        test_client, session = client
        user, token = usuario_teste

        arquivo = tmp_path / "antiga.wav"
        arquivo.write_bytes(b"RIFF")

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="antiga.wav",
            caminho_arquivo=str(arquivo),
            instrumento="piano",
            formato="wav",
            status="enviado",
            tom=None,
            bpm=None,
            duracao_segundos=None,
            acordes=None,
        )
        session.add(faixa)
        session.commit()

        resp = test_client.get(
            "/faixas",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200
        lista = resp.json()
        assert len(lista) == 1

        item = lista[0]
        assert item["id_faixa"] == faixa.id_faixa
        assert item["tom"] is None
        assert item["bpm"] is None
        assert item["duracao_segundos"] is None

    def test_listar_faixas_faz_fallback_para_analises_quando_faixa_nula(self, client, usuario_teste, tmp_path):
        """Se a tabela faixas estiver sem metadados mas existir registro em analises, usa os valores da análise."""
        test_client, session = client
        user, token = usuario_teste

        arquivo = tmp_path / "dessincronizada.mp3"
        arquivo.write_bytes(b"dummy")

        faixa = Faixa(
            id_usuario=user.id_usuario,
            nome_arquivo="dessincronizada.mp3",
            caminho_arquivo=str(arquivo),
            instrumento="violão",
            formato="mp3",
            status="processado",
            tom=None,
            bpm=None,
            duracao_segundos=None,
        )
        session.add(faixa)
        session.commit()
        session.refresh(faixa)

        analise = Analise(
            id_faixa=faixa.id_faixa,
            tom="Sol#m",
            bpm=99.38,
            duracao_segundos=10.58,
            acordes="[]",
        )
        session.add(analise)
        session.commit()

        resp = test_client.get(
            "/faixas",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200
        lista = resp.json()
        assert len(lista) == 1

        item = lista[0]
        assert item["tom"] == "Sol#m"
        assert item["bpm"] == 99.38
        assert item["duracao_segundos"] == 10.58

    def test_listar_faixas_requer_autenticacao_e_isola_usuarios(self, client, usuario_teste, outro_usuario_teste, tmp_path):
        test_client, session = client
        user1, token1 = usuario_teste
        _, token2 = outro_usuario_teste

        assert test_client.get("/faixas").status_code == 401

        arquivo = tmp_path / "user1.mp3"
        arquivo.write_bytes(b"dummy")

        faixa = Faixa(
            id_usuario=user1.id_usuario,
            nome_arquivo="user1.mp3",
            caminho_arquivo=str(arquivo),
            instrumento="violão",
            formato="mp3",
            status="processado",
            tom="Dó",
            bpm=110.0,
            duracao_segundos=120.0,
        )
        session.add(faixa)
        session.commit()

        resp_u1 = test_client.get("/faixas", headers={"Authorization": f"Bearer {token1}"})
        assert resp_u1.status_code == 200
        assert len(resp_u1.json()) == 1

        resp_u2 = test_client.get("/faixas", headers={"Authorization": f"Bearer {token2}"})
        assert resp_u2.status_code == 200
        assert resp_u2.json() == []

