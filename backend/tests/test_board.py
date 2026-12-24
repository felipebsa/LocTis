from datetime import date, datetime

from app.core.rent import next_anniversary
from app.models.contract import Contract
from tests.conftest import client


def columns(headers):
    return client.get("/board/columns", headers=headers).json()


def add_column(headers, name="Orçamento", status="pending"):
    response = client.post("/board/columns", json={"name": name, "status": status}, headers=headers)
    assert response.status_code == 201
    return response.json()


def card(headers, name="Cartão", **extra):
    response = client.post("/service/register", json={"name": name, **extra}, headers=headers)
    assert response.status_code == 201, response.json()
    return response.json()


def test_new_account_has_the_default_columns(auth_headers):
    assert [(c["name"], c["status"]) for c in columns(auth_headers)] == [
        ("Pendente", "pending"), ("Em andamento", "in_progress"), ("Concluído", "completed"), ("Cancelado", "cancelled")]


def test_create_rename_order_and_delete_column(auth_headers):
    created = add_column(auth_headers, " Orçamento ")
    names = [c["name"] for c in columns(auth_headers)]
    assert names == ["Pendente", "Em andamento", "Orçamento", "Concluído", "Cancelado"]

    ids = [c["id"] for c in columns(auth_headers)][::-1]
    assert [c["id"] for c in client.put("/board/columns/order", json={"ids": ids}, headers=auth_headers).json()] == ids
    assert client.put("/board/columns/order", json={"ids": ids[1:]}, headers=auth_headers).status_code == 400

    renamed = client.put(f"/board/columns/{created['id']}", json={"name": "Visita", "status": "pending"}, headers=auth_headers).json()
    assert renamed["name"] == "Visita"
    assert client.post("/board/columns", json={"name": "  "}, headers=auth_headers).status_code == 422


def test_deleted_column_keeps_its_cards(auth_headers):
    created = add_column(auth_headers)
    moved = card(auth_headers, column_id=created["id"])
    assert client.delete(f"/board/columns/{created['id']}", headers=auth_headers).status_code == 204
    after = client.get(f"/service/get/id/{moved['id']}", headers=auth_headers).json()
    assert (after["column_id"], after["status"]) == (columns(auth_headers)[0]["id"], "pending")


def test_last_column_of_a_status_stays(auth_headers):
    pending = columns(auth_headers)[0]
    assert client.delete(f"/board/columns/{pending['id']}", headers=auth_headers).status_code == 409
    assert client.put(f"/board/columns/{pending['id']}", json={"name": "Pendente", "status": "completed"}, headers=auth_headers).status_code == 409


def test_changing_column_status_changes_its_cards(auth_headers):
    created = add_column(auth_headers)
    moved = card(auth_headers, column_id=created["id"])
    client.put(f"/board/columns/{created['id']}", json={"name": "Feito", "status": "completed"}, headers=auth_headers)
    assert client.get(f"/service/get/id/{moved['id']}", headers=auth_headers).json()["status"] == "completed"


def test_free_card_priority_and_order(auth_headers):
    first, second = card(auth_headers, "A", priority=3, due_date="2026-12-30"), card(auth_headers, "B")
    assert (first["property_id"], first["value"], first["priority"], first["due_date"], first["position"]) == (None, 0, 3, "2026-12-30", None)
    assert client.post("/service/register", json={"name": "C", "priority": 9}, headers=auth_headers).status_code == 422

    done = columns(auth_headers)[2]["id"]
    client.patch(f"/board/service/cards/{first['id']}", json={"column_id": done}, headers=auth_headers)
    response = client.patch(f"/board/service/cards/{second['id']}", json={"column_id": done, "order": [second["id"], first["id"]]}, headers=auth_headers)
    assert response.json()["position"] == 0
    assert client.get(f"/service/get/id/{second['id']}", headers=auth_headers).json()["status"] == "completed"
    assert client.get(f"/service/get/id/{first['id']}", headers=auth_headers).json()["position"] == 1

    assert client.post(f"/board/columns/{done}/sort", headers=auth_headers).status_code == 204
    assert client.get(f"/service/get/id/{first['id']}", headers=auth_headers).json()["position"] is None


def test_status_change_moves_the_card_to_a_matching_column(auth_headers):
    moved = card(auth_headers)
    client.patch(f"/service/update/patch/{moved['id']}", json={"status": "completed"}, headers=auth_headers)
    assert client.get(f"/service/get/id/{moved['id']}", headers=auth_headers).json()["column_id"] == columns(auth_headers)[2]["id"]


def test_board_is_private(auth_headers, auth_headers_other):
    mine, other_card = columns(auth_headers)[0]["id"], card(auth_headers_other)
    assert client.put(f"/board/columns/{mine}", json={"name": "X", "status": "pending"}, headers=auth_headers_other).status_code == 404
    assert client.delete(f"/board/columns/{mine}", headers=auth_headers_other).status_code == 404
    assert client.post(f"/board/columns/{mine}/sort", headers=auth_headers_other).status_code == 404
    assert client.patch(f"/board/service/cards/{other_card['id']}", json={"column_id": mine}, headers=auth_headers_other).status_code == 404
    assert client.patch(f"/board/service/cards/{other_card['id']}", json={"column_id": mine}, headers=auth_headers).status_code == 404
    assert client.post("/service/register", json={"name": "X", "column_id": mine}, headers=auth_headers_other).status_code == 404
    # ids de outra conta na ordem são ignorados
    own = card(auth_headers)
    client.patch(f"/board/service/cards/{own['id']}", json={"column_id": mine, "order": [other_card["id"], own["id"]]}, headers=auth_headers)
    assert client.get(f"/service/get/id/{other_card['id']}", headers=auth_headers_other).json()["position"] is None


def test_dashboard_puts_priority_first(auth_headers):
    card(auth_headers, "Comum")
    card(auth_headers, "Urgente", priority=3)
    assert [s["name"] for s in client.get("/dashboard", headers=auth_headers).json()["pending_services"]] == ["Urgente", "Comum"]


def test_preferences_are_saved_per_page(auth_headers):
    blocks = [{"id": "resolver", "visible": True, "size": 2}]
    assert client.put("/auth/preferences", json={"page": "inicio", "blocks": blocks}, headers=auth_headers).status_code == 200
    client.put("/auth/preferences", json={"page": "clientes", "blocks": []}, headers=auth_headers)
    assert client.get("/auth/me", headers=auth_headers).json()["preferences"] == {"inicio": blocks, "clientes": []}
    assert client.put("/auth/preferences", json={"page": "outra", "blocks": []}, headers=auth_headers).status_code == 422


def test_rents_between_months(auth_headers, created_property, created_client):
    payload = {"property_id": created_property["id"], "client_id": created_client["id"], "value": 1000, "status": "active",
               "start_date": "2020-01-10T00:00:00", "end_date": "2099-01-10T00:00:00", "extra_data": None}
    assert client.post("/contract/register", json=payload, headers=auth_headers).status_code == 201
    now = date.today().replace(day=1)
    get = lambda start, end: client.get("/dashboard/rents", params={"start": start, "end": end}, headers=auth_headers)
    assert len(get(now, now).json()) == 1
    assert get(now, now.replace(year=now.year + 4)).status_code == 400
    assert get(now, now.replace(year=now.year - 1)).status_code == 400


def test_next_anniversary():
    contract = Contract(start_date=datetime(2024, 2, 29), end_date=datetime(2027, 2, 28))
    assert next_anniversary(contract, date(2024, 3, 1)) == date(2025, 2, 28)
    assert next_anniversary(contract, date(2025, 3, 1)) == date(2026, 2, 28)
    assert next_anniversary(contract, date(2026, 3, 1)) is None  # o contrato acaba nesse dia


def test_cards_and_deleted_column_at_the_same_time(auth_headers):
    from concurrent.futures import ThreadPoolExecutor
    codes = set()
    with ThreadPoolExecutor(3) as pool:
        for i in range(15):
            column = client.post("/board/columns", json={"name": f"Coluna {i}", "status": "pending"}, headers=auth_headers).json()["id"]
            card = client.post("/service/register", json={"name": "Pintura"}, headers=auth_headers).json()["id"]
            calls = [
                pool.submit(client.patch, f"/board/service/cards/{card}", json={"column_id": column}, headers=auth_headers),
                pool.submit(client.post, "/service/register", json={"name": "Reboco", "column_id": column}, headers=auth_headers),
                pool.submit(client.delete, f"/board/columns/{column}", headers=auth_headers),
            ]
            codes |= {c.result().status_code for c in calls}
    assert codes <= {200, 201, 204, 404}  # quem chega depois da exclusão não acha a coluna
