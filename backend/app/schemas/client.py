from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime
from typing import Optional
from app.core.enums import Priority
from app.core.text import text
from app.schemas.board import CardFields

class SchemaClientCreate(BaseModel):
    name: text(200, min_length=1)
    cpf: str = Field(pattern=r"^(\d{11}|\d{14})$")  # CPF ou CNPJ, só dígitos
    email: Optional[text(254)] = None
    phone: Optional[text(30)] = None
    priority: Priority = Priority.NORMAL

class SchemaClientUpdate(BaseModel):
    name: text(200, min_length=1)
    cpf: str = Field(pattern=r"^(\d{11}|\d{14})$")  # CPF ou CNPJ, só dígitos
    email: Optional[text(254)] = None
    phone: Optional[text(30)] = None
    priority: Priority = Priority.NORMAL

class SchemaClientResponse(CardFields):
    id: int
    landlord_id: int
    name: str
    cpf: str
    email: Optional[str] = None
    phone: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
