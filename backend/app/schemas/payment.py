from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.money import MoneyInput


class SchemaPaymentCreate(BaseModel):
    contract_id: int
    month: date
    amount: Optional[MoneyInput] = Field(default=None, gt=0)  # sem valor, usa o do contrato
    paid_at: Optional[date] = None  # sem data, usa hoje

    @field_validator("month")
    @classmethod
    def first_day(cls, month: date) -> date:
        return month.replace(day=1)


class SchemaPaymentResponse(BaseModel):
    id: int
    contract_id: int
    month: date
    amount: float
    charges: float
    paid_at: date

    model_config = ConfigDict(from_attributes=True)


class SchemaRent(BaseModel):
    contract_id: int
    property_id: int
    property_name: str
    client_name: str
    client_phone: Optional[str]
    month: date
    due_date: date
    value: float  # total a cobrar, já com os encargos
    charges: float
    charges_label: Optional[str]  # "IPTU", "condomínio" ou "IPTU e condomínio"
    status: Literal["paid", "late", "open"]
    payment_id: Optional[int]
    paid_at: Optional[date]


class SchemaEndingContract(BaseModel):
    id: int
    property_id: int
    property_name: str
    client_name: str
    end_date: date


class SchemaOpenService(BaseModel):
    id: int
    name: str
    property_name: str


class SchemaVacantProperty(BaseModel):
    id: int
    name: str

    model_config = ConfigDict(from_attributes=True)


class SchemaDashboard(BaseModel):
    month: date
    rents: list[SchemaRent]
    previous_late: list[SchemaRent]
    ending_contracts: list[SchemaEndingContract]
    pending_services: list[SchemaOpenService]
    vacant_properties: list[SchemaVacantProperty]
    counts: dict[str, int]
