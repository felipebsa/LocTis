from datetime import date, datetime, time, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import ContractStatus, NoteEntityType, PropertyStatus, ServiceStatus
from app.core.rent import build_rent, first_tracked_month, next_anniversary, next_month, today
from app.core.security import get_current_user
from app.core.tenant import get_owned_entity, in_use, not_in_trash
from app.core.text import SensibleDate
from app.database import get_db
from app.models.client import Client
from app.models.contract import Contract
from app.models.payment import Payment
from app.models.property import Property
from app.models.service import Service
from app.schemas.payment import SchemaDashboard, SchemaRent

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

ENDING_WINDOW = timedelta(days=60)
ADJUSTMENT_WINDOW = timedelta(days=30)
DUE_WINDOW = timedelta(days=7)
MAX_REPORT_MONTHS = 36
LATE_WINDOW = timedelta(days=365)  # atrasos mais antigos que isso saem da lista


@router.get("", response_model=SchemaDashboard)
def dashboard(month: Optional[SensibleDate] = None, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Tudo o que a página inicial mostra, em uma requisição só."""
    now = today()
    month = (month or now).replace(day=1)
    oldest = min(month, (now - LATE_WINDOW).replace(day=1))

    contracts = db.execute(
        select(Contract, Property, Client.name, Client.phone)
        .join(Property, Property.id == Contract.property_id)
        .join(Client, Client.id == Contract.client_id)
        .where(
            not_in_trash(Contract, cl.id),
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
        return db.execute(select(func.count()).select_from(model).where(in_use(model, cl.id), *where)).scalar_one()

    pending = (
        select(Service, Property)
        .outerjoin(Property, Property.id == Service.property_id)
        .where(
            in_use(Service, cl.id),
            # o que já está em andamento só aparece quando o prazo aperta
            or_(Service.status == ServiceStatus.PENDING, and_(Service.status == ServiceStatus.IN_PROGRESS, Service.due_date <= now + DUE_WINDOW)),
        )
        .order_by(Service.priority.desc(), Service.due_date.asc().nulls_last(), Service.created_at, Service.id)
    )
    vacant = (
        select(Property)
        .where(in_use(Property, cl.id), Property.status == PropertyStatus.AVAILABLE)
        .order_by(Property.priority.desc(), Property.address)
    )
    in_force = [row for row in contracts if row[0].status == ContractStatus.ACTIVE and row[0].shelf is None]

    def renewed(contract) -> bool:
        return any(c.property_id == contract.property_id and c.start_date >= contract.end_date for c, *_ in in_force)

    ending = [
        {"id": c.id, "property_id": c.property_id, "property_name": prop.name, "client_id": c.client_id, "client_name": name, "end_date": c.end_date.date()}
        for c, prop, name, _ in in_force
        # inclui os que já passaram do prazo e ninguém renovou nem encerrou
        if c.end_date.date() <= now + ENDING_WINDOW and not renewed(c)
    ]
    adjustments = [
        {"id": c.id, "property_id": c.property_id, "property_name": prop.name, "client_name": name, "date": day, "index": (c.extra_data or {}).get("indice_reajuste")}
        for c, prop, name, _ in in_force
        if (day := next_anniversary(c, now)) and day <= now + ADJUSTMENT_WINDOW
    ]
    return {
        "month": month,
        "rents": sorted((item for row in contracts if (item := rent(row, month))), key=lambda r: (-r["priority"], r["due_date"], r["property_name"])),
        "previous_late": sorted(previous_late, key=lambda r: (-r["priority"], r["due_date"], r["property_name"])),
        "ending_contracts": sorted(ending, key=lambda c: c["end_date"]),
        "adjustments": sorted(adjustments, key=lambda a: a["date"]),
        "pending_services": [{"id": s.id, "name": s.name, "property_name": prop.name if prop else None, "priority": s.priority, "due_date": s.due_date} for s, prop in db.execute(pending)],
        "vacant_properties": db.execute(vacant).scalars().all(),
        "counts": {
            "properties": count(Property),
            "clients": count(Client),
            "contracts": count(Contract, Contract.status == ContractStatus.ACTIVE),
            "services": count(Service, Service.status.in_([ServiceStatus.PENDING, ServiceStatus.IN_PROGRESS])),
        },
    }


def recent_rents(db: Session, landlord_id: int, *where) -> list[dict]:
    """Aluguéis dos últimos 12 meses e do mês atual, do mais novo para o mais antigo."""
    now = today()
    contracts = db.execute(
        select(Contract, Property, Client.name, Client.phone)
        .join(Property, Property.id == Contract.property_id)
        .join(Client, Client.id == Contract.client_id)
        .where(not_in_trash(Contract, landlord_id), Contract.status != ContractStatus.PENDING, *where)
    ).all()
    payments = {
        (p.contract_id, p.month): p
        for p in db.execute(select(Payment).where(Payment.contract_id.in_([row[0].id for row in contracts]))).scalars()
    }
    rents = []
    month = (now - LATE_WINDOW).replace(day=1)
    while month <= now:
        rents += [build_rent(*row, month, payments.get((row[0].id, month)), now) for row in contracts]
        month = next_month(month)
    return sorted(filter(None, rents), key=lambda r: r["due_date"], reverse=True)


@router.get("/property/{property_id}/rents", response_model=list[SchemaRent])
def property_rents(property_id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    if get_owned_entity(db, NoteEntityType.PROPERTY, property_id, cl.id) is None:
        raise HTTPException(status_code=404, detail="Property not found")
    return recent_rents(db, cl.id, Contract.property_id == property_id)


@router.get("/client/{client_id}/rents", response_model=list[SchemaRent])
def client_rents(client_id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    if get_owned_entity(db, NoteEntityType.CLIENT, client_id, cl.id) is None:
        raise HTTPException(status_code=404, detail="Client not found")
    return recent_rents(db, cl.id, Contract.client_id == client_id)


@router.get("/rents", response_model=list[SchemaRent])
def rents_between(start: SensibleDate, end: SensibleDate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Todos os aluguéis entre dois meses, pagos ou não. É a base dos relatórios."""
    start, end = start.replace(day=1), end.replace(day=1)
    months = [start]
    while months[-1] < end and len(months) <= MAX_REPORT_MONTHS:
        months.append(next_month(months[-1]))
    if end < start or len(months) > MAX_REPORT_MONTHS:
        raise HTTPException(status_code=400, detail="Invalid period")
    now = today()
    contracts = db.execute(
        select(Contract, Property, Client.name, Client.phone)
        .join(Property, Property.id == Contract.property_id)
        .join(Client, Client.id == Contract.client_id)
        .where(not_in_trash(Contract, cl.id), Contract.status != ContractStatus.PENDING)
    ).all()
    payments = {
        (p.contract_id, p.month): p
        for p in db.execute(select(Payment).where(Payment.landlord_id == cl.id, Payment.month.between(start, end))).scalars()
    }
    return [item for month in months for row in contracts if (item := build_rent(*row, month, payments.get((row[0].id, month)), now))]
