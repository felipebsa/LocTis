import os
import subprocess
import sys

import pytest
from app.core import login_limit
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

def test_email_is_case_insensitive():
    response = register(email="Roberto123@Gmail.com")
    assert response.json()["email"] == "roberto123@gmail.com"
    assert register(email="roberto123@gmail.com").status_code == 409
    response = client.post("/auth/login", data={"username": "ROBERTO123@gmail.com", "password": "12345678"})
    assert response.status_code == 200

def test_password_limit_counts_bytes():
    assert register(password="é" * 37).status_code == 422
    assert register(password="é" * 36).status_code == 201

def test_register_race_returns_409(monkeypatch):
    """Simula outro cadastro com o mesmo e-mail entrando durante o cálculo da senha."""
    from app.routes import landlord as routes
    real_hash = routes.hash_password

    def hash_and_register_first(password):
        monkeypatch.setattr(routes, "hash_password", real_hash)
        assert register().status_code == 201
        return real_hash(password)

    monkeypatch.setattr(routes, "hash_password", hash_and_register_first)
    assert register().status_code == 409

def login(password, email="roberto123@gmail.com"):
    return client.post("/auth/login", data={"username": email, "password": password})

def test_login_is_blocked_after_too_many_attempts(monkeypatch):
    monkeypatch.setattr(login_limit, "MAX_ATTEMPTS", 3)
    register()
    assert [login("errada").status_code for _ in range(3)] == [401, 401, 401]
    response = login("12345678")
    assert response.status_code == 429
    assert int(response.headers["Retry-After"]) > 0
    assert login("errada", "outra@gmail.com").status_code == 401  # só aquele e-mail fica bloqueado

    monkeypatch.setattr(login_limit, "WINDOW_SECONDS", 0)  # o prazo passou
    assert login("12345678").status_code == 200

def test_successful_login_resets_the_attempts(monkeypatch):
    monkeypatch.setattr(login_limit, "MAX_ATTEMPTS", 3)
    register()
    results = [login(p).status_code for p in ["errada", "errada", "12345678", "errada", "errada", "12345678"]]
    assert results == [401, 401, 200, 401, 401, 200]

@pytest.mark.parametrize("key", ["", "curta"])
def test_api_does_not_start_with_weak_secret_key(key):
    result = subprocess.run([sys.executable, "-c", "import app.core.security"], env=os.environ | {"SECRET_KEY": key}, capture_output=True, text=True)
    assert result.returncode != 0
    assert "SECRET_KEY" in result.stderr
