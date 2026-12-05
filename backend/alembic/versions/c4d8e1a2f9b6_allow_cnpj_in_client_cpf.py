"""allow CNPJ (14 digits) in client cpf column

Revision ID: c4d8e1a2f9b6
Revises: b7e2d4f81c35
Create Date: 2026-12-05 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'c4d8e1a2f9b6'
down_revision: Union[str, None] = 'b7e2d4f81c35'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column('clients', 'cpf', type_=sa.String(14), existing_type=sa.String(11), existing_nullable=False)


def downgrade() -> None:
    op.alter_column('clients', 'cpf', type_=sa.String(11), existing_type=sa.String(14), existing_nullable=False)
