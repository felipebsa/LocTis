"""Regras que ligam o contrato ao imóvel, usadas no cadastro, no arquivo e na lixeira."""
from datetime import datetime
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import ContractStatus, PropertyStatus
from app.core.tenant import in_use
from app.models.contract import Contract
from app.models.property import Property


def overlapping_contract(db: Session, landlord_id: int, property_id: int, start_date: datetime, end_date: datetime, contract_id: Optional[int] = None) -> Optional[int]:
    """Outro contrato ativo do mesmo imóvel que divide algum dia com este período."""
    query = select(Contract.id).where(
        in_use(Contract, landlord_id),
        Contract.property_id == property_id,
        Contract.status == ContractStatus.ACTIVE,
        Contract.start_date < end_date,
        Contract.end_date > start_date,
    )
    if contract_id is not None:
        query = query.where(Contract.id != contract_id)
    return db.execute(query.limit(1)).scalar_one_or_none()


def sync_property_status(db: Session, property_id: int):
    """Imóvel com contrato ativo fica alugado; sem nenhum, volta a ficar disponível. Manutenção e inativo são escolha do dono."""
    db.flush()
    db_property = db.get(Property, property_id)
    has_active = db.execute(
        select(Contract.id).where(in_use(Contract, db_property.landlord_id), Contract.property_id == property_id, Contract.status == ContractStatus.ACTIVE).limit(1)
    ).scalar_one_or_none() is not None
    if has_active:
        db_property.status = PropertyStatus.RENTED
    elif db_property.status == PropertyStatus.RENTED:
        db_property.status = PropertyStatus.AVAILABLE
