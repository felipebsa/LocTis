from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.landlord import Landlord
from app.core.login_limit import clear_attempts, register_attempt
from app.core.mail import mail_enabled, send_reset_link
from app.core.security import verify_password, create_access_token, create_reset_token, hash_password, get_current_user, landlord_from_token
from app.schemas.landlord import SchemaLandlordCreate, SchemaLandlordResponse, SchemaPasswordForgot, SchemaPasswordReset

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    email = form_data.username.strip().lower()  # emails are stored in lowercase
    wait = register_attempt(email)
    if wait:
        raise HTTPException(status_code=429, detail="Too many login attempts", headers={"Retry-After": str(wait)})

    landlord = db.query(Landlord).filter(Landlord.email == email).first()
    if not landlord or not verify_password(form_data.password, landlord.password_hash):
        raise HTTPException(status_code=401, detail=("Invalid credentials"))

    clear_attempts(email)
    token = create_access_token(landlord)
    return {"access_token": token, "token_type": "bearer"}

@router.post("/register", status_code=201, response_model=SchemaLandlordResponse)
def create_landlord(landlord: SchemaLandlordCreate, db: Session = Depends(get_db)):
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
        db.commit()
    except IntegrityError:  # outro cadastro com o mesmo e-mail entrou entre a busca acima e este commit
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already registered")
    db.refresh(post_landlord)
    return post_landlord

@router.post("/forgot", status_code=202)
def forgot_password(body: SchemaPasswordForgot, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Responde igual com ou sem conta, para ninguém descobrir quais e-mails estão cadastrados."""
    if not mail_enabled():
        raise HTTPException(status_code=503, detail="Password recovery is not available")
    email = body.email.lower()
    if register_attempt(f"forgot:{email}"):
        raise HTTPException(status_code=429, detail="Too many login attempts")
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
    clear_attempts(landlord.email)

@router.get("/me", response_model=SchemaLandlordResponse)
def me(cl=Depends(get_current_user)):
    return cl
