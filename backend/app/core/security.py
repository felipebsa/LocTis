import hashlib
from datetime import datetime, timedelta, timezone
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from fastapi import Depends
import os
from dotenv import load_dotenv
from passlib.context import CryptContext
from app.database import get_db
from sqlalchemy.orm import Session
from fastapi import HTTPException
from app.models.landlord import Landlord

load_dotenv()


SECRET_KEY = os.getenv("SECRET_KEY", "")
# Com a chave vazia ou curta, qualquer pessoa consegue criar um token válido
if len(SECRET_KEY) < 32:
    raise RuntimeError(
        "SECRET_KEY precisa ter pelo menos 32 caracteres. "
        'Gere uma com: python -c "import secrets; print(secrets.token_hex(32))"'
    )
ALGORITHM = os.getenv("ALGORITHM")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("TOKEN_EXPIRED"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

RESET_TOKEN_EXPIRE_MINUTES = 30

def password_mark(landlord: Landlord) -> str:
    """Muda quando a senha muda: derruba os logins antigos e faz o link de recuperação valer uma vez só."""
    return hashlib.sha256(landlord.password_hash.encode()).hexdigest()[:16]

def create_token(landlord: Landlord, use: str, minutes: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    payload = {"sub": str(landlord.id), "use": use, "pwd": password_mark(landlord), "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def create_access_token(landlord: Landlord) -> str:
    return create_token(landlord, "access", ACCESS_TOKEN_EXPIRE_MINUTES)

def create_reset_token(landlord: Landlord) -> str:
    return create_token(landlord, "reset", RESET_TOKEN_EXPIRE_MINUTES)

def landlord_from_token(token: str, use: str, db: Session) -> Landlord | None:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None
    if payload.get("use") != use:
        return None
    landlord = db.get(Landlord, int(payload["sub"]))
    if landlord is None or payload.get("pwd") != password_mark(landlord):
        return None
    return landlord

def hash_password(password: str):
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    landlord = landlord_from_token(token, "access", db)
    if landlord is None:
        raise HTTPException(status_code=401, detail="Token inválido")
    return landlord