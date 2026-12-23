from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from datetime import datetime
from typing import Annotated, Optional
from app.core.enums import PropertyKind, PropertyStatus

def _clean(value):
    """Tira espaços sobrando; vazio vira None."""
    return " ".join(value.split()) or None if isinstance(value, str) else value

CondominiumName = Annotated[Optional[Annotated[str, Field(max_length=120)]], BeforeValidator(_clean)]

class SchemaPropertyCreate(BaseModel):
    address: str
    cep: str
    kind: PropertyKind
    status: PropertyStatus
    condominium: CondominiumName = None
    extra_data: Optional[dict] = None

class SchemaPropertyUpdate(BaseModel):
    address: str
    cep: str
    kind: PropertyKind
    status: PropertyStatus
    condominium: CondominiumName = None
    extra_data: Optional[dict] = None

class SchemaPropertyStatus(BaseModel):
    status: PropertyStatus

class SchemaPropertyResponse(BaseModel):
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
