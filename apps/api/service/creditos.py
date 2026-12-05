from __future__ import annotations

import json
import logging
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from database.models import ConsumoMensal, Faixa, Plano, Usuario

logger = logging.getLogger(__name__)

CONFIG_PLANOS_PATH = Path(__file__).resolve().parent.parent / "config" / "planos.json"
FUSO_HORARIO = timezone(timedelta(hours=-3))
STATUS_EM_ANDAMENTO = ("enviado", "processando")

_upload_credit_locks: dict[int, threading.Lock] = {}
_locks_guard = threading.Lock()


def obter_lock_usuario(id_usuario: int) -> threading.Lock:
    """Retorna um lock por usuário para evitar condição de corrida em envios simultâneos."""
    with _locks_guard:
        if id_usuario not in _upload_credit_locks:
            _upload_credit_locks[id_usuario] = threading.Lock()
        return _upload_credit_locks[id_usuario]


def agora_atual() -> datetime:
    """Retorna a data/hora atual no fuso horário padrão da aplicação (BRT -03:00)."""
    return datetime.now(FUSO_HORARIO)


def _normalizar_data(agora: Optional[datetime]) -> datetime:
    ref = agora if agora is not None else agora_atual()
    if ref.tzinfo is None:
        return ref.replace(tzinfo=FUSO_HORARIO)
    return ref.astimezone(FUSO_HORARIO)


def obter_competencia_e_renovacao(agora: Optional[datetime] = None) -> tuple[str, datetime]:
    """Calcula a competência mensal ('YYYY-MM') e o timestamp da próxima virada de mês."""
    ref = _normalizar_data(agora)
    competencia = f"{ref.year:04d}-{ref.month:02d}"
    if ref.month == 12:
        prox_ano, prox_mes = ref.year + 1, 1
    else:
        prox_ano, prox_mes = ref.year, ref.month + 1
    renova_em = datetime(prox_ano, prox_mes, 1, 0, 0, 0, tzinfo=FUSO_HORARIO)
    return competencia, renova_em


def carregar_config_planos(config_path: Optional[Path] = None) -> dict:
    """Lê a configuração externa de planos a partir de arquivo JSON."""
    caminho = config_path or CONFIG_PLANOS_PATH
    with caminho.open("r", encoding="utf-8") as fp:
        dados = json.load(fp)

    planos = dados.get("planos")
    plano_padrao = dados.get("plano_padrao")
    if not isinstance(planos, list) or not planos:
        raise ValueError("Arquivo de configuração de planos inválido: 'planos' deve ser uma lista não vazia.")
    if not plano_padrao or not any(p.get("codigo") == plano_padrao for p in planos):
        raise ValueError("Arquivo de configuração de planos inválido: 'plano_padrao' não encontrado em 'planos'.")

    return dados


def sincronizar_planos(db: Session, config_path: Optional[Path] = None) -> str:
    """Sincroniza de forma idempotente os planos configurados no JSON com a tabela 'planos'."""
    config = carregar_config_planos(config_path)
    plano_padrao = str(config["plano_padrao"])

    for item in config["planos"]:
        codigo = str(item["codigo"])
        nome = str(item["nome"])
        limite_mensal = int(item["limite_mensal"])
        ativo = bool(item.get("ativo", True))
        eh_padrao = codigo == plano_padrao

        plano = db.query(Plano).filter(Plano.codigo == codigo).first()
        if plano is None:
            plano = Plano(
                codigo=codigo,
                nome=nome,
                limite_mensal=limite_mensal,
                padrao=eh_padrao,
                ativo=ativo,
            )
            db.add(plano)
        else:
            plano.nome = nome
            plano.limite_mensal = limite_mensal
            plano.padrao = eh_padrao
            plano.ativo = ativo

    # Garante que planos antigos não permaneçam marcados como padrão se o padrão mudou na config
    for outro in db.query(Plano).filter(Plano.codigo != plano_padrao, Plano.padrao.is_(True)).all():
        outro.padrao = False

    db.commit()
    return plano_padrao


def obter_plano_padrao_codigo(db: Session) -> str:
    """Retorna o código do plano padrão ativo, sincronizando a tabela se estiver vazia."""
    plano_padrao = db.query(Plano).filter(Plano.padrao.is_(True), Plano.ativo.is_(True)).first()
    if plano_padrao is not None:
        return plano_padrao.codigo

    codigo = sincronizar_planos(db)
    return codigo


def obter_plano_usuario(db: Session, usuario: Usuario) -> Plano:
    """Obtém o plano do usuário com fallback seguro para o plano padrão."""
    if db.query(Plano).count() == 0:
        sincronizar_planos(db)

    if usuario.plano_codigo:
        plano = db.query(Plano).filter(Plano.codigo == usuario.plano_codigo, Plano.ativo.is_(True)).first()
        if plano is not None:
            return plano

    padrao = db.query(Plano).filter(Plano.padrao.is_(True), Plano.ativo.is_(True)).first()
    if padrao is not None:
        return padrao

    codigo_padrao = sincronizar_planos(db)
    return db.query(Plano).filter(Plano.codigo == codigo_padrao).one()


class CreditosInsuficientesError(Exception):
    """Erro de negócio lançado quando o usuário não possui créditos suficientes para transcrever."""

    def __init__(
        self,
        *,
        codigo: str,
        mensagem: str,
        plano_codigo: str,
        plano_nome: str,
        usados: int,
        limite: int,
        restantes: int,
        em_processamento: int,
        renova_em: datetime,
        solicitados: Optional[int] = None,
        status_code: int = 403,
    ) -> None:
        super().__init__(mensagem)
        self.codigo = codigo
        self.mensagem = mensagem
        self.plano_codigo = plano_codigo
        self.plano_nome = plano_nome
        self.usados = usados
        self.limite = limite
        self.restantes = restantes
        self.em_processamento = em_processamento
        self.renova_em = renova_em
        self.solicitados = solicitados
        self.status_code = status_code

    def to_payload(self) -> dict:
        payload = {
            "codigo": self.codigo,
            "detail": self.mensagem,
            "plano": self.plano_codigo,
            "plano_nome": self.plano_nome,
            "usados": self.usados,
            "limite": self.limite,
            "restantes": self.restantes,
            "em_processamento": self.em_processamento,
            "renova_em": self.renova_em.isoformat(),
        }
        if self.solicitados is not None:
            payload["solicitados"] = self.solicitados
        return payload


def obter_resumo_consumo(
    db: Session,
    usuario: Usuario,
    agora: Optional[datetime] = None,
) -> dict:
    """Retorna o resumo de consumo mensal do usuário para a competência atual."""
    competencia, renova_em = obter_competencia_e_renovacao(agora)
    plano = obter_plano_usuario(db, usuario)

    consumo = (
        db.query(ConsumoMensal)
        .filter(
            ConsumoMensal.id_usuario == usuario.id_usuario,
            ConsumoMensal.competencia == competencia,
        )
        .first()
    )
    usados = consumo.creditos_usados if consumo else 0

    em_processamento = (
        db.query(Faixa)
        .filter(
            Faixa.id_usuario == usuario.id_usuario,
            Faixa.status.in_(STATUS_EM_ANDAMENTO),
            Faixa.competencia_referencia == competencia,
        )
        .count()
    )

    limite = max(0, int(plano.limite_mensal))
    restantes = max(0, limite - usados)
    disponiveis_para_envio = max(0, limite - usados - em_processamento)

    return {
        "plano": {
            "codigo": plano.codigo,
            "nome": plano.nome,
        },
        "usados": usados,
        "limite": limite,
        "restantes": restantes,
        "em_processamento": em_processamento,
        "disponiveis_para_envio": disponiveis_para_envio,
        "competencia": competencia,
        "renova_em": renova_em,
    }


def validar_creditos_para_envio(
    db: Session,
    usuario: Usuario,
    quantidade: int,
    agora: Optional[datetime] = None,
) -> dict:
    """Valida se o usuário possui créditos disponíveis para enviar `quantidade` faixas."""
    resumo = obter_resumo_consumo(db, usuario, agora=agora)
    disponiveis = resumo["disponiveis_para_envio"]
    restantes = resumo["restantes"]
    limite = resumo["limite"]
    usados = resumo["usados"]
    em_processamento = resumo["em_processamento"]
    plano_codigo = resumo["plano"]["codigo"]
    plano_nome = resumo["plano"]["nome"]
    renova_em: datetime = resumo["renova_em"]
    data_renovacao = renova_em.strftime("%d/%m/%Y")

    if disponiveis <= 0:
        if restantes <= 0:
            mensagem = (
                f"Você atingiu o limite mensal de {limite} transcrições do plano {plano_nome}. "
                f"Seus créditos serão renovados em {data_renovacao}."
            )
        else:
            mensagem = (
                f"Você possui {restantes} crédito(s) restante(s), mas todos estão reservados em "
                f"transcrições em andamento. Aguarde a conclusão ou cancele uma transcrição."
            )
        raise CreditosInsuficientesError(
            codigo="CREDITOS_INSUFICIENTES",
            mensagem=mensagem,
            plano_codigo=plano_codigo,
            plano_nome=plano_nome,
            usados=usados,
            limite=limite,
            restantes=restantes,
            em_processamento=em_processamento,
            solicitados=quantidade,
            renova_em=renova_em,
        )

    if quantidade > disponiveis:
        mensagem = (
            f"Você possui apenas {disponiveis} crédito(s) disponível(is) este mês "
            f"(plano {plano_nome}, renova em {data_renovacao}), mas tentou enviar {quantidade} arquivo(s)."
        )
        raise CreditosInsuficientesError(
            codigo="CREDITOS_INSUFICIENTES_LOTE",
            mensagem=mensagem,
            plano_codigo=plano_codigo,
            plano_nome=plano_nome,
            usados=usados,
            limite=limite,
            restantes=restantes,
            em_processamento=em_processamento,
            solicitados=quantidade,
            renova_em=renova_em,
        )

    return resumo


def registrar_consumo_conclusao(
    db: Session,
    faixa: Faixa,
    agora: Optional[datetime] = None,
) -> bool:
    """
    Debita 1 crédito na competência mensal quando a transcrição é concluída.
    Operação idempotente por faixa (`faixa.credito_consumido`).
    """
    if faixa.credito_consumido:
        return False

    competencia = faixa.competencia_referencia or obter_competencia_e_renovacao(agora)[0]

    consumo = (
        db.query(ConsumoMensal)
        .filter(
            ConsumoMensal.id_usuario == faixa.id_usuario,
            ConsumoMensal.competencia == competencia,
        )
        .first()
    )
    if consumo is None:
        consumo = ConsumoMensal(
            id_usuario=faixa.id_usuario,
            competencia=competencia,
            creditos_usados=1,
        )
        db.add(consumo)
    else:
        consumo.creditos_usados = int(consumo.creditos_usados or 0) + 1

    faixa.credito_consumido = True
    return True
