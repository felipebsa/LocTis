"""Cria uma conta de demonstração com imóveis, contratos e aluguéis. Uso: python demo.py (só no computador, nunca em produção)."""
from datetime import datetime, time, timedelta

from sqlalchemy import select

import app.main  # noqa: F401  carrega todos os models
from app.core.board import SERVICE, add_default_columns
from app.core.enums import ContractStatus, Priority, PropertyKind, PropertyStatus, ServiceStatus
from app.core.rent import charges, due_date, first_tracked_month, next_month, today
from app.core.security import hash_password
from app.database import SessionLocal
from app.models.board import BoardColumn
from app.models.client import Client
from app.models.contract import Contract
from app.models.landlord import Landlord
from app.models.payment import Payment
from app.models.property import Property
from app.models.service import Service

EMAIL, PASSWORD = "demo@example.com", "demonstracao"

# endereço, tipo, cliente, aluguel, dia de vencimento, dias até o contrato acabar, meses sem pagar, condomínio, dados do imóvel, encargos do contrato
RENTALS = [
    ("Rua Barão de Jundiaí, 282", "HOUSE", "Mariana Alves", 1900, 5, 340, 0, None, {}, {"iptu": 110, "iptu_quem": "junto"}),
    ("Av. Jundiaí, 717", "HOUSE", "Rafael Lima", 2400, 10, 230, 2, None, {}, {"iptu": 145, "iptu_quem": "dono"}),
    ("Rua do Rosário, 919", "COMMERCIAL_UNIT", "Studio Castro", 2100, 10, 250, 0, "Centro Empresarial Rosário", {"numero": "12"}, {"iptu": 90, "iptu_quem": "inquilino", "condominio": 380, "condominio_quem": "inquilino"}),
    ("Rua Bela Vista, 1971", "APARTMENT", "Carlos Pereira", 1400, 15, 12, 1, "Edifício Bela Vista", {"numero": "31", "bloco": "A"}, {"iptu": 60, "iptu_quem": "junto", "condominio": 420, "condominio_quem": "junto"}),
    ("Rua Bela Vista, 1971", "APARTMENT", "Beatriz Rocha", 1350, 15, 300, 0, "Edifício Bela Vista", {"numero": "42", "bloco": "A"}, {"iptu": 60, "iptu_quem": "dono", "condominio": 420, "condominio_quem": "inquilino"}),
    ("Rua Senador Fonseca, 365", "COMMERCIAL_UNIT", "Tiago Ramos", 2100, 28, 180, 0, None, {}, {}),
    ("Av. Nove de Julho, 1023", "WAREHOUSE", "Oficina Nunes", 3200, 30, 460, 0, None, {"area_m2": 420}, {"iptu": 230, "iptu_quem": "inquilino"}),
]
COMPANIES = {"Studio Castro", "Oficina Nunes"}  # pagam com CNPJ
VACANT = [("Rua Marechal Deodoro, 1252", "HOUSE", None, {}), ("Rua Bela Vista, 1971", "APARTMENT", "Edifício Bela Vista", {"numero": "53", "bloco": "B"})]
SERVICES = [
    (5, "Vazamento na cozinha", 600, "PENDING", Priority.URGENT),
    (1, "Pintura da fachada", 1500, "IN_PROGRESS", Priority.NORMAL),
    (3, "Troca de fechadura", 180, "PENDING", Priority.LOW),
    (0, "Revisão elétrica", 450, "COMPLETED", Priority.NORMAL),
]


def main():
    with SessionLocal() as db:
        if db.execute(select(Landlord.id).where(Landlord.email == EMAIL)).scalar_one_or_none():
            return print(f"A conta já existe. Entre com {EMAIL} / {PASSWORD}")
        landlord = Landlord(name="Helena Prado", email=EMAIL, password_hash=hash_password(PASSWORD))
        db.add(landlord)
        db.flush()
        columns = {c.status: c for c in add_default_columns(db, landlord.id)[SERVICE]}
        quote = BoardColumn(landlord_id=landlord.id, name="Aguardando orçamento", status=ServiceStatus.PENDING, position=1)
        for column in list(columns.values())[1:]:
            column.position += 1
        db.add(quote)
        db.flush()

        now, properties = today(), []
        for i, (address, kind, name, value, day, days_left, unpaid, condominium, details, costs) in enumerate(RENTALS):
            prop = Property(landlord_id=landlord.id, address=f"{address} - Centro, Jundiaí/SP", cep="13201000", kind=PropertyKind[kind], status=PropertyStatus.RENTED, condominium=condominium, extra_data=details or None)
            client = Client(landlord_id=landlord.id, name=name, cpf=f"{10000000000000 + i}" if name in COMPANIES else f"{10000000000 + i}", phone="11900000000")
            db.add_all([prop, client])
            db.flush()
            properties.append(prop)
            end = datetime.combine(now + timedelta(days=days_left), time())
            contract = Contract(
                landlord_id=landlord.id, property_id=prop.id, client_id=client.id, value=value, start_date=end - timedelta(days=730), end_date=end,
                status=ContractStatus.ACTIVE, extra_data={"dia_vencimento": day, **costs}, created_at=datetime.combine(now - timedelta(days=150), time(12)),
            )
            db.add(contract)
            db.flush()

            due_months, month = [], first_tracked_month(contract)
            while month <= now:
                due = due_date(contract, month)
                if due and due <= now:
                    due_months.append((month, due))
                month = next_month(month)
            extra = sum(charges(contract).values())
            for month, due in due_months[:len(due_months) - unpaid]:
                db.add(Payment(landlord_id=landlord.id, contract_id=contract.id, month=month, amount=value + extra, charges=extra, paid_at=due))

        for address, kind, condominium, details in VACANT:
            db.add(Property(landlord_id=landlord.id, address=f"{address} - Centro, Jundiaí/SP", cep="13201000", kind=PropertyKind[kind], status=PropertyStatus.AVAILABLE, condominium=condominium, extra_data=details or None))
        for index, name, value, status, priority in SERVICES:
            db.add(Service(landlord_id=landlord.id, property_id=properties[index].id, name=name, description="Exemplo", value=value, status=ServiceStatus[status], column_id=columns[ServiceStatus[status]].id, priority=priority))
        db.add(Service(landlord_id=landlord.id, name="Renovar o seguro dos imóveis", description="Pedir proposta a duas corretoras", value=0, status=ServiceStatus.PENDING, column_id=quote.id, priority=Priority.HIGH, due_date=now + timedelta(days=6)))
        db.commit()
        print(f"Conta criada. Entre com {EMAIL} / {PASSWORD}")


if __name__ == "__main__":
    main()
