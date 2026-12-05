from typing import Generator, Optional
from fastapi import Depends, HTTPException, Query, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from sqlalchemy.orm import Session

from database.connection import SessionLocal
from database.models import Usuario
from core.security import SECRET_KEY, ALGORITHM

http_bearer = HTTPBearer(auto_error=False)

def get_db() -> Generator[Session, None, None]:
    """Cria e encerra a sessão com o banco SQLite a cada requisição."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(http_bearer),
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db)
) -> Usuario:
    """Valida o token JWT no cabeçalho Authorization ou query param e retorna o usuário logado."""
    credenciais_invalidas = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciais inválidas ou token expirado",
        headers={"WWW-Authenticate": "Bearer"},
    )
    raw_token = credentials.credentials if credentials else token
    if not raw_token:
        raise credenciais_invalidas

    try:
        payload = jwt.decode(raw_token, SECRET_KEY, algorithms=[ALGORITHM])
        id_usuario = payload.get("sub")
        if id_usuario is None:
            raise credenciais_invalidas
        id_usuario = int(id_usuario)
    except (jwt.PyJWTError, ValueError):
        raise credenciais_invalidas

    usuario = db.query(Usuario).filter(Usuario.id_usuario == id_usuario).first()
    if usuario is None:
        raise credenciais_invalidas

    return usuario