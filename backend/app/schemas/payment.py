from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.money import MoneyInput
from app.core.text import SensibleDate


class SchemaPaymentCreate(BaseModel):
    contract_id: int
    month: SensibleDate
    amount: Optional[MoneyInput] = Field(default=None, gt=0)  # sem valor, usa o do contrato
    paid_at: Optional[SensibleDate] = None  # sem data, usa hoje

    @field_validator("month")
    @classmethod
    def first_day(cls, month: date) -> date:
        return month.replace(day=1)


class SchemaRentMonth(BaseModel):
    contract_id: int
    month: SensibleDate

    first_day = field_validator("month")(lambda month: month.replace(day=1))


class SchemaPaymentMany(BaseModel):
    rents: list[SchemaRentMonth] = Field(min_length=1, max_length=500)


class SchemaPaymentUndo(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500)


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
    client_id: int
    client_name: str
    client_phone: Optional[str]
    priority: int  # a do imóvel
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
    client_id: int
    client_name: str
    end_date: date


class SchemaAdjustment(BaseModel):
    id: int
    property_id: int
    property_name: str
    client_name: str
    date: date
    index: Optional[str]


class SchemaOpenService(BaseModel):
    id: int
    name: str
    property_name: Optional[str]  # None em cartões sem imóvel
    priority: int
    due_date: Optional[date]


class SchemaVacantProperty(BaseModel):
    id: int
    name: str
    priority: int

    model_config = ConfigDict(from_attributes=True)


class SchemaDashboard(BaseModel):
    month: date
    rents: list[SchemaRent]
    previous_late: list[SchemaRent]
    ending_contracts: list[SchemaEndingContract]
    adjustments: list[SchemaAdjustment]
    pending_services: list[SchemaOpenService]
    vacant_properties: list[SchemaVacantProperty]
    counts: dict[str, int]
