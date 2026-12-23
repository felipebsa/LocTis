import asyncio

import httpx
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import MAX_CONNECTIONS, get_db
from app.main import app
from tests.conftest import engine


def test_twenty_people_opening_five_lists_at_once(auth_headers):
    """Sem a fila, as conexões acabam, uma requisição espera pela outra e a API para."""
    small = create_engine(engine.url, pool_size=MAX_CONNECTIONS, max_overflow=0, pool_timeout=5)
    session = sessionmaker(bind=small)

    def get_limited_db():
        db = session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = get_limited_db

    async def open_panels():
        transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
        async with httpx.AsyncClient(transport=transport, base_url="http://test", headers=auth_headers) as people:
            paths = [f"/{name}/get/all" for name in ("property", "client", "contract", "service", "note")]
            return await asyncio.gather(*(people.get(path) for path in paths * 20))

    responses = asyncio.run(open_panels())
    small.dispose()
    assert {r.status_code for r in responses} == {200}
