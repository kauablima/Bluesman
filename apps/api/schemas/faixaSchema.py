from datetime import datetime
from pydantic import BaseModel, ConfigDict


class FaixaResponse(BaseModel):
    id_faixa: int
    nome_arquivo: str
    instrumento: str
    formato: str
    status: str
    criado_em: datetime

    model_config = ConfigDict(from_attributes=True)


class AcordeItem(BaseModel):
    inicio: float
    fim: float
    acorde: str


class AnaliseResponse(BaseModel):
    id_faixa: int
    instrumento: str
    tom: str | None
    bpm: float | None
    duracao_segundos: float | None
    acordes: list[AcordeItem]
    status: str
