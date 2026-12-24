
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from datetime import datetime
from typing import Literal, Optional

from app.core.text import text

class NewPassword(BaseModel):
    password: str = Field(min_length=8)

    @field_validator("password")
    @classmethod
    def fits_in_bcrypt(cls, password: str) -> str:
        # bcrypt ignores anything past 72 bytes, and an accented letter takes 2
        if len(password.encode()) > 72:
            raise ValueError("password must have at most 72 bytes")
        if "\0" in password:
            raise ValueError("password has invalid characters")
        return password

class SchemaPasswordForgot(BaseModel):
    email: EmailStr

class SchemaPasswordReset(NewPassword):
    token: text(2000)

class SchemaLandlordCreate(NewPassword):
    name: text(120, min_length=1)
    email: EmailStr

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, email: str) -> str:
        return email.lower()

class SchemaPasswordChange(NewPassword):
    current: str = Field(max_length=200)

class SchemaAccountDelete(BaseModel):
    password: str = Field(max_length=200)

class SchemaBlock(BaseModel):
    id: text(40)
    visible: bool = True
    size: int = Field(default=1, ge=1, le=3)  # largura em terços da página

class SchemaPreferences(BaseModel):
    page: Literal["inicio", "financeiro", "imoveis", "clientes", "contratos", "servicos", "menu"]
    blocks: list[SchemaBlock] = Field(max_length=30)

class SchemaLandlordResponse(BaseModel):
    id: int
    name: str
    email: str
    preferences: Optional[dict] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
