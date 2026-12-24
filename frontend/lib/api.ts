// lib/api.ts — única porta de entrada para falar com o backend FastAPI.
// Configure a URL em .env.local: NEXT_PUBLIC_API_URL=http://localhost:8000

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000'
export const TOKEN_KEY = 'loctis_token'

// ---------- token ----------
export const token = {
  get: () => (typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY)),
  set: (value: string) => window.localStorage.setItem(TOKEN_KEY, value),
  clear: () => window.localStorage.removeItem(TOKEN_KEY),
}

let unauthorizedHandler: (() => void) | null = null
export function onUnauthorized(fn: (() => void) | null) {
  unauthorizedHandler = fn
}

// ---------- erros ----------
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// O backend responde `detail` em inglês; traduzimos as mensagens conhecidas.
const TRANSLATIONS: Record<string, string> = {
  'Invalid credentials': 'E-mail ou senha incorretos',
  'Too many login attempts': 'Muitas tentativas de login. Espere 15 minutos e tente de novo.',
  'Wrong password': 'A senha atual não confere.',
  'Too many requests': 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  'Request too large': 'O texto ou arquivo enviado é grande demais.',
  'Request timeout': 'O envio demorou demais. Confira a internet e tente de novo.',
  'Email already registered': 'Este e-mail já está cadastrado',
  'CPF already registered for this landlord': 'Já existe um cliente com este CPF',
  'Property not found': 'Imóvel não encontrado',
  'Client not found': 'Cliente não encontrado',
  'Contract not found': 'Contrato não encontrado',
  'Service not found': 'Serviço não encontrado',
  'Column not found': 'Coluna não encontrada',
  'Last column of this status': 'O quadro precisa de pelo menos uma coluna com este significado. Crie outra antes.',
  'Too many columns': 'O quadro já tem 20 colunas, que é o máximo.',
  'Note not found': 'Nota não encontrada',
  'Payment not found': 'Pagamento não encontrado',
  'Rent already received in this month': 'O aluguel deste mês já foi marcado como recebido.',
  'Contract has no rent in this month': 'Este contrato não tem aluguel nesse mês.',
  'paid_at cannot be in the future': 'A data do pagamento não pode ser no futuro.',
  'Invalid or expired reset link': 'Este link já foi usado ou passou do prazo. Peça outro.',
  'Password recovery is not available': 'A recuperação de senha por e-mail ainda não está ligada. Fale com o suporte.',
  'not exist this property id': 'Imóvel inválido',
  'not exist this client id': 'Cliente inválido',
  'Record not found': 'Algo mudou em outra aba ou aparelho. Recarregue a página e tente de novo.',
  'CPF belongs to an archived client': 'Este CPF é de um cliente arquivado. Restaure em Configurações, Arquivados.',
  'CPF belongs to a client in the trash': 'Este CPF é de um cliente que está na Lixeira. Restaure ou apague em Configurações, Lixeira.',
  'Only an active or expired contract can be renewed': 'Só dá para renovar um contrato ativo ou vencido.',
  'An active contract cannot have an end_date in the past': 'Este contrato já terminou. Mude o status para Vencido ou Encerrado.',
  'Property already has an active contract in this period': 'Este imóvel já tem um contrato ativo nesse período.',
  'Invalid data: end_date must be greater than start_date and value must be greater than zero.':
    'A data de término deve ser depois do início e o valor deve ser maior que zero.',
}

// Regras do cadastro (422): o Pydantic responde em inglês, com o nome do campo em `loc`.
const CAMPOS: Record<string, string> = {
  email: 'Confira o e-mail. Ele precisa ser como nome@exemplo.com',
  password: 'A senha precisa ter de 8 a 72 caracteres (letras com acento contam em dobro)',
}

function errorMessage(detail: unknown): string {
  if (typeof detail === 'string') return TRANSLATIONS[detail] ?? detail
  if (Array.isArray(detail)) {
    // 422 do FastAPI: [{ loc: ['body','cpf'], msg: '...' }]
    return detail
      .map((d: { loc?: (string | number)[]; msg?: string }) => {
        const campo = (d.loc ?? []).slice(1).join('.')
        return CAMPOS[campo] ?? `${campo}: ${d.msg ?? 'inválido'}`
      })
      .join('. ')
  }
  return 'Erro inesperado'
}

// ---------- request ----------
type Query = Record<string, string | number | undefined | null>
type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  json?: unknown
  form?: Record<string, string> // o /auth/login do FastAPI exige form-urlencoded, não JSON
  query?: Query
  auth?: boolean
  upload?: FormData // multipart (ex.: importação de planilha)
  blob?: boolean // resposta binária (ex.: download de planilha)
}

export async function api<T>(path: string, { method = 'GET', json, form, query, auth = true, upload, blob }: Options = {}): Promise<T> {
  const url = new URL(path, API_URL)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }

  const headers: Record<string, string> = {}
  const jwt = token.get()
  if (auth && jwt) headers.Authorization = `Bearer ${jwt}`

  let body: BodyInit | undefined
  if (upload) {
    body = upload // o navegador define o Content-Type com o boundary
  } else if (form) {
    body = new URLSearchParams(form)
  } else if (json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(json)
  }

  let res: Response
  try {
    res = await fetch(url, { method, headers, body })
  } catch {
    throw new ApiError(0, 'Não foi possível conectar à API. Ela está rodando?')
  }

  if (res.status === 401 && auth) {
    token.clear()
    unauthorizedHandler?.()
    throw new ApiError(401, 'Sessão expirada. Entre novamente.')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new ApiError(res.status, errorMessage(data?.detail))
  }
  if (res.status === 204) return undefined as T
  if (blob) return (await res.blob()) as T
  return (await res.json()) as T
}

// ---------- planilhas Excel ----------
export async function downloadFile(path: string, filename: string) {
  const file = await api<Blob>(path, { blob: true })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}

export type ImportResult = {
  clientes_criados: number
  imoveis_criados: number
  ignorados: number
  erros: { aba: string; linha: number; erro: string }[]
}

export function importSpreadsheet(file: File) {
  const data = new FormData()
  data.append('file', file)
  return api<ImportResult>('/excel/import', { method: 'POST', upload: data })
}

// ---------- tipos (espelham os schemas Pydantic do backend) ----------
export type Page<T> = { items: T[]; page_atual: number; page_max: number; total: number }

export type PaginaComBlocos = 'inicio' | 'financeiro' | 'imoveis' | 'clientes' | 'contratos' | 'servicos' | 'menu'
export type BlocoSalvo = { id: string; visible: boolean; size: number }
export type User = { id: number; name: string; email: string; preferences: Partial<Record<PaginaComBlocos, BlocoSalvo[]>> | null; created_at: string }

export type NoteEntityType = 'property' | 'client' | 'contract' | 'service'

export type Note = {
  id: number
  landlord_id: number
  entity_type: NoteEntityType
  entity_id: number
  content: string
  created_at: string
}

export type Payment = { id: number; contract_id: number; month: string; amount: number; charges: number; paid_at: string }

// Aluguel de um contrato em um mês, calculado pela API
export type Rent = {
  contract_id: number
  property_id: number
  property_name: string
  priority: number
  client_id: number
  client_name: string
  client_phone: string | null
  month: string
  due_date: string
  value: number // total a cobrar, já com os encargos
  charges: number
  charges_label: string | null
  status: 'paid' | 'late' | 'open'
  payment_id: number | null
  paid_at: string | null
}

export type Dashboard = {
  month: string
  rents: Rent[]
  previous_late: Rent[]
  ending_contracts: { id: number; property_id: number; property_name: string; client_id: number; client_name: string; end_date: string }[]
  adjustments: { id: number; property_id: number; property_name: string; client_name: string; date: string; index: string | null }[]
  pending_services: { id: number; name: string; property_name: string | null; priority: number; due_date: string | null }[]
  vacant_properties: { id: number; name: string; priority: number }[]
  counts: { properties: number; clients: number; contracts: number; services: number }
}

// Conta do carnê-leão de um mês, feita pela API (backend/app/core/tax.py)
export type MonthlyTax = {
  table_year: number
  deadline: string
  rent: number
  owner_costs: number
  income: number
  discount: number
  base: number
  rate: number
  tax_before_reduction: number
  reduction: number
  tax: number
  minimum_payment: number
}

export type Tax = {
  month: string
  payments: { contract_id: number; property_id: number; property_name: string; client_id: number; client_name: string; payer: 'person' | 'company'; rent: number; owner_costs: number }[]
  company_rent: number
  monthly_tax: MonthlyTax | null
  consumption_tax: { rented_properties: number; yearly_rent: number; properties_limit: number; yearly_rent_limit: number; applies: boolean }
}

// Lugar no quadro e situação de guarda, iguais em imóveis, clientes, contratos e serviços
export type Shelf = 'archive' | 'trash'
export type Cartao = {
  id: number
  column_id: number | null
  position: number | null // null enquanto ninguém arrastou
  priority: number
  shelf: Shelf | null // null: em uso
  created_at: string
}

export type ShelfType = NoteEntityType | 'note'
export type Guardado = { type: ShelfType; id: number; name: string; detail: string; shelved_at: string; contracts: number; services: number; payments: number }

export type Contract = Cartao & {
  property_id: number
  client_id: number
  value: number
  start_date: string
  end_date: string
  status: 'active' | 'pending' | 'expired' | 'terminated'
  extra_data: Record<string, unknown> | null
}
