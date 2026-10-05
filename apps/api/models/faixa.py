import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..database.models import Usuario, Faixa
from ..depedencies import get_db, get_current_user
from ..schemas.faixaSchema import FaixaResponse

router = APIRouter(prefix="/faixas", tags=["Faixas"])

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
FORMATOS_PERMITIDOS = {"mp3", "wav"}
INSTRUMENTOS = {"violao": "violão", "piano": "piano"}
MAX_ARQUIVOS = 5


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


@router.post("/upload", response_model=List[FaixaResponse], status_code=201)
async def enviar_faixas(
    arquivos: List[UploadFile] = File(...),
    instrumento: str = Form(...),
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if instrumento not in INSTRUMENTOS:
        raise HTTPException(status_code=400, detail="Instrumento inválido. Use violao ou piano.")

    if len(arquivos) > MAX_ARQUIVOS:
        raise HTTPException(
            status_code=400,
            detail=f"Máximo de {MAX_ARQUIVOS} arquivos por envio. Você enviou {len(arquivos)}."
        )

    # Valida todos os arquivos antes de gravar qualquer um e informa quais falharam
    invalidos = [
        arquivo.filename or "(sem nome)"
        for arquivo in arquivos
        if Path(arquivo.filename or "").suffix.lower().lstrip(".") not in FORMATOS_PERMITIDOS
    ]
    if invalidos:
        raise HTTPException(
            status_code=400,
            detail="Formato não suportado (use MP3 ou WAV): " + ", ".join(invalidos)
        )

    pasta = UPLOAD_DIR / str(usuario_atual.id_usuario)
    pasta.mkdir(parents=True, exist_ok=True)

    criadas = []
    for arquivo in arquivos:
        nome_original = Path(arquivo.filename).name
        formato = Path(nome_original).suffix.lower().lstrip(".")
        caminho = pasta / f"{uuid.uuid4().hex}_{nome_original}"
        caminho.write_bytes(await arquivo.read())

        faixa = Faixa(
            id_usuario=usuario_atual.id_usuario,
            nome_arquivo=nome_original,
            caminho_arquivo=str(caminho),
            instrumento=INSTRUMENTOS[instrumento],
            formato=formato,
            status="enviado",
        )
        db.add(faixa)
        criadas.append(faixa)

    db.commit()
    for faixa in criadas:
        db.refresh(faixa)
    return criadas


@router.delete("/{id_faixa}", status_code=204)
def deletar_faixa(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    faixa = (
        db.query(Faixa)
        .filter(Faixa.id_faixa == id_faixa, Faixa.id_usuario == usuario_atual.id_usuario)
        .first()
    )
    if not faixa:
        raise HTTPException(status_code=404, detail="Faixa não encontrada.")

    caminho = Path(faixa.caminho_arquivo)
    db.delete(faixa)
    db.commit()
    # Remove o arquivo do disco depois de apagar o registro
    caminho.unlink(missing_ok=True)
