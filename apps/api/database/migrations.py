from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Optional

from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from database.connection import Base, engine
from service.creditos import CONFIG_PLANOS_PATH, sincronizar_planos

logger = logging.getLogger(__name__)


def garantir_migracoes(
    target_engine: Engine = engine,
    config_planos_path: Optional[Path] = None,
) -> None:
    """
    Executa criação de novas tabelas e migrações seguras de colunas em bancos SQLite
    existentes (sem exigir exclusão do bluesman.db).
    """
    Base.metadata.create_all(bind=target_engine)

    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=target_engine)
    db = session_factory()
    try:
        plano_padrao = sincronizar_planos(db, config_path=config_planos_path or CONFIG_PLANOS_PATH)
    except Exception:
        db.rollback()
        logger.exception("Falha ao sincronizar planos na inicialização do banco.")
        raise
    finally:
        db.close()

    with target_engine.begin() as conn:
        cols_analises = [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(analises)").fetchall()]
        if cols_analises and "compassos" not in cols_analises:
            conn.exec_driver_sql("ALTER TABLE analises ADD COLUMN compassos TEXT DEFAULT '[]'")

        cols_usuarios = [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(usuarios)").fetchall()]
        if cols_usuarios:
            if not re.fullmatch(r"[A-Za-z0-9_-]+", plano_padrao):
                raise ValueError(f"Código de plano padrão inválido: {plano_padrao!r}")
            if "plano_codigo" not in cols_usuarios:
                conn.exec_driver_sql(
                    f"ALTER TABLE usuarios ADD COLUMN plano_codigo VARCHAR(30) NOT NULL DEFAULT '{plano_padrao}'"
                )
            conn.exec_driver_sql(
                "UPDATE usuarios SET plano_codigo = :padrao "
                "WHERE plano_codigo IS NULL OR TRIM(plano_codigo) = ''",
                {"padrao": plano_padrao},
            )

        cols_faixas = [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(faixas)").fetchall()]
        if cols_faixas:
            if "credito_consumido" not in cols_faixas:
                conn.exec_driver_sql(
                    "ALTER TABLE faixas ADD COLUMN credito_consumido INTEGER NOT NULL DEFAULT 0"
                )
            if "competencia_referencia" not in cols_faixas:
                conn.exec_driver_sql(
                    "ALTER TABLE faixas ADD COLUMN competencia_referencia VARCHAR(7)"
                )
                conn.exec_driver_sql(
                    "UPDATE faixas SET competencia_referencia = strftime('%Y-%m', criado_em) "
                    "WHERE competencia_referencia IS NULL AND criado_em IS NOT NULL"
                )
