from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime

from .connection import Base


class Usuario(Base):
    __tablename__ = "usuarios"

    id_usuario = Column(Integer, primary_key=True, autoincrement=True)
    nome = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    senha_hash = Column(String, nullable=False)
    instrumento_principal = Column(String, nullable=True)
    nivel_maestria = Column(String, nullable=True)

    faixas = relationship("Faixa", back_populates="usuario")


class Faixa(Base):
    __tablename__ = "faixas"

    id_faixa = Column(Integer, primary_key=True, autoincrement=True)
    id_usuario = Column(Integer, ForeignKey("usuarios.id_usuario"), nullable=False)
    nome_arquivo = Column(String, nullable=False)
    formato = Column(String, nullable=False)
    status = Column(String, nullable=False, default="pendente")
    criado_em = Column(DateTime, default=datetime.utcnow)

    usuario = relationship("Usuario", back_populates="faixas")