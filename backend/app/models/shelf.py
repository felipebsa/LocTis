from datetime import datetime
from typing import Optional

from sqlalchemy import Enum as SQLEnum, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import Shelf


class Shelvable:
    """O que pode ser arquivado ou ir para a lixeira. Nada é apagado do banco antes de sair da lixeira."""
    shelf: Mapped[Optional[Shelf]] = mapped_column(SQLEnum(Shelf))  # vazio: em uso
    shelved_at: Mapped[Optional[datetime]] = mapped_column()
    shelf_group: Mapped[Optional[str]] = mapped_column(String(32), index=True)  # o que saiu junto volta junto
    shelf_root: Mapped[bool] = mapped_column(server_default="false")  # o que a pessoa escolheu; o resto foi por consequência


class OnBoard:
    """O que tem lugar em um quadro."""
    position: Mapped[Optional[int]] = mapped_column()  # ordem dentro da coluna; vazio enquanto ninguém arrastou
    priority: Mapped[int] = mapped_column(server_default="1")  # Priority


class OnFreeBoard(OnBoard):
    """Nos quadros livres (imóveis, clientes e contratos) a coluna é opcional e não muda a situação do registro."""
    column_id: Mapped[Optional[int]] = mapped_column(ForeignKey("board_columns.id", ondelete="SET NULL"), index=True)
