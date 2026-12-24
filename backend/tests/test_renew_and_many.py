from datetime import timedelta

from tests.conftest import client
from tests.test_shelf import NOW, add_client, add_contract, add_property


def renew(headers, contract, days, value=1200):
    return client.post(f"/contract/renew/{contract}", json={"end_date": f"{NOW + timedelta(days=days)}T00:00:00", "value": value}, headers=headers)


def test_renew_before_the_end_keeps_the_old_value_until_then(auth_headers):
    old = add_contract(auth_headers, add_property(auth_headers), add_client(auth_headers), -340, 25)
    assert [c["id"] for c in client.get("/dashboard", headers=auth_headers).json()["ending_contracts"]] == [old]
    response = renew(auth_headers, old, 390)
    assert response.status_code == 201
    contracts = {c["id"]: c for c in client.get("/contract/get/all", headers=auth_headers).json()["items"]}
    assert contracts[old]["status"] == "active" and contracts[old]["value"] == 1000
    assert response.json()["start_date"] == contracts[old]["end_date"] and response.json()["value"] == 1200
    assert client.get("/dashboard", headers=auth_headers).json()["ending_contracts"] == []
    assert client.get("/tax", headers=auth_headers).json()["consumption_tax"]["yearly_rent"] == 12000
    assert renew(auth_headers, old, 500).status_code == 409  # já renovado


def test_renew_validations(auth_headers, auth_headers_other):
    contract = add_contract(auth_headers, add_property(auth_headers), add_client(auth_headers), -340, 25)
    assert renew(auth_headers_other, contract, 390).status_code == 404
    assert renew(auth_headers, contract, 10).status_code == 400
    assert renew(auth_headers, contract, 390, 0).status_code == 422
    client.patch(f"/contract/update/patch/{contract}", json={"status": "terminated"}, headers=auth_headers)
    assert renew(auth_headers, contract, 390).status_code == 400


def test_receive_many_and_undo(auth_headers, auth_headers_other):
    tenant = add_client(auth_headers)
    contracts = [add_contract(auth_headers, add_property(auth_headers, f"Rua {i}, 1"), tenant) for i in range(3)]
    rents = [{"contract_id": c, "month": str(NOW)} for c in contracts]
    assert client.post("/payment/register/many", json={"rents": rents}, headers=auth_headers_other).status_code == 404
    first = client.post("/payment/register/many", json={"rents": rents[:2]}, headers=auth_headers).json()
    second = client.post("/payment/register/many", json={"rents": rents + rents}, headers=auth_headers).json()
    assert len(first) == 2 and [p["contract_id"] for p in second] == [contracts[2]]
    ids = [p["id"] for p in first]
    assert client.post("/payment/undo", json={"ids": ids}, headers=auth_headers_other).status_code == 404
    assert client.post("/payment/undo", json={"ids": ids}, headers=auth_headers).status_code == 204
    assert client.get("/payment/get/all", headers=auth_headers).json()["total"] == 1


def test_free_boards(auth_headers, auth_headers_other):
    props = [add_property(auth_headers, f"Rua {i}, 1") for i in range(3)]
    columns = client.get("/board/columns?board=property", headers=auth_headers).json()
    assert [c["name"] for c in columns] == ["Tudo certo", "Precisa de atenção", "Em obra"] and columns[0]["status"] is None
    column = columns[0]["id"]
    assert client.patch("/board/property/cards", json={"ids": props, "column_id": column, "priority": 2}, headers=auth_headers).status_code == 204
    order = [props[2], props[0], props[1]]
    assert client.patch(f"/board/property/cards/{props[2]}", json={"column_id": column, "order": order}, headers=auth_headers).json()["position"] == 0
    listed = client.get("/property/get/all", headers=auth_headers).json()["items"]
    assert {p["priority"] for p in listed} == {2} and [p["position"] for p in listed] == [1, 2, 0]
    # uma coluna de outro quadro ou de outra conta não serve
    service_column = client.get("/board/columns", headers=auth_headers).json()[0]["id"]
    assert client.patch(f"/board/property/cards/{props[0]}", json={"column_id": service_column}, headers=auth_headers).status_code == 404
    assert client.patch(f"/board/property/cards/{props[0]}", json={"column_id": column}, headers=auth_headers_other).status_code == 404
    assert client.patch(f"/board/property/cards/{props[0]}", json={"column_id": None}, headers=auth_headers).json()["column_id"] is None
    assert client.delete(f"/board/columns/{column}", headers=auth_headers).status_code == 204
    assert {p["column_id"] for p in client.get("/property/get/all", headers=auth_headers).json()["items"]} == {None}
