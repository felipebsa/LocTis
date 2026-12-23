from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.core.enums import ServiceStatus
from app.models.board import BoardColumn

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


def column_for(db: Session, landlord_id: int, status: ServiceStatus) -> BoardColumn:
    """A primeira coluna daquele status. Sempre existe uma: a última de cada status não pode ser excluída."""
    return db.execute(
        select(BoardColumn)
        .where(and_(BoardColumn.landlord_id == landlord_id, BoardColumn.status == status))
        .order_by(BoardColumn.position, BoardColumn.id)
        .limit(1)
    ).scalar_one()
