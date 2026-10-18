import json
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from database.models import Usuario, Faixa, Analise
from depedencies import get_db, get_current_user
from analise_audio import analisar_audio
from schemas.faixaSchema import FaixaResponse, AnaliseResponse

router = APIRouter(prefix="/faixas", tags=["Faixas"])

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
FORMATOS_PERMITIDOS = {"mp3", "wav"}
INSTRUMENTOS = {"violao": "violão", "piano": "piano"}
MAX_ARQUIVOS = 6
MAX_TAMANHO_MB = 50

# Assinaturas de magic bytes para formatos permitidos
_MAGIC_BYTES: dict[str, list[bytes]] = {
    "mp3": [
        b"\xff\xfb",  # MPEG Layer 3 (sem ID3)
        b"\xff\xf3",
        b"\xff\xf2",
        b"ID3",       # ID3v2 tag (maioria dos MP3 modernos)
    ],
    "wav": [
        b"RIFF",      # WAV/RIFF container
    ],
}

def _mime_valido(conteudo: bytes, extensao: str) -> bool:
    """Verifica se os primeiros bytes do arquivo batem com a extensão declarada."""
    assinaturas = _MAGIC_BYTES.get(extensao, [])
    return any(conteudo.startswith(sig) for sig in assinaturas)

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

    # Valida extensão de todos os arquivos antes de gravar qualquer um
    invalidos_extensao = [
        arquivo.filename or "(sem nome)"
        for arquivo in arquivos
        if Path(arquivo.filename or "").suffix.lower().lstrip(".") not in FORMATOS_PERMITIDOS
    ]
    if invalidos_extensao:
        raise HTTPException(
            status_code=400,
            detail="Formato não suportado (use MP3 ou WAV): " + ", ".join(invalidos_extensao)
        )

    # Lê e valida conteúdo (tamanho + magic bytes) de todos os arquivos antes de gravar
    conteudos: list[tuple[str, str, bytes]] = []  # (nome_original, formato, conteudo)
    for arquivo in arquivos:
        conteudo = await arquivo.read()
        tamanho_mb = len(conteudo) / (1024 * 1024)
        if tamanho_mb > MAX_TAMANHO_MB:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Arquivo '{arquivo.filename}' excede o limite de {MAX_TAMANHO_MB} MB "
                    f"({tamanho_mb:.1f} MB enviados)."
                )
            )
        nome_original = Path(arquivo.filename).name
        formato = Path(nome_original).suffix.lower().lstrip(".")
        if not _mime_valido(conteudo, formato):
            raise HTTPException(
                status_code=400,
                detail=(
                    f"O conteúdo de '{arquivo.filename}' não corresponde a um arquivo "
                    f"{formato.upper()} válido."
                )
            )
        conteudos.append((nome_original, formato, conteudo))


    pasta = UPLOAD_DIR / str(usuario_atual.id_usuario)
    pasta.mkdir(parents=True, exist_ok=True)

    criadas = []
    for nome_original, formato, conteudo in conteudos:
        caminho = pasta / f"{uuid.uuid4().hex}_{nome_original}"
        caminho.write_bytes(conteudo)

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


@router.get("/{id_faixa}/analise", response_model=AnaliseResponse)
def obter_analise(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Devolvendo a análise da faixa. Na primeira consulta analisa e guarda."""
    faixa = (
        db.query(Faixa)
        .filter(Faixa.id_faixa == id_faixa, Faixa.id_usuario == usuario_atual.id_usuario)
        .first()
    )
    if not faixa:
        raise HTTPException(status_code=404, detail="Faixa não encontrada.")

    analise = faixa.analise
    if analise is None:
        resultado = analisar_audio(faixa.caminho_arquivo, faixa.instrumento)
        analise = Analise(
            id_faixa=faixa.id_faixa,
            tom=resultado["tom"],
            bpm=resultado["bpm"],
            duracao_segundos=resultado["duracao_segundos"],
            acordes=json.dumps(resultado["acordes"]),
        )
        faixa.status = "concluído"
        db.add(analise)
        db.commit()
        db.refresh(analise)

    return AnaliseResponse(
        id_faixa=faixa.id_faixa,
        instrumento=faixa.instrumento,
        tom=analise.tom,
        bpm=analise.bpm,
        duracao_segundos=analise.duracao_segundos,
        acordes=json.loads(analise.acordes),
        status=faixa.status,
    )
