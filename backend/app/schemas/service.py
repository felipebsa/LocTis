from pydantic import BaseModel, ConfigDict, Field
from datetime import date, datetime
from typing import Optional
from app.core.enums import Priority, ServiceStatus
from app.core.money import MoneyInput
from app.core.text import SensibleDate, text

class SchemaServiceCreate(BaseModel):
    property_id: Optional[int] = None  # vazio: cartão livre, sem imóvel
    name: text(200, min_length=1)
    description: text(2000) = ""
    value: MoneyInput = Field(default=0, ge=0)
    status: ServiceStatus = ServiceStatus.PENDING
    column_id: Optional[int] = None  # com a coluna, o status é o dela
    priority: Priority = Priority.NORMAL
    due_date: Optional[SensibleDate] = None

class SchemaServiceUpdate(SchemaServiceCreate):
    pass

class SchemaServiceStatus(BaseModel):
    status: ServiceStatus

class SchemaServiceResponse(BaseModel):
    id: int
    landlord_id: int
    property_id: Optional[int]
    column_id: int
    position: Optional[int]
    priority: int
    due_date: Optional[date]
    name: str
    description: str
    value: float  # número no JSON; um Decimal viraria texto
    status: ServiceStatus
    created_at: datetime

    model_config=ConfigDict(from_attributes=True)


