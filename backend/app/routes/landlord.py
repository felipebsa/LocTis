from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.board import BoardColumn
from app.models.client import Client
from app.models.contract import Contract
from app.models.landlord import Landlord
from app.models.note import Note
from app.models.payment import Payment
from app.models.property import Property
from app.models.service import Service
from app.core import login_limit
from app.core.board import add_default_columns
from app.core.login_limit import check_limit, clear_attempts, client_address
from app.core.mail import mail_enabled, send_reset_link
from app.core.security import verify_password, create_access_token, create_reset_token, hash_password, get_current_user, landlord_from_token
from app.schemas.landlord import SchemaAccountDelete, SchemaLandlordCreate, SchemaLandlordResponse, SchemaPasswordChange, SchemaPasswordForgot, SchemaPasswordReset, SchemaPreferences

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/login")
def login(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    email = form_data.username.strip().lower()  # emails are stored in lowercase
    if len(email) > 254 or "\0" in email:  # o cadastro não aceita; não vira chave na contagem
        raise HTTPException(status_code=401, detail="Invalid credentials")
    address = client_address(request)
    pair, account = f"login:{email}:{address}", f"login:{email}"
    check_limit({
        pair: login_limit.MAX_ATTEMPTS,
        account: login_limit.MAX_ATTEMPTS_PER_ACCOUNT,
        f"login-address:{address}": login_limit.MAX_ATTEMPTS_PER_ADDRESS,
    }, "Too many login attempts")

    landlord = db.query(Landlord).filter(Landlord.email == email).first()
    if not verify_password(form_data.password, landlord):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    clear_attempts(pair, account)
    token = create_access_token(landlord)
    return {"access_token": token, "token_type": "bearer"}

@router.post("/register", status_code=201, response_model=SchemaLandlordResponse)
def create_landlord(request: Request, landlord: SchemaLandlordCreate, db: Session = Depends(get_db)):
    check_limit({f"register:{client_address(request)}": login_limit.MAX_REGISTERS_PER_ADDRESS})
    existing_landlord = db.query(Landlord).filter(Landlord.email == landlord.email).first()
    if existing_landlord:
        raise HTTPException(status_code=409, detail="Email already registered")
    hash_created = hash_password(landlord.password)
    post_landlord = Landlord(
        name = landlord.name,
        email = landlord.email,
        password_hash = hash_created
    )
    db.add(post_landlord)
    try:
        db.flush()
        add_default_columns(db, post_landlord.id)
        db.commit()
    except IntegrityError:  # outro cadastro com o mesmo e-mail entrou entre a busca acima e este commit
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already registered")
    db.refresh(post_landlord)
    return post_landlord

@router.post("/forgot", status_code=202)
def forgot_password(request: Request, body: SchemaPasswordForgot, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Responde igual com ou sem conta, para ninguém descobrir quais e-mails estão cadastrados."""
    if not mail_enabled():
        raise HTTPException(status_code=503, detail="Password recovery is not available")
    email = body.email.lower()
    check_limit({f"forgot:{email}": login_limit.MAX_ATTEMPTS, f"forgot-address:{client_address(request)}": login_limit.MAX_FORGOTS_PER_ADDRESS})
    landlord = db.query(Landlord).filter(Landlord.email == email).first()
    if landlord:
        tasks.add_task(send_reset_link, landlord.email, create_reset_token(landlord))
    return {"status": "ok"}

@router.post("/reset", status_code=204)
def reset_password(body: SchemaPasswordReset, db: Session = Depends(get_db)):
    landlord = landlord_from_token(body.token, "reset", db)
    if landlord is None:
        raise HTTPException(status_code=400, detail="Invalid or expired reset link")
    landlord.password_hash = hash_password(body.password)
    db.commit()
    clear_attempts(f"login:{landlord.email}")

@router.get("/me", response_model=SchemaLandlordResponse)
def me(cl=Depends(get_current_user)):
    return cl

def confirm_password(landlord: Landlord, password: str):
    check_limit({f"confirm:{landlord.id}": login_limit.MAX_ATTEMPTS})
    if not verify_password(password, landlord):
        raise HTTPException(status_code=400, detail="Wrong password")
    clear_attempts(f"confirm:{landlord.id}")

@router.put("/password")
def change_password(body: SchemaPasswordChange, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """A senha nova derruba todos os logins; a resposta traz o novo de quem trocou."""
    confirm_password(cl, body.current)
    cl.password_hash = hash_password(body.password)
    db.commit()
    db.refresh(cl)
    return {"access_token": create_access_token(cl), "token_type": "bearer"}

@router.post("/delete", status_code=204)
def delete_account(body: SchemaAccountDelete, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Apaga a conta e tudo o que é dela, inclusive os dados dos inquilinos."""
    confirm_password(cl, body.password)
    for model in (Note, Payment, Contract, Service, BoardColumn, Client, Property):
        db.execute(delete(model).where(model.landlord_id == cl.id))
    db.delete(cl)
    db.commit()

@router.put("/preferences", response_model=SchemaLandlordResponse)
def save_preferences(body: SchemaPreferences, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Guarda a arrumação de uma página sem mexer na das outras."""
    landlord = db.execute(select(Landlord).where(Landlord.id == cl.id).with_for_update().execution_options(populate_existing=True)).scalar_one()
    landlord.preferences = {**(landlord.preferences or {}), body.page: [block.model_dump() for block in body.blocks]}
    db.commit()
    db.refresh(landlord)
    return landlord
