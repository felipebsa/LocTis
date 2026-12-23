from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
import os
from dotenv import load_dotenv

load_dotenv()

# Alguns provedores entregam a URL como postgres://, que o SQLAlchemy 2 não aceita.
DATABASE_URL = os.environ["DATABASE_URL"].replace("postgres://", "postgresql://", 1)

# pool_pre_ping: troca conexões que o banco hospedado derrubou por inatividade
engine = create_engine(DATABASE_URL, pool_pre_ping=True)

class Base(DeclarativeBase):
    pass

SessionLocal = sessionmaker(bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()