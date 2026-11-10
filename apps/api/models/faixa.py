import json
import logging
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from database.models import Usuario, Faixa, Analise
from depedencies import get_db, get_current_user
from schemas.faixaSchema import FaixaResponse, AnaliseResponse
from service.audio_analysis import analisar_audio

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
    db: Session = next(db_factory())
    try:
        faixa = db.query(Faixa).filter(Faixa.id_faixa == id_faixa).first()
        if not faixa:
            return

        faixa.status = "processando"
        db.commit()

        resultado = analisar_audio(caminho)

        faixa.tom              = resultado["tom"]
        faixa.bpm              = resultado["bpm"]
        faixa.duracao_segundos = resultado["duracao_segundos"]
        faixa.acordes          = json.dumps(resultado["acordes"] or [])
        faixa.status           = "processado"

        # Popula ou atualiza a tabela analises em background (RF10, RF09 e RF13)
        analise = faixa.analise
        if analise is None:
            analise = Analise(id_faixa=faixa.id_faixa)
            db.add(analise)

        analise.tom = resultado["tom"]
        analise.bpm = resultado["bpm"]
        analise.duracao_segundos = resultado["duracao_segundos"]
        analise.acordes = json.dumps(resultado.get("acordes") or [])
        analise.compassos = json.dumps(resultado.get("compassos") or [])

        db.commit()

    except Exception as exc:
        logger.error("Falha ao analisar faixa %s: %s", id_faixa, exc)
        try:
            faixa.status = "erro"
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

    # Dispara análise librosa em background para cada faixa salva
    for faixa in criadas:
        background_tasks.add_task(
            _processar_metadados,
            faixa.id_faixa,
            faixa.caminho_arquivo,
            get_db,
        )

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


@router.get("/{id_faixa}", response_model=FaixaResponse)
def detalhar_faixa(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retorna os dados de uma faixa específica. Usado pelo frontend para polling de status (RF10)."""
    faixa = (
        db.query(Faixa)
        .filter(Faixa.id_faixa == id_faixa, Faixa.id_usuario == usuario_atual.id_usuario)
        .first()
    )
    if not faixa:
        raise HTTPException(status_code=404, detail="Faixa não encontrada.")
    return faixa


@router.get("/{id_faixa}/analise", response_model=AnaliseResponse)
def obter_analise(
    id_faixa: int,
    usuario_atual: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna a análise detalhada da faixa (tom, bpm, duração, acordes).
    Na primeira consulta, executa a análise via librosa e persiste na tabela analises.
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
            acordes=json.dumps(resultado.get("acordes") or []),
            compassos=json.dumps(resultado.get("compassos") or []),
        )
        faixa.status = "processado"
        db.add(analise)
        db.commit()
        db.refresh(analise)

    acordes_lista = json.loads(analise.acordes) if analise.acordes else []

    # Se a análise não tiver compassos persistidos (legado), gera sob demanda (RF13)
    compassos_lista = []
    if getattr(analise, "compassos", None):
        try:
            compassos_lista = json.loads(analise.compassos) if analise.compassos else []
        except Exception:
            compassos_lista = []

    if not compassos_lista and acordes_lista and analise.duracao_segundos:
        from service.audio_analysis import gerar_compassos_fallback
        compassos_lista = gerar_compassos_fallback(
            acordes=acordes_lista,
            bpm=analise.bpm or 120.0,
            duracao=analise.duracao_segundos,
        )
        analise.compassos = json.dumps(compassos_lista)
        db.commit()

    return AnaliseResponse(
        id_faixa=faixa.id_faixa,
        instrumento=faixa.instrumento,
        tom=analise.tom,
        bpm=analise.bpm,
        duracao_segundos=analise.duracao_segundos,
        acordes=acordes_lista,
        compassos=compassos_lista,
        status=faixa.status,
    )
