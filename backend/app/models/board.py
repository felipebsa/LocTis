from typing import Optional

from sqlalchemy import ForeignKey, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import NoteEntityType, ServiceStatus
from app.database import Base


class BoardColumn(Base):
    """Coluna de um quadro, com nome livre. No de serviços, o status diz ao sistema se o que está nela é pendente,
    em andamento, concluído ou cancelado. Nos outros quadros a coluna só organiza.
    """
    __tablename__ = "board_columns"

    id: Mapped[int] = mapped_column(primary_key=True)
    landlord_id: Mapped[int] = mapped_column(ForeignKey("landlords.id"), index=True)
    board: Mapped[NoteEntityType] = mapped_column(SQLEnum(NoteEntityType), server_default="SERVICE")
    name: Mapped[str] = mapped_column()
    status: Mapped[Optional[ServiceStatus]] = mapped_column(SQLEnum(ServiceStatus))
    position: Mapped[int] = mapped_column()
