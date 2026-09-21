from .connection import engine, Base
from . import models

Base.metadata.create_all(bind=engine)
print("Banco de dados criado com sucesso meu patrão!")