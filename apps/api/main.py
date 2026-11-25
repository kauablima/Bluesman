from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI
from database.connection import engine
from database.models import Base
from models.user import router as user_router
from models.faixa import router as faixa_router

Base.metadata.create_all(bind=engine)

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