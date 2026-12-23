import asyncio

from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from app.core.security import has_valid_signature
from app.database import MAX_CONNECTIONS

KILOBYTE, MEGABYTE = 1024, 1024 * 1024
MAX_ANONYMOUS_BODY = 64 * KILOBYTE  # login, cadastro e recuperação de senha
MAX_BODY = 1 * MEGABYTE
MAX_IMPORT_BODY = 5 * MEGABYTE + 64 * KILOBYTE  # a planilha e o que a envolve no envio
BODY_TIMEOUT = 15
IMPORT_TIMEOUT = 60
IMPORT_PATH = "/excel/import"


class BodyTooLarge(Exception):
    pass


class RequestQueue:
    """
    Atende no máximo uma requisição por conexão disponível com o banco; as outras esperam a vez.
    Sem isso, requisições que já seguram uma conexão ficam sem thread para terminar, as demais ocupam
    todas as threads esperando conexão, e a API inteira para.

    O corpo chega inteiro antes de a requisição entrar na fila, com tamanho e tempo máximos: quem envia
    devagar espera sozinho, sem ocupar a vaga de ninguém.
    """

    def __init__(self, app, limit: int = MAX_CONNECTIONS):
        self.app = app
        self.slots = asyncio.Semaphore(limit)
        self.imports = asyncio.Semaphore(2)  # abrir uma planilha usa muita memória

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"] == "/health":
            return await self.app(scope, receive, send)

        async def refuse(status: int, detail: str):
            await JSONResponse({"detail": detail}, status, headers={"Connection": "close"})(scope, receive, send)

        if b"%00" in scope["query_string"]:
            return await refuse(400, "Invalid characters")
        headers = Headers(scope=scope)
        importing = scope["path"] == IMPORT_PATH
        signed = has_valid_signature(headers.get("authorization", "").removeprefix("Bearer "))
        if importing and not signed:
            return await refuse(401, "Token inválido")

        limit = MAX_IMPORT_BODY if importing else MAX_BODY if signed else MAX_ANONYMOUS_BODY
        length = headers.get("content-length", "0")
        if not length.isdecimal() or int(length) > limit:
            return await refuse(413, "Request too large")
        try:
            async with asyncio.timeout(IMPORT_TIMEOUT if importing else BODY_TIMEOUT):
                body = await self.read(receive, limit)
        except BodyTooLarge:  # corpo em partes não diz o tamanho antes
            return await refuse(413, "Request too large")
        except TimeoutError:
            return await refuse(408, "Request timeout")
        if body is None:
            return

        delivered = False

        async def replay():
            nonlocal delivered
            if delivered:
                return await receive()
            delivered = True
            return {"type": "http.request", "body": body, "more_body": False}

        if importing:
            async with self.imports, self.slots:
                return await self.app(scope, replay, send)
        async with self.slots:
            await self.app(scope, replay, send)

    @staticmethod
    async def read(receive, limit: int) -> bytes | None:
        """O corpo inteiro, ou None se a pessoa desistiu no meio."""
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return None
            body += message.get("body", b"")
            if len(body) > limit:
                raise BodyTooLarge
            if not message.get("more_body"):
                return bytes(body)
