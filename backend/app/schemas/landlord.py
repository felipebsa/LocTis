
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from datetime import datetime

class SchemaLandlordCreate(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)  # bcrypt ignores anything past 72 bytes

class SchemaLandlordResponse(BaseModel):
    id: int
    name: str
    email: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)