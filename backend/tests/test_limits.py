"""Tamanho e tempo dos pedidos, tentativas de senha, textos aceitos e exclusão da conta."""
import asyncio
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

import pytest
from openpyxl import Workbook, load_workbook
from sqlalchemy import func, select

from app.core import login_limit, request_queue
from app.core.request_queue import RequestQueue
from app.models import board, client as client_model, contract, note, payment, property as property_model, service
from app.models.landlord import Landlord
from tests.conftest import SessionTest, client

LOGIN = {"username": "roberto123@gmail.com", "password": "12345678"}


def ask(queue, messages, path="/auth/login", headers=()):
    """Chama a fila direto, com o corpo chegando nos pedaços e no tempo escolhidos."""
    scope = {"type": "http", "method": "POST", "path": path, "query_string": b"", "headers": list(headers)}
    sent = []

    async def send(message):
        sent.append(message)

    return queue(scope, messages, send), sent


async def answer(scope, receive, send):
    await receive()
    await send({"type": "http.response.start", "status": 200, "headers": []})


def test_slow_senders_do_not_take_the_place_of_others(monkeypatch):
    monkeypatch.setattr(request_queue, "BODY_TIMEOUT", 0.3)

    async def never():
        await asyncio.sleep(60)

    async def whole():
        return {"type": "http.request", "body": b"ok", "more_body": False}

    async def scenario():
        queue = RequestQueue(answer, limit=2)
        slow = [ask(queue, never) for _ in range(10)]
        tasks = [asyncio.create_task(call) for call, _ in slow]
        await asyncio.sleep(0)
        fast, sent = ask(queue, whole)
        await asyncio.wait_for(fast, 0.2)
        await asyncio.gather(*tasks)
        return sent[0]["status"], {s[0]["status"] for _, s in slow}

    assert asyncio.run(scenario()) == (200, {408})


def test_body_in_pieces_stops_at_the_limit():
    pieces = 0

    async def endless():
        nonlocal pieces
        pieces += 1
        return {"type": "http.request", "body": b"a" * 10_000, "more_body": True}

    call, sent = ask(RequestQueue(answer), endless)
    asyncio.run(call)
    assert sent[0]["status"] == 413
    assert pieces < 10


def test_body_size_limits(auth_headers, created_property):
    huge = {"name": "a" * 100_000, "email": "x@gmail.com", "password": "12345678"}
    assert client.post("/auth/register", json=huge).status_code == 413
    note_body = {"entity_type": "property", "entity_id": created_property["id"], "content": "a" * 1_100_000}
    assert client.post("/note/register", json=note_body, headers=auth_headers).status_code == 413
    # a planilha sem login é recusada antes de ser recebida
    assert client.post("/excel/import", files={"file": ("a.xlsx", b"a" * 6_000_000)}).status_code == 401


def test_a_stranger_does_not_lock_the_owner_out(monkeypatch, auth_headers):
    monkeypatch.setattr(login_limit, "CLIENT_IP_HEADER", "x-real-ip")
    monkeypatch.setattr(login_limit, "MAX_ATTEMPTS", 3)
    stranger, owner = {"X-Real-IP": "203.0.113.7"}, {"X-Real-IP": "198.51.100.4"}
    codes = [client.post("/auth/login", data=LOGIN | {"password": "errada"}, headers=stranger).status_code for _ in range(4)]
    assert codes == [401, 401, 401, 429]
    assert client.post("/auth/login", data=LOGIN, headers=owner).status_code == 200


def test_limit_per_address(monkeypatch):
    monkeypatch.setattr(login_limit, "MAX_ATTEMPTS_PER_ADDRESS", 3)
    monkeypatch.setattr(login_limit, "MAX_REGISTERS_PER_ADDRESS", 2)
    codes = [client.post("/auth/login", data={"username": f"{i}@gmail.com", "password": "x"}).status_code for i in range(4)]
    assert codes == [401, 401, 401, 429]
    codes = [client.post("/auth/register", json={"name": "a", "email": f"p{i}@gmail.com", "password": "12345678"}).status_code for i in range(3)]
    assert codes == [201, 201, 429]


@pytest.mark.parametrize("address, expected", [("203.0.113.7", "203.0.113.7"), ("2001:db8:1:2:3::9", "2001:db8:1:2::/64"), ("qualquer coisa", "unknown")])
def test_client_address(monkeypatch, address, expected):
    from starlette.requests import Request
    request = Request({"type": "http", "headers": [(b"x-real-ip", address.encode())], "client": ("10.0.0.1", 1)})
    assert login_limit.client_address(request) == "10.0.0.1"  # sem proxy configurado, o cabeçalho não vale
    monkeypatch.setattr(login_limit, "CLIENT_IP_HEADER", "x-real-ip")
    assert login_limit.client_address(request) == expected


@pytest.mark.parametrize("password", ["a" * 5000, "a" * 73, "12345678\0"])
def test_impossible_password_answers_the_same_with_and_without_account(auth_headers, password):
    codes = {client.post("/auth/login", data={"username": email, "password": password}).status_code for email in (LOGIN["username"], "ninguem@gmail.com")}
    assert codes == {401}
    assert client.post("/auth/login", data={"username": "a\0@gmail.com", "password": "x"}).status_code == 401


@pytest.mark.parametrize("changes", [{"name": "a\x01b"}, {"name": "a\0b"}, {"name": "a" * 201}, {"email": "a" * 255}])
def test_client_text_limits(auth_headers, changes):
    body = {"name": "Ana", "cpf": "12345678901"} | changes
    assert client.post("/client/register", json=body, headers=auth_headers).status_code == 422


@pytest.mark.parametrize("extra", [{"numero": {"a": 1}}, {"numero": [1]}, {"a\0": "x"}, {"a": "x" * 501}, {f"k{i}": 1 for i in range(41)}])
def test_extra_data_limits(auth_headers, created_property, extra):
    body = {"address": "Rua A, 1", "cep": "01001000", "kind": "house", "status": "available", "extra_data": extra}
    assert client.post("/property/register", json=body, headers=auth_headers).status_code == 422
    assert client.put(f"/property/update/put/{created_property['id']}", json=body, headers=auth_headers).status_code == 422


@pytest.mark.parametrize("path", [
    "/tax?month=9999-12-01", "/dashboard?month=9999-12-01", "/dashboard?month=0001-01-01", "/dashboard/rents?start=9999-01-01&end=9999-12-01",
    "/client/get/all?page=99999999999999999999", "/client/get/id/99999999999999999999", "/client/get/all?name=%00",
])
def test_absurd_values_are_refused(auth_headers, path):
    assert client.get(path, headers=auth_headers).status_code in (400, 404, 422)


def sheet_with(part: str, content: bytes) -> bytes:
    """Um .xlsx válido com uma das partes trocada."""
    book, source, target = Workbook(), BytesIO(), BytesIO()
    book.active.append(["Nome", "CPF"])
    book.save(source)
    with ZipFile(source) as old, ZipFile(target, "w", ZIP_DEFLATED) as new:
        for name in old.namelist():
            new.writestr(name, content if name == part else old.read(name))
    return target.getvalue()


def test_import_refuses_a_file_that_unzips_too_big(auth_headers):
    bomb = sheet_with("xl/theme/theme1.xml", b" " * 41 * 1024 * 1024)
    assert len(bomb) < 100_000
    response = client.post("/excel/import", files={"file": ("a.xlsx", bomb)}, headers=auth_headers)
    assert response.status_code == 413


def test_import_counts_empty_rows(auth_headers):
    header = b'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Nome</t></is></c><c r="B1" t="inlineStr"><is><t>CPF</t></is></c></row>'
    book = sheet_with("xl/worksheets/sheet1.xml", header + b"<row/>" * 200_000 + b"</sheetData></worksheet>")
    result = client.post("/excel/import", files={"file": ("a.xlsx", book)}, headers=auth_headers).json()
    assert [e["linha"] for e in result["erros"]] == [20_002]


def test_export_writes_formulas_as_text(auth_headers):
    name = '=HYPERLINK("http://example.com","clique")'
    client.post("/client/register", json={"name": name, "cpf": "12345678901"}, headers=auth_headers)
    book = load_workbook(BytesIO(client.get("/excel/export", headers=auth_headers).content))
    cell = book["Clientes"]["A2"]
    assert (cell.value, cell.data_type) == (name, "s")


def test_change_password(auth_headers):
    body = {"current": "errada", "password": "senha-nova"}
    assert client.put("/auth/password", json=body, headers=auth_headers).status_code == 400
    response = client.put("/auth/password", json=body | {"current": "12345678"}, headers=auth_headers)
    assert client.get("/auth/me", headers=auth_headers).status_code == 401  # os outros aparelhos caem
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {response.json()['access_token']}"}).status_code == 200
    assert client.post("/auth/login", data=LOGIN | {"password": "senha-nova"}).status_code == 200


def test_delete_account_removes_only_its_own_data(auth_headers, auth_headers_other, created_property, created_client):
    pid, cid = created_property["id"], created_client["id"]
    k = client.post("/contract/register", json={"property_id": pid, "client_id": cid, "value": 1000, "start_date": "2026-01-01T00:00:00", "end_date": "2030-01-01T00:00:00", "status": "active", "extra_data": None}, headers=auth_headers).json()
    month = client.get(f"/dashboard/property/{pid}/rents", headers=auth_headers).json()[0]["month"]
    assert client.post("/payment/register", json={"contract_id": k["id"], "month": month}, headers=auth_headers).status_code == 201
    client.post("/service/register", json={"name": "Pintura", "property_id": pid}, headers=auth_headers)
    client.post("/note/register", json={"entity_type": "property", "entity_id": pid, "content": "x"}, headers=auth_headers)
    client.post("/client/register", json={"name": "Ana", "cpf": "12345678901"}, headers=auth_headers_other)

    assert client.post("/auth/delete", json={"password": "errada"}, headers=auth_headers).status_code == 400
    assert client.post("/auth/delete", json={"password": "12345678"}, headers=auth_headers).status_code == 204
    assert client.get("/auth/me", headers=auth_headers).status_code == 401
    assert client.get("/client/get/all", headers=auth_headers_other).json()["total"] == 1
    with SessionTest() as db:
        rows = {m.__name__: db.execute(select(func.count()).select_from(m)).scalar_one() for m in (Landlord, client_model.Client, board.BoardColumn, contract.Contract, note.Note, payment.Payment, property_model.Property, service.Service)}
    assert rows == {"Landlord": 1, "Client": 1, "BoardColumn": 13, "Contract": 0, "Note": 0, "Payment": 0, "Property": 0, "Service": 0}


@pytest.mark.parametrize("path, body", [
    ("/service/register", '{"name": "Pintura", "value": NaN}'),
    ("/service/register", '{"name": "Pintura", "value": 1e999}'),
    ("/property/register", '{"address": "Rua A, 1", "cep": "01001000", "kind": "house", "status": "available", "extra_data": {"iptu": -Infinity}}'),
])
def test_infinite_numbers_are_refused(auth_headers, path, body):
    response = client.post(path, content=body, headers=auth_headers | {"Content-Type": "application/json"})
    assert response.status_code == 422
    assert set(response.json()["detail"][0]) == {"type", "loc", "msg"}
