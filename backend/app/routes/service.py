from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select, and_
from app.schemas.service import SchemaServiceCreate, SchemaServiceResponse, SchemaServiceUpdate, SchemaServiceStatus
from app.core.board import SERVICE, column_for, lock_account
from app.models.board import BoardColumn
from app.models.property import Property
from app.models.service import Service
from app.database import get_db
from app.routes.board import own_column, put_in_column
from app.core.security import get_current_user
from app.core.enums import ServiceStatus, Shelf
from app.core.pagination import Pagination, Page, paginate
from app.core.shelf import ShelfType, shelve
from app.core.tenant import in_use, not_in_trash

router = APIRouter(prefix="/service", tags=["service"])

def check_property(db: Session, landlord_id: int, property_id: Optional[int]):
    if property_id is None:
        return
    query = select(Property.id).where(and_(Property.id==property_id, in_use(Property, landlord_id)))
    if db.execute(query).scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="not exist this property id")

def target_column(db: Session, landlord_id: int, service: SchemaServiceCreate) -> BoardColumn:
    if service.column_id is None:
        return column_for(db, landlord_id, service.status)
    return own_column(db, landlord_id, service.column_id, SERVICE)

@router.post("/register", status_code=201, response_model=SchemaServiceResponse)
def service_create(service: SchemaServiceCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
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
    include_archived: bool = False,
    pagination: Pagination = Depends(),
    db: Session = Depends(get_db),
    cl=Depends(get_current_user),
):
    query = select(Service).where((not_in_trash if include_archived else in_use)(Service, cl.id))
    if status is not None:
        query = query.where(Service.status == status)
    if property_id is not None:
        query = query.where(Service.property_id == property_id)
    query = query.order_by(Service.created_at, Service.id)
    return paginate(db, query, pagination)

@router.get("/get/id/{id}", response_model=SchemaServiceResponse)
def service_get_by_id(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Service).where(and_(Service.id == id, in_use(Service, cl.id)))
    db_service = db.execute(query).scalar_one_or_none()
    if not db_service:
        raise HTTPException(status_code=404, detail="Service not found")
    return db_service

@router.get("/get/status/{status}", response_model=Page[SchemaServiceResponse])
def service_get_by_status(status: ServiceStatus, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Service)
        .where(and_(Service.status == status, in_use(Service, cl.id)))
        .order_by(Service.created_at, Service.id)
    )
    return paginate(db, query, pagination)

@router.delete("/delete/{id}", status_code=204)
def delete_service(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Vai para a lixeira. Apagar de verdade é em /shelf/purge."""
    query = select(Service.id).where(and_(Service.id == id, in_use(Service, cl.id)))
    if db.execute(query).scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Service not found")
    shelve(db, cl.id, Shelf.TRASH, [(ShelfType.SERVICE, id)])

@router.put("/update/put/{id}", response_model=SchemaServiceResponse)
def update_service_by_put(id: int, service: SchemaServiceUpdate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    query = select(Service).where(and_(Service.id == id, in_use(Service, cl.id)))
    db_service = db.execute(query).scalar_one_or_none()
    if not db_service:
        raise HTTPException(status_code=404, detail="Service not found")

    check_property(db, cl.id, service.property_id)
    if service.column_id is not None or service.status != db_service.status:
        put_in_column(db_service, target_column(db, cl.id, service))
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
    lock_account(db, cl.id)
    query = select(Service).where(and_(Service.id == id, in_use(Service, cl.id)))
    db_service = db.execute(query).scalar_one_or_none()
    if not db_service:
        raise HTTPException(status_code=404, detail="Service not found")

    if service.status != db_service.status:
        put_in_column(db_service, column_for(db, cl.id, service.status))

    db.commit()
    db.refresh(db_service)
    return db_service

# deixa mais facil para o front pegar todos os serviços de uma propriedade especifica, sem precisar filtrar no front
@router.get("/get/property/{property_id}", response_model=Page[SchemaServiceResponse])
def service_get_by_property(property_id: int, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Service)
        .where(and_(Service.property_id == property_id, in_use(Service, cl.id)))
        .order_by(Service.created_at, Service.id)
    )
    return paginate(db, query, pagination)

# com um status especifico
@router.get("/get/property/{property_id}/status/{status}", response_model=Page[SchemaServiceResponse])
def service_get_by_property_and_status(property_id: int, status: ServiceStatus, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Service)
        .where(and_(Service.property_id == property_id, Service.status == status, in_use(Service, cl.id)))
        .order_by(Service.created_at, Service.id)
    )
    return paginate(db, query, pagination)
