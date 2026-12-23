from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select, and_
from app.schemas.service import SchemaServiceCreate, SchemaServiceResponse, SchemaServiceUpdate, SchemaServiceStatus
from app.core.board import column_for, lock_board
from app.models.board import BoardColumn
from app.models.property import Property
from app.models.service import Service
from app.database import get_db
from app.core.security import get_current_user
from app.core.enums import ServiceStatus, NoteEntityType
from app.core.pagination import Pagination, Page, paginate
from app.core.tenant import delete_entity_notes

router = APIRouter(prefix="/service", tags=["service"])

def check_property(db: Session, landlord_id: int, property_id: Optional[int]):
    if property_id is None:
        return
    query = select(Property.id).where(and_(Property.id==property_id, Property.landlord_id==landlord_id))
    if db.execute(query).scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="not exist this property id")

def target_column(db: Session, landlord_id: int, service: SchemaServiceCreate) -> BoardColumn:
    if service.column_id is None:
        return column_for(db, landlord_id, service.status)
    query = select(BoardColumn).where(and_(BoardColumn.id==service.column_id, BoardColumn.landlord_id==landlord_id))
    column = db.execute(query).scalar_one_or_none()
    if column is None:
        raise HTTPException(status_code=404, detail="Column not found")
    return column

def place(db_service: Service, column: BoardColumn):
    if db_service.column_id != column.id:
        db_service.column_id, db_service.position = column.id, None
    db_service.status = column.status

@router.post("/register", status_code=201, response_model=SchemaServiceResponse)
def service_create(service: SchemaServiceCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_board(db, cl.id)
    check_property(db, cl.id, service.property_id)
    column = target_column(db, cl.id, service)
    db_service = Service(
        landlord_id = cl.id,
        property_id = service.property_id,
        column_id = column.id,
        name = service.name,
        description = service.description,
        value = service.value,
        status = column.status,
        priority = service.priority,
        due_date = service.due_date
    )
    db.add(db_service)
    db.commit()
    db.refresh(db_service)
    return db_service

@router.get("/get/all", response_model=Page[SchemaServiceResponse])
def service_get_all(
    status: Optional[ServiceStatus] = None,
    property_id: Optional[int] = None,
    pagination: Pagination = Depends(),
    db: Session = Depends(get_db),
    cl=Depends(get_current_user),
):
    query = select(Service).where(Service.landlord_id==cl.id)
    if status is not None:
        query = query.where(Service.status == status)
    if property_id is not None:
        query = query.where(Service.property_id == property_id)
    query = query.order_by(Service.created_at, Service.id)
    return paginate(db, query, pagination)

@router.get("/get/id/{id}", response_model=SchemaServiceResponse)
def service_get_by_id(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Service).where(and_(Service.id == id, Service.landlord_id==cl.id))
    db_service = db.execute(query).scalar_one_or_none()
    if not db_service:
        raise HTTPException(status_code=404, detail="Service not found")
    return db_service

@router.get("/get/status/{status}", response_model=Page[SchemaServiceResponse])
def service_get_by_status(status: ServiceStatus, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Service)
        .where(and_(Service.status == status, Service.landlord_id==cl.id))
        .order_by(Service.created_at, Service.id)
    )
    return paginate(db, query, pagination)

@router.delete("/delete/{id}", status_code=204)
def delete_service(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Service).where(and_(Service.id == id, Service.landlord_id==cl.id))
    db_service = db.execute(query).scalar_one_or_none()
    if not db_service:
        raise HTTPException(status_code=404, detail="Service not found")
    delete_entity_notes(db, NoteEntityType.SERVICE, id, cl.id)
    db.delete(db_service)
    db.commit()
    return

@router.put("/update/put/{id}", response_model=SchemaServiceResponse)
def update_service_by_put(id: int, service: SchemaServiceUpdate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_board(db, cl.id)
    query = select(Service).where(and_(Service.id == id, Service.landlord_id==cl.id))
    db_service = db.execute(query).scalar_one_or_none()
    if not db_service:
        raise HTTPException(status_code=404, detail="Service not found")

    check_property(db, cl.id, service.property_id)
    if service.column_id is not None or service.status != db_service.status:
        place(db_service, target_column(db, cl.id, service))
    db_service.property_id = service.property_id
    db_service.name = service.name
    db_service.description = service.description
    db_service.value = service.value
    db_service.priority = service.priority
    db_service.due_date = service.due_date

    db.commit()
    db.refresh(db_service)
    return db_service

@router.patch("/update/patch/{id}", response_model=SchemaServiceResponse)
def update_status_patch_service(id: int, service: SchemaServiceStatus, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_board(db, cl.id)
    query = select(Service).where(and_(Service.id == id, Service.landlord_id==cl.id))
    db_service = db.execute(query).scalar_one_or_none()
    if not db_service:
        raise HTTPException(status_code=404, detail="Service not found")

    if service.status != db_service.status:
        place(db_service, column_for(db, cl.id, service.status))

    db.commit()
    db.refresh(db_service)
    return db_service

# deixa mais facil para o front pegar todos os serviços de uma propriedade especifica, sem precisar filtrar no front
@router.get("/get/property/{property_id}", response_model=Page[SchemaServiceResponse])
def service_get_by_property(property_id: int, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Service)
        .where(and_(Service.property_id == property_id, Service.landlord_id==cl.id))
        .order_by(Service.created_at, Service.id)
    )
    return paginate(db, query, pagination)

# com um status especifico
@router.get("/get/property/{property_id}/status/{status}", response_model=Page[SchemaServiceResponse])
def service_get_by_property_and_status(property_id: int, status: ServiceStatus, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Service)
        .where(and_(Service.property_id == property_id, Service.status == status, Service.landlord_id==cl.id))
        .order_by(Service.created_at, Service.id)
    )
    return paginate(db, query, pagination)
