import ipaddress
import time
from threading import Lock

from fastapi import HTTPException, Request

from app.core.environment import CLIENT_IP_HEADER

WINDOW_SECONDS = 15 * 60
MAX_ATTEMPTS = 10  # senhas de uma conta, vindas do mesmo endereço
MAX_ATTEMPTS_PER_ACCOUNT = 100  # de qualquer lugar; alto, para um estranho não conseguir trancar o dono
MAX_ATTEMPTS_PER_ADDRESS = 60  # logins do mesmo endereço, em qualquer conta
MAX_REGISTERS_PER_ADDRESS = 10
MAX_FORGOTS_PER_ADDRESS = 10

# Fica na memória do processo: zera ao reiniciar e não é compartilhado entre várias instâncias da API.
_attempts: dict[str, list[float]] = {}
_lock = Lock()


def register_attempt(limits: dict[str, int]) -> int:
    """
    Conta uma tentativa em cada chave. Retorna 0 se ela pode seguir ou quantos segundos faltam para tentar de novo.
    Conta antes de conferir a senha, para que requisições simultâneas não passem do limite.
    """
    now = time.monotonic()
    with _lock:
        for key in [k for k, times in _attempts.items() if times[-1] <= now - WINDOW_SECONDS]:
            del _attempts[key]
        recent = {key: [t for t in _attempts.get(key, []) if t > now - WINDOW_SECONDS] for key in limits}
        blocked = [times[0] for key, times in recent.items() if len(times) >= limits[key]]
        if blocked:
            return int(max(blocked) + WINDOW_SECONDS - now) + 1
        for key, times in recent.items():
            _attempts[key] = times + [now]
        return 0


def check_limit(limits: dict[str, int], detail: str = "Too many requests") -> None:
    wait = register_attempt(limits)
    if wait:
        raise HTTPException(status_code=429, detail=detail, headers={"Retry-After": str(wait)})


def clear_attempts(*keys: str) -> None:
    """Senha certa: a contagem daquelas chaves recomeça."""
    with _lock:
        for key in keys:
            _attempts.pop(key, None)


def client_address(request: Request) -> str:
    """Endereço de quem acessa. No IPv6 cada casa recebe um bloco /64 inteiro, então o bloco conta como um só."""
    address = request.headers.get(CLIENT_IP_HEADER) if CLIENT_IP_HEADER else None
    address = address or (request.client.host if request.client else "")
    try:
        ip = ipaddress.ip_address(address.strip())
    except ValueError:
        return "unknown"
    return str(ipaddress.ip_network(f"{ip}/64", strict=False)) if ip.version == 6 else str(ip)
