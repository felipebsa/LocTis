from math import ceil
from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.enums import Shelf
from app.core.pagination import Page, Pagination
from app.core.security import get_current_user
from app.core.shelf import ShelfType, describe, purge, restore, shelf_query, shelve
from app.database import get_db
from app.schemas.shelf import SchemaRestored, SchemaShelfItems, SchemaShelve, SchemaShelved

router = APIRouter(prefix="/shelf", tags=["shelf"])


def pairs(body: SchemaShelfItems):
    return [(item.type, item.id) for item in body.items]


@router.get("", response_model=Page[SchemaShelved])
def get_shelf(shelf: Shelf, type: Optional[ShelfType] = None, pagination: Pagination = Depends(), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    query = shelf_query(cl.id, shelf, type)
    total = db.execute(select(func.count()).select_from(query.order_by(None).subquery())).scalar_one()
    rows = db.execute(query.limit(pagination.limit).offset(pagination.offset)).all()
    return {"items": describe(db, cl.id, rows), "page_atual": pagination.page, "page_max": max(1, ceil(total / pagination.limit)), "total": total}


@router.post("", status_code=204)
def put_on_shelf(body: SchemaShelve, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Arquiva ou manda para a lixeira. Imóvel leva contratos e serviços; cliente leva contratos."""
    shelve(db, cl.id, body.shelf, pairs(body))


@router.post("/restore", response_model=SchemaRestored)
def restore_from_shelf(body: SchemaShelfItems, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    return {"ended_contracts": restore(db, cl.id, pairs(body))}


@router.post("/purge", status_code=204)
def purge_from_trash(body: SchemaShelfItems, db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Apaga para sempre. Só aceita o que já está na lixeira."""
    purge(db, cl.id, pairs(body))


@router.delete("/trash", status_code=204)
def empty_trash(db: Session = Depends(get_db), cl=Depends(get_current_user)):
    purge(db, cl.id)
