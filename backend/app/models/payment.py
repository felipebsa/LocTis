from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, Numeric, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Payment(Base):
    """Aluguel recebido. Existe no máximo um por contrato e mês."""
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    landlord_id: Mapped[int] = mapped_column(ForeignKey("landlords.id"), index=True)
    contract_id: Mapped[int] = mapped_column(ForeignKey("contracts.id"))
    month: Mapped[date] = mapped_column()  # sempre o dia 1 do mês do aluguel
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    charges: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0")  # parte do valor que é IPTU e condomínio pagos junto
    paid_at: Mapped[date] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    __table_args__ = (
        UniqueConstraint("contract_id", "month", name="uq_payment_contract_month"),
        CheckConstraint("amount > 0", name="ck_payment_amount"),
    )
