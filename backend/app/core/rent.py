"""Regras do aluguel do mês. A cobrança não fica no banco: ela é calculada do contrato, e só o pagamento é guardado."""
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone

from app.core.enums import ContractStatus
from app.models.contract import Contract
from app.models.payment import Payment

BRASILIA = timezone(timedelta(hours=-3))  # o servidor roda em UTC, e o dia vira antes lá


def today() -> date:
    return datetime.now(BRASILIA).date()


def next_month(month: date) -> date:
    return (month.replace(day=28) + timedelta(days=4)).replace(day=1)


def due_day(contract: Contract) -> int:
    """Dia de vencimento preenchido no contrato; sem ele, o dia em que o contrato começou."""
    day = (contract.extra_data or {}).get("dia_vencimento")
    return day if isinstance(day, int) and 1 <= day <= 31 else contract.start_date.day


def due_date(contract: Contract, month: date) -> date | None:
    """Vencimento do contrato naquele mês, ou None se não há aluguel nele. Doze meses de contrato dão doze aluguéis."""
    due = month.replace(day=min(due_day(contract), monthrange(month.year, month.month)[1]))
    start, end = contract.start_date.date(), contract.end_date.date()
    if due < start or due > end or (due == end and end.day == start.day):
        return None
    return due


def first_tracked_month(contract: Contract) -> date:
    """O controle começa no mês em que o contrato foi cadastrado: meses anteriores não viram atraso."""
    created = contract.created_at.replace(tzinfo=timezone.utc).astimezone(BRASILIA).date()
    return max(created, contract.start_date.date()).replace(day=1)


def build_rent(contract: Contract, address: str, client_name: str, client_phone: str | None, month: date, payment: Payment | None, now: date) -> dict | None:
    """O aluguel daquele contrato no mês, pago ou não. None se o contrato não cobra nada nele."""
    due = due_date(contract, month)
    if payment is None:
        # encerrado antes da hora não gera cobrança nova; o que já foi pago continua no histórico
        if due is None or contract.status == ContractStatus.TERMINATED or month < first_tracked_month(contract):
            return None
    return {
        "contract_id": contract.id,
        "property_id": contract.property_id,
        "address": address,
        "client_name": client_name,
        "client_phone": client_phone,
        "month": month,
        # as datas do contrato podem ter mudado depois do pagamento
        "due_date": due or payment.paid_at,
        "value": payment.amount if payment else contract.value,
        "status": "paid" if payment else "late" if due < now else "open",
        "payment_id": payment.id if payment else None,
        "paid_at": payment.paid_at if payment else None,
    }
