from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base
from datetime import datetime
from decimal import Decimal
from sqlalchemy import func, ForeignKey, Numeric, Enum as SQLEnum
from app.core.enums import ServiceStatus

class Service(Base):
    __tablename__ = "services"

    id: Mapped[int] = mapped_column(primary_key=True)
    landlord_id: Mapped[int] = mapped_column(ForeignKey("landlords.id"), index=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id"), index=True)
    name: Mapped[str] = mapped_column()
    description: Mapped[str] = mapped_column()
    value: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    status: Mapped[ServiceStatus] = mapped_column(SQLEnum(ServiceStatus)) #enum
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

