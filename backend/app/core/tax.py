"""Estimativa do carnê-leão: imposto de renda mensal de quem recebe aluguel de pessoa física.

Valores da Receita Federal (gov.br/receitafederal, "Tributação de 2026") e da Lei 15.270/2025.
Confira a cada janeiro e acrescente o ano novo em TABLES se algum valor mudar.
"""
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal as D

# ano: faixas (até quanto, alíquota, parcela a deduzir)
TABLES = {
    2026: [
        (D("2428.80"), D("0"), D("0")),
        (D("2826.65"), D("0.075"), D("182.16")),
        (D("3751.05"), D("0.15"), D("394.16")),
        (D("4664.68"), D("0.225"), D("675.49")),
        (None, D("0.275"), D("908.73")),
    ],
}
SIMPLIFIED_DISCOUNT = D("607.20")
MINIMUM_PAYMENT = D("10")  # abaixo disso não se paga: o valor soma no mês seguinte

# IBS e CBS, a partir de 2027: a pessoa física só entra se passar dos dois limites (corrigidos pelo IPCA)
CONSUMPTION_TAX_PROPERTIES = 3
CONSUMPTION_TAX_YEARLY_RENT = 260_500


def cents(value: D) -> D:
    return value.quantize(D("0.01"), ROUND_HALF_UP)


def table_year(year: int) -> int | None:
    """Ano da tabela que vale: a mais nova que não seja posterior. None antes da primeira."""
    return max((y for y in TABLES if y <= year), default=None)


def monthly_tax(income: D, year: int) -> dict:
    """Conta do mês sobre o aluguel já sem os custos do dono, com o desconto simplificado."""
    discount = min(SIMPLIFIED_DISCOUNT, income)
    base = income - discount
    _, rate, deduction = next(row for row in TABLES[year] if row[0] is None or base <= row[0])
    before = max(cents(base * rate - deduction), D(0))
    if income <= 5000:
        reduction = D("312.89")
    elif income <= 7350:
        reduction = cents(D("978.62") - D("0.133145") * income)
    else:
        reduction = D(0)
    reduction = min(max(reduction, D(0)), before)
    return {"discount": discount, "base": base, "rate": rate, "tax_before_reduction": before, "reduction": reduction, "tax": before - reduction}


def _easter(year: int) -> date:
    a, b, c = year % 19, year // 100, year % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    k = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    m = (a + 11 * h + 22 * k) // 451
    month, day = divmod(h + k - 7 * m + 114, 31)
    return date(year, month, day + 1)


def payment_deadline(month: date) -> date:
    """Último dia útil do mês seguinte ao do recebimento."""
    first = (month.replace(day=28) + timedelta(days=4)).replace(day=1)
    day = (first.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)
    easter = _easter(day.year)
    # feriados que podem cair no fim do mês: carnaval, sexta-feira santa, Corpus Christi e 31/12 (bancos fechados)
    closed = {easter + timedelta(days=n) for n in (-48, -47, -2, 60)} | {date(day.year, 12, 31)}
    while day.weekday() >= 5 or day in closed:
        day -= timedelta(days=1)
    return day
