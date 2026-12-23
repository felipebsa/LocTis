"""store landlord emails in lowercase and money as numeric

Revision ID: d5f1b7c3e8a2
Revises: c4d8e1a2f9b6
Create Date: 2026-12-22 23:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'd5f1b7c3e8a2'
down_revision: Union[str, None] = 'c4d8e1a2f9b6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Duas contas que só diferem em maiúsculas precisam ser resolvidas por uma pessoa, não pela migração
    repeated = op.get_bind().execute(sa.text(
        "SELECT string_agg(id::text, ', ' ORDER BY id) FROM landlords GROUP BY lower(email) HAVING count(*) > 1"
    )).scalars().all()
    if repeated:
        raise RuntimeError(f"Contas com o mesmo e-mail (ids: {'; '.join(repeated)}). Troque ou apague uma de cada grupo e rode de novo.")
    op.execute("UPDATE landlords SET email = lower(email) WHERE email <> lower(email)")

    for table in ('contracts', 'services'):
        op.alter_column(table, 'value', type_=sa.Numeric(12, 2), existing_type=sa.Float(),
                        existing_nullable=False, postgresql_using='round(value::numeric, 2)')


def downgrade() -> None:
    for table in ('services', 'contracts'):
        op.alter_column(table, 'value', type_=sa.Float(), existing_type=sa.Numeric(12, 2), existing_nullable=False)
