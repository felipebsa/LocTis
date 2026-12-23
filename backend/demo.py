"""Cria uma conta de demonstração com imóveis, contratos e aluguéis. Uso: python demo.py (só no computador, nunca em produção)."""
from datetime import datetime, time, timedelta

from sqlalchemy import select

import app.main  # noqa: F401  carrega todos os models
from app.core.enums import ContractStatus, PropertyKind, PropertyStatus, ServiceStatus
from app.core.rent import due_date, first_tracked_month, next_month, today
from app.core.security import hash_password
from app.database import SessionLocal
from app.models.client import Client
from app.models.contract import Contract
from app.models.landlord import Landlord
from app.models.payment import Payment
from app.models.property import Property
from app.models.service import Service

EMAIL, PASSWORD = "demo@example.com", "demonstracao"

# endereço, tipo, cliente, aluguel, dia de vencimento, dias até o contrato acabar, meses sem pagar
RENTALS = [
    ("Rua Barão de Jundiaí, 282", "HOUSE", "Mariana Alves", 1900, 5, 340, 0),
    ("Av. Jundiaí, 717", "HOUSE", "Rafael Lima", 2400, 10, 230, 2),
    ("Rua do Rosário, 919", "COMMERCIAL_UNIT", "Studio Castro", 2100, 10, 250, 0),
    ("Rua Bela Vista, 1971", "APARTMENT", "Carlos Pereira", 1400, 15, 12, 1),
    ("Av. Jundiaí, 888", "HOUSE", "Beatriz Rocha", 1000, 15, 300, 0),
    ("Rua Senador Fonseca, 365", "COMMERCIAL_UNIT", "Tiago Ramos", 2100, 28, 180, 0),
    ("Av. Nove de Julho, 1023", "WAREHOUSE", "Oficina Nunes", 3200, 30, 460, 0),
]
VACANT = ("Rua Marechal Deodoro, 1252", "HOUSE")
SERVICES = [
    (5, "Vazamento na cozinha", 600, "PENDING"),
    (1, "Pintura da fachada", 1500, "IN_PROGRESS"),
    (3, "Troca de fechadura", 180, "PENDING"),
    (0, "Revisão elétrica", 450, "COMPLETED"),
]


def main():
    with SessionLocal() as db:
        if db.execute(select(Landlord.id).where(Landlord.email == EMAIL)).scalar_one_or_none():
            return print(f"A conta já existe. Entre com {EMAIL} / {PASSWORD}")
        landlord = Landlord(name="Helena Prado", email=EMAIL, password_hash=hash_password(PASSWORD))
        db.add(landlord)
        db.flush()

        now, properties = today(), []
        for i, (address, kind, name, value, day, days_left, unpaid) in enumerate(RENTALS):
            prop = Property(landlord_id=landlord.id, address=f"{address} - Centro, Jundiaí/SP", cep="13201000", kind=PropertyKind[kind], status=PropertyStatus.RENTED)
            client = Client(landlord_id=landlord.id, name=name, cpf=f"{10000000000 + i}", phone="11900000000")
            db.add_all([prop, client])
            db.flush()
            properties.append(prop)
            end = datetime.combine(now + timedelta(days=days_left), time())
            contract = Contract(
                landlord_id=landlord.id, property_id=prop.id, client_id=client.id, value=value, start_date=end - timedelta(days=730), end_date=end,
                status=ContractStatus.ACTIVE, extra_data={"dia_vencimento": day}, created_at=datetime.combine(now - timedelta(days=150), time(12)),
            )
            db.add(contract)
            db.flush()

            due_months, month = [], first_tracked_month(contract)
            while month <= now:
                due = due_date(contract, month)
                if due and due <= now:
                    due_months.append((month, due))
                month = next_month(month)
            for month, due in due_months[:len(due_months) - unpaid]:
                db.add(Payment(landlord_id=landlord.id, contract_id=contract.id, month=month, amount=value, paid_at=due))

        db.add(Property(landlord_id=landlord.id, address=f"{VACANT[0]} - Centro, Jundiaí/SP", cep="13201000", kind=PropertyKind[VACANT[1]], status=PropertyStatus.AVAILABLE))
        for index, name, value, status in SERVICES:
            db.add(Service(landlord_id=landlord.id, property_id=properties[index].id, name=name, description="Exemplo", value=value, status=ServiceStatus[status]))
        db.commit()
        print(f"Conta criada. Entre com {EMAIL} / {PASSWORD}")


if __name__ == "__main__":
    main()
