from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import NoteEntityType, ServiceStatus
from app.models.board import BoardColumn
from app.models.landlord import Landlord

SERVICE = NoteEntityType.SERVICE
DEFAULT_COLUMNS = {
    SERVICE: [
        ("Pendente", ServiceStatus.PENDING),
        ("Em andamento", ServiceStatus.IN_PROGRESS),
        ("Concluído", ServiceStatus.COMPLETED),
        ("Cancelado", ServiceStatus.CANCELLED),
    ],
    NoteEntityType.PROPERTY: [("Tudo certo", None), ("Precisa de atenção", None), ("Em obra", None)],
    NoteEntityType.CLIENT: [("Em dia", None), ("Acompanhar", None), ("Interessados", None)],
    NoteEntityType.CONTRACT: [("Em dia", None), ("A renovar", None), ("Em negociação", None)],
}


def add_default_columns(db: Session, landlord_id: int) -> dict[NoteEntityType, list[BoardColumn]]:
    boards = {
        board: [BoardColumn(landlord_id=landlord_id, board=board, name=name, status=status, position=i) for i, (name, status) in enumerate(columns)]
        for board, columns in DEFAULT_COLUMNS.items()
    }
    for columns in boards.values():
        db.add_all(columns)
    return boards


def lock_account(db: Session, landlord_id: int):
    """Uma mudança por vez nos quadros, no arquivo e na lixeira de cada conta. Sem isso, duas exclusões simultâneas
    poderiam apagar as duas últimas colunas de um status, um cartão poderia entrar em uma coluna que está sendo excluída,
    ou um contrato novo poderia nascer em um imóvel que está indo para a lixeira.
    """
    db.execute(select(Landlord.id).where(Landlord.id == landlord_id).with_for_update())


def column_for(db: Session, landlord_id: int, status: ServiceStatus) -> BoardColumn:
    """A primeira coluna de serviços daquele status. Sempre existe uma: a última de cada status não pode ser excluída."""
    return db.execute(
        select(BoardColumn)
        .where(BoardColumn.landlord_id == landlord_id, BoardColumn.board == SERVICE, BoardColumn.status == status)
        .order_by(BoardColumn.position, BoardColumn.id)
        .limit(1)
    ).scalar_one()
