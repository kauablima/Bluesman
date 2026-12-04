import json
import logging
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session, joinedload

from database.models import Usuario, Faixa, Analise
from depedencies import get_db, get_current_user
from schemas.faixaSchema import FaixaResponse, AnaliseResponse
from service.audio_analysis import analisar_audio
from service.creditos import (
    CreditosInsuficientesError,
    obter_lock_usuario,
    registrar_consumo_conclusao,
    validar_creditos_para_envio,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/faixas", tags=["Faixas"])

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
FORMATOS_PERMITIDOS = {"mp3", "wav"}
INSTRUMENTOS = {"violao": "violão", "piano": "piano"}
MAX_ARQUIVOS = 5
MAX_TAMANHO_MB = 50


# ---------------------------------------------------------------------------
# Background task — executa após o upload ser salvo no disco
# ---------------------------------------------------------------------------

def _processar_metadados(id_faixa: int, caminho: str, db_factory) -> None:
    """
    Executa a análise librosa fora do ciclo de request/response.
    Atualiza status → 'processando' → 'processado' (ou 'erro').
    """
    factory_res = db_factory()
    db: Session = next(factory_res) if hasattr(factory_res, "__next__") else factory_res
    try:
        faixa = db.query(Faixa).filter(Faixa.id_faixa == id_faixa).first()
        if not faixa or faixa.status == "cancelado":
            return

        faixa.status = "processando"
        db.commit()

        resultado = analisar_audio(caminho)

        # Recarrega estado atual para garantir que não foi cancelada ou removida durante a análise
        db.expire_all()
        faixa = db.query(Faixa).filter(Faixa.id_faixa == id_faixa).first()
        if not faixa or faixa.status == "cancelado":
            return

        faixa.tom              = resultado["tom"]
        faixa.bpm              = resultado["bpm"]
        faixa.duracao_segundos = resultado["duracao_segundos"]
        faixa.acordes          = json.dumps(resultado["acordes"] or [])
        faixa.status           = "processado"

        # Garante que o registro Analise também seja persistido na tabela analises (RF12)
        analise = db.query(Analise).filter(Analise.id_faixa == id_faixa).first()
        if analise is None:
            analise = Analise(id_faixa=id_faixa)
            db.add(analise)

        analise.tom              = resultado["tom"]
        analise.bpm              = resultado["bpm"]
        analise.duracao_segundos = resultado["duracao_segundos"]
        analise.acordes          = json.dumps(resultado["acordes"] or [])
        if "compassos" in resultado and hasattr(Analise, "compassos"):
            analise.compassos    = json.dumps(resultado["compassos"] or [])

        registrar_consumo_conclusao(db, faixa)
        db.commit()

    except Exception as exc:
        logger.error("Falha ao analisar faixa %s: %s", id_faixa, exc)
        try:
            db.rollback()
            faixa_erro = db.query(Faixa).filter(Faixa.id_faixa == id_faixa).first()
            if faixa_erro and faixa_erro.status != "cancelado":
                faixa_erro.status = "erro"
                db.commit()
        except Exception:
            pass
    finally:
        db.close()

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

def _serializar_faixa_response(faixa: Faixa) -> FaixaResponse:
    """Monta FaixaResponse com fallback para os metadados persistidos em analises."""
    analise = faixa.analise
    return FaixaResponse(
        id_faixa=faixa.id_faixa,
        nome_arquivo=faixa.nome_arquivo,
        instrumento=faixa.instrumento,
        formato=faixa.formato,
        status=faixa.status,
        tom=faixa.tom if faixa.tom is not None else (analise.tom if analise else None),
        bpm=faixa.bpm if faixa.bpm is not None else (analise.bpm if analise else None),
        duracao_segundos=(
            faixa.duracao_segundos
            if faixa.duracao_segundos is not None
            else (analise.duracao_segundos if analise else None)
        ),
        acordes=faixa.acordes if faixa.acordes is not None else (analise.acordes if analise else None),
        criado_em=faixa.criado_em,
    )


@router.get("", response_model=List[FaixaResponse])
def listar_faixas(
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    faixas = (
        db.query(Faixa)
        .options(joinedload(Faixa.analise))
        .filter(Faixa.id_usuario == usuario_atual.id_usuario)
        .order_by(Faixa.criado_em.desc())
        .all()
    )
    return [_serializar_faixa_response(faixa) for faixa in faixas]


@router.post("/upload", response_model=List[FaixaResponse], status_code=201)
async def enviar_faixas(
    request: Request,
    background_tasks: BackgroundTasks,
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


    with obter_lock_usuario(usuario_atual.id_usuario):
        try:
            resumo_consumo = validar_creditos_para_envio(db, usuario_atual, len(conteudos))
        except CreditosInsuficientesError as exc:
            return JSONResponse(status_code=exc.status_code, content=exc.to_payload())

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
                competencia_referencia=resumo_consumo["competencia"],
            )
            db.add(faixa)
            criadas.append(faixa)

        db.commit()
        for faixa in criadas:
            db.refresh(faixa)

    # Dispara análise librosa em background para cada faixa salva
    db_factory = request.app.dependency_overrides.get(get_db, get_db)
    for faixa in criadas:
        background_tasks.add_task(
            _processar_metadados,
            faixa.id_faixa,
            faixa.caminho_arquivo,
            db_factory,
        )

    return criadas


@router.post("/{id_faixa}/cancelar")
def cancelar_faixa(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cancela uma transcrição ainda não concluída sem consumir créditos (RF19/RF20)."""
    faixa = (
        db.query(Faixa)
        .filter(Faixa.id_faixa == id_faixa, Faixa.id_usuario == usuario_atual.id_usuario)
        .first()
    )
    if not faixa:
        raise HTTPException(status_code=404, detail="Faixa não encontrada.")

    if faixa.status == "processado":
        raise HTTPException(
            status_code=409,
            detail="Transcrição já concluída não pode ser cancelada.",
        )

    if faixa.status in ("enviado", "processando"):
        faixa.status = "cancelado"
        db.commit()

    return {
        "id_faixa": faixa.id_faixa,
        "status": faixa.status,
        "detail": "Transcrição cancelada.",
    }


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


@router.get("/{id_faixa}", response_model=FaixaResponse)
def detalhar_faixa(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retorna os dados de uma faixa específica. Usado pelo frontend para polling de status (RF10)."""
    faixa = (
        db.query(Faixa)
        .options(joinedload(Faixa.analise))
        .filter(Faixa.id_faixa == id_faixa, Faixa.id_usuario == usuario_atual.id_usuario)
        .first()
    )
    if not faixa:
        raise HTTPException(status_code=404, detail="Faixa não encontrada.")
    return _serializar_faixa_response(faixa)


@router.get("/{id_faixa}/analise", response_model=AnaliseResponse)
def obter_analise(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna a análise detalhada da faixa (tom, bpm, duração, acordes).
    Se já processada em background, retorna diretamente da tabela analises.
    Caso a análise ainda não exista (legado ou pendente), executa e persiste.
    """
    faixa = (
        db.query(Faixa)
        .filter(Faixa.id_faixa == id_faixa, Faixa.id_usuario == usuario_atual.id_usuario)
        .first()
    )
    if not faixa:
        raise HTTPException(status_code=404, detail="Faixa não encontrada.")

    analise = faixa.analise
    if analise is None:
        resultado = analisar_audio(faixa.caminho_arquivo)
        analise = Analise(
            id_faixa=faixa.id_faixa,
            tom=resultado["tom"],
            bpm=resultado["bpm"],
            duracao_segundos=resultado["duracao_segundos"],
            acordes=json.dumps(resultado["acordes"] or []),
        )
        if "compassos" in resultado and hasattr(Analise, "compassos"):
            analise.compassos = json.dumps(resultado["compassos"] or [])

        faixa.tom = resultado["tom"]
        faixa.bpm = resultado["bpm"]
        faixa.duracao_segundos = resultado["duracao_segundos"]
        faixa.acordes = json.dumps(resultado["acordes"] or [])
        faixa.status = "processado"
        db.add(analise)
        db.commit()
        db.refresh(analise)

    acordes_lista = json.loads(analise.acordes) if analise.acordes else []

    return AnaliseResponse(
        id_faixa=faixa.id_faixa,
        instrumento=faixa.instrumento,
        tom=analise.tom,
        bpm=analise.bpm,
        duracao_segundos=analise.duracao_segundos,
        acordes=acordes_lista,
        status=faixa.status,
    )


@router.get("/{id_faixa}/audio")
def obter_audio_faixa(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Serve o arquivo de áudio da faixa para reprodução no frontend (RF12).
    Suporta streaming e HTTP Range Requests (206 Partial Content).
    """
    faixa = (
        db.query(Faixa)
        .filter(Faixa.id_faixa == id_faixa, Faixa.id_usuario == usuario_atual.id_usuario)
        .first()
    )
    if not faixa:
        raise HTTPException(status_code=404, detail="Faixa não encontrada.")

    caminho = Path(faixa.caminho_arquivo)
    if not caminho.is_file():
        raise HTTPException(status_code=404, detail="Arquivo de áudio não encontrado no servidor.")

    ext = caminho.suffix.lower().lstrip(".")
    media_types = {
        "mp3": "audio/mpeg",
        "wav": "audio/wav",
    }
    media_type = media_types.get(ext, "application/octet-stream")

    return FileResponse(
        path=caminho,
        media_type=media_type,
        filename=faixa.nome_arquivo,
    )
