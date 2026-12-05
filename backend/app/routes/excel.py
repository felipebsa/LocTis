from io import BytesIO
import re

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import ContractStatus, PropertyKind, PropertyStatus, ServiceStatus
from app.core.security import get_current_user
from app.database import get_db
from app.models.client import Client
from app.models.contract import Contract
from app.models.property import Property
from app.models.service import Service

router = APIRouter(prefix="/excel", tags=["excel"])

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_IMPORT_ROWS = 5000

# rótulos em português (os mesmos do frontend)
KIND_LABEL = {
    PropertyKind.APARTMENT: "Apartamento",
    PropertyKind.HOUSE: "Casa",
    PropertyKind.COMMERCIAL_UNIT: "Sala comercial",
    PropertyKind.WAREHOUSE: "Galpão",
}
PROPERTY_STATUS_LABEL = {
    PropertyStatus.AVAILABLE: "Disponível",
    PropertyStatus.RENTED: "Alugado",
    PropertyStatus.MAINTENANCE: "Em manutenção",
    PropertyStatus.INACTIVE: "Inativo",
}
CONTRACT_STATUS_LABEL = {
    ContractStatus.ACTIVE: "Ativo",
    ContractStatus.PENDING: "Pendente",
    ContractStatus.EXPIRED: "Vencido",
    ContractStatus.TERMINATED: "Encerrado",
}
SERVICE_STATUS_LABEL = {
    ServiceStatus.PENDING: "Pendente",
    ServiceStatus.IN_PROGRESS: "Em andamento",
    ServiceStatus.COMPLETED: "Concluído",
    ServiceStatus.CANCELLED: "Cancelado",
}

CLIENT_HEADERS = ["Nome", "CPF", "E-mail", "Telefone"]
PROPERTY_HEADERS = ["Endereço", "CEP", "Tipo", "Status"]


def _add_sheet(wb: Workbook, title: str, headers: list[str], rows: list[list]):
    ws = wb.create_sheet(title)
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True)
    for row in rows:
        ws.append(row)
    for i, header in enumerate(headers, start=1):
        width = max([len(str(header))] + [len(str(r[i - 1] or "")) for r in rows])
        ws.column_dimensions[ws.cell(1, i).column_letter].width = min(width + 2, 60)
    return ws


def _xlsx_response(wb: Workbook, filename: str) -> StreamingResponse:
    buffer = BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type=XLSX_MIME,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/export")
def export_xlsx(db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Planilha com uma aba por recurso, só com os dados do locador logado."""
    props = db.execute(select(Property).where(Property.landlord_id == cl.id).order_by(Property.id)).scalars().all()
    clients = db.execute(select(Client).where(Client.landlord_id == cl.id).order_by(Client.id)).scalars().all()
    contracts = db.execute(select(Contract).where(Contract.landlord_id == cl.id).order_by(Contract.id)).scalars().all()
    services = db.execute(select(Service).where(Service.landlord_id == cl.id).order_by(Service.id)).scalars().all()

    prop_by_id = {p.id: p.address for p in props}
    client_by_id = {c.id: c for c in clients}

    wb = Workbook()
    wb.remove(wb.active)
    _add_sheet(wb, "Imóveis", PROPERTY_HEADERS,
               [[p.address, p.cep, KIND_LABEL[p.kind], PROPERTY_STATUS_LABEL[p.status]] for p in props])
    _add_sheet(wb, "Clientes", CLIENT_HEADERS,
               [[c.name, c.cpf, c.email, c.phone] for c in clients])
    _add_sheet(wb, "Contratos", ["Imóvel", "Cliente", "CPF do cliente", "Valor mensal", "Início", "Término", "Status"],
               [[prop_by_id.get(c.property_id), client_by_id[c.client_id].name if c.client_id in client_by_id else None,
                 client_by_id[c.client_id].cpf if c.client_id in client_by_id else None,
                 c.value, c.start_date.date(), c.end_date.date(), CONTRACT_STATUS_LABEL[c.status]] for c in contracts])
    _add_sheet(wb, "Serviços", ["Imóvel", "Nome", "Descrição", "Valor", "Status"],
               [[prop_by_id.get(s.property_id), s.name, s.description, s.value, SERVICE_STATUS_LABEL[s.status]] for s in services])
    return _xlsx_response(wb, "loctis-dados.xlsx")


@router.get("/template")
def import_template(cl=Depends(get_current_user)):
    """Modelo vazio para o usuário preencher e importar."""
    wb = Workbook()
    wb.remove(wb.active)
    _add_sheet(wb, "Clientes", CLIENT_HEADERS, [["Maria da Silva", "12345678900", "maria@email.com", "11999998888"]])
    _add_sheet(wb, "Imóveis", PROPERTY_HEADERS, [["Rua das Flores, 123 - Centro, São Paulo/SP", "01001000", "Apartamento", "Disponível"]])
    ws = wb.create_sheet("Instruções")
    for line in [
        "Preencha as abas Clientes e Imóveis a partir da linha 2 (apague o exemplo).",
        "CPF: 11 dígitos, com ou sem pontuação. CPF já cadastrado é ignorado.",
        "CEP: 8 dígitos, com ou sem hífen.",
        "Tipo: " + ", ".join(KIND_LABEL.values()),
        "Status: " + ", ".join(PROPERTY_STATUS_LABEL.values()),
    ]:
        ws.append([line])
    ws.column_dimensions["A"].width = 90
    return _xlsx_response(wb, "loctis-modelo-importacao.xlsx")


def _text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def _digits(value) -> str:
    return re.sub(r"\D", "", _text(value))


def _norm(value: str) -> str:
    return _text(value).lower()


def _parse_choice(value, labels: dict):
    """Aceita o rótulo em português ('Apartamento') ou o valor da API ('apartment')."""
    v = _norm(value)
    for enum_value, label in labels.items():
        if v in (label.lower(), enum_value.value):
            return enum_value
    return None


def _rows(ws):
    """Linhas de dados (pula o cabeçalho e linhas totalmente vazias), com o número da linha no Excel."""
    for idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        if row and any(_text(c) for c in row):
            yield idx, list(row) + [None] * 4


@router.post("/import")
async def import_xlsx(file: UploadFile = File(...), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """Importa as abas 'Clientes' e 'Imóveis'. Linhas inválidas viram erro e não impedem as outras."""
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Arquivo maior que 5 MB")
    try:
        wb = load_workbook(BytesIO(content), read_only=True, data_only=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Arquivo inválido: envie uma planilha .xlsx")

    sheets = {name.strip().lower(): wb[name] for name in wb.sheetnames}
    clients_ws = sheets.get("clientes")
    props_ws = sheets.get("imóveis") or sheets.get("imoveis")
    if clients_ws is None and props_ws is None:
        raise HTTPException(status_code=400, detail="A planilha precisa de uma aba 'Clientes' ou 'Imóveis'")

    result = {"clientes_criados": 0, "imoveis_criados": 0, "erros": []}

    def error(sheet: str, line: int, msg: str):
        result["erros"].append({"aba": sheet, "linha": line, "erro": msg})

    total_rows = 0

    if clients_ws is not None:
        existing = set(db.execute(select(Client.cpf).where(Client.landlord_id == cl.id)).scalars())
        for line, (name, cpf, email, phone, *_) in _rows(clients_ws):
            total_rows += 1
            if total_rows > MAX_IMPORT_ROWS:
                error("Clientes", line, f"Limite de {MAX_IMPORT_ROWS} linhas atingido")
                break
            name, cpf, email, phone = _text(name), _digits(cpf), _text(email), _digits(phone)
            if len(name) < 2:
                error("Clientes", line, "Nome obrigatório")
            elif len(cpf) != 11:
                error("Clientes", line, "CPF deve ter 11 dígitos")
            elif cpf in existing:
                error("Clientes", line, "CPF já cadastrado")
            elif email and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
                error("Clientes", line, "E-mail inválido")
            elif phone and len(phone) not in (10, 11):
                error("Clientes", line, "Telefone deve ter DDD + 8 ou 9 dígitos")
            else:
                db.add(Client(landlord_id=cl.id, name=name, cpf=cpf, email=email or None, phone=phone or None))
                existing.add(cpf)
                result["clientes_criados"] += 1

    if props_ws is not None:
        for line, (address, cep, kind, status, *_) in _rows(props_ws):
            total_rows += 1
            if total_rows > MAX_IMPORT_ROWS:
                error("Imóveis", line, f"Limite de {MAX_IMPORT_ROWS} linhas atingido")
                break
            address, cep = _text(address), _digits(cep)
            kind_v = _parse_choice(kind, KIND_LABEL)
            status_v = _parse_choice(status, PROPERTY_STATUS_LABEL) if _text(status) else PropertyStatus.AVAILABLE
            if len(address) < 5:
                error("Imóveis", line, "Endereço obrigatório")
            elif len(cep) != 8:
                error("Imóveis", line, "CEP deve ter 8 dígitos")
            elif kind_v is None:
                error("Imóveis", line, "Tipo inválido. Use: " + ", ".join(KIND_LABEL.values()))
            elif status_v is None:
                error("Imóveis", line, "Status inválido. Use: " + ", ".join(PROPERTY_STATUS_LABEL.values()))
            else:
                db.add(Property(landlord_id=cl.id, address=address, cep=cep, kind=kind_v, status=status_v))
                result["imoveis_criados"] += 1

    db.commit()
    return result
