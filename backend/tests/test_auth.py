import pytest
from tests.conftest import client

def test_register():
    payload = {
        "name": "roberto", 
        "email": "roberto123@gmail.com", 
        "password": "12345678"
    }
    
    response = client.post("/auth/register", json=payload)
    
    assert response.status_code == 201

def test_login():
    client.post("/auth/register", json={"name": "roberto", "email": "roberto123@gmail.com", "password": "12345678"})
    response = client.post("/auth/login", data={"username": "roberto123@gmail.com", "password": "12345678"})
    assert response.status_code == 200
    assert "access_token" in response.json()

def test_me(auth_headers):
    response = client.get("/auth/me", headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["email"] == "roberto123@gmail.com"

def test_me_without_token():
    response = client.get("/auth/me")
    assert response.status_code == 401

def register(**changes):
    payload = {"name": "roberto", "email": "roberto123@gmail.com", "password": "12345678"} | changes
    return client.post("/auth/register", json=payload)

@pytest.mark.parametrize("email", ["", "roberto", "roberto@", "@gmail.com", "roberto@gmail", "rober to@gmail.com"])
def test_register_with_invalid_email_returns_422(email):
    response = register(email=email)
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "email"]

@pytest.mark.parametrize("password", ["", "1234567", "a" * 73])
def test_register_with_password_outside_limits_returns_422(password):
    response = register(password=password)
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "password"]

@pytest.mark.parametrize("password", ["12345678", "a" * 72])
def test_register_with_password_at_the_limits(password):
    assert register(password=password).status_code == 201
    response = client.post("/auth/login", data={"username": "roberto123@gmail.com", "password": password})
    assert response.status_code == 200

def test_login_accepts_email_domain_in_any_case():
    assert register(email="roberto123@Gmail.com").status_code == 201
    response = client.post("/auth/login", data={"username": "roberto123@Gmail.com", "password": "12345678"})
    assert response.status_code == 200
