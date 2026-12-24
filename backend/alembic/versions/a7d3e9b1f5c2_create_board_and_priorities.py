"""create board columns, priorities and layout preferences

Revision ID: a7d3e9b1f5c2
Revises: f2b6d8a4c1e7
Create Date: 2026-12-23 22:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'a7d3e9b1f5c2'
down_revision: Union[str, None] = 'f2b6d8a4c1e7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

STATUS = postgresql.ENUM('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', name='servicestatus', create_type=False)


def upgrade() -> None:
    op.create_table(
        'board_columns',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('landlord_id', sa.Integer(), sa.ForeignKey('landlords.id'), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('status', STATUS, nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
    )
    op.create_index('ix_board_columns_landlord_id', 'board_columns', ['landlord_id'])
    # quem já tem conta recebe as quatro colunas que o quadro mostrava
    op.execute("""
        INSERT INTO board_columns (landlord_id, name, status, position)
        SELECT l.id, c.name, c.status::servicestatus, c.position FROM landlords l
        CROSS JOIN (VALUES ('Pendente', 'PENDING', 0), ('Em andamento', 'IN_PROGRESS', 1), ('Concluído', 'COMPLETED', 2), ('Cancelado', 'CANCELLED', 3)) AS c(name, status, position)
    """)

    op.add_column('services', sa.Column('column_id', sa.Integer(), sa.ForeignKey('board_columns.id'), nullable=True))
    op.execute("""
        UPDATE services s SET column_id = c.id FROM board_columns c
        WHERE c.landlord_id = s.landlord_id AND c.status = s.status
    """)
    op.alter_column('services', 'column_id', nullable=False)
    op.create_index('ix_services_column_id', 'services', ['column_id'])
    op.add_column('services', sa.Column('position', sa.Integer(), nullable=True))
    op.add_column('services', sa.Column('priority', sa.Integer(), server_default='1', nullable=False))
    op.add_column('services', sa.Column('due_date', sa.Date(), nullable=True))
    op.alter_column('services', 'property_id', nullable=True)
    op.add_column('properties', sa.Column('priority', sa.Integer(), server_default='1', nullable=False))
    op.add_column('landlords', sa.Column('preferences', postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column('landlords', 'preferences')
    op.drop_column('properties', 'priority')
    # cartões sem imóvel não existiam antes desta versão
    op.execute("DELETE FROM notes WHERE entity_type = 'SERVICE' AND entity_id IN (SELECT id FROM services WHERE property_id IS NULL)")
    op.execute("DELETE FROM services WHERE property_id IS NULL")
    op.alter_column('services', 'property_id', nullable=False)
    for column in ('due_date', 'priority', 'position', 'column_id'):
        op.drop_column('services', column)
    op.drop_table('board_columns')
