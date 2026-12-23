from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.pagination import Page, Pagination, paginate
from app.core.rent import charges, due_date, today
from app.core.security import get_current_user
from app.database import get_db
from app.models.contract import Contract
from app.models.payment import Payment
from app.schemas.payment import SchemaPaymentCreate, SchemaPaymentResponse

router = APIRouter(prefix="/payment", tags=["payments"])


@router.post("/register", status_code=201, response_model=SchemaPaymentResponse)
def payment_create(payment: SchemaPaymentCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    contract = db.execute(
        select(Contract).where(and_(Contract.id == payment.contract_id, Contract.landlord_id == cl.id))
    ).scalar_one_or_none()
    if contract is None:
        raise HTTPException(status_code=404, detail="Contract not found")
    if due_date(contract, payment.month) is None:
        raise HTTPException(status_code=400, detail="Contract has no rent in this month")
    paid_at = payment.paid_at or today()
    if paid_at > today():
        raise HTTPException(status_code=400, detail="paid_at cannot be in the future")

    extra = sum(charges(contract).values())
    amount = payment.amount or contract.value + extra
    db_payment = Payment(
        landlord_id=cl.id,
        contract_id=contract.id,
        month=payment.month,
        amount=amount,
        charges=min(extra, amount),
        paid_at=paid_at,
    )
    db.add(db_payment)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Rent already received in this month")
    db.refresh(db_payment)
    return db_payment


@router.get("/get/all", response_model=Page[SchemaPaymentResponse])
def payment_get_all(contract_id: Optional[int] = None, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = select(Payment).where(Payment.landlord_id == cl.id)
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
