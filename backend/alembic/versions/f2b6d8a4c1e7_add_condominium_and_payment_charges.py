"""add condominium to properties and charges to payments

Revision ID: f2b6d8a4c1e7
Revises: e8a4c2f6d193
Create Date: 2026-12-23 21:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'f2b6d8a4c1e7'
down_revision: Union[str, None] = 'e8a4c2f6d193'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('properties', sa.Column('condominium', sa.String(), nullable=True))
    op.add_column('payments', sa.Column('charges', sa.Numeric(12, 2), server_default='0', nullable=False))


def downgrade() -> None:
    op.drop_column('payments', 'charges')
    op.drop_column('properties', 'condominium')
