from pydantic import BaseModel, BeforeValidator, ConfigDict
from datetime import datetime
from typing import Annotated, Optional
from app.core.enums import Priority, PropertyKind, PropertyStatus
from app.core.text import ExtraData, text
from app.schemas.board import CardFields

def _clean(value):
    """Tira espaços sobrando; vazio vira None."""
    return " ".join(value.split()) or None if isinstance(value, str) else value

CondominiumName = Annotated[Optional[text(120)], BeforeValidator(_clean)]

class SchemaPropertyCreate(BaseModel):
    address: text(300, min_length=1)
    cep: text(20)
    kind: PropertyKind
    status: PropertyStatus
    condominium: CondominiumName = None
    priority: Priority = Priority.NORMAL
    extra_data: ExtraData = None

class SchemaPropertyUpdate(BaseModel):
    address: text(300, min_length=1)
    cep: text(20)
    kind: PropertyKind
    status: PropertyStatus
    condominium: CondominiumName = None
    priority: Priority = Priority.NORMAL
    extra_data: ExtraData = None

class SchemaPropertyStatus(BaseModel):
    status: PropertyStatus

class SchemaPropertyResponse(CardFields):
    id: int
    landlord_id: int
    address: str
    cep: str
    kind: PropertyKind
    status: PropertyStatus
    condominium: Optional[str] = None
    unit: str
    name: str
    extra_data: Optional[dict] = None
    created_at: datetime

    model_config=ConfigDict(from_attributes=True)
