from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.pagination import Page, Pagination, paginate
from app.core.rent import charges, due_date, today
from app.core.security import get_current_user
from app.core.tenant import in_use, not_in_trash
from app.database import get_db
from app.models.contract import Contract
from app.models.payment import Payment
from app.schemas.payment import SchemaPaymentCreate, SchemaPaymentMany, SchemaPaymentResponse, SchemaPaymentUndo

router = APIRouter(prefix="/payment", tags=["payments"])


def payment_values(contract: Contract, month: date, paid_at: date, amount: Optional[Decimal] = None) -> dict:
    """Sem valor informado, vale o do contrato com os encargos pagos junto."""
    extra = sum(charges(contract).values())
    amount = amount or contract.value + extra
    return {"landlord_id": contract.landlord_id, "contract_id": contract.id, "month": month, "amount": amount, "charges": min(extra, amount), "paid_at": paid_at}


@router.post("/register", status_code=201, response_model=SchemaPaymentResponse)
def payment_create(payment: SchemaPaymentCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    contract = db.execute(
        select(Contract).where(and_(Contract.id == payment.contract_id, in_use(Contract, cl.id)))
    ).scalar_one_or_none()
    if contract is None:
        raise HTTPException(status_code=404, detail="Contract not found")
    if due_date(contract, payment.month) is None:
        raise HTTPException(status_code=400, detail="Contract has no rent in this month")
    paid_at = payment.paid_at or today()
    if paid_at > today():
        raise HTTPException(status_code=400, detail="paid_at cannot be in the future")

    db_payment = Payment(**payment_values(contract, payment.month, paid_at, payment.amount))
    db.add(db_payment)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Rent already received in this month")
    db.refresh(db_payment)
    return db_payment


@router.post("/register/many", status_code=201, response_model=list[SchemaPaymentResponse])
def payment_create_many(body: SchemaPaymentMany, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Marca vários aluguéis como recebidos hoje, pelo valor do contrato. Os que já estavam marcados ficam como estão."""
    wanted = {(rent.contract_id, rent.month) for rent in body.rents}
    ids = {contract_id for contract_id, _ in wanted}
    contracts = {c.id: c for c in db.execute(select(Contract).where(Contract.id.in_(ids), in_use(Contract, cl.id))).scalars()}
    if len(contracts) != len(ids):
        raise HTTPException(status_code=404, detail="Contract not found")
    if any(due_date(contracts[contract_id], month) is None for contract_id, month in wanted):
        raise HTTPException(status_code=400, detail="Contract has no rent in this month")
    rows = [payment_values(contracts[contract_id], month, today()) for contract_id, month in sorted(wanted)]
    created = db.execute(insert(Payment).values(rows).on_conflict_do_nothing(constraint="uq_payment_contract_month").returning(Payment)).scalars().all()
    db.commit()
    return created


@router.post("/undo", status_code=204)
def payment_undo(body: SchemaPaymentUndo, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    ids = set(body.ids)
    deleted = db.execute(delete(Payment).where(Payment.id.in_(ids), Payment.landlord_id == cl.id))
    if deleted.rowcount != len(ids):
        db.rollback()
        raise HTTPException(status_code=404, detail="Payment not found")
    db.commit()


@router.get("/get/all", response_model=Page[SchemaPaymentResponse])
def payment_get_all(contract_id: Optional[int] = None, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Payment).join(Contract, Contract.id == Payment.contract_id).where(Payment.landlord_id == cl.id, not_in_trash(Contract, cl.id))
    if contract_id is not None:
        query = query.where(Payment.contract_id == contract_id)
    return paginate(db, query.order_by(Payment.month.desc(), Payment.id.desc()), pagination)


@router.delete("/delete/{id}", status_code=204)
def payment_delete(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    db_payment = db.execute(select(Payment).where(and_(Payment.id == id, Payment.landlord_id == cl.id))).scalar_one_or_none()
    if db_payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    db.delete(db_payment)
    db.commit()
