import random
from datetime import timedelta

from sqlalchemy import func, select

from app.core.rent import today
from app.models.client import Client
from app.models.contract import Contract
from app.models.note import Note
from app.models.payment import Payment
from app.models.property import Property
from app.models.service import Service
from tests.conftest import SessionTest, client

NOW = today()


def add_property(headers, address="Rua das Flores, 123"):
    return client.post("/property/register", json={"address": address, "cep": "01001000", "kind": "house", "status": "available"}, headers=headers).json()["id"]


def add_client(headers, cpf="12345678900"):
    return client.post("/client/register", json={"name": "Fernanda", "cpf": cpf}, headers=headers).json()["id"]


def add_contract(headers, prop, cli, start=-300, end=300, status="active"):
    response = client.post("/contract/register", json={
        "property_id": prop, "client_id": cli, "value": 1000, "status": status, "extra_data": None,
        "start_date": f"{NOW + timedelta(days=start)}T00:00:00", "end_date": f"{NOW + timedelta(days=end)}T00:00:00",
    }, headers=headers)
    assert response.status_code == 201, response.json()
    return response.json()["id"]


def add_service(headers, prop):
    return client.post("/service/register", json={"property_id": prop, "name": "Pintura", "value": 200}, headers=headers).json()["id"]


def pay(headers, contract):
    month = str(NOW.replace(day=1))
    response = client.post("/payment/register", json={"contract_id": contract, "month": month}, headers=headers)
    assert response.status_code == 201, response.json()


def items(*pairs):
    return [{"type": kind, "id": id} for kind, id in pairs]


def shelve(headers, shelf, *pairs):
    return client.post("/shelf", json={"shelf": shelf, "items": items(*pairs)}, headers=headers).status_code


def restore(headers, *pairs):
    return client.post("/shelf/restore", json={"items": items(*pairs)}, headers=headers)


def purge(headers, *pairs):
    return client.post("/shelf/purge", json={"items": items(*pairs)}, headers=headers).status_code


def ids(headers, path):
    return [i["id"] for i in client.get(f"/{path}/get/all", headers=headers).json()["items"]]


def shelf(headers, which):
    return [(i["type"], i["id"]) for i in client.get("/shelf", params={"shelf": which}, headers=headers).json()["items"]]


def rows(model):
    with SessionTest() as db:
        return db.execute(select(func.count()).select_from(model)).scalar_one()


def scenario(headers):
    prop, cli = add_property(headers), add_client(headers)
    contract, service = add_contract(headers, prop, cli), add_service(headers, prop)
    pay(headers, contract)
    client.post("/note/register", json={"entity_type": "contract", "entity_id": contract, "content": "Cópia da chave"}, headers=headers)
    return prop, cli, contract, service


def tax_payments(headers):
    return len(client.get("/tax", headers=headers).json()["payments"])


def month_rents(headers):
    return client.get("/dashboard", headers=headers).json()["rents"]


def test_property_takes_contracts_and_services_to_the_trash_and_back(auth_headers):
    prop, cli, contract, service = scenario(auth_headers)
    assert client.delete(f"/property/delete/{prop}", headers=auth_headers).status_code == 204

    assert ids(auth_headers, "property") == ids(auth_headers, "contract") == ids(auth_headers, "service") == ids(auth_headers, "note") == []
    assert ids(auth_headers, "client") == [cli]
    assert month_rents(auth_headers) == [] and tax_payments(auth_headers) == 0
    trash = client.get("/shelf?shelf=trash", headers=auth_headers).json()["items"]
    assert [(i["type"], i["contracts"], i["services"], i["payments"]) for i in trash] == [("property", 1, 1, 1)]
    assert client.get(f"/property/get/id/{prop}", headers=auth_headers).status_code == 404

    assert restore(auth_headers, ("property", prop)).json() == {"ended_contracts": 0}
    assert (ids(auth_headers, "property"), ids(auth_headers, "contract"), ids(auth_headers, "service")) == ([prop], [contract], [service])
    assert len(ids(auth_headers, "note")) == 1 and tax_payments(auth_headers) == 1
    assert client.get(f"/property/get/id/{prop}", headers=auth_headers).json()["status"] == "rented"
    assert shelf(auth_headers, "trash") == []


def test_archive_keeps_what_was_received_and_stops_new_rents(auth_headers):
    prop, _, contract, _ = scenario(auth_headers)
    assert shelve(auth_headers, "archive", ("contract", contract)) == 204
    assert client.get(f"/property/get/id/{prop}", headers=auth_headers).json()["status"] == "available"
    assert [r["status"] for r in month_rents(auth_headers)] == ["paid"] and tax_payments(auth_headers) == 1
    next_month = str((NOW.replace(day=1) + timedelta(days=32)).replace(day=1))
    assert client.get("/dashboard", params={"month": next_month}, headers=auth_headers).json()["rents"] == []
    assert client.get("/tax", headers=auth_headers).json()["consumption_tax"]["rented_properties"] == 0
    archived = client.get("/contract/get/all?include_archived=true", headers=auth_headers).json()["items"]
    assert [c["shelf"] for c in archived] == ["archive"]

    # do arquivo para a lixeira: o dinheiro sai das contas
    assert shelve(auth_headers, "trash", ("contract", contract)) == 204
    assert shelf(auth_headers, "archive") == [] and shelf(auth_headers, "trash") == [("contract", contract)]
    assert month_rents(auth_headers) == [] and tax_payments(auth_headers) == 0


def test_client_takes_its_contracts(auth_headers):
    prop, cli, contract, service = scenario(auth_headers)
    assert client.delete(f"/client/delete/{cli}", headers=auth_headers).status_code == 204
    assert ids(auth_headers, "contract") == [] and ids(auth_headers, "service") == [service]
    assert client.get(f"/property/get/id/{prop}", headers=auth_headers).json()["status"] == "available"
    assert purge(auth_headers, ("client", cli)) == 204
    assert (rows(Client), rows(Contract), rows(Payment), rows(Note), rows(Property), rows(Service)) == (0, 0, 0, 0, 1, 1)


def test_restoring_a_contract_brings_back_what_it_needs(auth_headers):
    prop, cli, contract, _ = scenario(auth_headers)
    shelve(auth_headers, "archive", ("contract", contract))
    shelve(auth_headers, "trash", ("property", prop), ("client", cli))
    assert restore(auth_headers, ("contract", contract)).status_code == 200
    assert (ids(auth_headers, "property"), ids(auth_headers, "client"), ids(auth_headers, "contract")) == ([prop], [cli], [contract])
    assert shelf(auth_headers, "trash") == []


def test_restored_contract_comes_back_ended_if_the_property_was_rented_again(auth_headers):
    prop, cli, contract, _ = scenario(auth_headers)
    shelve(auth_headers, "trash", ("contract", contract))
    other = add_contract(auth_headers, prop, cli)
    assert restore(auth_headers, ("contract", contract)).json() == {"ended_contracts": 1}
    status = {c["id"]: c["status"] for c in client.get("/contract/get/all", headers=auth_headers).json()["items"]}
    assert status == {contract: "terminated", other: "active"}


def test_only_the_trash_erases_for_good(auth_headers):
    prop, _, contract, _ = scenario(auth_headers)
    assert purge(auth_headers, ("property", prop)) == 404
    shelve(auth_headers, "archive", ("property", prop))
    assert purge(auth_headers, ("property", prop)) == 404
    # o contrato foi junto com o imóvel, então quem manda nele é o imóvel
    assert purge(auth_headers, ("contract", contract)) == 404
    assert client.delete("/shelf/trash", headers=auth_headers).status_code == 204
    assert rows(Property) == 1
    shelve(auth_headers, "trash", ("property", prop))
    assert client.delete("/shelf/trash", headers=auth_headers).status_code == 204
    assert (rows(Property), rows(Contract), rows(Payment), rows(Service), rows(Note), rows(Client)) == (0, 0, 0, 0, 0, 1)


def test_note_goes_to_the_trash_and_comes_back(auth_headers):
    scenario(auth_headers)
    note = ids(auth_headers, "note")[0]
    assert shelve(auth_headers, "archive", ("note", note)) == 400
    assert client.delete(f"/note/delete/{note}", headers=auth_headers).status_code == 204
    trash = client.get("/shelf?shelf=trash", headers=auth_headers).json()["items"]
    assert (trash[0]["name"], trash[0]["detail"]) == ("Cópia da chave", "Rua das Flores, 123")
    restore(auth_headers, ("note", note))
    assert ids(auth_headers, "note") == [note]


def test_selected_together_with_its_property(auth_headers):
    prop, cli, contract, service = scenario(auth_headers)
    assert shelve(auth_headers, "trash", ("contract", contract), ("service", service), ("property", prop)) == 204
    assert shelf(auth_headers, "trash") == [("property", prop)]


def test_other_landlord_cannot_touch_anything(auth_headers, auth_headers_other):
    prop, cli, contract, service = scenario(auth_headers)
    mine = add_property(auth_headers_other)
    everything = [("property", prop), ("client", cli), ("contract", contract), ("service", service)]
    for pair in everything:
        assert shelve(auth_headers_other, "trash", ("property", mine), pair) == 404
    assert ids(auth_headers_other, "property") == [mine]  # um id de fora recusa o pedido inteiro
    shelve(auth_headers, "trash", ("property", prop))
    assert restore(auth_headers_other, ("property", prop)).status_code == 404
    assert purge(auth_headers_other, ("property", prop)) == 404
    assert client.delete("/shelf/trash", headers=auth_headers_other).status_code == 204
    assert shelf(auth_headers_other, "trash") == [] and shelf(auth_headers, "trash") == [("property", prop)]
    assert client.patch("/board/property/cards", json={"ids": [mine, prop], "priority": 3}, headers=auth_headers_other).status_code == 404
    assert client.get(f"/dashboard/client/{cli}/rents", headers=auth_headers_other).status_code == 404


def test_shelved_records_cannot_be_used_or_changed(auth_headers):
    prop, cli, contract, service = scenario(auth_headers)
    shelve(auth_headers, "archive", ("property", prop))
    payload = {"property_id": prop, "client_id": cli, "value": 1, "status": "pending", "extra_data": None, "start_date": "2026-01-01T00:00:00", "end_date": "2027-01-01T00:00:00"}
    assert client.post("/contract/register", json=payload, headers=auth_headers).status_code == 404
    assert client.post("/service/register", json={"property_id": prop, "name": "x"}, headers=auth_headers).status_code == 404
    assert client.patch(f"/contract/update/patch/{contract}", json={"status": "active"}, headers=auth_headers).status_code == 404
    assert client.post("/payment/register", json={"contract_id": contract, "month": str(NOW)}, headers=auth_headers).status_code == 404
    assert client.patch("/board/service/cards", json={"ids": [service], "priority": 3}, headers=auth_headers).status_code == 404


def test_cpf_of_a_client_in_the_trash(auth_headers):
    cli = add_client(auth_headers)
    client.delete(f"/client/delete/{cli}", headers=auth_headers)
    response = client.post("/client/register", json={"name": "Outra", "cpf": "12345678900"}, headers=auth_headers)
    assert (response.status_code, response.json()["detail"]) == (409, "CPF belongs to a client in the trash")


def test_requires_auth():
    assert client.get("/shelf?shelf=trash").status_code == 401
    for path in ("/shelf", "/shelf/restore", "/shelf/purge"):
        assert client.post(path, json={"items": items(("property", 1)), "shelf": "trash"}).status_code == 401
    assert client.delete("/shelf/trash").status_code == 401


def check_invariants():
    """O que está em uso nunca depende de algo guardado, e todo grupo tem um dono que a pessoa consegue restaurar."""
    with SessionTest() as db:
        shelved = {m: set(db.execute(select(m.id).where(m.shelf.is_not(None))).scalars()) for m in (Property, Client)}
        for contract in db.execute(select(Contract).where(Contract.shelf.is_(None))).scalars():
            assert contract.property_id not in shelved[Property] and contract.client_id not in shelved[Client]
        for service in db.execute(select(Service).where(Service.shelf.is_(None))).scalars():
            assert service.property_id not in shelved[Property]
        groups, roots = {}, {}
        for model in (Property, Client, Contract, Service, Note):
            for row in db.execute(select(model)).scalars():
                assert (row.shelf is None) == (row.shelf_group is None) == (row.shelved_at is None)
                if row.shelf_group:
                    groups.setdefault(row.shelf_group, set()).add(row.shelf)
                    roots[row.shelf_group] = roots.get(row.shelf_group, 0) + row.shelf_root
        assert all(len(shelves) == 1 for shelves in groups.values()) and all(count == 1 for count in roots.values())
        busy = [c.property_id for c in db.execute(select(Contract).where(Contract.shelf.is_(None))).scalars() if c.status.value == "active"]
        for prop in db.execute(select(Property).where(Property.shelf.is_(None))).scalars():
            assert (prop.status.value == "rented") == (prop.id in busy)


def test_any_sequence_keeps_the_records_consistent(auth_headers):
    rng = random.Random(7)
    props = [add_property(auth_headers, f"Rua {i}, {i}") for i in range(4)]
    clients = [add_client(auth_headers, f"{10000000000 + i}") for i in range(3)]
    for i in range(4):
        for start, end in ((-600, -300), (-300, 300)):
            add_contract(auth_headers, props[i], rng.choice(clients), start, end, "expired" if end < 0 else "active")
        add_service(auth_headers, props[i])
        client.post("/note/register", json={"entity_type": "property", "entity_id": props[i], "content": "nota"}, headers=auth_headers)
    for step in range(120):
        if rng.random() < 0.5:
            kind = rng.choice(["property", "client", "contract", "service", "note"])
            found = ids(auth_headers, kind)
            if found:
                chosen = [(kind, i) for i in rng.sample(found, min(len(found), rng.randint(1, 2)))]
                assert shelve(auth_headers, "trash" if kind == "note" else rng.choice(["trash", "archive"]), *chosen) == 204
        else:
            found = shelf(auth_headers, rng.choice(["trash", "archive"]))
            if found:
                chosen = rng.sample(found, min(len(found), rng.randint(1, 2)))
                action = rng.random()
                if action < 0.9:
                    assert restore(auth_headers, *chosen).status_code == 200
                else:
                    assert purge(auth_headers, *chosen) in (204, 404)
        check_invariants()
