from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.core.enums import ServiceStatus
from app.models.board import BoardColumn
from app.models.landlord import Landlord

DEFAULT_COLUMNS = [
    ("Pendente", ServiceStatus.PENDING),
    ("Em andamento", ServiceStatus.IN_PROGRESS),
    ("Concluído", ServiceStatus.COMPLETED),
    ("Cancelado", ServiceStatus.CANCELLED),
]


def add_default_columns(db: Session, landlord_id: int) -> list[BoardColumn]:
    columns = [BoardColumn(landlord_id=landlord_id, name=name, status=status, position=i) for i, (name, status) in enumerate(DEFAULT_COLUMNS)]
    db.add_all(columns)
    return columns


def lock_board(db: Session, landlord_id: int):
    """Uma mudança no quadro por vez. Sem isso, duas exclusões simultâneas poderiam apagar as duas últimas colunas
    de um status, ou um cartão poderia entrar em uma coluna que está sendo excluída.
    """
    db.execute(select(Landlord.id).where(Landlord.id == landlord_id).with_for_update())


def column_for(db: Session, landlord_id: int, status: ServiceStatus) -> BoardColumn:
    """A primeira coluna daquele status. Sempre existe uma: a última de cada status não pode ser excluída."""
    return db.execute(
        select(BoardColumn)
        .where(and_(BoardColumn.landlord_id == landlord_id, BoardColumn.status == status))
        .order_by(BoardColumn.position, BoardColumn.id)
        .limit(1)
    ).scalar_one()
