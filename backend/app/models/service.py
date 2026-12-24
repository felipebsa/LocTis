from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base
from app.models.shelf import OnBoard, Shelvable
from datetime import date, datetime
from typing import Optional
from decimal import Decimal
from sqlalchemy import func, ForeignKey, Numeric, Enum as SQLEnum
from app.core.enums import ServiceStatus

class Service(Shelvable, OnBoard, Base):
    __tablename__ = "services"

    id: Mapped[int] = mapped_column(primary_key=True)
    landlord_id: Mapped[int] = mapped_column(ForeignKey("landlords.id"), index=True)
    property_id: Mapped[Optional[int]] = mapped_column(ForeignKey("properties.id"), index=True) # vazio: cartão livre do quadro
    column_id: Mapped[int] = mapped_column(ForeignKey("board_columns.id"), index=True)
    due_date: Mapped[Optional[date]] = mapped_column()
    name: Mapped[str] = mapped_column()
    description: Mapped[str] = mapped_column()
    value: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    status: Mapped[ServiceStatus] = mapped_column(SQLEnum(ServiceStatus)) # sempre o status da coluna
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

