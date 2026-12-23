from io import BytesIO

import pytest
from openpyxl import Workbook, load_workbook

from app.routes.excel import _money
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
    assert props == [("Rua das Flores, 123", "01001-000", "Apartamento", "Disponível", None, None, None)]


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
    assert response.json() == {"clientes_criados": 2, "imoveis_criados": 2, "ignorados": 0, "erros": []}

    clients = client.get("/client/get/all", headers=auth_headers).json()["items"]
    assert {c["cpf"] for c in clients} == {"12345678900", "98765432100"}
    props = client.get("/property/get/all", headers=auth_headers).json()["items"]
    assert {(p["kind"], p["status"]) for p in props} == {("apartment", "rented"), ("house", "available")}


def test_import_reports_invalid_rows_and_keeps_valid_ones(auth_headers, created_client):
    content = make_xlsx({
        "Clientes": [["Nome", "CPF", "E-mail", "Telefone"],
                     ["Já cadastrado", "12345678900", None, None],
                     ["CPF curto", "123", None, None],
                     ["Ok", "11122233344", None, None],
                     ["Ok repetido", "11122233344", None, None],
                     ["E-mail ruim", "55566677788", "nao-e-email", None]],
        "Imóveis": [["Endereço", "CEP", "Tipo", "Status"],
                    ["Rua C, 30", "01001000", "Castelo", "Disponível"]],
    })
    response = upload(content, auth_headers)
    body = response.json()
    assert response.status_code == 200
    assert body["clientes_criados"] == 1
    assert body["imoveis_criados"] == 0
    assert body["ignorados"] == 2
    assert [(e["aba"], e["linha"]) for e in body["erros"]] == [("Clientes", 3), ("Clientes", 6), ("Imóveis", 2)]


def test_import_rental_sheet_format(auth_headers):
    """Planilha de locação: uma linha por imóvel com o locatário, sem CEP nem Tipo, colunas de meses no fim."""
    header = ["Endereços", "Nome Locador (a)", "Nome Locatários", "CPF/CNPJ  Locatários", "Valor Aluguel", "IPTU", "Janeiro", "Fevereiro"]
    content = make_xlsx({"Planilha1": [
        header,
        ["V.P. APARTAMENTO 12", "IMOBILIARIA TESTE LTDA", "ANA TESTE", "111.222.333-44", 1200, 49.12, 1249.12, "   -"],
        ["GALPÃO 10", "IMOBILIARIA TESTE LTDA", "EMPRESA TESTE", "11.222.333/0001-44", 5000, 0, 0, 5000],
        ["SALA 41", "IMOBILIARIA TESTE LTDA", "BRUNO TESTE", "221.067-768-01", 1200, None, None, None],
        [None, None, None, None, None, None, None, None],
        ["APARTAMENTO 73A", "IMOBILIARIA TESTE LTDA", "EMPRESA TESTE", "11.222.333/0001-44", 1200, 0, 1200, 1200],
    ]})
    body = upload(content, auth_headers).json()
    assert body == {"clientes_criados": 3, "imoveis_criados": 4, "ignorados": 0, "erros": []}

    clients = client.get("/client/get/all", headers=auth_headers).json()["items"]
    assert {c["cpf"] for c in clients} == {"11122233344", "11222333000144", "22106776801"}
    props = {p["address"]: p for p in client.get("/property/get/all", headers=auth_headers).json()["items"]}
    assert props["GALPÃO 10"]["kind"] == "warehouse"
    assert props["SALA 41"]["kind"] == "commercial_unit"
    assert props["V.P. APARTAMENTO 12"]["kind"] == "apartment"
    assert props["V.P. APARTAMENTO 12"]["status"] == "rented"
    assert props["V.P. APARTAMENTO 12"]["cep"] == ""
    assert props["V.P. APARTAMENTO 12"]["extra_data"] == {"valor_aluguel": 1200, "iptu": 49.12, "locatario": "ANA TESTE"}

    # importar de novo não duplica
    again = upload(content, auth_headers).json()
    assert again == {"clientes_criados": 0, "imoveis_criados": 0, "ignorados": 4, "erros": []}


def test_client_accepts_cnpj(auth_headers):
    response = client.post("/client/register", json={"name": "Empresa", "cpf": "11222333000144"}, headers=auth_headers)
    assert response.status_code == 201


def test_import_rejects_non_excel(auth_headers):
    response = client.post("/excel/import", files={"file": ("x.xlsx", b"not excel", XLSX_MIME)}, headers=auth_headers)
    assert response.status_code == 400


def test_import_requires_known_sheet(auth_headers):
    response = upload(make_xlsx({"Planilha1": [["a"]]}), auth_headers)
    assert response.status_code == 400


@pytest.mark.parametrize("cell, expected", [
    (1500, 1500), (49.12, 49.12),
    ("1.500", 1500), ("R$ 1.500", 1500), ("1.234.567", 1234567), ("1.500,00", 1500), ("1500,5", 1500.5), ("850", 850),
    ("1500.50", 1500.5), ("1,500.00", 1500), ("1.5", 1.5),
    ("-", None), ("", None), ("a combinar", None),
])
def test_money_from_spreadsheet(cell, expected):
    assert _money(cell) == expected


def test_condominium_units_with_the_same_address(auth_headers):
    header = ["Endereço", "Tipo", "Condomínio", "Unidade", "Bloco"]
    content = make_xlsx({"Imóveis": [header, ["Rua A, 10", "Apartamento", "Edifício Sol", 101, "A"], ["Rua A, 10", "Apartamento", "Edifício Sol", 102, "A"], ["Rua A, 10", "Apartamento", "Edifício Sol", 101, "B"]]})
    assert upload(content, auth_headers).json()["imoveis_criados"] == 3
    assert upload(content, auth_headers).json()["ignorados"] == 3
    names = {p["name"] for p in client.get("/property/get/all", headers=auth_headers).json()["items"]}
    assert names == {"Edifício Sol, apto 101, bloco A", "Edifício Sol, apto 102, bloco A", "Edifício Sol, apto 101, bloco B"}

    # o arquivo exportado volta sem duplicar nada
    exported = client.get("/excel/export", headers=auth_headers).content
    assert upload(exported, auth_headers).json()["imoveis_criados"] == 0


def test_condominium_column_with_money_is_the_fee(auth_headers):
    upload(make_xlsx({"Imóveis": [["Endereço", "Condomínio"], ["Rua B, 20", "R$ 450,00"]]}), auth_headers)
    [prop] = client.get("/property/get/all", headers=auth_headers).json()["items"]
    assert (prop["condominium"], prop["extra_data"]) == (None, {"condominio": 450})


def test_exported_file_with_contracts_and_services_can_be_imported_back(auth_headers, created_property, created_client):
    ids = {"property_id": created_property["id"], "status": "pending", "value": 100}
    contract = {**ids, "client_id": created_client["id"], "start_date": "2026-01-01T00:00:00", "end_date": "2027-01-01T00:00:00", "extra_data": None}
    assert client.post("/contract/register", json=contract, headers=auth_headers).status_code == 201
    assert client.post("/service/register", json={**ids, "name": "Pintura", "description": "Sala"}, headers=auth_headers).status_code == 201

    exported = client.get("/excel/export", headers=auth_headers).content
    assert upload(exported, auth_headers).json() == {"clientes_criados": 0, "imoveis_criados": 0, "ignorados": 2, "erros": []}
