"""Tipos dos textos que a API recebe: com tamanho máximo e sem caracteres que o banco ou o Excel recusam."""
import math
import re
from datetime import date
from typing import Annotated, Optional

from pydantic import AfterValidator, Field

# Os controles que não existem em XML (openpyxl recusa) e o nulo, que o PostgreSQL recusa. Tab e quebra de linha podem.
CONTROL_CHARACTERS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]")

MAX_EXTRA_KEYS = 40
MAX_EXTRA_TEXT = 500


def without_control(value: str) -> str:
    if CONTROL_CHARACTERS.search(value):
        raise ValueError("text has invalid characters")
    return value


def text(max_length: int, min_length: int = 0):
    return Annotated[str, Field(min_length=min_length, max_length=max_length), AfterValidator(without_control)]


def _flat(extra: Optional[dict]) -> Optional[dict]:
    """extra_data é livre nas chaves, mas só guarda valores simples: nada de listas ou objetos dentro dele."""
    if extra is None:
        return None
    if len(extra) > MAX_EXTRA_KEYS:
        raise ValueError("too many fields")
    for key, value in extra.items():
        without_control(key)
        if isinstance(value, str):
            without_control(value)
        elif isinstance(value, (int, float)):
            if not math.isfinite(value) or abs(value) > 1e15:
                raise ValueError(f"{key[:60]}: invalid number")
        elif value is not None:
            raise ValueError(f"{key[:60]}: must be a text or a number")
        if len(key) > 60 or isinstance(value, str) and len(value) > MAX_EXTRA_TEXT:
            raise ValueError("field is too long")
    return extra


ExtraData = Annotated[Optional[dict], AfterValidator(_flat)]


def _sensible_year(value: date) -> date:
    if not 1900 <= value.year <= 2200:
        raise ValueError("year must be between 1900 and 2200")
    return value


SensibleYear = AfterValidator(_sensible_year)  # as contas de mês passam do fim do calendário perto do ano 9999
SensibleDate = Annotated[date, SensibleYear]
