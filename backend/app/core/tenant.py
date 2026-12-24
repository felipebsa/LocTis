from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.enums import NoteEntityType, Shelf
from app.models.property import Property
from app.models.client import Client
from app.models.contract import Contract
from app.models.service import Service

ENTITY_MODELS = {
    NoteEntityType.PROPERTY: Property,
    NoteEntityType.CLIENT: Client,
    NoteEntityType.CONTRACT: Contract,
    NoteEntityType.SERVICE: Service,
}


def in_use(model, landlord_id: int):
    """Registros do locador que não estão arquivados nem na lixeira. Vale para tudo que a pessoa vê, edita ou usa."""
    return and_(model.landlord_id == landlord_id, model.shelf.is_(None))


def not_in_trash(model, landlord_id: int):
    """Em uso ou arquivado: o que entra nas contas do que já aconteceu."""
    return and_(model.landlord_id == landlord_id, or_(model.shelf.is_(None), model.shelf == Shelf.ARCHIVE))


def get_owned_entity(db: Session, entity_type: NoteEntityType, entity_id: int, landlord_id: int):
    model = ENTITY_MODELS[entity_type]
    query = select(model).where(model.id == entity_id, in_use(model, landlord_id))
    return db.execute(query).scalar_one_or_none()
