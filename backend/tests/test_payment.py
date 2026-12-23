from datetime import date, datetime

import pytest
from app.core import rent
from app.models.contract import Contract
from app.routes import dashboard as dashboard_routes, payment as payment_routes
from tests.conftest import SessionTest, client


@pytest.fixture
def contract(auth_headers, created_property, created_client, monkeypatch):
    """Contrato de um ano, com vencimento no dia 10, cadastrado em 03/02/2026 e visto em 20/04/2026."""
    for module in (dashboard_routes, payment_routes):
        monkeypatch.setattr(module, "today", lambda: date(2026, 4, 20))
    with SessionTest() as db:
        row = Contract(
            landlord_id=created_property["landlord_id"], property_id=created_property["id"], client_id=created_client["id"],
            value=1500, start_date=datetime(2026, 1, 1), end_date=datetime(2026, 12, 31), status="ACTIVE",
            extra_data={"dia_vencimento": 10}, created_at=datetime(2026, 2, 3, 12),
        )
        db.add(row)
        db.commit()
        return row.id


def pay(headers, contract_id, month="2026-04-01", **extra):
    return client.post("/payment/register", json={"contract_id": contract_id, "month": month, **extra}, headers=headers)


def dashboard(headers, month=None):
    response = client.get("/dashboard", params={"month": month} if month else None, headers=headers)
    assert response.status_code == 200
    return response.json()


def test_dashboard_shows_late_rents_of_this_and_previous_months(auth_headers, contract):
    data = dashboard(auth_headers)
    assert data["month"] == "2026-04-01"
    [item] = data["rents"]
    assert (item["status"], item["due_date"], item["value"], item["client_name"]) == ("late", "2026-04-10", 1500, "Fernanda Souza")
    # janeiro é anterior ao cadastro do contrato, então não vira atraso
    assert [r["month"] for r in data["previous_late"]] == ["2026-02-01", "2026-03-01"]


def test_future_rent_is_open_and_month_without_rent_is_empty(auth_headers, contract):
    assert [r["status"] for r in dashboard(auth_headers, "2026-05-15")["rents"]] == ["open"]
    assert dashboard(auth_headers, "2027-01-01")["rents"] == []


def test_receive_and_undo(auth_headers, contract):
    payment = pay(auth_headers, contract)
    assert payment.status_code == 201
    assert (payment.json()["amount"], payment.json()["paid_at"]) == (1500, "2026-04-20")
    [item] = dashboard(auth_headers)["rents"]
    assert (item["status"], item["payment_id"]) == ("paid", payment.json()["id"])

    assert pay(auth_headers, contract, "2026-04-25").status_code == 409  # qualquer dia conta como o mesmo mês

    assert client.delete(f"/payment/delete/{payment.json()['id']}", headers=auth_headers).status_code == 204
    assert dashboard(auth_headers)["rents"][0]["status"] == "late"


def test_receive_a_different_amount_and_date(auth_headers, contract):
    assert pay(auth_headers, contract, amount=1575.5, paid_at="2026-04-12").json()["amount"] == 1575.5
    assert dashboard(auth_headers)["rents"][0]["value"] == 1575.5


@pytest.mark.parametrize("extra", [{"month": "2027-01-01"}, {"month": "2025-12-01"}, {"paid_at": "2026-04-21"}])
def test_invalid_payment_returns_400(auth_headers, contract, extra):
    assert pay(auth_headers, contract, **extra).status_code == 400


@pytest.mark.parametrize("amount", [0, -1])
def test_payment_amount_must_be_positive(auth_headers, contract, amount):
    assert pay(auth_headers, contract, amount=amount).status_code == 422


def test_payments_are_isolated_between_landlords(auth_headers, auth_headers_other, contract):
    payment_id = pay(auth_headers, contract).json()["id"]
    assert pay(auth_headers_other, contract, "2026-05-01").status_code == 404
    assert client.delete(f"/payment/delete/{payment_id}", headers=auth_headers_other).status_code == 404
    assert client.get("/payment/get/all", headers=auth_headers_other).json()["total"] == 0
    other = dashboard(auth_headers_other)
    assert other["rents"] == other["previous_late"] == other["vacant_properties"] == []
    assert set(other["counts"].values()) == {0}


def test_terminated_contract_keeps_paid_rents_but_charges_nothing_new(auth_headers, contract):
    pay(auth_headers, contract, "2026-03-01")
    client.patch(f"/contract/update/patch/{contract}", json={"status": "terminated"}, headers=auth_headers)
    data = dashboard(auth_headers)
    assert data["rents"] == data["previous_late"] == []
    assert [r["status"] for r in dashboard(auth_headers, "2026-03-01")["rents"]] == ["paid"]


def test_deleting_the_contract_deletes_its_payments(auth_headers, contract):
    pay(auth_headers, contract)
    assert client.delete(f"/contract/delete/{contract}", headers=auth_headers).status_code == 204
    assert client.get("/payment/get/all", headers=auth_headers).json()["total"] == 0


@pytest.mark.parametrize("start, end, day, expected", [
    ((2026, 1, 1), (2026, 12, 31), 10, 12),
    ((2026, 1, 10), (2027, 1, 9), 5, 12),
    ((2025, 12, 23), (2026, 12, 23), None, 12),  # sem dia preenchido, vale o dia do início
    ((2025, 12, 23), (2026, 12, 22), None, 12),
    ((2026, 1, 31), (2027, 1, 30), 31, 12),  # em meses curtos, vence no último dia
])
def test_twelve_months_have_twelve_rents(start, end, day, expected):
    contract = Contract(start_date=datetime(*start), end_date=datetime(*end), extra_data={"dia_vencimento": day} if day else None)
    month, total = date(2025, 11, 1), 0
    while month < date(2027, 6, 1):
        total += rent.due_date(contract, month) is not None
        month = rent.next_month(month)
    assert total == expected


def test_dashboard_attention_lists(auth_headers, contract, created_property):
    body = {"property_id": created_property["id"], "name": "Vazamento", "description": "Cozinha", "value": 100}
    client.post("/service/register", json={**body, "status": "pending"}, headers=auth_headers)
    client.post("/service/register", json={**body, "status": "completed"}, headers=auth_headers)
    data = dashboard(auth_headers)
    assert [s["name"] for s in data["pending_services"]] == ["Vazamento"]
    assert data["ending_contracts"] == []
    assert data["counts"] == {"properties": 1, "clients": 1, "contracts": 1, "services": 1}


def test_property_rents(auth_headers, auth_headers_other, contract, created_property):
    pay(auth_headers, contract, "2026-03-01")
    path = f"/dashboard/property/{created_property['id']}/rents"
    rents = client.get(path, headers=auth_headers).json()
    assert [(r["month"], r["status"]) for r in rents] == [("2026-04-01", "late"), ("2026-03-01", "paid"), ("2026-02-01", "late")]
    assert client.get(path, headers=auth_headers_other).status_code == 404


def test_paid_rent_survives_a_change_of_dates(auth_headers, contract, created_property, created_client):
    pay(auth_headers, contract)
    body = {"property_id": created_property["id"], "client_id": created_client["id"], "value": 1500, "status": "expired",
            "start_date": "2026-05-01T00:00:00", "end_date": "2027-04-30T00:00:00", "extra_data": None}
    assert client.put(f"/contract/update/put/{contract}", json=body, headers=auth_headers).status_code == 200
    assert [r["status"] for r in dashboard(auth_headers)["rents"]] == ["paid"]
