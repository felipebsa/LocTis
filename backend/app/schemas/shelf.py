from datetime import datetime

from pydantic import BaseModel, Field

from app.core.enums import Shelf
from app.core.shelf import ShelfType


class SchemaShelfItem(BaseModel):
    type: ShelfType
    id: int


class SchemaShelfItems(BaseModel):
    items: list[SchemaShelfItem] = Field(min_length=1, max_length=500)


class SchemaShelve(SchemaShelfItems):
    shelf: Shelf


class SchemaShelved(SchemaShelfItem):
    name: str
    detail: str
    shelved_at: datetime
    # o que vai junto se este item for apagado para sempre
    contracts: int
    services: int
    payments: int


class SchemaRestored(BaseModel):
    ended_contracts: int  # voltaram encerrados, porque o imóvel já tem outro contrato ativo
