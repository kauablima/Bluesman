from pydantic import BaseModel, EmailStr
from typing import Optional
class LoginRequest(BaseModel):
    email: EmailStr
    senha: str

class RegisterRequest(BaseModel):
    nome: str
    email: EmailStr
    senha: str
    instrumento_principal: str
    nivel_maestria: str

class UsuarioResponse(BaseModel):
    id_usuario: int
    nome: str
    email: str
    instrumento_principal: str
    nivel_maestria: str

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioResponse

class PerfilUpdateRequest(BaseModel):
    email: Optional[EmailStr] = None
    senha: Optional[str] = None