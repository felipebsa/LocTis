import logging
import os

import httpx

logger = logging.getLogger(__name__)


def mail_enabled() -> bool:
    return bool(os.getenv("RESEND_API_KEY") and os.getenv("MAIL_FROM") and os.getenv("APP_URL"))


def send_reset_link(email: str, token: str) -> None:
    link = f"{os.environ['APP_URL'].rstrip('/')}/#senha={token}"
    try:
        httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {os.environ['RESEND_API_KEY']}"},
            json={
                "from": os.environ["MAIL_FROM"],
                "to": [email],
                "subject": "Crie uma nova senha no Nidaris",
                "text": f"Para criar uma nova senha, abra este link em até 30 minutos:\n\n{link}\n\nSe não foi você que pediu, ignore este e-mail.",
            },
            timeout=10,
        ).raise_for_status()
    except httpx.HTTPError as error:
        logger.error("Falha ao enviar o e-mail de recuperação: %s", type(error).__name__)
