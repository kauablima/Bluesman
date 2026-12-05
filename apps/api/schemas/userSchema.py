from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr


class LoginRequest(BaseModel):
    email: EmailStr
    senha: str


class RegisterRequest(BaseModel):
    nome: str
    email: EmailStr
    senha: str
    instrumento_principal: str
    nivel_maestria: str


class PlanoResumo(BaseModel):
    codigo: str
    nome: str


class ConsumoUsuarioResponse(BaseModel):
    plano: PlanoResumo
    usados: int
    limite: int
    restantes: int
    em_processamento: int = 0
    competencia: str
    renova_em: datetime


class UsuarioResponse(BaseModel):
    id_usuario: int
    nome: str
    email: str
    instrumento_principal: str
    nivel_maestria: str
    plano_codigo: str = "gratuito"

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioResponse


class PerfilUpdateRequest(BaseModel):
    email: Optional[EmailStr] = None
    senha: Optional[str] = None