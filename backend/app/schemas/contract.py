from pydantic import BaseModel, ConfigDict
from typing import Annotated, Optional
from datetime import datetime
from app.core.enums import ContractStatus
from app.core.money import MoneyInput
from app.core.text import ExtraData, SensibleYear

ContractDate = Annotated[datetime, SensibleYear]

class SchemaContractCreate(BaseModel):
    property_id: int
    client_id: int
    value: MoneyInput
    start_date: ContractDate
    end_date: ContractDate
    status: ContractStatus
    extra_data: ExtraData

class SchemaContractUpdate(BaseModel):
    property_id: int
    client_id: int
    value: MoneyInput
    start_date: ContractDate
    end_date: ContractDate
    status: ContractStatus
    extra_data: ExtraData

class SchemaContractStatus(BaseModel):
    status: ContractStatus


class SchemaContractResponse(BaseModel):
    id: int
    landlord_id: int
    property_id: int
    client_id: int
    value: float  # número no JSON; um Decimal viraria texto
    start_date: datetime
    end_date: datetime
    status: ContractStatus
    extra_data: Optional[dict]
    created_at: datetime

    model_config=ConfigDict(from_attributes=True)
