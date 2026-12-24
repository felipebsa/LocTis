from pydantic import BaseModel, ConfigDict, Field
from typing import Annotated, Optional
from datetime import datetime
from app.core.enums import ContractStatus, Priority
from app.core.money import MoneyInput
from app.core.text import ExtraData, SensibleYear
from app.schemas.board import CardFields

ContractDate = Annotated[datetime, SensibleYear]

class SchemaContractCreate(BaseModel):
    property_id: int
    client_id: int
    value: MoneyInput
    start_date: ContractDate
    end_date: ContractDate
    status: ContractStatus
    extra_data: ExtraData
    priority: Priority = Priority.NORMAL

class SchemaContractUpdate(BaseModel):
    property_id: int
    client_id: int
    value: MoneyInput
    start_date: ContractDate
    end_date: ContractDate
    status: ContractStatus
    extra_data: ExtraData
    priority: Priority = Priority.NORMAL

class SchemaContractRenew(BaseModel):
    end_date: ContractDate
    value: MoneyInput = Field(gt=0)

class SchemaContractStatus(BaseModel):
    status: ContractStatus


class SchemaContractResponse(CardFields):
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
