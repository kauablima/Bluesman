from sqlalchemy import Column, Integer, String
from .connection import Base

class Usuario(Base):
    __tablename__ = "usuarios"

    id_usuario = Column(Integer, primary_key=True, autoincrement=True)
    nome = Column(String(50), nullable=False)
    email = Column(String(250), unique=True, nullable=False)
    senha_hash = Column(String(100), nullable=False)
    instrumento_principal = Column(String(100), nullable=False)
    nivel_maestria = Column(String(50), nullable=False)