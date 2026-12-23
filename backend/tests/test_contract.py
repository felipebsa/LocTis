from datetime import datetime, timedelta

import pytest
from sqlalchemy.exc import IntegrityError
from tests.conftest import client

def day(offset):
    """Data relativa a hoje, para os testes não vencerem com o tempo."""
    return (datetime.now() + timedelta(days=offset)).strftime("%Y-%m-%dT00:00:00")

def contract_payload(property_id, client_id, **overrides):
    payload = {
        "property_id": property_id,
        "client_id": client_id,
        "value": 1500.0,
        "start_date": day(-30),
        "end_date": day(335),
        "status": "active",
        "extra_data": None
    }
    payload.update(overrides)
    return payload

def test_create_contract(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    response = client.post("/contract/register", json=payload, headers=auth_headers)
    assert response.status_code == 201
    assert response.json()["status"] == "active"

def test_create_contract_other_landlord_property(auth_headers_other, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    response = client.post("/contract/register", json=payload, headers=auth_headers_other)
    assert response.status_code == 404

def test_create_contract_invalid_property(auth_headers, created_client):
    payload = contract_payload(property_id=9999, client_id=created_client["id"])
    response = client.post("/contract/register", json=payload, headers=auth_headers)
    assert response.status_code == 404

def test_get_all_contracts(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    client.post("/contract/register", json=payload, headers=auth_headers)

    response = client.get("/contract/get/all", headers=auth_headers)
    assert response.status_code == 200
    assert len(response.json()["items"]) == 1

def test_get_contract_by_id(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    created = client.post("/contract/register", json=payload, headers=auth_headers).json()

    response = client.get(f"/contract/get/id/{created['id']}", headers=auth_headers)
    assert response.status_code == 200

def test_get_contract_by_status(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    client.post("/contract/register", json=payload, headers=auth_headers)

    response = client.get("/contract/get/status/active", headers=auth_headers)
    assert response.status_code == 200
    assert all(c["status"] == "active" for c in response.json()["items"])

def test_get_contracts_by_property(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    client.post("/contract/register", json=payload, headers=auth_headers)

    response = client.get(f"/contract/get/property/{created_property['id']}", headers=auth_headers)
    assert response.status_code == 200
    assert len(response.json()["items"]) == 1

def test_update_contract_status(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    created = client.post("/contract/register", json=payload, headers=auth_headers).json()

    response = client.patch(f"/contract/update/patch/{created['id']}", json={"status": "terminated"}, headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["status"] == "terminated"

def test_delete_contract(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    created = client.post("/contract/register", json=payload, headers=auth_headers).json()

    response = client.delete(f"/contract/delete/{created['id']}", headers=auth_headers)
    assert response.status_code == 204

    check = client.get(f"/contract/get/id/{created['id']}", headers=auth_headers)
    assert check.status_code == 404

def test_other_landlord_cant_see(auth_headers, auth_headers_other, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"])
    created = client.post("/contract/register", json=payload, headers=auth_headers).json()

    response = client.get(f"/contract/get/id/{created['id']}", headers=auth_headers_other)
    assert response.status_code == 404

def test_invalid_dates(auth_headers, created_property, created_client):
    payload = contract_payload(created_property["id"], created_client["id"], start_date=day(365), end_date=day(30))
    response = client.post("/contract/register", json=payload, headers=auth_headers)
    assert response.status_code == 400

def test_filter_contracts_by_status_and_client(auth_headers, created_property, created_client):
    client.post("/contract/register", json=contract_payload(created_property["id"], created_client["id"]), headers=auth_headers)
    client.post("/contract/register", json=contract_payload(created_property["id"], created_client["id"], status="pending"), headers=auth_headers)
    response = client.get(f"/contract/get/all?status=pending&client_id={created_client['id']}", headers=auth_headers)
    assert [c["status"] for c in response.json()["items"]] == ["pending"]

def test_delete_property_with_contract_returns_409(auth_headers, created_property, created_client):
    client.post("/contract/register", json=contract_payload(created_property["id"], created_client["id"]), headers=auth_headers)
    response = client.delete(f"/property/delete/{created_property['id']}", headers=auth_headers)
    assert response.status_code == 409

    # o rollback deve manter o imóvel no banco
    check = client.get(f"/property/get/id/{created_property['id']}", headers=auth_headers)
    assert check.status_code == 200

def test_delete_client_with_contract_returns_409(auth_headers, created_property, created_client):
    client.post("/contract/register", json=contract_payload(created_property["id"], created_client["id"]), headers=auth_headers)
    response = client.delete(f"/client/delete/{created_client['id']}", headers=auth_headers)
    assert response.status_code == 409

    check = client.get(f"/client/get/id/{created_client['id']}", headers=auth_headers)
    assert check.status_code == 200

def register(headers, prop, cli, **overrides):
    return client.post("/contract/register", json=contract_payload(prop["id"], cli["id"], **overrides), headers=headers)

def test_active_contracts_cannot_overlap(auth_headers, created_property, created_client):
    assert register(auth_headers, created_property, created_client).status_code == 201
    assert register(auth_headers, created_property, created_client, start_date=day(100), end_date=day(500)).status_code == 409
    # renovação começando no dia em que o anterior termina
    assert register(auth_headers, created_property, created_client, start_date=day(335), end_date=day(700)).status_code == 201

def test_overlap_is_checked_when_activating_and_editing(auth_headers, created_property, created_client):
    first = register(auth_headers, created_property, created_client).json()
    draft = register(auth_headers, created_property, created_client, status="pending").json()
    response = client.patch(f"/contract/update/patch/{draft['id']}", json={"status": "active"}, headers=auth_headers)
    assert response.status_code == 409
    response = client.put(f"/contract/update/put/{draft['id']}", json=contract_payload(created_property["id"], created_client["id"]), headers=auth_headers)
    assert response.status_code == 409
    # o próprio contrato não conta como conflito
    response = client.put(f"/contract/update/put/{first['id']}", json=contract_payload(created_property["id"], created_client["id"], value=1800), headers=auth_headers)
    assert response.status_code == 200

def test_finished_contract_cannot_be_active(auth_headers, created_property, created_client):
    dates = {"start_date": day(-400), "end_date": day(-35)}
    assert register(auth_headers, created_property, created_client, **dates).status_code == 400
    old = register(auth_headers, created_property, created_client, status="expired", **dates)
    assert old.status_code == 201
    response = client.patch(f"/contract/update/patch/{old.json()['id']}", json={"status": "active"}, headers=auth_headers)
    assert response.status_code == 400

def test_contract_value_keeps_cents_and_is_a_number(auth_headers, created_property, created_client):
    assert register(auth_headers, created_property, created_client, value=1500.1).json()["value"] == 1500.1
    assert register(auth_headers, created_property, created_client, status="pending", value=0).status_code == 400
    assert register(auth_headers, created_property, created_client, status="pending", value="NaN").status_code == 422

def property_status(headers, prop):
    return client.get(f"/property/get/id/{prop['id']}", headers=headers).json()["status"]

def test_property_status_follows_the_active_contract(auth_headers, created_property, created_client):
    draft = register(auth_headers, created_property, created_client, status="pending").json()
    assert property_status(auth_headers, created_property) == "available"

    client.patch(f"/contract/update/patch/{draft['id']}", json={"status": "active"}, headers=auth_headers)
    assert property_status(auth_headers, created_property) == "rented"

    client.patch(f"/contract/update/patch/{draft['id']}", json={"status": "terminated"}, headers=auth_headers)
    assert property_status(auth_headers, created_property) == "available"

    active = register(auth_headers, created_property, created_client).json()
    assert property_status(auth_headers, created_property) == "rented"
    client.delete(f"/contract/delete/{active['id']}", headers=auth_headers)
    assert property_status(auth_headers, created_property) == "available"

def test_moving_a_contract_updates_both_properties(auth_headers, created_property, created_client):
    other = client.post("/property/register", json={"address": "Rua Nova, 9", "cep": "01001000", "kind": "house", "status": "available"}, headers=auth_headers).json()
    contract = register(auth_headers, created_property, created_client).json()
    client.put(f"/contract/update/put/{contract['id']}", json=contract_payload(other["id"], created_client["id"]), headers=auth_headers)
    assert property_status(auth_headers, created_property) == "available"
    assert property_status(auth_headers, other) == "rented"

def test_ending_a_contract_keeps_property_in_maintenance(auth_headers, created_property, created_client):
    contract = register(auth_headers, created_property, created_client).json()
    client.patch(f"/property/update/patch/{created_property['id']}", json={"status": "maintenance"}, headers=auth_headers)
    client.patch(f"/contract/update/patch/{contract['id']}", json={"status": "terminated"}, headers=auth_headers)
    assert property_status(auth_headers, created_property) == "maintenance"
