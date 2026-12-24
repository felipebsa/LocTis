from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel


class SchemaTaxPayment(BaseModel):
    contract_id: int
    property_id: int
    property_name: str
    client_name: str
    payer: Literal["person", "company"]
    rent: float  # recebido, sem o IPTU e o condomínio que o inquilino pagou junto
    owner_costs: float  # IPTU, condomínio e administração pagos pelo dono


class SchemaMonthlyTax(BaseModel):
    table_year: int
    deadline: date
    rent: float
    owner_costs: float
    income: float
    discount: float
    base: float
    rate: float
    tax_before_reduction: float
    reduction: float
    tax: float
    minimum_payment: float


class SchemaConsumptionTax(BaseModel):
    rented_properties: int
    yearly_rent: float
    properties_limit: int
    yearly_rent_limit: float
    applies: bool


class SchemaTax(BaseModel):
    month: date
    payments: list[SchemaTaxPayment]
    company_rent: float
    monthly_tax: Optional[SchemaMonthlyTax]  # None em meses sem tabela cadastrada
    consumption_tax: SchemaConsumptionTax
