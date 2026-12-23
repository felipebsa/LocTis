from datetime import date, datetime
from decimal import Decimal as D

import pytest
from app.core.tax import monthly_tax, payment_deadline
from app.models.client import Client
from app.models.contract import Contract
from app.routes import payment as payment_routes, tax as tax_routes
from tests.conftest import SessionTest, client


@pytest.mark.parametrize("income, tax", [
    # exemplos publicados pela Receita para a Lei 15.270/2025 (sem outras deduções)
    ("0", "0"), ("3036", "0"), ("5000", "0"), ("7607.20", "1016.27"),
    # 6.000: base 5.392,80 a 27,5% menos 908,73 = 574,29; redução de 179,75
    ("6000", "394.54"),
    ("7350", "945.54"),
])
def test_monthly_tax_2026(income, tax):
    assert monthly_tax(D(income), 2026)["tax"] == D(tax)


def test_income_below_discount_has_no_negative_base():
    assert monthly_tax(D("300"), 2026)["base"] == 0


@pytest.mark.parametrize("month, deadline", [
    (date(2026, 12, 1), date(2027, 1, 29)),  # 30 e 31 caem no fim de semana
    (date(2026, 11, 1), date(2026, 12, 30)),  # bancos fecham em 31/12
    (date(2024, 2, 1), date(2024, 3, 28)),  # 29/03/2024 foi sexta-feira santa
])
def test_deadline_is_last_business_day_of_next_month(month, deadline):
    assert payment_deadline(month) == deadline


@pytest.fixture
def add_contract(created_property, monkeypatch):
    monkeypatch.setattr(payment_routes, "today", lambda: date(2026, 4, 20))
    monkeypatch.setattr(tax_routes, "today", lambda: date(2026, 4, 20))

    def add(value, document="12345678900", **extra):
        with SessionTest() as db:
            tenant = Client(landlord_id=created_property["landlord_id"], name="Inquilino", cpf=document)
            db.add(tenant)
            db.flush()
            row = Contract(
                landlord_id=created_property["landlord_id"], property_id=created_property["id"], client_id=tenant.id, value=value,
                start_date=datetime(2026, 1, 1), end_date=datetime(2026, 12, 31), status="ACTIVE",
                extra_data={"dia_vencimento": 10, **extra}, created_at=datetime(2026, 2, 3, 12),
            )
            db.add(row)
            db.commit()
            return row.id
    return add


def pay(headers, contract_id, month="2026-04-01", **extra):
    response = client.post("/payment/register", json={"contract_id": contract_id, "month": month, **extra}, headers=headers)
    assert response.status_code == 201
    return response.json()


def get_tax(headers, month=None):
    response = client.get("/tax", params={"month": month} if month else None, headers=headers)
    assert response.status_code == 200
    return response.json()


def test_charges_paid_with_rent_are_collected_but_not_taxed(auth_headers, add_contract):
    contract = add_contract(6000, iptu=180, iptu_quem="junto", condominio=450.5, condominio_quem="junto")
    [item] = client.get("/dashboard", params={"month": "2026-05-01"}, headers=auth_headers).json()["rents"]
    assert (item["value"], item["charges"], item["charges_label"]) == (6630.5, 630.5, "IPTU e condomínio")

    payment = pay(auth_headers, contract)
    assert (payment["amount"], payment["charges"]) == (6630.5, 630.5)
    estimate = get_tax(auth_headers)["monthly_tax"]
    assert (estimate["rent"], estimate["owner_costs"], estimate["tax"]) == (6000, 0, 394.54)
    assert estimate["deadline"] == "2026-05-29"


def test_owner_costs_are_deducted(auth_headers, add_contract):
    pay(auth_headers, add_contract(6000, iptu=200, iptu_quem="dono", condominio=300, condominio_quem="inquilino", taxa_administracao=10))
    data = get_tax(auth_headers)
    assert data["payments"][0]["owner_costs"] == 800  # IPTU de 200 e administração de 10%
    assert data["monthly_tax"]["income"] == 5200


def test_undefined_payer_and_bad_values_change_nothing(auth_headers, add_contract):
    contract = add_contract(1000, iptu=200, condominio="abc", condominio_quem="junto", taxa_administracao=-5)
    assert pay(auth_headers, contract)["amount"] == 1000
    assert get_tax(auth_headers)["monthly_tax"]["income"] == 1000


def test_partial_payment_never_has_negative_rent(auth_headers, add_contract):
    payment = pay(auth_headers, add_contract(1000, iptu=200, iptu_quem="junto"), amount=150)
    assert payment["charges"] == 150
    assert get_tax(auth_headers)["monthly_tax"]["rent"] == 0


def test_company_rent_stays_out_of_monthly_tax(auth_headers, add_contract):
    pay(auth_headers, add_contract(9000, document="12345678000199"))
    data = get_tax(auth_headers)
    assert (data["company_rent"], data["monthly_tax"]["rent"], data["payments"][0]["payer"]) == (9000, 0, "company")


def test_month_is_when_the_money_arrived(auth_headers, add_contract):
    pay(auth_headers, add_contract(1000), "2026-03-01", paid_at="2026-04-02")
    assert get_tax(auth_headers, "2026-03-15")["payments"] == []
    assert len(get_tax(auth_headers, "2026-04-15")["payments"]) == 1


def test_month_before_the_first_table_has_no_estimate(auth_headers):
    assert get_tax(auth_headers, "2025-12-01")["monthly_tax"] is None


def test_consumption_tax_needs_both_limits(auth_headers, add_contract):
    add_contract(50000)
    data = get_tax(auth_headers)["consumption_tax"]
    assert (data["rented_properties"], data["yearly_rent"], data["applies"]) == (1, 600000, False)


def test_tax_is_private(auth_headers, auth_headers_other, add_contract):
    pay(auth_headers, add_contract(1000))
    data = get_tax(auth_headers_other)
    assert (data["payments"], data["consumption_tax"]["yearly_rent"]) == ([], 0)
    assert client.get("/tax").status_code == 401
