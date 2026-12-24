"""create archive, trash and boards for every area

Revision ID: c4b8e2f6a1d9
Revises: a7d3e9b1f5c2
Create Date: 2026-12-24 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'c4b8e2f6a1d9'
down_revision: Union[str, None] = 'a7d3e9b1f5c2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SHELF = postgresql.ENUM('ARCHIVE', 'TRASH', name='shelf', create_type=False)
ENTITY = postgresql.ENUM('PROPERTY', 'CLIENT', 'CONTRACT', 'SERVICE', name='noteentitytype', create_type=False)
SHELVABLE = ('properties', 'clients', 'contracts', 'services', 'notes')
FREE_BOARDS = ('properties', 'clients', 'contracts')


def upgrade() -> None:
    op.execute("CREATE TYPE shelf AS ENUM ('ARCHIVE', 'TRASH')")
    for table in SHELVABLE:
        op.add_column(table, sa.Column('shelf', SHELF, nullable=True))
        op.add_column(table, sa.Column('shelved_at', sa.DateTime(), nullable=True))
        op.add_column(table, sa.Column('shelf_group', sa.String(length=32), nullable=True))
        op.add_column(table, sa.Column('shelf_root', sa.Boolean(), server_default='false', nullable=False))
        op.create_index(f'ix_{table}_shelf_group', table, ['shelf_group'])

    op.add_column('board_columns', sa.Column('board', ENTITY, server_default='SERVICE', nullable=False))
    op.alter_column('board_columns', 'status', nullable=True)
    for table in FREE_BOARDS:
        op.add_column(table, sa.Column('column_id', sa.Integer(), sa.ForeignKey('board_columns.id', ondelete='SET NULL'), nullable=True))
        op.create_index(f'ix_{table}_column_id', table, ['column_id'])
        op.add_column(table, sa.Column('position', sa.Integer(), nullable=True))
    for table in ('clients', 'contracts'):
        op.add_column(table, sa.Column('priority', sa.Integer(), server_default='1', nullable=False))
    op.create_index('ix_contracts_client_id', 'contracts', ['client_id'])

    # quem já tem conta recebe as colunas iniciais dos quadros novos (app/core/board.py)
    op.execute("""
        INSERT INTO board_columns (landlord_id, board, name, position)
        SELECT l.id, c.board::noteentitytype, c.name, c.position FROM landlords l
        CROSS JOIN (VALUES
            ('PROPERTY', 'Tudo certo', 0), ('PROPERTY', 'Precisa de atenção', 1), ('PROPERTY', 'Em obra', 2),
            ('CLIENT', 'Em dia', 0), ('CLIENT', 'Acompanhar', 1), ('CLIENT', 'Interessados', 2),
            ('CONTRACT', 'Em dia', 0), ('CONTRACT', 'A renovar', 1), ('CONTRACT', 'Em negociação', 2)
        ) AS c(board, name, position)
    """)


def downgrade() -> None:
    op.drop_index('ix_contracts_client_id', table_name='contracts')
    for table in ('clients', 'contracts'):
        op.drop_column(table, 'priority')
    for table in FREE_BOARDS:
        op.drop_column(table, 'position')
        op.drop_column(table, 'column_id')
    op.execute("DELETE FROM board_columns WHERE board <> 'SERVICE'")
    op.alter_column('board_columns', 'status', nullable=False)
    op.drop_column('board_columns', 'board')
    # sem lixeira e arquivo, o que estava neles volta a aparecer nas listas
    for table in SHELVABLE:
        for column in ('shelf_root', 'shelf_group', 'shelved_at', 'shelf'):
            op.drop_column(table, column)
    op.execute('DROP TYPE shelf')
