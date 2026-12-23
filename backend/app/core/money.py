from decimal import Decimal
from typing import Annotated

from pydantic import Field

# Mesmo formato da coluna Numeric(12, 2). Decimal também recusa NaN e infinito.
MoneyInput = Annotated[Decimal, Field(max_digits=12, decimal_places=2)]
