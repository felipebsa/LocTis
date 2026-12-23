import time
from threading import Lock

MAX_ATTEMPTS = 10
WINDOW_SECONDS = 15 * 60

# Fica na memória do processo: zera ao reiniciar e não é compartilhado entre várias instâncias da API.
_attempts: dict[str, list[float]] = {}
_lock = Lock()


def register_attempt(email: str) -> int:
    """
    Conta uma tentativa de login. Retorna 0 se ela pode seguir ou quantos segundos faltam para tentar de novo.
    Conta antes de conferir a senha, para que requisições simultâneas não passem do limite.
    """
    now = time.monotonic()
    with _lock:
        for key in [k for k, times in _attempts.items() if times[-1] <= now - WINDOW_SECONDS]:
            del _attempts[key]
        recent = [t for t in _attempts.get(email, []) if t > now - WINDOW_SECONDS]
        if len(recent) >= MAX_ATTEMPTS:
            return int(recent[0] + WINDOW_SECONDS - now) + 1
        _attempts[email] = recent + [now]
        return 0


def clear_attempts(email: str) -> None:
    """Login certo: a contagem daquele e-mail recomeça."""
    with _lock:
        _attempts.pop(email, None)
