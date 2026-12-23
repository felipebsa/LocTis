import asyncio

from app.database import MAX_CONNECTIONS


class RequestQueue:
    """
    Atende no máximo uma requisição por conexão disponível com o banco; as outras esperam a vez.
    Sem isso, requisições que já seguram uma conexão ficam sem thread para terminar, as demais ocupam
    todas as threads esperando conexão, e a API inteira para.
    """

    def __init__(self, app, limit: int = MAX_CONNECTIONS):
        self.app = app
        self.slots = asyncio.Semaphore(limit)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"] == "/health":
            return await self.app(scope, receive, send)
        async with self.slots:
            await self.app(scope, receive, send)
