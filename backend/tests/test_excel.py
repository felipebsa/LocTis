from io import BytesIO

from openpyxl import Workbook, load_workbook

from tests.conftest import client

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def make_xlsx(sheets: dict[str, list[list]]) -> bytes:
    wb = Workbook()
    wb.remove(wb.active)
    for title, rows in sheets.items():
        ws = wb.create_sheet(title)
        for row in rows:
            ws.append(row)
    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def upload(content: bytes, headers):
    return client.post("/excel/import", files={"file": ("dados.xlsx", content, XLSX_MIME)}, headers=headers)


def test_export_requires_auth():
    assert client.get("/excel/export").status_code == 401


def test_export_has_all_sheets_and_only_own_data(auth_headers, auth_headers_other, created_property, created_client):
    client.post("/client/register", json={"name": "Outro Locador", "cpf": "99999999999"}, headers=auth_headers_other)

    response = client.get("/excel/export", headers=auth_headers)
    assert response.status_code == 200
    assert response.headers["content-type"] == XLSX_MIME

    wb = load_workbook(BytesIO(response.content))
    assert wb.sheetnames == ["Imóveis", "Clientes", "Contratos", "Serviços"]
    clients = list(wb["Clientes"].iter_rows(min_row=2, values_only=True))
    assert clients == [("Fernanda Souza", "12345678900", "fernanda@gmail.com", "11999998888")]
    props = list(wb["Imóveis"].iter_rows(min_row=2, values_only=True))
    assert props == [("Rua das Flores, 123", "01001-000", "Apartamento", "Disponível")]


def test_template_downloads(auth_headers):
    response = client.get("/excel/template", headers=auth_headers)
    assert response.status_code == 200
    wb = load_workbook(BytesIO(response.content))
    assert {"Clientes", "Imóveis"} <= set(wb.sheetnames)


def test_import_valid_rows(auth_headers):
    content = make_xlsx({
        "Clientes": [["Nome", "CPF", "E-mail", "Telefone"],
                     ["Maria da Silva", "123.456.789-00", "maria@email.com", "(11) 99999-8888"],
                     ["João Lima", 98765432100, None, None]],
        "Imóveis": [["Endereço", "CEP", "Tipo", "Status"],
                    ["Rua A, 10 - Centro", "01001-000", "Apartamento", "Alugado"],
                    ["Rua B, 20 - Centro", "01002000", "house", None]],
    })
    response = upload(content, auth_headers)
    assert response.status_code == 200
    assert response.json() == {"clientes_criados": 2, "imoveis_criados": 2, "erros": []}

    clients = client.get("/client/get/all", headers=auth_headers).json()["items"]
    assert {c["cpf"] for c in clients} == {"12345678900", "98765432100"}
    props = client.get("/property/get/all", headers=auth_headers).json()["items"]
    assert {(p["kind"], p["status"]) for p in props} == {("apartment", "rented"), ("house", "available")}


def test_import_reports_invalid_rows_and_keeps_valid_ones(auth_headers, created_client):
    content = make_xlsx({
        "Clientes": [["Nome", "CPF", "E-mail", "Telefone"],
                     ["Duplicado", "12345678900", None, None],
                     ["CPF curto", "123", None, None],
                     ["Ok", "11122233344", None, None],
                     ["Ok repetido", "11122233344", None, None]],
        "Imóveis": [["Endereço", "CEP", "Tipo", "Status"],
                    ["Rua C, 30", "01001000", "Castelo", "Disponível"]],
    })
    response = upload(content, auth_headers)
    body = response.json()
    assert response.status_code == 200
    assert body["clientes_criados"] == 1
    assert body["imoveis_criados"] == 0
    assert [(e["aba"], e["linha"]) for e in body["erros"]] == [
        ("Clientes", 2), ("Clientes", 3), ("Clientes", 5), ("Imóveis", 2)]


def test_import_rejects_non_excel(auth_headers):
    response = client.post("/excel/import", files={"file": ("x.xlsx", b"not excel", XLSX_MIME)}, headers=auth_headers)
    assert response.status_code == 400


def test_import_requires_known_sheet(auth_headers):
    response = upload(make_xlsx({"Planilha1": [["a"]]}), auth_headers)
    assert response.status_code == 400
