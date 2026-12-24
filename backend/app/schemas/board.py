from typing import Annotated, Optional

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.core.enums import NoteEntityType, Priority, ServiceStatus, Shelf
from app.core.text import without_control

ColumnName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40), AfterValidator(without_control)]


class SchemaColumnCreate(BaseModel):
    board: NoteEntityType = NoteEntityType.SERVICE
    name: ColumnName
    status: ServiceStatus = ServiceStatus.IN_PROGRESS  # só vale no quadro de serviços


class SchemaColumnUpdate(BaseModel):
    name: ColumnName
    status: Optional[ServiceStatus] = None


class SchemaColumnOrder(BaseModel):
    board: NoteEntityType = NoteEntityType.SERVICE
    ids: list[int] = Field(max_length=100)


class SchemaCardMove(BaseModel):
    column_id: Optional[int]  # vazio: sem coluna, só nos quadros livres
    order: Optional[list[int]] = Field(default=None, max_length=5000)  # cartões da coluna de destino, de cima para baixo


class SchemaCardsUpdate(BaseModel):
    """Muda vários de uma vez. O que não for enviado fica como está."""
    ids: list[int] = Field(min_length=1, max_length=500)
    column_id: Optional[int] = None
    priority: Optional[Priority] = None


class CardFields(BaseModel):
    """O que todo registro com lugar em um quadro devolve."""
    column_id: Optional[int]
    position: Optional[int]
    priority: int
    shelf: Optional[Shelf]  # vazio: em uso


class SchemaCard(CardFields):
    id: int

    model_config = ConfigDict(from_attributes=True)


class SchemaColumnResponse(BaseModel):
    id: int
    board: NoteEntityType
    name: str
    status: Optional[ServiceStatus]
    position: int

    model_config = ConfigDict(from_attributes=True)
