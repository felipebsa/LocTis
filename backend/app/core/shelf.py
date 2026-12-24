"""Arquivo e lixeira. Tirar de uso só marca o registro; apagar de verdade só acontece de dentro da lixeira.

Cada escolha da pessoa vira um grupo: o registro escolhido e o que saiu junto com ele. Restaurar devolve o grupo inteiro.
Um contrato em uso sempre tem imóvel e cliente em uso, e um serviço em uso nunca aponta para um imóvel guardado.
"""
import enum
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import and_, delete, func, literal, or_, select, union_all, update
from sqlalchemy.orm import Session

from app.core.board import lock_account
from app.core.contracts import overlapping_contract, sync_property_status
from app.core.enums import ContractStatus, NoteEntityType, Shelf
from app.core.tenant import ENTITY_MODELS, in_use
from app.models.client import Client
from app.models.contract import Contract
from app.models.note import Note
from app.models.payment import Payment
from app.models.property import Property
from app.models.service import Service


class ShelfType(enum.Enum):
    PROPERTY = "property"
    CLIENT = "client"
    CONTRACT = "contract"
    SERVICE = "service"
    NOTE = "note"


# a ordem importa: quem leva outros junto vem antes
MODELS = {ShelfType.PROPERTY: Property, ShelfType.CLIENT: Client, ShelfType.CONTRACT: Contract, ShelfType.SERVICE: Service, ShelfType.NOTE: Note}
IN_USE = {"shelf": None, "shelved_at": None, "shelf_group": None, "shelf_root": False}
Items = list[tuple[ShelfType, int]]


def _load(db: Session, landlord_id: int, items: Items) -> list[tuple[ShelfType, object]]:
    """Os registros pedidos, na ordem de MODELS. Um id que não existe ou é de outra conta recusa o pedido inteiro."""
    found = []
    for kind, model in MODELS.items():
        ids = {item_id for item_type, item_id in items if item_type == kind}
        if not ids:
            continue
        rows = db.execute(select(model).where(model.landlord_id == landlord_id, model.id.in_(ids)).order_by(model.id)).scalars().all()
        if len(rows) != len(ids):
            raise HTTPException(status_code=404, detail="Record not found")
        found += [(kind, row) for row in rows]
    return found


def shelve(db: Session, landlord_id: int, shelf: Shelf, items: Items) -> None:
    lock_account(db, landlord_id)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    groups, properties = set(), set()
    for kind, row in _load(db, landlord_id, items):
        if row.shelf_group in groups:
            continue  # já saiu junto com outro desta mesma escolha
        if kind == ShelfType.NOTE and shelf == Shelf.ARCHIVE:
            raise HTTPException(status_code=400, detail="Notes cannot be archived")
        if row.shelf == Shelf.ARCHIVE and row.shelf_root and shelf == Shelf.TRASH:
            groups.add(row.shelf_group)
            for model in MODELS.values():
                db.execute(update(model).where(model.landlord_id == landlord_id, model.shelf_group == row.shelf_group).values(shelf=shelf, shelved_at=now))
            continue
        if row.shelf is not None:
            raise HTTPException(status_code=404, detail="Record not found")

        values = {"shelf": shelf, "shelved_at": now, "shelf_group": uuid4().hex}
        groups.add(values["shelf_group"])
        contracts = []
        if kind == ShelfType.CONTRACT:
            contracts = [row]
        elif kind in (ShelfType.PROPERTY, ShelfType.CLIENT):
            owner = Contract.property_id if kind == ShelfType.PROPERTY else Contract.client_id
            contracts = db.execute(select(Contract).where(in_use(Contract, landlord_id), owner == row.id)).scalars().all()
        properties |= {c.property_id for c in contracts if c.status == ContractStatus.ACTIVE}
        for contract in contracts:
            _set(contract, values)
        if kind == ShelfType.PROPERTY:
            db.execute(update(Service).where(in_use(Service, landlord_id), Service.property_id == row.id).values(**values))
        _set(row, {**values, "shelf_root": True})
        db.flush()
    for property_id in properties:
        sync_property_status(db, property_id)
    db.commit()


def _set(row, values: dict) -> None:
    for key, value in values.items():
        setattr(row, key, value)


def restore(db: Session, landlord_id: int, items: Items) -> int:
    """Devolve os grupos e tudo de que eles dependem: um contrato não volta sem o imóvel e o cliente dele.
    Retorna quantos contratos voltaram como encerrados, porque o imóvel já tinha outro ativo no período.
    """
    lock_account(db, landlord_id)
    rows = _load(db, landlord_id, items)
    if any(row.shelf is None or not row.shelf_root for _, row in rows):
        raise HTTPException(status_code=404, detail="Record not found")
    pending, done, active = [row.shelf_group for _, row in rows], set(), []

    def needs(model, row_id):
        parent = db.get(model, row_id)
        if parent is not None and parent.shelf_group:
            pending.append(parent.shelf_group)

    while pending:
        group = pending.pop()
        if group in done:
            continue
        done.add(group)
        for model in MODELS.values():
            for row in db.execute(select(model).where(model.landlord_id == landlord_id, model.shelf_group == group)).scalars().all():
                _set(row, IN_USE)
                if model is Contract:
                    needs(Property, row.property_id)
                    needs(Client, row.client_id)
                    if row.status == ContractStatus.ACTIVE:
                        active.append(row)
                elif model is Service and row.property_id is not None:
                    needs(Property, row.property_id)
                elif model is Note:
                    needs(ENTITY_MODELS[row.entity_type], row.entity_id)
        db.flush()

    ended = 0
    for contract in active:
        if overlapping_contract(db, landlord_id, contract.property_id, contract.start_date, contract.end_date, contract.id):
            contract.status = ContractStatus.TERMINATED
            ended += 1
        sync_property_status(db, contract.property_id)
    db.commit()
    return ended


def purge(db: Session, landlord_id: int, items: Items | None = None) -> None:
    """Apaga de verdade o que está na lixeira e tudo o que depende dele. Sem itens, esvazia a lixeira."""
    lock_account(db, landlord_id)
    if items is None:
        ids = {kind: set(db.execute(select(model.id).where(_on(model, landlord_id, Shelf.TRASH))).scalars()) for kind, model in MODELS.items()}
    else:
        rows = _load(db, landlord_id, items)
        if any(row.shelf != Shelf.TRASH or not row.shelf_root for _, row in rows):
            raise HTTPException(status_code=404, detail="Record not found")
        ids = {kind: {row.id for item_type, row in rows if item_type == kind} for kind in MODELS}

    ids[ShelfType.CONTRACT] |= set(db.execute(select(Contract.id).where(
        Contract.landlord_id == landlord_id,
        or_(Contract.property_id.in_(ids[ShelfType.PROPERTY]), Contract.client_id.in_(ids[ShelfType.CLIENT])),
    )).scalars())
    ids[ShelfType.SERVICE] |= set(db.execute(select(Service.id).where(Service.landlord_id == landlord_id, Service.property_id.in_(ids[ShelfType.PROPERTY]))).scalars())

    db.execute(delete(Payment).where(Payment.landlord_id == landlord_id, Payment.contract_id.in_(ids[ShelfType.CONTRACT])))
    for entity_type in NoteEntityType:
        db.execute(delete(Note).where(Note.landlord_id == landlord_id, Note.entity_type == entity_type, Note.entity_id.in_(ids[ShelfType(entity_type.value)])))
    for kind in (ShelfType.NOTE, ShelfType.CONTRACT, ShelfType.SERVICE, ShelfType.CLIENT, ShelfType.PROPERTY):
        db.execute(delete(MODELS[kind]).where(MODELS[kind].landlord_id == landlord_id, MODELS[kind].id.in_(ids[kind])))
    db.commit()


def _on(model, landlord_id: int, shelf: Shelf):
    return and_(model.landlord_id == landlord_id, model.shelf == shelf, model.shelf_root)


def shelf_query(landlord_id: int, shelf: Shelf, kind: ShelfType | None):
    """O que a pessoa escolheu guardar, do mais recente para o mais antigo. O que foi junto aparece como contagem."""
    parts = [
        select(literal(k.value).label("type"), model.id.label("id"), model.shelved_at.label("shelved_at")).where(_on(model, landlord_id, shelf))
        for k, model in MODELS.items() if kind in (None, k)
    ]
    rows = union_all(*parts).subquery()
    return select(rows).order_by(rows.c.shelved_at.desc(), rows.c.type, rows.c.id.desc())


def describe(db: Session, landlord_id: int, rows) -> list[dict]:
    """Nome, detalhe e o que cada item leva junto se for apagado para sempre."""
    ids = {kind: [r.id for r in rows if r.type == kind.value] for kind in ShelfType}
    found = {kind: {row.id: row for row in db.execute(select(model).where(model.landlord_id == landlord_id, model.id.in_(ids[kind]))).scalars()} for kind, model in MODELS.items()}
    names = _names(db, landlord_id, found)

    def count(column, model, kind, *join):
        query = select(column, func.count()).select_from(model)
        for target, condition in join:
            query = query.join(target, condition)
        return dict(db.execute(query.where(model.landlord_id == landlord_id, column.in_(ids[kind])).group_by(column)).all())

    paid = (Contract, Contract.id == Payment.contract_id)
    contracts = {ShelfType.PROPERTY: count(Contract.property_id, Contract, ShelfType.PROPERTY), ShelfType.CLIENT: count(Contract.client_id, Contract, ShelfType.CLIENT)}
    services = {ShelfType.PROPERTY: count(Service.property_id, Service, ShelfType.PROPERTY)}
    payments = {
        ShelfType.PROPERTY: count(Contract.property_id, Payment, ShelfType.PROPERTY, paid),
        ShelfType.CLIENT: count(Contract.client_id, Payment, ShelfType.CLIENT, paid),
        ShelfType.CONTRACT: count(Payment.contract_id, Payment, ShelfType.CONTRACT),
    }
    items = []
    for r in rows:
        kind = ShelfType(r.type)
        name, detail = names(kind, found[kind][r.id])
        items.append({
            "type": kind, "id": r.id, "name": name, "detail": detail, "shelved_at": r.shelved_at,
            "contracts": contracts.get(kind, {}).get(r.id, 0),
            "services": services.get(kind, {}).get(r.id, 0),
            "payments": payments.get(kind, {}).get(r.id, 0),
        })
    return items


def _names(db: Session, landlord_id: int, found: dict):
    """Busca de uma vez os registros citados nos nomes, para não fazer uma consulta por linha."""
    wanted = {kind: set(rows) for kind, rows in found.items()}
    for note in found[ShelfType.NOTE].values():
        wanted[ShelfType(note.entity_type.value)].add(note.entity_id)

    def fetch(kind):
        model = MODELS[kind]
        return {row.id: row for row in db.execute(select(model).where(model.landlord_id == landlord_id, model.id.in_(wanted[kind]))).scalars()}

    contracts, services = fetch(ShelfType.CONTRACT), fetch(ShelfType.SERVICE)
    wanted[ShelfType.PROPERTY] |= {c.property_id for c in contracts.values()} | {s.property_id for s in services.values() if s.property_id}
    wanted[ShelfType.CLIENT] |= {c.client_id for c in contracts.values()}
    known = {ShelfType.PROPERTY: fetch(ShelfType.PROPERTY), ShelfType.CLIENT: fetch(ShelfType.CLIENT), ShelfType.CONTRACT: contracts, ShelfType.SERVICE: services}

    def names(kind: ShelfType, row) -> tuple[str, str]:
        if kind == ShelfType.PROPERTY:
            return row.name, row.address
        if kind == ShelfType.CLIENT:
            return row.name, row.email or ""
        if kind == ShelfType.CONTRACT:
            return known[ShelfType.PROPERTY][row.property_id].name, known[ShelfType.CLIENT][row.client_id].name
        if kind == ShelfType.SERVICE:
            return row.name, known[ShelfType.PROPERTY][row.property_id].name if row.property_id else ""
        parent = known[ShelfType(row.entity_type.value)].get(row.entity_id)
        return row.content[:120], names(ShelfType(row.entity_type.value), parent)[0] if parent else ""

    return names
