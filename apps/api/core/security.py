from datetime import datetime, timedelta, timezone
import jwt
import bcrypt

SECRET_KEY = "sua_chave_secreta_super_segura_aqui"  # Recomendado ler de variável de ambiente (.env)
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 horas de sessão

def verificar_senha(senha_plana: str, senha_hash: str) -> bool:
    return bcrypt.checkpw(
        senha_plana.encode("utf-8"),
        senha_hash.encode("utf-8")
    )

def criar_access_token(dados: dict, expires_delta: timedelta | None = None) -> str:
    payload = dados.copy()
    agora = datetime.now(timezone.utc)

    if expires_delta:
        expiracao = agora + expires_delta
    else:
        expiracao = agora + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)

    payload.update({"exp": expiracao, "iat": agora})
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    return token