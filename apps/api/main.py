from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI
from database.connection import engine
from database.models import Base
from models.user import router as user_router
from models.faixa import router as faixa_router

Base.metadata.create_all(bind=engine)

# Migração segura para SQLite: garante que a coluna 'compassos' existe em 'analises' (RF13)
def _garantir_migracoes():
    try:
        with engine.connect() as conn:
            res = conn.exec_driver_sql("PRAGMA table_info(analises)").fetchall()
            colunas = [r[1] for r in res]
            if colunas and "compassos" not in colunas:
                conn.exec_driver_sql("ALTER TABLE analises ADD COLUMN compassos TEXT DEFAULT '[]'")
    except Exception:
        pass

_garantir_migracoes()

app = FastAPI(title="Bluesman API", version="1.0.0")
@app.get("/health")
def read_root():
    return {"status": "online", "message": "A API está rodando com sucesso em Python!"}

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(user_router)
app.include_router(faixa_router)