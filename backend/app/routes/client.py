from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from app.database import get_db
from app.core.security import get_current_user
from sqlalchemy import select, and_
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.schemas.client import SchemaClientCreate, SchemaClientResponse, SchemaClientUpdate
from app.models.client import Client
from app.core.enums import Shelf
from app.core.pagination import Pagination, Page, paginate
from app.core.shelf import ShelfType, shelve
from app.core.tenant import in_use, not_in_trash

router = APIRouter(prefix="/client", tags=["clients"])

def cpf_conflict(db: Session, landlord_id: int, cpf: str) -> HTTPException:
    """Um cliente guardado continua dono do CPF, e a pessoa não o vê na lista: a mensagem diz onde ele está."""
    shelf = db.execute(select(Client.shelf).where(and_(Client.landlord_id == landlord_id, Client.cpf == cpf))).scalar_one_or_none()
    detail = {None: "CPF already registered for this landlord", Shelf.ARCHIVE: "CPF belongs to an archived client", Shelf.TRASH: "CPF belongs to a client in the trash"}[shelf]
    return HTTPException(status_code=409, detail=detail)

@router.post("/register", status_code=201,response_model=SchemaClientResponse)
def client_create(client: SchemaClientCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    db_client = Client(
        landlord_id = cl.id,
        name = client.name,
        cpf = client.cpf,
        email = client.email,
        phone = client.phone,
        priority = client.priority
    )
    db.add(db_client)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise cpf_conflict(db, cl.id, client.cpf)
    db.refresh(db_client)
    return db_client

@router.get("/get/all", response_model=Page[SchemaClientResponse])
def get_all_clients(
    name: Optional[str] = None,
    cpf: Optional[str] = None,
    include_archived: bool = False,
    pagination: Pagination = Depends(),
    db: Session = Depends(get_db),
    cl=Depends(get_current_user),
):
    query = select(Client).where((not_in_trash if include_archived else in_use)(Client, cl.id))
    if name:
        query = query.where(Client.name.ilike(f"%{name}%"))
    if cpf:
        query = query.where(Client.cpf == cpf)
    query = query.order_by(Client.created_at, Client.id)
    return paginate(db, query, pagination)

@router.get("/get/id/{id}", response_model=SchemaClientResponse)
def get_client_by_id(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Client).where(and_(Client.id == id, in_use(Client, cl.id)))
    db_client = db.execute(query).scalar_one_or_none()
    if not db_client:
        raise HTTPException(status_code=404, detail="Client not found")
    return db_client

@router.delete("/delete/{id}", status_code=204)
def delete_client(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Vai para a lixeira. Apagar de verdade é em /shelf/purge."""
    query = select(Client.id).where(and_(Client.id == id, in_use(Client, cl.id)))
    if db.execute(query).scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Client not found")
    shelve(db, cl.id, Shelf.TRASH, [(ShelfType.CLIENT, id)])

@router.put("/update/put/{id}", response_model=SchemaClientResponse)
def update_client_by_put(id: int, client: SchemaClientUpdate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Client).where(and_(Client.id == id, in_use(Client, cl.id)))
    db_client = db.execute(query).scalar_one_or_none()
    if not db_client:
        raise HTTPException(status_code=404, detail="Client not found")

    db_client.name = client.name
    db_client.cpf = client.cpf
    db_client.email = client.email
    db_client.phone = client.phone
    db_client.priority = client.priority

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise cpf_conflict(db, cl.id, client.cpf)
    db.refresh(db_client)
    return db_client
