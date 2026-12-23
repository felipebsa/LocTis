from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime
from app.core.enums import ServiceStatus
from app.core.money import MoneyInput

class SchemaServiceCreate(BaseModel):
    property_id: int
    name: str
    description: str
    value: MoneyInput = Field(ge=0)
    status: ServiceStatus

class SchemaServiceUpdate(BaseModel):
    property_id: int
    name: str
    description: str
    value: MoneyInput = Field(ge=0)
    status: ServiceStatus

class SchemaServiceStatus(BaseModel):
    status: ServiceStatus

class SchemaServiceResponse(BaseModel):
    id: int
    landlord_id: int
    property_id: int
    name: str
    description: str
    value: float  # número no JSON; um Decimal viraria texto
    status: ServiceStatus
    created_at: datetime

    model_config=ConfigDict(from_attributes=True)


