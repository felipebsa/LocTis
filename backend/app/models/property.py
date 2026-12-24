import re
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base
from app.models.shelf import OnFreeBoard, Shelvable
from datetime import datetime
from sqlalchemy import func, ForeignKey, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import JSONB
from typing import Optional
from app.core.enums import PropertyKind, PropertyStatus

UNIT_PREFIX = {
    PropertyKind.APARTMENT: "Apto",
    PropertyKind.HOUSE: "Casa",
    PropertyKind.COMMERCIAL_UNIT: "Sala",
    PropertyKind.WAREHOUSE: "Galpão",
}

class Property(Shelvable, OnFreeBoard, Base):
    __tablename__ = "properties"

    id: Mapped[int] = mapped_column(primary_key=True)
    landlord_id: Mapped[int] = mapped_column(ForeignKey("landlords.id"), index=True)
    address: Mapped[str] = mapped_column()
    cep: Mapped[str] = mapped_column()
    condominium: Mapped[Optional[str]] = mapped_column() # nome do condomínio ou prédio; imóveis com o mesmo nome ficam juntos
    kind: Mapped[PropertyKind] = mapped_column(SQLEnum(PropertyKind)) #enum
    status: Mapped[PropertyStatus] = mapped_column(SQLEnum(PropertyStatus)) #enum
    extra_data: Mapped[Optional[dict]] = mapped_column(JSONB) #JSONB: campos customizados por tipo de imóvel
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    @property
    def unit(self) -> str:
        """Como o imóvel é chamado dentro do condomínio: 'Apto 101, bloco A'. Sem número, o endereço curto."""
        extra = self.extra_data or {}
        number, block = str(extra.get("numero") or "").strip(), str(extra.get("bloco") or "").strip()
        if not number:
            return self.address.split(" - ")[0]
        return f"{UNIT_PREFIX[self.kind]} {number}" + (f", bloco {block}" if block else "")

    @property
    def name(self) -> str:
        """Nome curto das listas. Unidades do mesmo prédio têm o mesmo endereço, então a unidade entra no nome."""
        street = self.address.split(" - ")[0]
        unit = "" if self.unit == street else self.unit[0].lower() + self.unit[1:]
        if self.condominium:
            return f"{self.condominium}, {unit or street}"
        number = str((self.extra_data or {}).get("numero") or "").strip()
        # na casa, o número é o da rua, e muita gente já escreve o do apartamento no endereço
        if not unit or self.kind == PropertyKind.HOUSE or re.search(rf"\b{re.escape(number)}\b", self.address):
            return street
        return f"{street}, {unit}"
