from io import BytesIO
import re
import unicodedata
from zipfile import BadZipFile, ZipFile

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import ContractStatus, PropertyKind, PropertyStatus, ServiceStatus, Shelf
from app.core.security import get_current_user
from app.core.tenant import in_use, not_in_trash
from app.core.text import CONTROL_CHARACTERS
from app.database import get_db
from app.models.client import Client
from app.models.contract import Contract
from app.models.property import Property
from app.models.service import Service

router = APIRouter(prefix="/excel", tags=["excel"])

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_UNZIPPED_BYTES = 40 * 1024 * 1024  # .xlsx é um zip: um arquivo pequeno pode abrir em gigabytes
MAX_IMPORT_ROWS = 5000
MAX_READ_ROWS = 20_000  # contando as vazias
MAX_CELL_TEXT = 300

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

CLIENT_HEADERS = ["Nome", "CPF/CNPJ", "E-mail", "Telefone"]
PROPERTY_HEADERS = ["Endereço", "CEP", "Tipo", "Status", "Condomínio", "Unidade", "Bloco"]
CONTRACT_HEADERS = ["Imóvel", "Cliente", "CPF do cliente", "Valor mensal", "Início", "Término", "Status"]
SERVICE_HEADERS = ["Imóvel", "Nome", "Descrição", "Valor", "Status"]


def _plain(value):
    """Só tipos que a planilha aceita, sem caracteres de controle."""
    if isinstance(value, (dict, list)):
        value = str(value)
    return CONTROL_CHARACTERS.sub("", value) if isinstance(value, str) else value


def _add_sheet(wb: Workbook, title: str, headers: list[str], rows: list[list]):
    ws = wb.create_sheet(title)
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True)
    for row in rows:
        ws.append([_plain(value) for value in row])
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            if cell.data_type == "f":  # texto que começa com "=" é texto, não fórmula
                cell.data_type = "s"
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
    props = db.execute(select(Property).where(in_use(Property, cl.id)).order_by(Property.id)).scalars().all()
    clients = db.execute(select(Client).where(in_use(Client, cl.id)).order_by(Client.id)).scalars().all()
    contracts = db.execute(select(Contract).where(in_use(Contract, cl.id)).order_by(Contract.id)).scalars().all()
    services = db.execute(select(Service).where(in_use(Service, cl.id)).order_by(Service.id)).scalars().all()

    prop_by_id = {p.id: p.name if p.condominium else p.address for p in props}
    client_by_id = {c.id: c for c in clients}

    wb = Workbook()
    wb.remove(wb.active)
    _add_sheet(wb, "Imóveis", PROPERTY_HEADERS,
               [[p.address, p.cep, KIND_LABEL[p.kind], PROPERTY_STATUS_LABEL[p.status], p.condominium,
                 (p.extra_data or {}).get("numero"), (p.extra_data or {}).get("bloco")] for p in props])
    _add_sheet(wb, "Clientes", CLIENT_HEADERS,
               [[c.name, c.cpf, c.email, c.phone] for c in clients])
    _add_sheet(wb, "Contratos", CONTRACT_HEADERS,
               [[prop_by_id.get(c.property_id), client_by_id[c.client_id].name if c.client_id in client_by_id else None,
                 client_by_id[c.client_id].cpf if c.client_id in client_by_id else None,
                 c.value, c.start_date.date(), c.end_date.date(), CONTRACT_STATUS_LABEL[c.status]] for c in contracts])
    _add_sheet(wb, "Serviços", SERVICE_HEADERS,
               [[prop_by_id.get(s.property_id), s.name, s.description, s.value, SERVICE_STATUS_LABEL[s.status]] for s in services])
    return _xlsx_response(wb, "nidaris-dados.xlsx")


@router.get("/template")
def import_template(cl=Depends(get_current_user)):
    """Modelo vazio para o usuário preencher e importar."""
    wb = Workbook()
    wb.remove(wb.active)
    _add_sheet(wb, "Clientes", CLIENT_HEADERS, [["Maria da Silva", "12345678900", "maria@email.com", "11999998888"]])
    _add_sheet(wb, "Imóveis", PROPERTY_HEADERS, [["Rua das Flores, 123 - Centro, São Paulo/SP", "01001000", "Apartamento", "Disponível", "Edifício Aurora", "101", "A"]])
    ws = wb.create_sheet("Instruções")
    for line in [
        "Preencha as abas Clientes e Imóveis a partir da linha 2 (apague o exemplo).",
        "As colunas são lidas pelo nome do cabeçalho, então a ordem não importa.",
        "Também dá pra importar uma planilha de locação com uma linha por imóvel:",
        "  Endereços | Nome Locatários | CPF/CNPJ Locatários | Valor Aluguel | IPTU",
        "CPF (11 dígitos) ou CNPJ (14), com ou sem pontuação. Documento já cadastrado é ignorado.",
        "CEP: opcional, 8 dígitos, com ou sem hífen.",
        "Tipo: opcional (deduzido pelo nome: galpão, sala, casa). Valores: " + ", ".join(KIND_LABEL.values()),
        "Status: opcional (com locatário vira Alugado). Valores: " + ", ".join(PROPERTY_STATUS_LABEL.values()),
        "Condomínio, Unidade e Bloco: opcionais. Imóveis com o mesmo condomínio ficam juntos no painel.",
        "Endereço já cadastrado (com a mesma unidade) é ignorado, então importar de novo não duplica.",
    ]:
        ws.append([line])
    ws.column_dimensions["A"].width = 90
    return _xlsx_response(wb, "nidaris-modelo-importacao.xlsx")


def _text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return CONTROL_CHARACTERS.sub("", str(value)).strip()


def _digits(value) -> str:
    return re.sub(r"\D", "", _text(value))


def _key(value) -> str:
    """Normaliza um cabeçalho: minúsculo, sem acento, sem '(a)', espaços simples."""
    v = unicodedata.normalize("NFKD", _text(value).lower())
    v = "".join(c for c in v if not unicodedata.combining(c))
    v = re.sub(r"\(.*?\)", "", v)
    return re.sub(r"\s+", " ", v).strip()


def _money(value):
    """Número da planilha ou texto tipo '1.200,50' ou '1.200'. '-' e vazio viram None."""
    if isinstance(value, (int, float)):
        return float(value)
    v = _text(value).replace("R$", "").strip()
    if not v or v.strip("- ") == "":
        return None
    if v.rfind(".") > v.rfind(",") and not re.fullmatch(r"\d{1,3}(\.\d{3})+", v):
        v = v.replace(",", "")  # ponto decimal: '1200.50' ou '1,200.50'
    else:
        v = v.replace(".", "").replace(",", ".")  # ponto de milhar: '1.200' ou '1.200,50'
    try:
        return float(v)
    except ValueError:
        return None


def _parse_choice(value, labels: dict):
    """Aceita o rótulo em português ('Apartamento') ou o valor da API ('apartment')."""
    v = _key(value)
    for enum_value, label in labels.items():
        if v in (_key(label), enum_value.value):
            return enum_value
    return None


def _guess_kind(address: str) -> PropertyKind:
    """Planilhas reais não têm coluna 'Tipo': deduz pelo nome ('GALPÃO 1405', 'SALA 41'...)."""
    a = _key(address)
    if "galpao" in a or "barracao" in a:
        return PropertyKind.WAREHOUSE
    if "sala" in a or "loja" in a or "comercial" in a:
        return PropertyKind.COMMERCIAL_UNIT
    if "casa" in a:
        return PropertyKind.HOUSE
    return PropertyKind.APARTMENT


# cabeçalhos aceitos para cada campo (já normalizados com _key)
COLUMNS = {
    "address": {"endereco", "enderecos", "imovel", "imoveis"},
    "cep": {"cep"},
    "kind": {"tipo", "tipo do imovel"},
    "status": {"status", "situacao"},
    "name": {"nome", "nome locatario", "nome locatarios", "locatario", "locatarios", "inquilino", "cliente", "nome do cliente"},
    "doc": {"cpf", "cnpj", "cpf/cnpj", "cpf / cnpj", "cpf/cnpj locatario", "cpf/cnpj locatarios", "documento"},
    "email": {"e-mail", "email"},
    "phone": {"telefone", "celular", "fone"},
    "rent": {"valor aluguel", "aluguel", "valor do aluguel"},
    "iptu": {"iptu"},
    "condominium": {"condominio", "nome do condominio", "predio", "edificio"},
    "unit": {"unidade", "apartamento", "apto"},
    "block": {"bloco", "torre"},
}


def _find_header(ws):
    """Procura a linha de cabeçalho nas 10 primeiras linhas. Retorna (linha, {campo: índice da coluna})."""
    for line, row in enumerate(ws.iter_rows(min_row=1, max_row=10, values_only=True), start=1):
        # abas do arquivo exportado que não têm cadastro novo de cliente nem de imóvel
        if [_text(cell) for cell in row or () if cell is not None] in (CONTRACT_HEADERS, SERVICE_HEADERS):
            return None, {}
        cols = {}
        for idx, cell in enumerate(row or ()):
            k = _key(cell)
            for field, aliases in COLUMNS.items():
                if k in aliases and field not in cols:
                    cols[field] = idx
        if "address" in cols or ("name" in cols and "doc" in cols):
            return line, cols
    return None, {}


@router.post("/import")
def import_xlsx(file: UploadFile = File(...), db: Session = Depends(get_db), cl=Depends(get_current_user)):
    """
    Importa clientes e imóveis lendo as colunas pelo nome do cabeçalho, em qualquer aba.
    Funciona com o modelo do Nidaris (abas Clientes / Imóveis) e com planilhas de locação
    onde cada linha tem imóvel + locatário (Endereços, Nome Locatários, CPF/CNPJ, Valor Aluguel, IPTU).
    Linhas inválidas viram erro e não impedem as outras. Importar de novo não duplica nada.
    """
    # rota sem async: ler a planilha é trabalho pesado, então roda em outra thread e não trava as demais requisições
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Arquivo maior que 5 MB")
    try:
        with ZipFile(BytesIO(content)) as package:
            unzipped = sum(item.file_size for item in package.infolist())
    except BadZipFile:
        raise HTTPException(status_code=400, detail="Arquivo inválido: envie uma planilha .xlsx")
    if unzipped > MAX_UNZIPPED_BYTES:
        raise HTTPException(status_code=413, detail="Planilha grande demais. Divida em arquivos menores.")
    try:
        wb = load_workbook(BytesIO(content), read_only=True, data_only=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Arquivo inválido: envie uma planilha .xlsx")

    sheets = []
    for ws in wb.worksheets:
        header_line, cols = _find_header(ws)
        if header_line:
            sheets.append((ws, header_line, cols))
    if not sheets:
        raise HTTPException(
            status_code=400,
            detail="Não encontrei colunas conhecidas. Use 'Endereço' para imóveis e 'Nome' + 'CPF' (ou CPF/CNPJ) para clientes.",
        )

    result = {"clientes_criados": 0, "imoveis_criados": 0, "ignorados": 0, "erros": []}
    known_docs = dict(db.execute(select(Client.cpf, Client.shelf).where(Client.landlord_id == cl.id)).all())
    known_addresses = set()

    def remember(address, extra):
        """Sem unidade, o endereço basta para reconhecer o imóvel; com ela, só a mesma unidade é repetida."""
        extra = extra or {}
        known_addresses.update({_key(address), (_key(address), _key(extra.get("numero")), _key(extra.get("bloco")))})

    for address, extra in db.execute(select(Property.address, Property.extra_data).where(not_in_trash(Property, cl.id))):
        remember(address, extra)
    total_rows = read_rows = 0

    for ws, header_line, cols in sheets:
        sheet = ws.title

        def get(row, field):
            idx = cols.get(field)
            return row[idx] if idx is not None and idx < len(row) else None

        for line, row in enumerate(ws.iter_rows(min_row=header_line + 1, values_only=True), start=header_line + 1):
            read_rows += 1
            if read_rows > MAX_READ_ROWS:
                result["erros"].append({"aba": sheet, "linha": line, "erro": f"Só as primeiras {MAX_READ_ROWS} linhas do arquivo são lidas"})
                break
            row = list(row or ())
            if not any(_text(c) for c in row):
                continue
            total_rows += 1
            if total_rows > MAX_IMPORT_ROWS:
                result["erros"].append({"aba": sheet, "linha": line, "erro": f"Limite de {MAX_IMPORT_ROWS} linhas atingido"})
                break

            errors = ["Texto muito longo"] if any(len(_text(get(row, field))) > MAX_CELL_TEXT for field in cols) else []
            new_client = new_property = None

            # ---- cliente (locatário) ----
            name, doc = _text(get(row, "name")), _digits(get(row, "doc"))
            if "name" in cols and (name or doc):
                email, phone = _text(get(row, "email")), _digits(get(row, "phone"))
                if len(name) < 2:
                    errors.append("Nome obrigatório")
                elif len(doc) not in (11, 14):
                    errors.append("CPF deve ter 11 dígitos (ou CNPJ 14)")
                elif email and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
                    errors.append("E-mail inválido")
                elif phone and len(phone) not in (10, 11):
                    errors.append("Telefone deve ter DDD + 8 ou 9 dígitos")
                elif known_docs.get(doc):
                    errors.append(f"{name} já existe e está " + ("na Lixeira" if known_docs[doc] == Shelf.TRASH else "nos Arquivados") + ". Restaure em Configurações")
                elif doc not in known_docs:
                    new_client = Client(landlord_id=cl.id, name=name, cpf=doc, email=email or None, phone=phone or None)

            # ---- imóvel ----
            address = _text(get(row, "address"))
            if "address" in cols and address:
                cep = _digits(get(row, "cep"))
                unit, block = _text(get(row, "unit")), _text(get(row, "block"))
                # em planilhas de locação a coluna Condomínio costuma ser a taxa em reais, não o nome
                fee = _money(get(row, "condominium"))
                condominium = "" if fee is not None else " ".join(_text(get(row, "condominium")).split())
                kind = _parse_choice(get(row, "kind"), KIND_LABEL) if _text(get(row, "kind")) else _guess_kind(address)
                if _text(get(row, "status")):
                    status = _parse_choice(get(row, "status"), PROPERTY_STATUS_LABEL)
                else:  # planilha de locação: se tem locatário, está alugado
                    status = PropertyStatus.RENTED if name else PropertyStatus.AVAILABLE
                if len(address) < 3:
                    errors.append("Endereço muito curto")
                elif cep and len(cep) != 8:
                    errors.append("CEP deve ter 8 dígitos")
                elif kind is None:
                    errors.append("Tipo inválido. Use: " + ", ".join(KIND_LABEL.values()))
                elif status is None:
                    errors.append("Status inválido. Use: " + ", ".join(PROPERTY_STATUS_LABEL.values()))
                elif len(condominium) > 120:
                    errors.append("Nome do condomínio muito longo")
                elif ((_key(address), _key(unit), _key(block)) if unit else _key(address)) not in known_addresses:
                    extra = {k: v for k, v in {"numero": unit, "bloco": block, "condominio": fee}.items() if v}
                    rent, iptu = _money(get(row, "rent")), _money(get(row, "iptu"))
                    if rent:
                        extra["valor_aluguel"] = rent
                    if iptu:
                        extra["iptu"] = iptu
                    if name:
                        extra["locatario"] = name
                    new_property = Property(landlord_id=cl.id, address=address, cep=cep, kind=kind, status=status, condominium=condominium or None,
                                            extra_data=extra or None)
            elif "address" in cols and "name" not in cols:
                errors.append("Endereço obrigatório")

            if errors:
                result["erros"].append({"aba": sheet, "linha": line, "erro": "; ".join(errors)})
                continue
            if new_client:
                db.add(new_client)
                known_docs[new_client.cpf] = None
                result["clientes_criados"] += 1
            if new_property:
                db.add(new_property)
                remember(new_property.address, new_property.extra_data)
                result["imoveis_criados"] += 1
            if not new_client and not new_property:
                result["ignorados"] += 1  # já existia

    db.commit()
    return result
