from datetime import date, datetime, time, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.enums import ContractStatus, PropertyStatus, ServiceStatus
from app.core.rent import build_rent, first_tracked_month, next_month, today
from app.core.security import get_current_user
from app.database import get_db
from app.models.client import Client
from app.models.contract import Contract
from app.models.payment import Payment
from app.models.property import Property
from app.models.service import Service
from app.schemas.payment import SchemaDashboard, SchemaRent

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

ENDING_WINDOW = timedelta(days=60)
LATE_WINDOW = timedelta(days=365)  # atrasos mais antigos que isso saem da lista


@router.get("", response_model=SchemaDashboard)
def dashboard(month: Optional[date] = None, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Tudo o que a página inicial mostra, em uma requisição só."""
    now = today()
    month = (month or now).replace(day=1)
    oldest = min(month, (now - LATE_WINDOW).replace(day=1))

    contracts = db.execute(
        select(Contract, Property, Client.name, Client.phone)
        .join(Property, Property.id == Contract.property_id)
        .join(Client, Client.id == Contract.client_id)
        .where(
            Contract.landlord_id == cl.id,
            Contract.status != ContractStatus.PENDING,
            Contract.end_date >= datetime.combine(oldest, time()),
        )
    ).all()
    payments = {
        (p.contract_id, p.month): p
        for p in db.execute(select(Payment).where(Payment.landlord_id == cl.id, Payment.month >= oldest)).scalars()
    }

    def rent(row, rent_month: date) -> dict | None:
        return build_rent(*row, rent_month, payments.get((row[0].id, rent_month)), now)

    previous_late = []
    for row in contracts:
        past = max(first_tracked_month(row[0]), oldest)
        while past < now.replace(day=1):
            item = rent(row, past) if past != month else None
            if item and item["status"] == "late":
                previous_late.append(item)
            past = next_month(past)

    def count(model, *where):
        return db.execute(select(func.count()).select_from(model).where(model.landlord_id == cl.id, *where)).scalar_one()

    pending = (
        select(Service, Property)
        .join(Property, Property.id == Service.property_id)
        .where(Service.landlord_id == cl.id, Service.status == ServiceStatus.PENDING)
        .order_by(Service.created_at, Service.id)
    )
    vacant = (
        select(Property)
        .where(Property.landlord_id == cl.id, Property.status == PropertyStatus.AVAILABLE)
        .order_by(Property.address)
    )
    ending = [
        {"id": c.id, "property_id": c.property_id, "property_name": prop.name, "client_name": name, "end_date": c.end_date.date()}
        for c, prop, name, _ in contracts
        # inclui os que já passaram do prazo e ninguém renovou nem encerrou
        if c.status == ContractStatus.ACTIVE and c.end_date.date() <= now + ENDING_WINDOW
    ]
    return {
        "month": month,
        "rents": sorted((item for row in contracts if (item := rent(row, month))), key=lambda r: (r["due_date"], r["property_name"])),
        "previous_late": sorted(previous_late, key=lambda r: (r["due_date"], r["property_name"])),
        "ending_contracts": sorted(ending, key=lambda c: c["end_date"]),
        "pending_services": [{"id": s.id, "name": s.name, "property_name": prop.name} for s, prop in db.execute(pending)],
        "vacant_properties": db.execute(vacant).scalars().all(),
        "counts": {
            "properties": count(Property),
            "clients": count(Client),
            "contracts": count(Contract, Contract.status == ContractStatus.ACTIVE),
            "services": count(Service, Service.status.in_([ServiceStatus.PENDING, ServiceStatus.IN_PROGRESS])),
        },
    }


@router.get("/property/{property_id}/rents", response_model=list[SchemaRent])
def property_rents(property_id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Aluguéis do imóvel nos últimos 12 meses e no mês atual, do mais novo para o mais antigo."""
    db_property = db.execute(select(Property).where(Property.id == property_id, Property.landlord_id == cl.id)).scalar_one_or_none()
    if db_property is None:
        raise HTTPException(status_code=404, detail="Property not found")
    now = today()
    contracts = db.execute(
        select(Contract, Client.name, Client.phone)
        .join(Client, Client.id == Contract.client_id)
        .where(Contract.property_id == property_id, Contract.landlord_id == cl.id, Contract.status != ContractStatus.PENDING)
    ).all()
    payments = {
        (p.contract_id, p.month): p
        for p in db.execute(select(Payment).where(Payment.contract_id.in_([c.id for c, _, _ in contracts]))).scalars()
    }
    rents = []
    month = (now - LATE_WINDOW).replace(day=1)
    while month <= now:
        for contract, name, phone in contracts:
            rents.append(build_rent(contract, db_property, name, phone, month, payments.get((contract.id, month)), now))
        month = next_month(month)
    return sorted(filter(None, rents), key=lambda r: r["due_date"], reverse=True)
