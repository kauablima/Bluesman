from typing import Optional
from datetime import datetime
from pydantic import BaseModel, ConfigDict


class FaixaResponse(BaseModel):
    id_faixa:         int
    nome_arquivo:     str
    instrumento:      str
    formato:          str
    status:           str
    tom:              Optional[str]   = None
    bpm:              Optional[float] = None
    duracao_segundos: Optional[float] = None
    acordes:          Optional[str]   = None   # JSON string; preenchido na transcrição
    criado_em:        datetime

    model_config = ConfigDict(from_attributes=True)


class AcordeItem(BaseModel):
    inicio: float
    fim: float
    acorde: str
    confiabilidade: Optional[float] = None  # 0.0–1.0 — índice de precisão 


class CompassoItem(BaseModel):
    numero: int
    inicio: float
    fim: float
    acordes: list[AcordeItem]


class AnaliseResponse(BaseModel):
    id_faixa: int
    instrumento: str
    tom: str | None
    bpm: float | None
    duracao_segundos: float | None
    acordes: list[AcordeItem]
    compassos: list[CompassoItem] = []
    status: str
