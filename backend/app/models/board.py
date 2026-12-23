from sqlalchemy import ForeignKey, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import ServiceStatus
from app.database import Base


class BoardColumn(Base):
    """Coluna do quadro. O nome é livre; o status diz ao sistema se o que está nela é pendente, em andamento, concluído ou cancelado."""
    __tablename__ = "board_columns"

    id: Mapped[int] = mapped_column(primary_key=True)
    landlord_id: Mapped[int] = mapped_column(ForeignKey("landlords.id"), index=True)
    name: Mapped[str] = mapped_column()
    status: Mapped[ServiceStatus] = mapped_column(SQLEnum(ServiceStatus))
    position: Mapped[int] = mapped_column()
