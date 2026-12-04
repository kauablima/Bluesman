from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import bcrypt

from database.models import Usuario
from depedencies import get_db, get_current_user
from schemas.userSchema import (
    ConsumoUsuarioResponse,
    LoginRequest,
    PerfilUpdateRequest,
    RegisterRequest,
    TokenResponse,
    UsuarioResponse,
)
from core.security import verificar_senha, criar_access_token
from service.creditos import obter_plano_padrao_codigo, obter_resumo_consumo

router = APIRouter(prefix="/auth", tags=["Autenticação"])

@router.post("/login", response_model=TokenResponse)
def login(dados: LoginRequest, db: Session = Depends(get_db)):
    # 1. Busca usuário pelo e-mail
    usuario = db.query(Usuario).filter(Usuario.email == dados.email).first()

    # 2. Valida existência e compara o hash da senha
    if not usuario or not verificar_senha(dados.senha, usuario.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos."
        )

    # 3. Gera o token JWT inserindo o id do usuário como 'sub' (subject)
    access_token = criar_access_token(dados={"sub": str(usuario.id_usuario), "email": usuario.email})

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "usuario": usuario
    }

@router.post("/register", response_model=TokenResponse)
def register(dados: RegisterRequest, db: Session = Depends(get_db)):
    # 1. Verifica se e-mail já está cadastrado
    existente = db.query(Usuario).filter(Usuario.email == dados.email).first()
    if existente:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="E-mail já cadastrado."
        )

    # 2. Gera o hash da senha
    senha_hash = bcrypt.hashpw(dados.senha.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

    # 3. Cria e salva o novo usuário com o plano padrão configurado
    plano_padrao = obter_plano_padrao_codigo(db)
    novo_usuario = Usuario(
        nome=dados.nome,
        email=dados.email,
        senha_hash=senha_hash,
        instrumento_principal=dados.instrumento_principal,
        nivel_maestria=dados.nivel_maestria,
        plano_codigo=plano_padrao,
    )
    db.add(novo_usuario)
    db.commit()
    db.refresh(novo_usuario)

    # 4. Retorna token já logado
    access_token = criar_access_token(dados={"sub": str(novo_usuario.id_usuario), "email": novo_usuario.email})

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "usuario": novo_usuario
    }

@router.get("/me", response_model=UsuarioResponse)
def get_perfil(usuario_atual: Usuario = Depends(get_current_user)):
    return usuario_atual


@router.get("/me/consumo", response_model=ConsumoUsuarioResponse)
def get_consumo_usuario(
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retorna o plano atual, créditos usados, limite mensal, restantes e data de renovação."""
    return obter_resumo_consumo(db, usuario_atual)

@router.put("/me", response_model=UsuarioResponse)
def atualizar_perfil(
    dados: PerfilUpdateRequest,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if dados.email and dados.email != usuario_atual.email:
        existente = db.query(Usuario).filter(Usuario.email == dados.email).first()
        if existente:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="E-mail já cadastrado."
            )
        usuario_atual.email = dados.email

    if dados.senha:
        usuario_atual.senha_hash = bcrypt.hashpw(dados.senha.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

    db.commit()
    db.refresh(usuario_atual)
    return usuario_atual