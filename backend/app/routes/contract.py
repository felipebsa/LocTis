from datetime import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from app.database import get_db
from app.core.security import get_current_user
from app.core.board import lock_account
from app.core.contracts import overlapping_contract, sync_property_status
from sqlalchemy import select, and_
from sqlalchemy.orm import Session
from app.schemas.contract import SchemaContractCreate, SchemaContractRenew, SchemaContractResponse, SchemaContractStatus, SchemaContractUpdate
from app.models.contract import Contract
from app.models.client import Client
from app.models.property import Property
from app.core.enums import ContractStatus, Shelf
from app.core.pagination import Pagination, Page, paginate
from app.core.rent import today
from app.core.shelf import ShelfType, shelve
from app.core.tenant import in_use, not_in_trash
from sqlalchemy.exc import IntegrityError

router = APIRouter(prefix="/contract", tags=["contracts"])

def check_active_contract(db: Session, landlord_id: int, property_id: int, start_date: datetime, end_date: datetime, contract_id: Optional[int] = None):
    """Um contrato ativo não pode já ter terminado nem dividir o período com outro ativo do mesmo imóvel."""
    if end_date.date() < today():
        raise HTTPException(status_code=400, detail="An active contract cannot have an end_date in the past")

    # trava o imóvel até o commit: dois cadastros simultâneos não passam juntos pela conferência
    db.execute(select(Property.id).where(and_(Property.id == property_id, in_use(Property, landlord_id))).with_for_update())
    if overlapping_contract(db, landlord_id, property_id, start_date, end_date, contract_id) is not None:
        raise HTTPException(status_code=409, detail="Property already has an active contract in this period")

@router.post("/register", status_code=201, response_model=SchemaContractResponse)
def contract_create(contract: SchemaContractCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    query_p = select(Property).where(and_(Property.id==contract.property_id, in_use(Property, cl.id)))
    get_query_p = db.execute(query_p).scalar_one_or_none()
    if get_query_p is None:
        raise HTTPException(status_code=404, detail="not exist this property id")

    query_c = select(Client).where(and_(Client.id==contract.client_id, in_use(Client, cl.id)))
    get_query_c = db.execute(query_c).scalar_one_or_none()
    if get_query_c is None:
        raise HTTPException(status_code=404, detail="not exist this client id")

    if contract.status == ContractStatus.ACTIVE:
        check_active_contract(db, cl.id, contract.property_id, contract.start_date, contract.end_date)

    db_contract = Contract(
        landlord_id = cl.id,
        property_id = contract.property_id,
        client_id = contract.client_id,
        value = contract.value,
        start_date = contract.start_date,
        end_date = contract.end_date,
        status = contract.status,
        extra_data = contract.extra_data,
        priority = contract.priority
    )
    db.add(db_contract)
    try:
        if contract.status == ContractStatus.ACTIVE:  # um rascunho ou contrato antigo não muda o imóvel
            sync_property_status(db, contract.property_id)
        db.commit()
        db.refresh(db_contract)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Invalid data: end_date must be greater than start_date and value must be greater than zero.")
    return db_contract

@router.get("/get/all", response_model=Page[SchemaContractResponse])
def contract_get_all(
    status: Optional[ContractStatus] = None,
    property_id: Optional[int] = None,
    client_id: Optional[int] = None,
    include_archived: bool = False,
    pagination: Pagination = Depends(),
    db: Session = Depends(get_db),
    cl=Depends(get_current_user),
):
    query = select(Contract).where((not_in_trash if include_archived else in_use)(Contract, cl.id))
    if status is not None:
        query = query.where(Contract.status == status)
    if property_id is not None:
        query = query.where(Contract.property_id == property_id)
    if client_id is not None:
        query = query.where(Contract.client_id == client_id)
    query = query.order_by(Contract.created_at, Contract.id)
    return paginate(db, query, pagination)

@router.get("/get/id/{id}", response_model=SchemaContractResponse)
def contract_get_by_id(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Contract).where(and_(Contract.id == id, in_use(Contract, cl.id)))
    db_contract = db.execute(query).scalar_one_or_none()
    if not db_contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    return db_contract

@router.get("/get/status/{status}", response_model=Page[SchemaContractResponse])
def contract_get_by_status(status: ContractStatus, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Contract)
        .where(and_(Contract.status == status, in_use(Contract, cl.id)))
        .order_by(Contract.created_at, Contract.id)
    )
    return paginate(db, query, pagination)

@router.delete("/delete/{id}", status_code=204)
def delete_contract(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Vai para a lixeira. Apagar de verdade é em /shelf/purge."""
    query = select(Contract.id).where(and_(Contract.id == id, in_use(Contract, cl.id)))
    if db.execute(query).scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Contract not found")
    shelve(db, cl.id, Shelf.TRASH, [(ShelfType.CONTRACT, id)])

@router.put("/update/put/{id}", response_model=SchemaContractResponse)
def update_by_put_contract(id: int, contract: SchemaContractUpdate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    query = select(Contract).where(and_(Contract.id == id, in_use(Contract, cl.id)))
    db_contract = db.execute(query).scalar_one_or_none()
    if not db_contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    query_p = select(Property).where(and_(Property.id==contract.property_id, in_use(Property, cl.id)))
    get_query_p = db.execute(query_p).scalar_one_or_none()
    if get_query_p is None:
        raise HTTPException(status_code=404, detail="not exist this property id")

    query_c = select(Client).where(and_(Client.id==contract.client_id, in_use(Client, cl.id)))
    get_query_c = db.execute(query_c).scalar_one_or_none()
    if get_query_c is None:
        raise HTTPException(status_code=404, detail="not exist this client id")

    if contract.status == ContractStatus.ACTIVE:
        check_active_contract(db, cl.id, contract.property_id, contract.start_date, contract.end_date, id)

    affected = {db_contract.property_id, contract.property_id}
    status_matters = ContractStatus.ACTIVE in (db_contract.status, contract.status)
    db_contract.property_id = contract.property_id
    db_contract.client_id = contract.client_id
    db_contract.value = contract.value
    db_contract.start_date = contract.start_date
    db_contract.end_date = contract.end_date
    db_contract.status = contract.status
    db_contract.extra_data = contract.extra_data
    db_contract.priority = contract.priority
    try:
        if status_matters:
            for property_id in affected:
                sync_property_status(db, property_id)
        db.commit()
        db.refresh(db_contract)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Invalid data: end_date must be greater than start_date and value must be greater than zero.")
    return db_contract

@router.patch("/update/patch/{id}", response_model=SchemaContractResponse)
def update_status_patch_contract(id: int, contract: SchemaContractStatus, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    query = select(Contract).where(and_(Contract.id == id, in_use(Contract, cl.id)))
    db_contract = db.execute(query).scalar_one_or_none()
    if not db_contract:
        raise HTTPException(status_code=404, detail="Contract not found")
    if contract.status == ContractStatus.ACTIVE:
        check_active_contract(db, cl.id, db_contract.property_id, db_contract.start_date, db_contract.end_date, id)
    status_matters = ContractStatus.ACTIVE in (db_contract.status, contract.status)
    db_contract.status = contract.status
    if status_matters:
        sync_property_status(db, db_contract.property_id)
    db.commit()
    db.refresh(db_contract)
    return db_contract

@router.post("/renew/{id}", status_code=201, response_model=SchemaContractResponse)
def renew_contract(id: int, renewal: SchemaContractRenew, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Cria o contrato seguinte, que começa quando este termina. O antigo fica no histórico com o valor que tinha."""
    lock_account(db, cl.id)
    old = db.execute(select(Contract).where(and_(Contract.id == id, in_use(Contract, cl.id)))).scalar_one_or_none()
    if old is None:
        raise HTTPException(status_code=404, detail="Contract not found")
    if old.status not in (ContractStatus.ACTIVE, ContractStatus.EXPIRED):
        raise HTTPException(status_code=400, detail="Only an active or expired contract can be renewed")
    if renewal.end_date <= old.end_date:
        raise HTTPException(status_code=400, detail="Invalid data: end_date must be greater than start_date and value must be greater than zero.")
    check_active_contract(db, cl.id, old.property_id, old.end_date, renewal.end_date, id)
    if old.end_date.date() < today():
        old.status = ContractStatus.EXPIRED
    new = Contract(
        landlord_id=cl.id, property_id=old.property_id, client_id=old.client_id, value=renewal.value, start_date=old.end_date, end_date=renewal.end_date,
        status=ContractStatus.ACTIVE, extra_data=old.extra_data, priority=old.priority, column_id=old.column_id,
    )
    db.add(new)
    sync_property_status(db, old.property_id)
    db.commit()
    db.refresh(new)
    return new

@router.get("/get/property/{property_id}", response_model=Page[SchemaContractResponse])
def contract_get_by_property_id(property_id: int, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = (
        select(Contract)
        .where(and_(Contract.property_id == property_id, in_use(Contract, cl.id)))
        .order_by(Contract.created_at, Contract.id)
    )
    return paginate(db, query, pagination)
