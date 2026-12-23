from pydantic import BaseModel, ConfigDict
from datetime import datetime
from app.core.enums import NoteEntityType
from app.core.text import text

class SchemaNoteCreate(BaseModel):
    entity_type: NoteEntityType
    entity_id: int
    content: text(10_000, min_length=1)

class SchemaNoteUpdate(BaseModel):
    content: text(10_000, min_length=1)

class SchemaNoteResponse(BaseModel):
    id: int
    landlord_id: int
    entity_type: NoteEntityType
    entity_id: int
    content: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
