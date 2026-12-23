from typing import Annotated, Optional

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.core.enums import ServiceStatus
from app.core.text import without_control

ColumnName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40), AfterValidator(without_control)]


class SchemaColumnCreate(BaseModel):
    name: ColumnName
    status: ServiceStatus = ServiceStatus.IN_PROGRESS


class SchemaColumnUpdate(BaseModel):
    name: ColumnName
    status: ServiceStatus


class SchemaColumnOrder(BaseModel):
    ids: list[int] = Field(max_length=100)


class SchemaCardMove(BaseModel):
    column_id: int
    order: Optional[list[int]] = Field(default=None, max_length=5000)  # cartões da coluna de destino, de cima para baixo


class SchemaColumnResponse(BaseModel):
    id: int
    name: str
    status: ServiceStatus
    position: int

    model_config = ConfigDict(from_attributes=True)
