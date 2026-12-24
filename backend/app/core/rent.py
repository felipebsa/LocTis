"""Regras do aluguel do mês. A cobrança não fica no banco: ela é calculada do contrato, e só o pagamento é guardado."""
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from app.core.enums import ContractStatus
from app.models.contract import Contract
from app.models.payment import Payment
from app.models.property import Property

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


def next_anniversary(contract: Contract, now: date) -> date | None:
    """Próximo aniversário do contrato, quando o aluguel pode ser reajustado. None se ele acaba antes ou no mesmo dia."""
    start = contract.start_date.date()
    for year in (max(now.year, start.year + 1), max(now.year, start.year + 1) + 1):
        day = start.replace(year=year, day=min(start.day, monthrange(year, start.month)[1]))
        if day >= now:
            return day if day < contract.end_date.date() else None
    return None


def first_tracked_month(contract: Contract) -> date:
    """O controle começa no mês em que o contrato foi cadastrado: meses anteriores não viram atraso."""
    created = contract.created_at.replace(tzinfo=timezone.utc).astimezone(BRASILIA).date()
    return max(created, contract.start_date.date()).replace(day=1)


def _amount(contract: Contract, key: str) -> Decimal:
    """Número do extra_data, que é livre: qualquer coisa que não seja um valor positivo conta como zero."""
    value = (contract.extra_data or {}).get(key)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 < value < 1_000_000:
        return Decimal(0)
    return Decimal(str(value)).quantize(Decimal("0.01"))


# campo do contrato: nome na cobrança. Quem paga fica em "<campo>_quem":
# "junto" (inquilino, com o aluguel), "inquilino" (direto) ou "dono"
CHARGES = {"iptu": "IPTU", "condominio": "condomínio"}


def charges(contract: Contract) -> dict[str, Decimal]:
    """O que o inquilino paga junto com o aluguel."""
    extra = contract.extra_data or {}
    return {label: value for key, label in CHARGES.items() if extra.get(f"{key}_quem") == "junto" and (value := _amount(contract, key))}


def owner_costs(contract: Contract, rent: Decimal) -> Decimal:
    """O que o dono paga pelo imóvel no mês e pode descontar do aluguel no imposto de renda."""
    extra = contract.extra_data or {}
    paid = sum((_amount(contract, key) for key in CHARGES if extra.get(f"{key}_quem") == "dono"), Decimal(0))
    return paid + (rent * min(_amount(contract, "taxa_administracao"), Decimal(100)) / 100).quantize(Decimal("0.01"))


def build_rent(contract: Contract, prop: Property, client_name: str, client_phone: str | None, month: date, payment: Payment | None, now: date) -> dict | None:
    """O aluguel daquele contrato no mês, pago ou não. None se o contrato não cobra nada nele."""
    due = due_date(contract, month)
    if payment is None:
        # encerrado antes da hora ou arquivado não gera cobrança nova; o que já foi pago continua no histórico
        if due is None or contract.status == ContractStatus.TERMINATED or contract.shelf is not None or month < first_tracked_month(contract):
            return None
    extra = charges(contract)
    return {
        "contract_id": contract.id,
        "property_id": contract.property_id,
        "property_name": prop.name,
        "priority": prop.priority,
        "client_id": contract.client_id,
        "client_name": client_name,
        "client_phone": client_phone,
        "month": month,
        # as datas do contrato podem ter mudado depois do pagamento
        "due_date": due or payment.paid_at,
        "value": payment.amount if payment else contract.value + sum(extra.values()),
        "charges": payment.charges if payment else sum(extra.values()),
        "charges_label": " e ".join(extra) or None,
        "status": "paid" if payment else "late" if due < now else "open",
        "payment_id": payment.id if payment else None,
        "paid_at": payment.paid_at if payment else None,
    }
