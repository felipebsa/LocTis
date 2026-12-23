
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from datetime import datetime

class NewPassword(BaseModel):
    password: str = Field(min_length=8)

    @field_validator("password")
    @classmethod
    def fits_in_bcrypt(cls, password: str) -> str:
        # bcrypt ignores anything past 72 bytes, and an accented letter takes 2
        if len(password.encode()) > 72:
            raise ValueError("password must have at most 72 bytes")
        return password

class SchemaPasswordForgot(BaseModel):
    email: EmailStr

class SchemaPasswordReset(NewPassword):
    token: str

class SchemaLandlordCreate(NewPassword):
    name: str
    email: EmailStr

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, email: str) -> str:
        return email.lower()

class SchemaLandlordResponse(BaseModel):
    id: int
    name: str
    email: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
