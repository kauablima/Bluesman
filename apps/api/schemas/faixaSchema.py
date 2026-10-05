from datetime import datetime
from pydantic import BaseModel

class FaixaResponse(BaseModel):
    id_faixa: int
    nome_arquivo: str
    formato: str
    status: str
    criado_em: datetime

    class Config:
        from_attributes = True