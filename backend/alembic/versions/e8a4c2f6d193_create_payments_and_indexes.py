"""create payments table and tenant indexes

Revision ID: e8a4c2f6d193
Revises: d5f1b7c3e8a2
Create Date: 2026-12-23 19:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'e8a4c2f6d193'
down_revision: Union[str, None] = 'd5f1b7c3e8a2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

INDEXES = [
    ('properties', 'landlord_id'),
    ('contracts', 'landlord_id'),
    ('contracts', 'property_id'),
    ('services', 'landlord_id'),
    ('services', 'property_id'),
    ('notes', 'landlord_id'),
]


def upgrade() -> None:
    op.create_table(
        'payments',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('landlord_id', sa.Integer(), sa.ForeignKey('landlords.id'), nullable=False),
        sa.Column('contract_id', sa.Integer(), sa.ForeignKey('contracts.id'), nullable=False),
        sa.Column('month', sa.Date(), nullable=False),
        sa.Column('amount', sa.Numeric(12, 2), nullable=False),
        sa.Column('paid_at', sa.Date(), nullable=False),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.UniqueConstraint('contract_id', 'month', name='uq_payment_contract_month'),
        sa.CheckConstraint('amount > 0', name='ck_payment_amount'),
    )
    op.create_index('ix_payments_landlord_id', 'payments', ['landlord_id'])
    for table, column in INDEXES:
        op.create_index(f'ix_{table}_{column}', table, [column])

    # O status do imóvel passa a acompanhar os contratos; acerta os que já existem
    op.execute("""
        UPDATE properties SET status = 'RENTED'
        WHERE status = 'AVAILABLE' AND EXISTS (SELECT 1 FROM contracts c WHERE c.property_id = properties.id AND c.status = 'ACTIVE')
    """)


def downgrade() -> None:
    for table, column in reversed(INDEXES):
        op.drop_index(f'ix_{table}_{column}', table_name=table)
    op.drop_table('payments')
