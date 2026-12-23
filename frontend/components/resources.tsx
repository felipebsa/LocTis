'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, ChevronDown, ChevronLeft, ChevronRight, FilePenLine, FileSpreadsheet, Loader2, Plus, Search, Trash2, X } from 'lucide-react'
import { LinhaDoTempo } from '@/components/linha-do-tempo'
import { Emblema, Erro, Fachada, Selo, Titulo, type Tom } from '@/components/marca'
import { Quadro } from '@/components/quadro'
import { api, downloadFile, importSpreadsheet, type Contract, type ImportResult, type Note, type NoteEntityType, type Page } from '@/lib/api'
import {
  brl,
  fmtDateTime,
  fmtDay,
  maskCep,
  maskCpf,
  maskDecimal,
  maskMoney,
  maskPhone,
  moneyToInput,
  onlyDigits,
  parseMoney,
} from '@/lib/format'
import { diasAte, enderecoCurto, vigenteDe, type AppData } from '@/lib/dashboard'

// ======================================================================
// Tipos e helpers
// ======================================================================
export type ResourcePageKey = 'Imóveis' | 'Clientes' | 'Contratos' | 'Serviços'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>
type Option = { value: string; label: string }
type Values = Record<string, string>
type Lookups = { properties: Row[]; clients: Row[] }

type FieldDef = {
  key: string
  label: string
  type: 'text' | 'email' | 'money' | 'int' | 'decimal' | 'date' | 'select' | 'relation'
  required?: boolean
  optional?: boolean // select que aceita ficar "Não definido"
  options?: Option[]
  relation?: 'property' | 'client'
  wide?: boolean
  hint?: string
  placeholder?: string
  maxLength?: number
  mask?: 'cpf' | 'cep' | 'phone'
  min?: number // int: valor mínimo
  max?: number // int: valor máximo
  minFrom?: string // date: não pode ser antes do campo indicado
}

// Campos extras: o usuário preenche inputs normais e nós montamos o JSON de extra_data.
type ExtrasCfg = {
  title: string
  advanced: boolean // true = fica escondido atrás do botão "Opções avançadas"
  defsFor: (values: Values) => FieldDef[] // quais campos aparecem (ex.: depende do tipo do imóvel)
  allDefs: FieldDef[] // todas as chaves que conhecemos (para não apagar chaves desconhecidas ao salvar)
}

type ResourceDef = {
  path: NoteEntityType
  title: string
  subtitle: string
  newLabel: string
  fields: FieldDef[]
  extras?: ExtrasCfg
  statusOptions?: Option[] // habilita o filtro por status (?status=)
  searchParam?: string // habilita a busca por texto (?address= / ?name=)
  searchPlaceholder?: string
  card: (row: Row, lk: Lookups) => { title: string; subtitle: string; badge?: string; meta: [string, string][] }
  details: (row: Row, lk: Lookups) => [string, string][]
  toForm: (row: Row) => Values
  toPayload: (values: Values, original?: Row | null) => Record<string, unknown> // lança Error com a mensagem de validação
}

const PAGE_SIZE = 12

export const labelOf = (opts: Option[], value: string) => opts.find(o => o.value === value)?.label ?? value
const hideCpf = (cpf: string) => {
  const d = onlyDigits(cpf)
  if (d.length === 14) return maskCpf(d) // CNPJ é público
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`
}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')
const fail = (message: string): never => {
  throw new Error(message)
}

export const KIND: Option[] = [
  { value: 'apartment', label: 'Apartamento' },
  { value: 'house', label: 'Casa' },
  { value: 'commercial_unit', label: 'Sala comercial' },
  { value: 'warehouse', label: 'Galpão' },
]
export const PROPERTY_STATUS: Option[] = [
  { value: 'available', label: 'Disponível' },
  { value: 'rented', label: 'Alugado' },
  { value: 'maintenance', label: 'Em manutenção' },
  { value: 'inactive', label: 'Inativo' },
]
const CONTRACT_STATUS: Option[] = [
  { value: 'active', label: 'Ativo' },
  { value: 'pending', label: 'Pendente' },
  { value: 'expired', label: 'Vencido' },
  { value: 'terminated', label: 'Encerrado' },
]
const SERVICE_STATUS: Option[] = [
  { value: 'pending', label: 'Pendente' },
  { value: 'in_progress', label: 'Em andamento' },
  { value: 'completed', label: 'Concluído' },
  { value: 'cancelled', label: 'Cancelado' },
]
export const ENTITY_LABEL: Record<NoteEntityType, string> = { property: 'Imóvel', client: 'Cliente', contract: 'Contrato', service: 'Serviço' }

const propLabel = (lk: Lookups, id: number) => lk.properties.find(p => p.id === id)?.address ?? `Imóvel #${id}`
const clientLabel = (lk: Lookups, id: number) => lk.clients.find(c => c.id === id)?.name ?? `Cliente #${id}`

// ----------------------------------------------------------------------
// Máscaras e conversões de campo
// ----------------------------------------------------------------------
function applyMask(f: FieldDef, value: string) {
  if (f.type === 'money') return maskMoney(value)
  if (f.type === 'int') return onlyDigits(value).slice(0, f.maxLength ?? 4)
  if (f.type === 'decimal') return maskDecimal(value)
  if (f.mask === 'cpf') return maskCpf(value)
  if (f.mask === 'cep') return maskCep(value)
  if (f.mask === 'phone') return maskPhone(value)
  return value
}

// ----------------------------------------------------------------------
// Campos extras (extra_data) — um conjunto de inputs por tipo de imóvel e um bloco "avançado" no contrato
// ----------------------------------------------------------------------
const KIND_EXTRAS: Record<string, FieldDef[]> = {
  apartment: [
    { key: 'numero', label: 'Número do apartamento', type: 'text', placeholder: '101', maxLength: 10 },
    { key: 'bloco', label: 'Bloco / torre', type: 'text', placeholder: 'A', maxLength: 10 },
    { key: 'andar', label: 'Andar', type: 'int', placeholder: '10', maxLength: 3 },
    { key: 'condominio', label: 'Condomínio (R$)', type: 'money', placeholder: '450,00' },
  ],
  house: [
    { key: 'numero', label: 'Número da casa', type: 'text', placeholder: '123', maxLength: 10 },
    { key: 'complemento', label: 'Complemento', type: 'text', placeholder: 'Fundos, casa 2', maxLength: 60 },
  ],
  commercial_unit: [
    { key: 'numero', label: 'Número da sala', type: 'text', placeholder: '502', maxLength: 10 },
    { key: 'andar', label: 'Andar', type: 'int', placeholder: '5', maxLength: 3 },
  ],
  warehouse: [
    { key: 'area_m2', label: 'Área (m²)', type: 'decimal', placeholder: '850' },
    { key: 'docas', label: 'Quantidade de docas', type: 'int', placeholder: '4', maxLength: 2 },
  ],
}
const PROPERTY_EXTRAS_ALL: FieldDef[] = Object.values(KIND_EXTRAS).flat()

const CONTRACT_EXTRAS: FieldDef[] = [
  { key: 'caucao', label: 'Caução (R$)', type: 'money', placeholder: '5.000,00' },
  { key: 'iptu', label: 'IPTU mensal (R$)', type: 'money', placeholder: '180,00' },
  { key: 'condominio', label: 'Condomínio (R$)', type: 'money', placeholder: '450,00' },
  { key: 'taxa_administracao', label: 'Taxa de administração (%)', type: 'decimal', placeholder: '8' },
  { key: 'dia_vencimento', label: 'Dia de vencimento do aluguel', type: 'int', placeholder: '10', maxLength: 2, min: 1, max: 31 },
  {
    key: 'indice_reajuste',
    label: 'Índice de reajuste',
    type: 'select',
    optional: true,
    options: ['IGP-M', 'IPCA', 'INPC'].map(v => ({ value: v, label: v })),
  },
]

function extrasToForm(extra: Row | null | undefined, defs: FieldDef[]): Values {
  const out: Values = {}
  for (const d of defs) {
    const v = extra?.[d.key]
    if (v === undefined || v === null) continue
    out[`x_${d.key}`] = d.type === 'money' ? moneyToInput(Number(v)) : d.type === 'decimal' ? String(v).replace('.', ',') : String(v)
  }
  return out
}

function buildExtra(values: Values, cfg: ExtrasCfg, original?: Row | null): Record<string, unknown> | null {
  const out: Record<string, unknown> = {}
  for (const d of cfg.defsFor(values)) {
    const raw = (values[`x_${d.key}`] ?? '').trim()
    if (!raw) continue
    if (d.type === 'money') {
      const n = parseMoney(raw)
      if (!Number.isFinite(n)) fail(`${d.label}: valor inválido`)
      out[d.key] = n
    } else if (d.type === 'int') {
      const n = Number(raw)
      if (d.min !== undefined && d.max !== undefined && (n < d.min || n > d.max)) fail(`${d.label}: use um valor entre ${d.min} e ${d.max}`)
      out[d.key] = n
    } else if (d.type === 'decimal') {
      const n = Number(raw.replace(',', '.'))
      if (!Number.isFinite(n)) fail(`${d.label}: valor inválido`)
      out[d.key] = n
    } else {
      out[d.key] = raw
    }
  }
  // chaves que nenhum formulário conhece (ex.: cadastradas antes) continuam intactas
  const known = new Set(cfg.allDefs.map(d => d.key))
  for (const [k, v] of Object.entries(original ?? {})) if (!known.has(k)) out[k] = v
  return Object.keys(out).length ? out : null
}

// campos que vêm da importação de planilha de locação (ver backend/app/routes/excel.py)
const IMPORTED_EXTRAS: Record<string, { label: string; money?: boolean }> = {
  valor_aluguel: { label: 'Aluguel (planilha)', money: true },
  iptu: { label: 'IPTU (planilha)', money: true },
  locatario: { label: 'Locatário (planilha)' },
}

function describeExtras(extra: Row | null | undefined, cfg: ExtrasCfg | undefined, values: Values): [string, string][] {
  if (!cfg || !extra) return []
  const known = cfg.defsFor(values)
  const rows: [string, string][] = []
  for (const d of known) {
    const v = extra[d.key]
    if (v === undefined || v === null || v === '') continue
    rows.push([d.label, d.type === 'money' ? brl(Number(v)) : d.type === 'decimal' ? String(v).replace('.', ',') : String(v)])
  }
  const allKeys = new Set(cfg.allDefs.map(d => d.key))
  for (const [k, v] of Object.entries(extra)) {
    if (allKeys.has(k)) continue
    const imported = IMPORTED_EXTRAS[k]
    if (imported) rows.push([imported.label, imported.money ? brl(Number(v)) : String(v)])
    else rows.push([k, String(v)])
  }
  return rows
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// ======================================================================
// Definição de cada recurso (o que muda entre Imóveis, Clientes etc.)
// ======================================================================
const RESOURCES: Record<ResourcePageKey, ResourceDef> = {
  Imóveis: {
    path: 'property',
    title: 'Imóveis',
    subtitle: 'Todas as casas da sua rua.',
    newLabel: 'Novo imóvel',
    statusOptions: PROPERTY_STATUS,
    searchParam: 'address',
    searchPlaceholder: 'Buscar por endereço...',
    fields: [
      { key: 'address', label: 'Endereço', type: 'text', required: true, wide: true, placeholder: 'Rua das Flores, 123 - Centro, São Paulo/SP', maxLength: 200 },
      { key: 'cep', label: 'CEP', type: 'text', required: true, mask: 'cep', placeholder: '01001-000', maxLength: 9, hint: '8 dígitos' },
      { key: 'kind', label: 'Tipo', type: 'select', required: true, options: KIND },
      { key: 'status', label: 'Status', type: 'select', required: true, options: PROPERTY_STATUS },
    ],
    extras: {
      title: 'Detalhes do imóvel',
      advanced: false,
      defsFor: v => KIND_EXTRAS[v.kind] ?? [],
      allDefs: PROPERTY_EXTRAS_ALL,
    },
    card: r => ({
      title: r.address,
      subtitle: r.cep ? `CEP ${maskCep(r.cep)}` : 'CEP não informado',
      badge: labelOf(PROPERTY_STATUS, r.status),
      meta: [['Tipo', labelOf(KIND, r.kind)], ['Cadastrado em', fmtDateTime(r.created_at).slice(0, 10)]],
    }),
    details: r => [
      ['Endereço', r.address],
      ['CEP', r.cep ? maskCep(r.cep) : '—'],
      ['Tipo', labelOf(KIND, r.kind)],
      ['Status', labelOf(PROPERTY_STATUS, r.status)],
    ],
    toForm: r => ({ address: r.address, cep: maskCep(r.cep), kind: r.kind, status: r.status }),
    toPayload: v => {
      const address = v.address.trim()
      if (address.length < 5) fail('Informe o endereço completo (rua, número e cidade).')
      if (onlyDigits(v.cep).length !== 8) fail('CEP deve ter 8 dígitos. Ex.: 01001-000')
      return { address, cep: onlyDigits(v.cep), kind: v.kind, status: v.status }
    },
  },

  Clientes: {
    path: 'client',
    title: 'Clientes',
    subtitle: 'Quem aluga de você e como falar com cada um.',
    newLabel: 'Novo cliente',
    searchParam: 'name',
    searchPlaceholder: 'Buscar por nome...',
    fields: [
      { key: 'name', label: 'Nome', type: 'text', required: true, wide: true, placeholder: 'Maria da Silva', maxLength: 120 },
      { key: 'cpf', label: 'CPF/CNPJ', type: 'text', required: true, mask: 'cpf', placeholder: '000.000.000-00', maxLength: 18, hint: 'CPF ou CNPJ' },
      { key: 'phone', label: 'Telefone', type: 'text', mask: 'phone', placeholder: '(11) 99999-8888', maxLength: 15, hint: 'Opcional' },
      { key: 'email', label: 'E-mail', type: 'email', wide: true, placeholder: 'maria@email.com', maxLength: 120, hint: 'Opcional' },
    ],
    card: r => ({
      title: r.name,
      subtitle: r.email || (r.phone ? maskPhone(r.phone) : 'Sem contato cadastrado'),
      meta: [['CPF/CNPJ', hideCpf(r.cpf)], ['Telefone', r.phone ? maskPhone(r.phone) : '—']],
    }),
    details: r => [['Nome', r.name], ['CPF/CNPJ', hideCpf(r.cpf)], ['Telefone', r.phone ? maskPhone(r.phone) : '—'], ['E-mail', r.email || '—']],
    toForm: r => ({ name: r.name, cpf: maskCpf(r.cpf), phone: r.phone ? maskPhone(r.phone) : '', email: r.email ?? '' }),
    toPayload: v => {
      const name = v.name.trim()
      if (name.length < 2) fail('Informe o nome do cliente.')
      if (![11, 14].includes(onlyDigits(v.cpf).length)) fail('CPF deve ter 11 dígitos (Ex.: 123.456.789-00) ou CNPJ 14 dígitos.')
      const phone = onlyDigits(v.phone)
      if (phone && phone.length !== 10 && phone.length !== 11) fail('Telefone deve ter DDD + 8 ou 9 dígitos. Ex.: (11) 99999-8888')
      const email = v.email.trim()
      if (email && !EMAIL_RE.test(email)) fail('E-mail inválido. Ex.: maria@email.com')
      return { name, cpf: onlyDigits(v.cpf), phone: phone || null, email: email || null }
    },
  },

  Contratos: {
    path: 'contract',
    title: 'Contratos',
    subtitle: 'Quando cada um começa, quando acaba e quanto vale.',
    newLabel: 'Novo contrato',
    statusOptions: CONTRACT_STATUS,
    fields: [
      { key: 'property_id', label: 'Imóvel', type: 'relation', relation: 'property', required: true, wide: true },
      { key: 'client_id', label: 'Cliente', type: 'relation', relation: 'client', required: true, wide: true },
      { key: 'value', label: 'Valor mensal (R$)', type: 'money', required: true, placeholder: '2.500,00' },
      { key: 'status', label: 'Status', type: 'select', required: true, options: CONTRACT_STATUS },
      { key: 'start_date', label: 'Início', type: 'date', required: true },
      { key: 'end_date', label: 'Término', type: 'date', required: true, minFrom: 'start_date' },
    ],
    extras: {
      title: 'Opções avançadas',
      advanced: true,
      defsFor: () => CONTRACT_EXTRAS,
      allDefs: CONTRACT_EXTRAS,
    },
    card: (r, lk) => ({
      title: `Contrato #${r.id}`,
      subtitle: `${propLabel(lk, r.property_id)} · ${clientLabel(lk, r.client_id)}`,
      badge: labelOf(CONTRACT_STATUS, r.status),
      meta: [['Valor', brl(r.value)], ['Vigência', `${fmtDay(r.start_date)} → ${fmtDay(r.end_date)}`]],
    }),
    details: (r, lk) => [
      ['Imóvel', propLabel(lk, r.property_id)],
      ['Cliente', clientLabel(lk, r.client_id)],
      ['Valor', brl(r.value)],
      ['Status', labelOf(CONTRACT_STATUS, r.status)],
      ['Início', fmtDay(r.start_date)],
      ['Término', fmtDay(r.end_date)],
    ],
    toForm: r => ({
      property_id: String(r.property_id),
      client_id: String(r.client_id),
      value: moneyToInput(r.value),
      status: r.status,
      start_date: r.start_date.slice(0, 10),
      end_date: r.end_date.slice(0, 10),
    }),
    toPayload: v => {
      const value = parseMoney(v.value)
      if (!(value > 0)) fail('O valor mensal deve ser maior que zero.')
      if (v.end_date <= v.start_date) fail('A data de término deve ser depois da data de início.')
      return {
        property_id: Number(v.property_id),
        client_id: Number(v.client_id),
        value,
        status: v.status,
        start_date: `${v.start_date}T00:00:00`,
        end_date: `${v.end_date}T00:00:00`,
      }
    },
  },

  Serviços: {
    path: 'service',
    title: 'Serviços',
    subtitle: 'Consertos e manutenções dos seus imóveis.',
    newLabel: 'Novo serviço',
    statusOptions: SERVICE_STATUS,
    fields: [
      { key: 'property_id', label: 'Imóvel', type: 'relation', relation: 'property', required: true, wide: true },
      { key: 'name', label: 'Serviço', type: 'text', required: true, wide: true, placeholder: 'Troca de fechadura', maxLength: 120 },
      { key: 'description', label: 'Descrição', type: 'text', required: true, wide: true, placeholder: 'Fechadura da porta principal com defeito', maxLength: 300 },
      { key: 'value', label: 'Valor (R$)', type: 'money', required: true, placeholder: '250,00' },
      { key: 'status', label: 'Status', type: 'select', required: true, options: SERVICE_STATUS },
    ],
    card: (r, lk) => ({
      title: r.name,
      subtitle: propLabel(lk, r.property_id),
      badge: labelOf(SERVICE_STATUS, r.status),
      meta: [['Valor', brl(r.value)], ['Descrição', r.description]],
    }),
    details: (r, lk) => [
      ['Serviço', r.name],
      ['Imóvel', propLabel(lk, r.property_id)],
      ['Descrição', r.description],
      ['Valor', brl(r.value)],
      ['Status', labelOf(SERVICE_STATUS, r.status)],
    ],
    toForm: r => ({ property_id: String(r.property_id), name: r.name, description: r.description, value: moneyToInput(r.value), status: r.status }),
    toPayload: v => {
      const value = parseMoney(v.value)
      if (!(value > 0)) fail('O valor do serviço deve ser maior que zero.')
      return { property_id: Number(v.property_id), name: v.name.trim(), description: v.description.trim(), value, status: v.status }
    },
  },
}

// ======================================================================
// Peças visuais pequenas
// ======================================================================
const TOM: Record<string, Tom> = {
  Ativo: 'ok', Alugado: 'ok', Concluído: 'ok', Pendente: 'pend', 'Em andamento': 'pend', 'Em manutenção': 'pend', Vencido: 'vence',
}
function Badge({ label }: { label: string }) {
  return <Selo tom={TOM[label] ?? 'vago'}>{label}</Selo>
}

// Exportar / importar planilha Excel (Imóveis e Clientes)
function ExcelBar({ onImported }: { onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await task()
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const onFile = (file: File | undefined) =>
    file &&
    run(async () => {
      setResult(null)
      const res = await importSpreadsheet(file)
      setResult(res)
      if (res.clientes_criados || res.imoveis_criados) onImported()
    })

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1">
        <button disabled={busy} onClick={() => run(() => downloadFile('/excel/export', 'nidaris-dados.xlsx'))} className="botao botao-leve px-3">
          <ArrowDownToLine className="size-4.5" />Exportar Excel
        </button>
        <button disabled={busy} onClick={() => input.current?.click()} className="botao botao-leve px-3">
          <ArrowUpFromLine className="size-4.5" />Importar Excel
        </button>
        <button disabled={busy} onClick={() => run(() => downloadFile('/excel/template', 'nidaris-modelo-importacao.xlsx'))} className="botao botao-leve px-3">
          <FileSpreadsheet className="size-4.5" />Baixar modelo
        </button>
        {busy && <Loader2 className="size-4 animate-spin" />}
        <input ref={input} type="file" accept=".xlsx" hidden onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <div className="mt-3"><Erro>{error}</Erro></div>}
      {result && (
        <div className="painel mt-3 px-4 py-3 text-[15px]">
          <p>Importação concluída: {result.clientes_criados} cliente(s) e {result.imoveis_criados} imóvel(is) criados{result.ignorados ? `, ${result.ignorados} já existiam` : ''}{result.erros.length ? `, ${result.erros.length} linha(s) com erro:` : '.'}</p>
          {result.erros.length > 0 && (
            <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-telha">
              {result.erros.map(e => <li key={`${e.aba}-${e.linha}`}>{e.aba}, linha {e.linha}: {e.erro}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function EmptyState({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="painel grid min-h-64 place-content-center justify-items-center gap-4 px-6 text-center">
      <Emblema claro className="size-28" />
      <p className="serifa text-[28px]">{title}</p>
      {action}
    </div>
  )
}

function Carregando() {
  return <div className="painel h-72 animate-pulse" role="status"><span className="sr-only">Carregando</span></div>
}

function Pager({ data, onPage }: { data: Page<unknown>; onPage: (n: number) => void }) {
  return (
    <div className="mt-4 flex min-h-11 items-center justify-between text-[15px]">
      <span>{data.total} {data.total === 1 ? 'registro' : 'registros'}</span>
      {data.page_max > 1 && (
        <div className="flex items-center gap-2">
          <button disabled={data.page_atual <= 1} onClick={() => onPage(data.page_atual - 1)} className="icone" aria-label="Página anterior"><ChevronLeft className="size-5" /></button>
          <span>Página {data.page_atual} de {data.page_max}</span>
          <button disabled={data.page_atual >= data.page_max} onClick={() => onPage(data.page_atual + 1)} className="icone" aria-label="Próxima página"><ChevronRight className="size-5" /></button>
        </div>
      )}
    </div>
  )
}

// <dialog> nativo: prende o foco, fecha no Esc e devolve o foco a quem abriu.
function Modal({ title, topo, onClose, children }: { title: string; topo?: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) {
      d.showModal()
      // formulário: foco no primeiro campo; detalhes: na própria janela
      ;(d.querySelector<HTMLElement>('form input, form select') ?? d).focus()
    }
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onPointerDown={e => e.target === e.currentTarget && onClose()} className="max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl bg-cal outline-none">
      {topo}
      <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
        <h2 className="serifa text-[34px]">{title}</h2>
        <button onClick={onClose} className="icone -mr-2" aria-label="Fechar"><X className="size-5" /></button>
      </div>
      {children}
    </dialog>
  )
}

// ======================================================================
// Dados auxiliares: imóveis e clientes (para mostrar nomes e preencher selects)
// ======================================================================
function useLookups(): Lookups {
  const [lk, setLk] = useState<Lookups>({ properties: [], clients: [] })
  useEffect(() => {
    let off = false
    Promise.all([
      api<Page<Row>>('/property/get/all', { query: { limit: 100 } }),
      api<Page<Row>>('/client/get/all', { query: { limit: 100 } }),
    ])
      .then(([p, c]) => !off && setLk({ properties: p.items, clients: c.items }))
      .catch(() => {})
    return () => {
      off = true
    }
  }, [])
  return lk
}

// ======================================================================
// Notas
// ======================================================================
const COR_NOTA: Record<NoteEntityType, string> = { property: 'bg-pessego', client: 'bg-verdete', contract: 'bg-cal', service: 'bg-linha' }

function NoteItem({ note, onChanged, showEntity }: { note: Note; onChanged: () => void; showEntity?: boolean }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note.content)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (!draft.trim()) return
    try {
      await api(`/note/update/put/${note.id}`, { method: 'PUT', json: { content: draft.trim() } })
      setEditing(false)
      onChanged()
    } catch (e) {
      setError(errMsg(e))
    }
  }

  async function remove() {
    if (!window.confirm('Excluir esta nota?')) return
    try {
      await api(`/note/delete/${note.id}`, { method: 'DELETE' })
      onChanged()
    } catch (e) {
      setError(errMsg(e))
    }
  }

  return (
    <article className={`flex flex-col justify-between rounded-[4px_4px_22px_4px] p-5 ${showEntity ? COR_NOTA[note.entity_type] : 'bg-areia'}`}>
      <div>
        {editing ? (
          <textarea value={draft} onChange={e => setDraft(e.target.value)} className="campo min-h-24 py-2.5" aria-label="Texto da nota" />
        ) : (
          <p className={`whitespace-pre-wrap ${showEntity ? 'text-[18px] leading-snug' : ''}`}>{note.content}</p>
        )}
        {error && <div className="mt-2"><Erro>{error}</Erro></div>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[14px]">{showEntity && `${ENTITY_LABEL[note.entity_type]} #${note.entity_id}, `}{fmtDateTime(note.created_at)}</span>
        <div className="-mr-2 flex">
          {editing ? (
            <>
              <button onClick={() => { setEditing(false); setDraft(note.content) }} className="botao botao-leve px-3">Cancelar</button>
              <button onClick={save} className="botao botao-leve px-3">Salvar</button>
            </>
          ) : (
            <>
              <button onClick={() => setEditing(true)} className="icone text-tinta" aria-label="Editar nota"><FilePenLine className="size-4.5" /></button>
              <button onClick={remove} className="icone text-tinta" aria-label="Excluir nota"><Trash2 className="size-4.5" /></button>
            </>
          )}
        </div>
      </div>
    </article>
  )
}

function RecordNotes({ type, id }: { type: NoteEntityType; id: number }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api<Page<Note>>(`/note/get/entity/${type}/${id}`, { query: { limit: 100 } })
      .then(r => setNotes(r.items))
      .catch(e => setError(errMsg(e)))
  }, [type, id])
  useEffect(load, [load])

  async function add() {
    if (!draft.trim()) return
    try {
      await api('/note/register', { method: 'POST', json: { entity_type: type, entity_id: id, content: draft.trim() } })
      setDraft('')
      setError(null)
      load()
    } catch (e) {
      setError(errMsg(e))
    }
  }

  return (
    <div className="mx-6 border-t border-linha py-5">
      <h3 className="mb-3 font-semibold">Notas</h3>
      <div className="flex flex-col gap-3">
        {notes.length === 0 && <p className="text-cinza">Nenhuma nota ainda.</p>}
        {notes.map(n => <NoteItem key={n.id} note={n} onChanged={load} />)}
      </div>
      {error && <div className="mt-3"><Erro>{error}</Erro></div>}
      <div className="mt-4 flex gap-2">
        <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} placeholder="Escreva uma nota" aria-label="Nova nota" className="campo" />
        <button onClick={add} className="botao botao-linha">Adicionar</button>
      </div>
    </div>
  )
}

export function NotesPage() {
  const [type, setType] = useState('')
  const [pageNum, setPageNum] = useState(1)
  const [data, setData] = useState<Page<Note> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let off = false
    api<Page<Note>>('/note/get/all', { query: { page: pageNum, limit: PAGE_SIZE, entity_type: type || undefined } })
      .then(res => {
        if (off) return
        if (res.items.length === 0 && pageNum > 1) return setPageNum(pageNum - 1)
        setData(res)
        setError(null)
      })
      .catch(e => !off && setError(errMsg(e)))
    return () => {
      off = true
    }
  }, [type, pageNum, reload])

  return (
    <>
      <Titulo sub="Para criar uma nota, abra um imóvel, cliente, contrato ou serviço.">Notas</Titulo>
      <div className="mb-5">
        <select value={type} onChange={e => { setType(e.target.value); setPageNum(1) }} className="campo w-auto" aria-label="Filtrar por tipo">
          <option value="">Todos os tipos</option>
          {(Object.keys(ENTITY_LABEL) as NoteEntityType[]).map(t => <option key={t} value={t}>{ENTITY_LABEL[t]}</option>)}
        </select>
      </div>
      {error && <Erro>{error}</Erro>}
      {!data ? <Carregando /> : data.items.length === 0 ? <EmptyState title="Nenhuma nota encontrada" /> : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map(n => <NoteItem key={n.id} note={n} showEntity onChanged={() => setReload(r => r + 1)} />)}
          </div>
          <Pager data={data} onPage={setPageNum} />
        </>
      )}
    </>
  )
}

// ======================================================================
// Formulário (criar / editar)
// ======================================================================
function FormField({ f, name, values, set, options }: { f: FieldDef; name: string; values: Values; set: (key: string, value: string) => void; options: Option[] }) {
  const value = values[name] ?? ''
  const isSelect = f.type === 'select' || f.type === 'relation'
  const inputMode = f.type === 'money' || f.type === 'int' || f.mask === 'cpf' || f.mask === 'cep' ? 'numeric' : f.type === 'decimal' ? 'decimal' : f.mask === 'phone' ? 'tel' : undefined
  return (
    <label className={`flex flex-col gap-1.5 text-[15px] ${f.wide ? 'sm:col-span-2' : ''}`}>
      <span className="font-semibold">{f.label}{!f.required && !f.hint && <span className="font-normal text-cinza"> (opcional)</span>}</span>
      {isSelect ? (
        <select required={f.required} value={value} onChange={e => set(name, e.target.value)} className="campo">
          {f.type === 'relation' && <option value="">Selecione</option>}
          {f.optional && <option value="">Não definido</option>}
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input
          required={f.required}
          type={f.type === 'email' ? 'email' : f.type === 'date' ? 'date' : 'text'}
          inputMode={inputMode}
          placeholder={f.placeholder}
          maxLength={f.maxLength}
          min={f.type === 'date' && f.minFrom ? values[f.minFrom] || undefined : undefined}
          autoComplete="off"
          value={value}
          onChange={e => set(name, applyMask(f, e.target.value))}
          className="campo"
        />
      )}
      {f.hint && <span className="text-[14px] text-cinza">{f.hint}</span>}
      {f.type === 'relation' && options.length === 0 && (
        <span className="text-[14px] font-semibold text-telha">Cadastre {f.relation === 'property' ? 'um imóvel' : 'um cliente'} primeiro.</span>
      )}
    </label>
  )
}

function FormModal({ def, row, lookups, onClose, onSaved }: { def: ResourceDef; row: Row | null; lookups: Lookups; onClose: () => void; onSaved: () => void }) {
  const [values, setValues] = useState<Values>(() => {
    if (row) return { ...def.toForm(row), ...(def.extras ? extrasToForm(row.extra_data, def.extras.allDefs) : {}) }
    return Object.fromEntries(def.fields.map(f => [f.key, f.type === 'select' ? f.options![0].value : '']))
  })
  // "Opções avançadas" começa aberto só se o registro já tiver algum extra salvo
  const [showAdvanced, setShowAdvanced] = useState(() => !!row && !!def.extras?.advanced && Object.keys(extrasToForm(row.extra_data, def.extras.allDefs)).length > 0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (key: string, value: string) => setValues(prev => ({ ...prev, [key]: value }))

  const optionsFor = (f: FieldDef): Option[] =>
    f.type === 'select'
      ? f.options!
      : f.relation === 'property'
        ? lookups.properties.map(p => ({ value: String(p.id), label: p.address }))
        : lookups.clients.map(c => ({ value: String(c.id), label: c.name }))

  const extraDefs = def.extras?.defsFor(values) ?? []

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const payload = def.toPayload(values, row)
      // extra_data: o contrato exige a chave no schema do backend, então sempre enviamos (null quando vazio)
      if (def.extras) payload.extra_data = buildExtra(values, def.extras, row?.extra_data)
      if (row) await api(`/${def.path}/update/put/${row.id}`, { method: 'PUT', json: payload })
      else await api(`/${def.path}/register`, { method: 'POST', json: payload })
      onSaved()
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={row ? `Editar ${def.title.toLowerCase()}` : def.newLabel} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
          {def.fields.map(f => <FormField key={f.key} f={f} name={f.key} values={values} set={set} options={f.type === 'select' || f.type === 'relation' ? optionsFor(f) : []} />)}
        </div>

        {def.extras && extraDefs.length > 0 && (
          <div className="mx-6 border-t border-linha py-4">
            {def.extras.advanced ? (
              <button type="button" onClick={() => setShowAdvanced(s => !s)} aria-expanded={showAdvanced} className="flex w-full items-center justify-between py-1 text-left font-semibold">
                <span>{def.extras.title} <span className="ml-1 font-normal text-cinza">(opcional)</span></span>
                <ChevronDown className={`size-4 transition ${showAdvanced ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              <p className="font-semibold">{def.extras.title} <span className="ml-1 font-normal text-cinza">(opcional, muda conforme o tipo)</span></p>
            )}
            {(!def.extras.advanced || showAdvanced) && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {extraDefs.map(f => <FormField key={f.key} f={f} name={`x_${f.key}`} values={values} set={set} options={f.options ?? []} />)}
              </div>
            )}
          </div>
        )}

        {error && <div className="px-6"><Erro>{error}</Erro></div>}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-linha bg-cal px-6 py-4">
          <button type="button" onClick={onClose} className="botao botao-leve">Cancelar</button>
          <button type="submit" disabled={saving} className="botao botao-barro">
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            Salvar
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ======================================================================
// Página genérica (lista + filtros + paginação + criar/editar/excluir + detalhes)
// ======================================================================
export function ResourcePage({ page, data: tudo, initialStatus = '', openId, onChanged }: { page: ResourcePageKey; data: AppData | null; initialStatus?: string; openId?: number; onChanged: () => void }) {
  const def = RESOURCES[page]
  const lookups = useLookups()

  const [pageNum, setPageNum] = useState(1)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState(initialStatus)
  const [data, setData] = useState<Page<Row> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [form, setForm] = useState<{ row: Row | null } | null>(null)
  const [detail, setDetail] = useState<Row | null>(null)

  // veio de um clique na rua ou em "Para resolver": abre direto o registro
  useEffect(() => {
    if (!openId) return
    let off = false
    api<Row>(`/${def.path}/get/id/${openId}`).then(r => !off && setDetail(r)).catch(e => !off && setError(errMsg(e)))
    return () => {
      off = true
    }
  }, [def, openId])

  // espera o usuário parar de digitar antes de chamar a API
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search)
      setPageNum(1)
    }, 350)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    let off = false
    const query: Record<string, string | number | undefined> = { page: pageNum, limit: PAGE_SIZE, status: status || undefined }
    if (def.searchParam) query[def.searchParam] = debounced || undefined
    api<Page<Row>>(`/${def.path}/get/all`, { query })
      .then(res => {
        if (off) return
        if (res.items.length === 0 && pageNum > 1) return setPageNum(pageNum - 1) // apagou o último item da página
        setData(res)
        setError(null)
      })
      .catch(e => !off && setError(errMsg(e)))
    return () => {
      off = true
    }
  }, [def, pageNum, debounced, status, reload])

  async function remove(row: Row) {
    if (!window.confirm(`Excluir este registro? As notas ligadas a ele também serão removidas.`)) return
    try {
      await api(`/${def.path}/delete/${row.id}`, { method: 'DELETE' })
      setReload(r => r + 1)
      onChanged()
    } catch (e) {
      setError(errMsg(e))
    }
  }

  const novo = <button onClick={() => setForm({ row: null })} className="botao botao-barro"><Plus className="size-5" />{def.newLabel}</button>
  const acoes = (row: Row, nome: string) => (
    <>
      <button onClick={() => setForm({ row })} className="icone" aria-label={`Editar ${nome}`} title="Editar"><FilePenLine className="size-4.5" /></button>
      <button onClick={() => remove(row)} className="icone hover:text-telha" aria-label={`Excluir ${nome}`} title="Excluir"><Trash2 className="size-4.5" /></button>
    </>
  )

  return (
    <>
      <Titulo sub={def.subtitle} acao={novo}>{def.title}</Titulo>

      <div className="mb-5 flex flex-wrap items-start gap-3 empty:hidden">
        {def.searchParam && (
          <div className="relative min-w-60 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-cinza" />
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={def.searchPlaceholder} aria-label={def.searchPlaceholder} className="campo pl-11" />
          </div>
        )}
        {def.statusOptions && page !== 'Serviços' && (
          <select value={status} onChange={e => { setStatus(e.target.value); setPageNum(1) }} className="campo w-auto" aria-label="Filtrar por status">
            <option value="">Todos os status</option>
            {def.statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
        {(page === 'Imóveis' || page === 'Clientes') && <div className="sm:ml-auto"><ExcelBar onImported={() => { setReload(r => r + 1); onChanged() }} /></div>}
      </div>

      {error && <Erro>{error}</Erro>}

      {page === 'Serviços' ? (
        !tudo ? (
          !error && <Carregando />
        ) : tudo.services.length === 0 ? (
          <EmptyState title="Nenhum serviço cadastrado ainda" action={novo} />
        ) : (
          <Quadro data={tudo} onOpen={setDetail} acoes={s => acoes(s, s.name)} onChanged={onChanged} />
        )
      ) : !data ? (
        !error && <Carregando />
      ) : data.items.length === 0 ? (
        <EmptyState title={debounced || status ? 'Nada encontrado com esses filtros' : `Nenhum registro em ${def.title.toLowerCase()} ainda`} action={debounced || status ? undefined : novo} />
      ) : (
        <>
          {page === 'Contratos' ? (
            <LinhaDoTempo contratos={data.items as Contract[]} imovel={id => enderecoCurto(propLabel(lookups, id))} cliente={id => clientLabel(lookups, id)} onOpen={setDetail} acoes={c => acoes(c, `contrato ${c.id}`)} />
          ) : page === 'Imóveis' ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-y-9 pt-3 max-sm:grid-cols-2">
              {data.items.map(row => {
                const contrato = vigenteDe(tudo, row.id)
                const dias = contrato ? diasAte(contrato.end_date) : 0
                return (
                  <li key={row.id} className="group relative flex flex-col items-center text-center">
                    <span className="flex h-[176px] w-full items-end justify-center border-b-[3px] border-tinta px-2"><Fachada casa={row as { id: number; kind: string }} escala={0.88} className={`transition-transform duration-300 ease-sai group-hover:-translate-y-1 ${row.status === 'rented' ? '' : 'opacity-50'}`} /></span>
                    <button onClick={() => setDetail(row)} className="mt-3 line-clamp-2 px-1 font-semibold leading-snug after:absolute after:inset-0 group-hover:underline group-hover:underline-offset-4">{enderecoCurto(row.address)}</button>
                    <span className="mb-2 mt-0.5 text-[15px] text-cinza">{labelOf(KIND, row.kind)}{contrato && `, ${brl(contrato.value)}`}</span>
                    {contrato && dias <= 60 ? <Selo tom="vence">{dias === 0 ? 'Vence hoje' : `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`}</Selo> : <Badge label={labelOf(PROPERTY_STATUS, row.status)} />}
                    <span className="z-10 mt-1 flex">{acoes(row, row.address)}</span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <ul className="painel px-3 py-2">
              {data.items.map(row => {
                const c = def.card(row, lookups)
                return (
                  <li key={row.id} className="relative border-linha not-first:border-t">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg px-2 py-3 transition-colors hover:bg-areia/50">
                      <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-t-full rounded-b font-bold ${['bg-barro', 'bg-verdete', 'bg-pessego'][row.id % 3]}`}>{c.title[0]?.toUpperCase()}</span>
                      <button onClick={() => setDetail(row)} className="min-w-0 flex-[2_1_0] text-left after:absolute after:inset-0">
                        <span className="block truncate font-semibold">{c.title}</span>
                        <span className="block truncate text-[15px] text-cinza">{c.subtitle}</span>
                      </button>
                      {c.meta.map(([label, value]) => <span key={label} className="min-w-0 flex-1 truncate text-[15px] max-lg:hidden"><span className="sr-only">{label}: </span>{value}</span>)}
                      <span className="z-10 flex">{acoes(row, c.title)}</span>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <Pager data={data} onPage={setPageNum} />
        </>
      )}

      {form && (
        <FormModal
          def={def}
          row={form.row}
          lookups={lookups}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null)
            setDetail(null)
            setReload(r => r + 1)
            onChanged()
          }}
        />
      )}

      {detail && (
        <Modal
          title={page === 'Imóveis' ? enderecoCurto(detail.address) : page === 'Contratos' ? enderecoCurto(propLabel(lookups, detail.property_id)) : def.card(detail, lookups).title}
          topo={page === 'Imóveis' && <div className="escuro bg-petroleo"><div className="flex h-[200px] items-end justify-center"><Fachada casa={detail as { id: number; kind: string }} className="acesa" style={{ '--t': '23s', '--d': '4s' } as React.CSSProperties} /></div><div className="calcada h-8 border-t-4 border-tinta" /></div>}
          onClose={() => setDetail(null)}
        >
          <dl className="grid gap-x-6 px-6 pb-3 sm:grid-cols-2">
            {[...def.details(detail, lookups), ...describeExtras(detail.extra_data, def.extras, def.toForm(detail))].map(([label, value]) => (
              <div key={label} className="border-t border-linha py-3">
                <dt className="text-[14px] text-cinza">{label}</dt>
                <dd className="break-words font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <RecordNotes type={def.path} id={detail.id} />
          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-linha bg-cal px-6 py-4">
            <button onClick={() => setDetail(null)} className="botao botao-leve">Fechar</button>
            <button onClick={() => { setForm({ row: detail }); setDetail(null) }} className="botao botao-barro">Editar</button>
          </div>
        </Modal>
      )}
    </>
  )
}
