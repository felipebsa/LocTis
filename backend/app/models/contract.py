from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base
from app.models.shelf import OnFreeBoard, Shelvable
from datetime import datetime
from decimal import Decimal
from sqlalchemy import func, ForeignKey, Numeric, Enum as SQLEnum, CheckConstraint
from app.core.enums import ContractStatus
from sqlalchemy.dialects.postgresql import JSONB
from typing import Optional

class Contract(Shelvable, OnFreeBoard, Base):
    __tablename__ = "contracts"

    id: Mapped[int] = mapped_column(primary_key=True)
    landlord_id: Mapped[int] = mapped_column(ForeignKey("landlords.id"), index=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id"), index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id"), index=True)
    value: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    start_date: Mapped[datetime] = mapped_column()
    end_date: Mapped[datetime] = mapped_column()
    status: Mapped[ContractStatus] = mapped_column(SQLEnum(ContractStatus)) #enum
    extra_data:Mapped[Optional[dict]] = mapped_column(JSONB) #JSONB
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    __table_args__ = (
        CheckConstraint("end_date > start_date AND value > 0", name="ck_contract_dates"),
    )