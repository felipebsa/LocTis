from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.enums import ContractStatus
from app.core.rent import next_month, owner_costs, today
from app.core.security import get_current_user
from app.core.tenant import in_use, not_in_trash
from app.core.tax import CONSUMPTION_TAX_PROPERTIES, CONSUMPTION_TAX_YEARLY_RENT, MINIMUM_PAYMENT, monthly_tax, payment_deadline, table_year
from app.core.text import SensibleDate
from app.database import get_db
from app.models.client import Client
from app.models.contract import Contract
from app.models.payment import Payment
from app.models.property import Property
from app.schemas.tax import SchemaTax

router = APIRouter(prefix="/tax", tags=["tax"])


@router.get("", response_model=SchemaTax)
def tax(month: Optional[SensibleDate] = None, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Impostos do mês em que o dinheiro entrou, que pode ser outro que não o mês do aluguel."""
    month = (month or today()).replace(day=1)
    rows = db.execute(
        select(Payment, Contract, Property, Client.name, Client.cpf)
        .join(Contract, Contract.id == Payment.contract_id)
        .join(Property, Property.id == Contract.property_id)
        .join(Client, Client.id == Contract.client_id)
        .where(Payment.landlord_id == cl.id, not_in_trash(Contract, cl.id), Payment.paid_at >= month, Payment.paid_at < next_month(month))
        .order_by(Payment.paid_at, Payment.id)
    ).all()

    payments = []
    for payment, contract, prop, client_name, document in rows:
        rent = payment.amount - payment.charges
        payments.append({
            "contract_id": contract.id,
            "property_id": prop.id,
            "property_name": prop.name,
            "client_id": contract.client_id,
            "client_name": client_name,
            "payer": "company" if len(document) == 14 else "person",
            "rent": rent,
            "owner_costs": min(owner_costs(contract, rent), rent),
        })

    def total(payer: str, field: str) -> Decimal:
        return sum((p[field] for p in payments if p["payer"] == payer), Decimal(0))

    year = table_year(month.year)
    estimate = None
    if year is not None:
        rent, costs = total("person", "rent"), total("person", "owner_costs")
        estimate = {
            "table_year": year,
            "deadline": payment_deadline(month),
            "rent": rent,
            "owner_costs": costs,
            "income": rent - costs,
            "minimum_payment": MINIMUM_PAYMENT,
            **monthly_tax(rent - costs, year),
        }

    rented, monthly_rent = db.execute(
        select(func.count(func.distinct(Contract.property_id)), func.coalesce(func.sum(Contract.value), 0))
        # só o que está valendo hoje: um contrato renovado já tem o próximo cadastrado, e ele não pode contar em dobro
        .where(in_use(Contract, cl.id), Contract.status == ContractStatus.ACTIVE, func.date(Contract.start_date) <= today(), func.date(Contract.end_date) >= today())
    ).one()
    return {
        "month": month,
        "payments": payments,
        "company_rent": total("company", "rent"),
        "monthly_tax": estimate,
        "consumption_tax": {
            "rented_properties": rented,
            "yearly_rent": monthly_rent * 12,
            "properties_limit": CONSUMPTION_TAX_PROPERTIES,
            "yearly_rent_limit": CONSUMPTION_TAX_YEARLY_RENT,
            "applies": rented > CONSUMPTION_TAX_PROPERTIES and monthly_rent * 12 > CONSUMPTION_TAX_YEARLY_RENT,
        },
    }
