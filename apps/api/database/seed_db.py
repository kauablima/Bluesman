import bcrypt
from .connection import SessionLocal
from .models import Usuario

def hash_senha(senha: str) -> str:
    return bcrypt.hashpw(senha.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

db = SessionLocal()

usuarios_teste = [
    Usuario(
        nome="Maranhão Teste",
        email="maranhao@teste.com",
        senha_hash=hash_senha("senha123"),
        instrumento_principal="violão",
        nivel_maestria="intermediário",
    ),
    Usuario(
        nome="Ariel Teste",
        email="ariel@teste.com",
        senha_hash=hash_senha("senha123"),
        instrumento_principal="piano",
        nivel_maestria="avançado",
    ),
]

db.add_all(usuarios_teste)
db.commit()
db.close()

print("Banco populado com usuários de teste.")