from sqlalchemy import Boolean, Column, Integer, Float, String, Text, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database.connection import Base


class Plano(Base):
    __tablename__ = "planos"

    codigo = Column(String(30), primary_key=True)
    nome = Column(String(60), nullable=False)
    limite_mensal = Column(Integer, nullable=False)
    padrao = Column(Boolean, nullable=False, default=False)
    ativo = Column(Boolean, nullable=False, default=True)

    usuarios = relationship("Usuario", back_populates="plano")


class Usuario(Base):
    __tablename__ = "usuarios"

    id_usuario = Column(Integer, primary_key=True, autoincrement=True)
    nome = Column(String(50), nullable=False)
    email = Column(String(250), unique=True, nullable=False)
    senha_hash = Column(String(100), nullable=False)
    instrumento_principal = Column(String(100), nullable=False)
    nivel_maestria = Column(String(50), nullable=False)
    plano_codigo = Column(
        String(30),
        ForeignKey("planos.codigo"),
        nullable=False,
        default="gratuito",
        server_default="gratuito",
    )

    plano = relationship("Plano", back_populates="usuarios")
    faixas = relationship("Faixa", back_populates="usuario")
    consumos = relationship("ConsumoMensal", back_populates="usuario", cascade="all, delete-orphan")


class ConsumoMensal(Base):
    __tablename__ = "consumo_mensal"
    __table_args__ = (
        UniqueConstraint("id_usuario", "competencia", name="uq_consumo_usuario_competencia"),
    )

    id_consumo = Column(Integer, primary_key=True, autoincrement=True)
    id_usuario = Column(Integer, ForeignKey("usuarios.id_usuario"), nullable=False)
    competencia = Column(String(7), nullable=False)  # Formato YYYY-MM
    creditos_usados = Column(Integer, nullable=False, default=0)
    atualizado_em = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    usuario = relationship("Usuario", back_populates="consumos")


class Faixa(Base):
    __tablename__ = "faixas"

    id_faixa          = Column(Integer, primary_key=True, autoincrement=True)
    id_usuario        = Column(Integer, ForeignKey("usuarios.id_usuario"), nullable=False)
    nome_arquivo      = Column(String(255), nullable=False)
    caminho_arquivo   = Column(String(500), nullable=False)
    instrumento       = Column(String(30), nullable=False, default="violão")
    formato           = Column(String(10), nullable=False)
    status            = Column(String(30), nullable=False, default="enviado")
    credito_consumido = Column(Boolean, nullable=False, default=False, server_default="0")
    competencia_referencia = Column(String(7), nullable=True)
    # --- metadados extraídos via librosa (RF10) ---
    tom               = Column(String(20), nullable=True)   # ex: "A minor", "C major"
    bpm               = Column(Float, nullable=True)
    duracao_segundos  = Column(Float, nullable=True)
    acordes           = Column(Text, nullable=True)          # JSON string; preenchido na transcrição
    criado_em         = Column(DateTime(timezone=True), server_default=func.now())

    usuario = relationship("Usuario", back_populates="faixas")
    analise = relationship("Analise", back_populates="faixa", uselist=False, cascade="all, delete-orphan")


class Analise(Base):
    __tablename__ = "analises"

    id_analise = Column(Integer, primary_key=True, autoincrement=True)
    id_faixa = Column(Integer, ForeignKey("faixas.id_faixa"), unique=True, nullable=False)
    tom = Column(String(30), nullable=True)
    bpm = Column(Float, nullable=True)
    duracao_segundos = Column(Float, nullable=True)
    acordes = Column(Text, nullable=False, default="[]")  # JSON: [{inicio, fim, acorde}]
    compassos = Column(Text, nullable=False, default="[]")  # JSON: [{numero, inicio, fim, acordes}]
    criado_em = Column(DateTime(timezone=True), server_default=func.now())

    faixa = relationship("Faixa", back_populates="analise")
