from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, case, select, update
from sqlalchemy.orm import Session

from app.core.enums import ServiceStatus
from app.core.security import get_current_user
from app.database import get_db
from app.models.board import BoardColumn
from app.models.landlord import Landlord
from app.models.service import Service
from app.schemas.board import SchemaCardMove, SchemaColumnCreate, SchemaColumnOrder, SchemaColumnResponse, SchemaColumnUpdate
from app.schemas.service import SchemaServiceResponse

router = APIRouter(prefix="/board", tags=["board"])

MAX_COLUMNS = 20


def list_columns(db: Session, landlord_id: int) -> list[BoardColumn]:
    return list(db.execute(select(BoardColumn).where(BoardColumn.landlord_id == landlord_id).order_by(BoardColumn.position, BoardColumn.id)).scalars())


def own_column(db: Session, landlord_id: int, column_id: int) -> BoardColumn:
    column = db.execute(select(BoardColumn).where(and_(BoardColumn.id == column_id, BoardColumn.landlord_id == landlord_id))).scalar_one_or_none()
    if column is None:
        raise HTTPException(status_code=404, detail="Column not found")
    return column


def lock_board(db: Session, landlord_id: int):
    """Uma mudança de colunas por vez: sem isso, duas exclusões simultâneas poderiam apagar as duas últimas de um status."""
    db.execute(select(Landlord.id).where(Landlord.id == landlord_id).with_for_update())


def other_column(db: Session, column: BoardColumn) -> BoardColumn:
    """Outra coluna com o mesmo status. O sistema precisa de pelo menos uma de cada."""
    other = next((c for c in list_columns(db, column.landlord_id) if c.status == column.status and c.id != column.id), None)
    if other is None:
        raise HTTPException(status_code=409, detail="Last column of this status")
    return other


@router.get("/columns", response_model=list[SchemaColumnResponse])
def get_columns(db: Session = Depends(get_db), cl=Depends(get_current_user)):
    return list_columns(db, cl.id)


@router.post("/columns", status_code=201, response_model=SchemaColumnResponse)
def create_column(column: SchemaColumnCreate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_board(db, cl.id)
    columns = list_columns(db, cl.id)
    if len(columns) >= MAX_COLUMNS:
        raise HTTPException(status_code=409, detail="Too many columns")
    # entra antes de Concluído e Cancelado, que costumam ficar no fim
    done = (ServiceStatus.COMPLETED, ServiceStatus.CANCELLED)
    index = len(columns) if column.status in done else next((i for i, c in enumerate(columns) if c.status in done), len(columns))
    created = BoardColumn(landlord_id=cl.id, name=column.name, status=column.status, position=index)
    db.add(created)
    for i, c in enumerate(columns):
        c.position = i if i < index else i + 1
    db.commit()
    db.refresh(created)
    return created


@router.put("/columns/order", response_model=list[SchemaColumnResponse])
def order_columns(body: SchemaColumnOrder, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_board(db, cl.id)
    columns = {c.id: c for c in list_columns(db, cl.id)}
    if sorted(body.ids) != sorted(columns):
        raise HTTPException(status_code=400, detail="Send every column exactly once")
    for i, column_id in enumerate(body.ids):
        columns[column_id].position = i
    db.commit()
    return list_columns(db, cl.id)


@router.put("/columns/{id}", response_model=SchemaColumnResponse)
def update_column(id: int, body: SchemaColumnUpdate, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    lock_board(db, cl.id)
    column = own_column(db, cl.id, id)
    if body.status != column.status:
        other_column(db, column)
        column.status = body.status
        db.execute(update(Service).where(Service.column_id == id).values(status=body.status))
    column.name = body.name
    db.commit()
    db.refresh(column)
    return column


@router.delete("/columns/{id}", status_code=204)
def delete_column(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Os cartões não se perdem: vão para outra coluna do mesmo status."""
    lock_board(db, cl.id)
    column = own_column(db, cl.id, id)
    db.execute(update(Service).where(Service.column_id == id).values(column_id=other_column(db, column).id, position=None))
    db.delete(column)
    db.commit()


@router.post("/columns/{id}/sort", status_code=204)
def sort_column(id: int, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Esquece a ordem arrastada e volta para a ordem por prioridade."""
    own_column(db, cl.id, id)
    db.execute(update(Service).where(Service.column_id == id).values(position=None))
    db.commit()


@router.patch("/cards/{id}", response_model=SchemaServiceResponse)
def move_card(id: int, body: SchemaCardMove, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    column = own_column(db, cl.id, body.column_id)
    card = db.execute(select(Service).where(and_(Service.id == id, Service.landlord_id == cl.id))).scalar_one_or_none()
    if card is None:
        raise HTTPException(status_code=404, detail="Service not found")
    if card.column_id != column.id:
        card.column_id, card.status, card.position = column.id, column.status, None
    if body.order:
        db.flush()
        positions = {service_id: i for i, service_id in enumerate(body.order)}
        db.execute(
            update(Service)
            .where(and_(Service.id.in_(positions), Service.column_id == column.id, Service.landlord_id == cl.id))
            .values(position=case(positions, value=Service.id))
        )
    db.commit()
    db.refresh(card)
    return card
