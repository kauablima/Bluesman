from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database.connection import Base


class Usuario(Base):
    __tablename__ = "usuarios"

    id_usuario = Column(Integer, primary_key=True, autoincrement=True)
    nome = Column(String(50), nullable=False)
    email = Column(String(250), unique=True, nullable=False)
    senha_hash = Column(String(100), nullable=False)
    instrumento_principal = Column(String(100), nullable=False)
    nivel_maestria = Column(String(50), nullable=False)

    faixas = relationship("Faixa", back_populates="usuario")


class Faixa(Base):
    __tablename__ = "faixas"

    id_faixa = Column(Integer, primary_key=True, autoincrement=True)
    id_usuario = Column(Integer, ForeignKey("usuarios.id_usuario"), nullable=False)
    nome_arquivo = Column(String(255), nullable=False)
    caminho_arquivo = Column(String(500), nullable=False)
    instrumento = Column(String(30), nullable=False, default="violão")
    formato = Column(String(10), nullable=False)
    status = Column(String(30), nullable=False, default="enviado")
    criado_em = Column(DateTime(timezone=True), server_default=func.now())

    usuario = relationship("Usuario", back_populates="faixas")
