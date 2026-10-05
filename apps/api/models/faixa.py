from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database.models import Usuario, Faixa
from ..depedencies import get_db, get_current_user
from ..schemas.faixaSchema import FaixaResponse

router = APIRouter(prefix="/faixas", tags=["Faixas"])

@router.get("", response_model=List[FaixaResponse])
def listar_faixas(
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return (
        db.query(Faixa)
        .filter(Faixa.id_usuario == usuario_atual.id_usuario)
        .order_by(Faixa.criado_em.desc())
        .all()
    )