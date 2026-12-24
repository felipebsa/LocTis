from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import case, select, update
from sqlalchemy.orm import Session

from app.core.board import SERVICE, lock_account
from app.core.enums import NoteEntityType, ServiceStatus
from app.core.security import get_current_user
from app.core.tenant import ENTITY_MODELS, in_use
from app.database import get_db
from app.models.board import BoardColumn
from app.models.service import Service
from app.schemas.board import SchemaCard, SchemaCardMove, SchemaCardsUpdate, SchemaColumnCreate, SchemaColumnOrder, SchemaColumnResponse, SchemaColumnUpdate

router = APIRouter(prefix="/board", tags=["board"])

MAX_COLUMNS = 20  # por quadro


def list_columns(db: Session, landlord_id: int, board: Optional[NoteEntityType] = SERVICE) -> list[BoardColumn]:
    query = select(BoardColumn).where(BoardColumn.landlord_id == landlord_id).order_by(BoardColumn.position, BoardColumn.id)
    if board is not None:
        query = query.where(BoardColumn.board == board)
    return list(db.execute(query).scalars())


def own_column(db: Session, landlord_id: int, column_id: int, board: Optional[NoteEntityType] = None) -> BoardColumn:
    query = select(BoardColumn).where(BoardColumn.id == column_id, BoardColumn.landlord_id == landlord_id)
    if board is not None:
        query = query.where(BoardColumn.board == board)
    column = db.execute(query).scalar_one_or_none()
    if column is None:
        raise HTTPException(status_code=404, detail="Column not found")
    return column


def other_column(db: Session, column: BoardColumn) -> BoardColumn:
    """Outra coluna de serviços com o mesmo status. O sistema precisa de pelo menos uma de cada."""
    other = next((c for c in list_columns(db, column.landlord_id) if c.status == column.status and c.id != column.id), None)
    if other is None:
        raise HTTPException(status_code=409, detail="Last column of this status")
    return other


def put_in_column(card, column: Optional[BoardColumn]):
    """A coluna nova recebe o cartão sem posição, e no quadro de serviços ela decide o status."""
    column_id = column.id if column else None
    if card.column_id != column_id:
        card.column_id, card.position = column_id, None
    if column and column.board == SERVICE:
        card.status = column.status


@router.get("/columns", response_model=list[SchemaColumnResponse])
def get_columns(board: NoteEntityType = SERVICE, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    return list_columns(db, cl.id, board)


@router.get("/columns/all", response_model=list[SchemaColumnResponse])
def get_every_column(db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """As colunas de todos os quadros, em uma requisição só."""
    return list_columns(db, cl.id, None)


@router.post("/columns", status_code=201, response_model=SchemaColumnResponse)
def create_column(column: SchemaColumnCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    columns = list_columns(db, cl.id, column.board)
    if len(columns) >= MAX_COLUMNS:
        raise HTTPException(status_code=409, detail="Too many columns")
    status = column.status if column.board == SERVICE else None
    # entra antes de Concluído e Cancelado, que costumam ficar no fim
    done = (ServiceStatus.COMPLETED, ServiceStatus.CANCELLED)
    index = len(columns) if status in done else next((i for i, c in enumerate(columns) if c.status in done), len(columns))
    created = BoardColumn(landlord_id=cl.id, board=column.board, name=column.name, status=status, position=index)
    db.add(created)
    for i, c in enumerate(columns):
        c.position = i if i < index else i + 1
    db.commit()
    db.refresh(created)
    return created


@router.put("/columns/order", response_model=list[SchemaColumnResponse])
def order_columns(body: SchemaColumnOrder, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    columns = {c.id: c for c in list_columns(db, cl.id, body.board)}
    if sorted(body.ids) != sorted(columns):
        raise HTTPException(status_code=400, detail="Send every column exactly once")
    for i, column_id in enumerate(body.ids):
        columns[column_id].position = i
    db.commit()
    return list_columns(db, cl.id, body.board)


@router.put("/columns/{id}", response_model=SchemaColumnResponse)
def update_column(id: int, body: SchemaColumnUpdate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    column = own_column(db, cl.id, id)
    if column.board == SERVICE and body.status is not None and body.status != column.status:
        other_column(db, column)
        column.status = body.status
        db.execute(update(Service).where(Service.column_id == id).values(status=body.status))
    column.name = body.name
    db.commit()
    db.refresh(column)
    return column


@router.delete("/columns/{id}", status_code=204)
def delete_column(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Os cartões não se perdem: os de serviço vão para outra coluna do mesmo status, os outros ficam sem coluna."""
    lock_account(db, cl.id)
    column = own_column(db, cl.id, id)
    target = other_column(db, column).id if column.board == SERVICE else None
    model = ENTITY_MODELS[column.board]
    db.execute(update(model).where(model.column_id == id).values(column_id=target, position=None))
    db.delete(column)
    db.commit()


@router.post("/columns/{id}/sort", status_code=204)
def sort_column(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Esquece a ordem arrastada e volta para a ordem por prioridade."""
    column = own_column(db, cl.id, id)
    model = ENTITY_MODELS[column.board]
    db.execute(update(model).where(model.column_id == id).values(position=None))
    db.commit()


@router.patch("/{board}/cards", status_code=204)
def update_cards(board: NoteEntityType, body: SchemaCardsUpdate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Prioridade ou coluna de vários de uma vez."""
    lock_account(db, cl.id)
    model, ids = ENTITY_MODELS[board], set(body.ids)
    column = own_column(db, cl.id, body.column_id, board) if body.column_id is not None else None
    cards = db.execute(select(model).where(model.id.in_(ids), in_use(model, cl.id))).scalars().all()
    if len(cards) != len(ids):
        raise HTTPException(status_code=404, detail="Record not found")
    for card in cards:
        if column:
            put_in_column(card, column)
        if body.priority is not None:
            card.priority = body.priority
    db.commit()


@router.patch("/{board}/cards/{id}", response_model=SchemaCard)
def move_card(board: NoteEntityType, id: int, body: SchemaCardMove, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_account(db, cl.id)
    if body.column_id is None and board == SERVICE:
        raise HTTPException(status_code=400, detail="A service needs a column")
    model = ENTITY_MODELS[board]
    column = own_column(db, cl.id, body.column_id, board) if body.column_id is not None else None
    card = db.execute(select(model).where(model.id == id, in_use(model, cl.id))).scalar_one_or_none()
    if card is None:
        raise HTTPException(status_code=404, detail="Record not found")
    put_in_column(card, column)
    if body.order:
        db.flush()
        positions = {card_id: i for i, card_id in enumerate(body.order)}
        db.execute(
            update(model)
            .where(model.id.in_(positions), model.column_id.is_(None) if column is None else model.column_id == column.id, in_use(model, cl.id))
            .values(position=case(positions, value=model.id))
        )
    db.commit()
    db.refresh(card)
    return card
