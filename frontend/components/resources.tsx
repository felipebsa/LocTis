'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, FilePenLine, FileSpreadsheet, Loader2, MessageCircle, Plus, Search, Trash2 } from 'lucide-react'
import { ListaArea, type Item } from '@/components/lista'
import { Carregando, Emblema, Erro, PRIORIDADES, Selo, Titulo, type Tom } from '@/components/marca'
import { Modal } from '@/components/modal'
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
import { diasAte, prazo, renovado, type AppData, type Property } from '@/lib/dashboard'
import { useGuardado } from '@/lib/guardado'
import { guardar } from '@/lib/guardar'
import { usePainel } from '@/lib/painel'

// ======================================================================
// Tipos e helpers
// ======================================================================
export type ResourcePageKey = 'Imóveis' | 'Clientes' | 'Contratos' | 'Serviços'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>
type Option = { value: string; label: string }
type Values = Record<string, string>
type Lookups = Pick<AppData, 'properties' | 'clients' | 'columns'>

type FieldDef = {
  key: string
  label: string
  type: 'text' | 'email' | 'money' | 'int' | 'decimal' | 'date' | 'select' | 'relation'
  required?: boolean
  optional?: boolean // select que aceita ficar "Não definido"
  options?: Option[]
  relation?: 'property' | 'client' | 'column'
  semOpcao?: string // relation: nome da escolha vazia, quando ela é permitida
  avancado?: boolean // fica em "Opções avançadas", fechada até alguém abrir
  wide?: boolean
  hint?: string
  placeholder?: string
  maxLength?: number
  mask?: 'cpf' | 'cep' | 'phone'
  min?: number // int: valor mínimo
  max?: number // int: valor máximo
  sugestoes?: boolean // text: sugere os condomínios já cadastrados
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
  details: (row: Row, lk: Lookups) => [string, string][]
  toForm: (row: Row) => Values
  toPayload: (values: Values, original?: Row | null) => Record<string, unknown> // lança Error com a mensagem de validação
}

const PAGE_SIZE = 12

export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Condomínios a partir dos imóveis: nomes que só mudam em acento ou maiúscula são o mesmo.
export type Condominio = { chave: string; nome: string; unidades: Property[] }
export function condominiosDe(properties: Property[]): Condominio[] {
  const grupos = new Map<string, Condominio>()
  for (const p of properties) {
    if (!p.condominium) continue
    const chave = semAcento(p.condominium)
    if (!grupos.has(chave)) grupos.set(chave, { chave, nome: p.condominium, unidades: [] })
    grupos.get(chave)!.unidades.push(p)
  }
  return [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
}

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
export const PLURAL: Record<string, string> = { house: 'Casas', apartment: 'Apartamentos', commercial_unit: 'Salas comerciais', warehouse: 'Galpões' }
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
export const SERVICE_STATUS: Option[] = [
  { value: 'pending', label: 'Pendente' },
  { value: 'in_progress', label: 'Em andamento' },
  { value: 'completed', label: 'Concluído' },
  { value: 'cancelled', label: 'Cancelado' },
]
// Como cada registro é chamado fora da própria lista.
export function nomeDe(tipo: NoteEntityType, id: number, data: AppData): string {
  if (tipo === 'property') return propLabel(data, id)
  if (tipo === 'client') return clientLabel(data, id)
  if (tipo === 'service') return data.services.find(s => s.id === id)?.name ?? 'Serviço'
  const c = data.contracts.find(k => k.id === id)
  return c ? `${propLabel(data, c.property_id)}, ${clientLabel(data, c.client_id)}` : 'Contrato'
}

export const ENTITY_LABEL: Record<NoteEntityType, string> = { property: 'Imóvel', client: 'Cliente', contract: 'Contrato', service: 'Serviço' }

export const propLabel = (lk: Lookups, id: number | null) => id === null ? 'Sem imóvel' : lk.properties.find(p => p.id === id)?.name ?? 'Imóvel arquivado'
export const clientLabel = (lk: Lookups, id: number) => lk.clients.find(c => c.id === id)?.name ?? 'Cliente arquivado'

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
    { key: 'condominio', label: 'Taxa do condomínio (R$)', type: 'money', placeholder: '450,00' },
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
    { key: 'numero', label: 'Número do galpão', type: 'text', placeholder: '3', maxLength: 10 },
    { key: 'area_m2', label: 'Área (m²)', type: 'decimal', placeholder: '850' },
    { key: 'docas', label: 'Quantidade de docas', type: 'int', placeholder: '4', maxLength: 2 },
  ],
}
const PROPERTY_EXTRAS_ALL: FieldDef[] = Object.values(KIND_EXTRAS).flat()

// "junto" soma o valor na cobrança do mês; "dono" desconta do aluguel no imposto de renda (backend/app/core/rent.py)
const QUEM_PAGA: Option[] = [
  { value: 'junto', label: 'Inquilino, junto com o aluguel' },
  { value: 'inquilino', label: 'Inquilino, direto' },
  { value: 'dono', label: 'Eu pago' },
]

const CONTRACT_EXTRAS: FieldDef[] = [
  { key: 'iptu', label: 'IPTU por mês (R$)', type: 'money', placeholder: '180,00' },
  { key: 'iptu_quem', label: 'Quem paga o IPTU', type: 'select', optional: true, options: QUEM_PAGA },
  { key: 'condominio', label: 'Condomínio por mês (R$)', type: 'money', placeholder: '450,00' },
  { key: 'condominio_quem', label: 'Quem paga o condomínio', type: 'select', optional: true, options: QUEM_PAGA },
  { key: 'dia_vencimento', label: 'Dia de vencimento do aluguel', type: 'int', placeholder: '10', maxLength: 2, min: 1, max: 31 },
  { key: 'taxa_administracao', label: 'Taxa de administração (%)', type: 'decimal', placeholder: '8' },
  { key: 'caucao', label: 'Caução (R$)', type: 'money', placeholder: '5.000,00' },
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
    rows.push([d.label, d.type === 'money' ? brl(Number(v)) : d.type === 'decimal' ? String(v).replace('.', ',') : labelOf(d.options ?? [], String(v))])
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

const PRIORIDADE: FieldDef = { key: 'priority', label: 'Prioridade', type: 'select', avancado: true, options: PRIORIDADES, hint: 'Alta e urgente aparecem primeiro nas listas e no Início.' }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// ======================================================================
// Definição de cada recurso (o que muda entre Imóveis, Clientes etc.)
// ======================================================================
const RESOURCES: Record<ResourcePageKey, ResourceDef> = {
  Imóveis: {
    path: 'property',
    title: 'Imóveis',
    subtitle: 'Onde fica, quem mora e em que situação está.',
    newLabel: 'Novo imóvel',
    fields: [
      { key: 'address', label: 'Endereço', type: 'text', required: true, wide: true, placeholder: 'Rua das Flores, 123 - Centro, São Paulo/SP', maxLength: 200 },
      { key: 'cep', label: 'CEP', type: 'text', required: true, mask: 'cep', placeholder: '01001-000', maxLength: 9, hint: '8 dígitos' },
      { key: 'kind', label: 'Tipo', type: 'select', required: true, options: KIND },
      { key: 'condominium', label: 'Condomínio ou prédio', type: 'text', wide: true, sugestoes: true, placeholder: 'Edifício Aurora', maxLength: 120, hint: 'Só se fizer parte de um. Imóveis com o mesmo nome ficam juntos.' },
      { key: 'status', label: 'Status', type: 'select', required: true, options: PROPERTY_STATUS },
      PRIORIDADE,
    ],
    extras: {
      title: 'Detalhes do imóvel',
      advanced: false,
      defsFor: v => KIND_EXTRAS[v.kind] ?? [],
      allDefs: PROPERTY_EXTRAS_ALL,
    },
    details: r => [
      ['Endereço', r.address],
      ['CEP', r.cep ? maskCep(r.cep) : '—'],
      ['Tipo', labelOf(KIND, r.kind)],
      ['Condomínio', r.condominium || '—'],
      ['Status', labelOf(PROPERTY_STATUS, r.status)],
      ['Prioridade', PRIORIDADES[r.priority].label],
    ],
    toForm: r => ({ address: r.address, cep: maskCep(r.cep), kind: r.kind, condominium: r.condominium ?? '', status: r.status, priority: String(r.priority) }),
    toPayload: v => {
      const address = v.address.trim()
      if (address.length < 5) fail('Informe o endereço completo (rua, número e cidade).')
      if (onlyDigits(v.cep).length !== 8) fail('CEP deve ter 8 dígitos. Ex.: 01001-000')
      return { address, cep: onlyDigits(v.cep), kind: v.kind, condominium: v.condominium.trim() || null, status: v.status, priority: Number(v.priority) }
    },
  },

  Clientes: {
    path: 'client',
    title: 'Clientes',
    subtitle: 'Quem aluga de você e como falar com cada um.',
    newLabel: 'Novo cliente',
    fields: [
      { key: 'name', label: 'Nome', type: 'text', required: true, wide: true, placeholder: 'Maria da Silva', maxLength: 120 },
      { key: 'cpf', label: 'CPF/CNPJ', type: 'text', required: true, mask: 'cpf', placeholder: '000.000.000-00', maxLength: 18, hint: 'CPF ou CNPJ' },
      { key: 'phone', label: 'Telefone', type: 'text', mask: 'phone', placeholder: '(11) 99999-8888', maxLength: 15, hint: 'Opcional' },
      { key: 'email', label: 'E-mail', type: 'email', wide: true, placeholder: 'maria@email.com', maxLength: 120, hint: 'Opcional' },
      PRIORIDADE,
    ],
    details: r => [['Nome', r.name], ['CPF/CNPJ', hideCpf(r.cpf)], ['Telefone', r.phone ? maskPhone(r.phone) : '—'], ['E-mail', r.email || '—'], ['Prioridade', PRIORIDADES[r.priority].label]],
    toForm: r => ({ name: r.name, cpf: maskCpf(r.cpf), phone: r.phone ? maskPhone(r.phone) : '', email: r.email ?? '', priority: String(r.priority) }),
    toPayload: v => {
      const name = v.name.trim()
      if (name.length < 2) fail('Informe o nome do cliente.')
      if (![11, 14].includes(onlyDigits(v.cpf).length)) fail('CPF deve ter 11 dígitos (Ex.: 123.456.789-00) ou CNPJ 14 dígitos.')
      const phone = onlyDigits(v.phone)
      if (phone && phone.length !== 10 && phone.length !== 11) fail('Telefone deve ter DDD + 8 ou 9 dígitos. Ex.: (11) 99999-8888')
      const email = v.email.trim()
      if (email && !EMAIL_RE.test(email)) fail('E-mail inválido. Ex.: maria@email.com')
      return { name, cpf: onlyDigits(v.cpf), phone: phone || null, email: email || null, priority: Number(v.priority) }
    },
  },

  Contratos: {
    path: 'contract',
    title: 'Contratos',
    subtitle: 'Quando cada um começa, quando acaba e quanto vale.',
    newLabel: 'Novo contrato',
    fields: [
      { key: 'property_id', label: 'Imóvel', type: 'relation', relation: 'property', required: true, wide: true },
      { key: 'client_id', label: 'Cliente', type: 'relation', relation: 'client', required: true, wide: true },
      { key: 'value', label: 'Valor mensal (R$)', type: 'money', required: true, placeholder: '2.500,00' },
      { key: 'status', label: 'Status', type: 'select', required: true, options: CONTRACT_STATUS },
      { key: 'start_date', label: 'Início', type: 'date', required: true },
      { key: 'end_date', label: 'Término', type: 'date', required: true, minFrom: 'start_date' },
      PRIORIDADE,
    ],
    extras: {
      title: 'IPTU, condomínio e outros detalhes',
      advanced: true,
      defsFor: () => CONTRACT_EXTRAS,
      allDefs: CONTRACT_EXTRAS,
    },
    details: (r, lk) => [
      ['Imóvel', propLabel(lk, r.property_id)],
      ['Cliente', clientLabel(lk, r.client_id)],
      ['Valor', brl(r.value)],
      ['Status', labelOf(CONTRACT_STATUS, r.status)],
      ['Início', fmtDay(r.start_date)],
      ['Término', fmtDay(r.end_date)],
      ['Prioridade', PRIORIDADES[r.priority].label],
    ],
    toForm: r => ({
      property_id: String(r.property_id),
      client_id: String(r.client_id),
      value: moneyToInput(r.value),
      status: r.status,
      start_date: r.start_date.slice(0, 10),
      end_date: r.end_date.slice(0, 10),
      priority: String(r.priority),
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
        priority: Number(v.priority),
      }
    },
  },

  Serviços: {
    path: 'service',
    title: 'Serviços e tarefas',
    subtitle: 'Consertos dos imóveis e tudo o mais que você precisa lembrar.',
    newLabel: 'Novo serviço ou tarefa',
    fields: [
      { key: 'name', label: 'O que precisa ser feito', type: 'text', required: true, wide: true, placeholder: 'Troca de fechadura', maxLength: 120 },
      { key: 'property_id', label: 'Imóvel', type: 'relation', relation: 'property', semOpcao: 'Sem imóvel', wide: true },
      { key: 'column_id', label: 'Coluna', type: 'relation', relation: 'column', required: true },
      { key: 'value', label: 'Valor (R$)', type: 'money', placeholder: '250,00' },
      { key: 'description', label: 'Descrição', type: 'text', wide: true, placeholder: 'Fechadura da porta principal com defeito', maxLength: 300 },
      PRIORIDADE,
      { key: 'due_date', label: 'Prazo', type: 'date', avancado: true },
    ],
    details: (r, lk) => [
      ['Imóvel', propLabel(lk, r.property_id)],
      ['Coluna', lk.columns.find(c => c.id === r.column_id)?.name ?? '—'],
      ['Valor', r.value ? brl(r.value) : '—'],
      ['Prioridade', PRIORIDADES[r.priority].label],
      ['Prazo', r.due_date ? fmtDay(r.due_date) : '—'],
      ['Descrição', r.description || '—'],
    ],
    toForm: r => ({ property_id: r.property_id === null ? '' : String(r.property_id), name: r.name, description: r.description, value: r.value ? moneyToInput(r.value) : '', column_id: String(r.column_id), priority: String(r.priority), due_date: r.due_date ?? '' }),
    toPayload: v => {
      if (!v.name.trim()) fail('Escreva o que precisa ser feito.')
      const value = v.value ? parseMoney(v.value) : 0
      if (!(value >= 0)) fail('Valor inválido. Ex.: 250,00')
      return { property_id: v.property_id ? Number(v.property_id) : null, name: v.name.trim(), description: v.description.trim(), value, column_id: Number(v.column_id), priority: Number(v.priority), due_date: v.due_date || null }
    },
  },
}

// ======================================================================
// Peças visuais pequenas
// ======================================================================
const TOM_IMOVEL: Record<string, Tom> = { rented: 'ok', available: 'aviso', maintenance: 'aviso', inactive: 'neutro' }
export const SeloImovel = ({ status }: { status: string }) => <Selo tom={TOM_IMOVEL[status] ?? 'neutro'}>{labelOf(PROPERTY_STATUS, status)}</Selo>

export function SeloContrato({ c, data }: { c: Contract; data: AppData }) {
  if (c.status !== 'active') return <Selo tom={c.status === 'pending' ? 'aviso' : 'neutro'}>{labelOf(CONTRACT_STATUS, c.status)}</Selo>
  if (diasAte(c.start_date) > 0) return <Selo tom="neutro">Começa em {fmtDay(c.start_date).slice(0, 5)}</Selo>
  const dias = diasAte(c.end_date)
  if (dias <= 60 && renovado(data, c)) return <Selo tom={dias < 0 ? 'neutro' : 'ok'}>Já renovado</Selo>
  return <Selo tom={dias < 0 ? 'atraso' : dias <= 60 ? 'aviso' : 'ok'}>{dias <= 60 ? prazo(c.end_date) : 'Ativo'}</Selo>
}

// Planilha com tudo: exporta de qualquer área; importa imóveis e clientes.
export function ExcelBar({ onImported }: { onImported?: () => void }) {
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
      if (res.clientes_criados || res.imoveis_criados) onImported?.()
    })

  return (
    <div className="mb-4">
      <div className="grid grid-cols-3 gap-2 md:flex md:items-center">
        <button disabled={busy} onClick={() => run(() => downloadFile('/excel/export', 'nidaris-dados.xlsx'))} className="botao botao-linha gap-1.5 px-2 md:px-3">
          <ArrowDownToLine className="size-4.5" /><span>Exportar<span className="max-md:sr-only"> Excel</span></span>
        </button>
        {onImported && <><button disabled={busy} onClick={() => input.current?.click()} className="botao botao-linha gap-1.5 px-2 md:px-3">
          <ArrowUpFromLine className="size-4.5" /><span>Importar<span className="max-md:sr-only"> Excel</span></span>
        </button>
        <button disabled={busy} onClick={() => run(() => downloadFile('/excel/template', 'nidaris-modelo-importacao.xlsx'))} className="botao botao-linha gap-1.5 px-2 md:px-3">
          <FileSpreadsheet className="size-4.5" /><span className="max-md:hidden">Baixar modelo</span><span className="md:hidden">Modelo</span>
        </button></>}
        {busy && <Loader2 className="size-4 animate-spin" />}
        <input ref={input} type="file" accept=".xlsx" hidden onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <div className="mt-3"><Erro>{error}</Erro></div>}
      {result && (
        <div className="painel mt-3 px-4 py-3 text-[.9375rem]">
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

export function EmptyState({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="painel grid min-h-64 place-content-center justify-items-center gap-4 px-6 py-8 text-center">
      <Emblema className="size-24" />
      <p className="text-[1.125rem] font-semibold">{title}</p>
      {sub && <p className="-mt-2 max-w-md text-cinza">{sub}</p>}
      {action}
    </div>
  )
}

export function Pager({ total, pagina, paginas, onPage }: { total: number; pagina: number; paginas: number; onPage: (n: number) => void }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 text-[.875rem] text-cinza">
      <span>{total} {total === 1 ? 'registro' : 'registros'}</span>
      {paginas > 1 && (
        <nav aria-label="Páginas" className="flex items-center gap-1">
          <button disabled={pagina <= 1} onClick={() => onPage(pagina - 1)} className="icone" aria-label="Página anterior"><ChevronLeft className="size-5" /></button>
          <span className="tabular-nums">Página {pagina} de {paginas}</span>
          <button disabled={pagina >= paginas} onClick={() => onPage(pagina + 1)} className="icone" aria-label="Próxima página"><ChevronRight className="size-5" /></button>
        </nav>
      )}
    </div>
  )
}

// ======================================================================
// Notas
// ======================================================================
function NoteItem({ note, onChanged, showEntity }: { note: Note; onChanged: () => void; showEntity?: boolean }) {
  const { data, abrir } = usePainel()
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
    try {
      await guardar('trash', [{ type: 'note', id: note.id }], data, onChanged)
    } catch (e) {
      setError(errMsg(e))
    }
  }

  return (
    <article className={`flex flex-col justify-between rounded-lg p-4 ${showEntity ? 'border border-linha bg-cartao' : 'bg-papel'}`}>
      <div className="min-w-0">
        {showEntity && data && (
          <button onClick={() => abrir(note.entity_type, note.entity_id)} className="-mx-2 -mt-2 mb-1.5 flex min-h-10 max-w-[calc(100%+1rem)] items-center gap-1.5 rounded-lg px-2 text-left font-semibold text-destaque hover:bg-suave">
            <span className="min-w-0"><span className="block truncate">{nomeDe(note.entity_type, note.entity_id, data)}</span><span className="block text-[.875rem] font-normal text-cinza">{ENTITY_LABEL[note.entity_type]}</span></span><ArrowUpRight className="ml-auto size-4 shrink-0" />
          </button>
        )}
        {editing ? (
          <textarea value={draft} onChange={e => setDraft(e.target.value)} className="campo min-h-24 py-2.5" aria-label="Texto da nota" />
        ) : (
          <p className="whitespace-pre-wrap break-words">{note.content}</p>
        )}
        {error && <div className="mt-2"><Erro>{error}</Erro></div>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[.875rem]">{fmtDateTime(note.created_at)}</span>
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

export function RecordNotes({ type, id }: { type: NoteEntityType; id: number }) {
  const { rev } = usePainel()
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api<Page<Note>>(`/note/get/entity/${type}/${id}`, { query: { limit: 100 } })
      .then(r => setNotes([...r.items].reverse())) // a mais nova primeiro
      .catch(e => setError(errMsg(e)))
  }, [type, id])
  useEffect(load, [load, rev])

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
        {notes?.length === 0 && <p className="text-cinza">Nenhuma nota ainda.</p>}
        {notes?.map(n => <NoteItem key={n.id} note={n} onChanged={load} />)}
      </div>
      {error && <div className="mt-3"><Erro>{error}</Erro></div>}
      <div className="mt-4 flex gap-2">
        <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} placeholder="Escreva uma nota" aria-label="Nova nota" className="campo" />
        <button onClick={add} className="botao botao-linha">Adicionar</button>
      </div>
    </div>
  )
}

const NOTAVEIS: { tipo: NoteEntityType; pagina: string; lista: (d: AppData) => { id: number }[] }[] = [
  { tipo: 'property', pagina: 'Imóvel', lista: d => d.properties },
  { tipo: 'client', pagina: 'Cliente', lista: d => d.clients },
  { tipo: 'contract', pagina: 'Contrato', lista: d => d.contracts },
  { tipo: 'service', pagina: 'Serviço ou tarefa', lista: d => d.services },
]

function NovaNota({ data, onClose, onSaved }: { data: AppData; onClose: () => void; onSaved: () => void }) {
  const [tipo, setTipo] = useState<NoteEntityType>('property')
  const [id, setId] = useState('')
  const [texto, setTexto] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const opcoes = useMemo(() => NOTAVEIS.find(n => n.tipo === tipo)!.lista(data).map(r => ({ id: r.id, nome: nomeDe(tipo, r.id, data) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })), [data, tipo])
  async function salvar(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api('/note/register', { method: 'POST', json: { entity_type: tipo, entity_id: Number(id), content: texto.trim() } })
      onSaved()
    } catch (err) {
      setError(errMsg(err))
      setSaving(false)
    }
  }
  return (
    <Modal title="Nova nota" onClose={onClose}>
      <form onSubmit={salvar} className="grid gap-4 px-6 pb-6 pt-2 sm:grid-cols-[10rem_1fr]">
        <label className="grid gap-1.5 text-[.875rem] font-semibold">Sobre<select value={tipo} onChange={e => { setTipo(e.target.value as NoteEntityType); setId('') }} className="campo font-normal">{NOTAVEIS.map(n => <option key={n.tipo} value={n.tipo}>{n.pagina}</option>)}</select></label>
        <label className="grid min-w-0 gap-1.5 text-[.875rem] font-semibold">Qual<select required value={id} onChange={e => setId(e.target.value)} className="campo font-normal"><option value="">Selecione</option>{opcoes.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></label>
        <label className="grid gap-1.5 text-[.875rem] font-semibold sm:col-span-2">Nota<textarea required value={texto} onChange={e => setTexto(e.target.value)} className="campo min-h-28 py-2.5 font-normal" /></label>
        {error && <div className="sm:col-span-2"><Erro>{error}</Erro></div>}
        <button disabled={saving || !texto.trim()} className="botao botao-principal justify-self-end sm:col-span-2">Salvar</button>
      </form>
    </Modal>
  )
}

export function NotesPage() {
  const { data: listas, rev, mudou } = usePainel()
  const [type, setType] = useGuardado('notas.tipo', '')
  const [search, setSearch] = useGuardado('notas.busca', '')
  const [termo, setTermo] = useState(search)
  const [pageNum, setPageNum] = useGuardado('notas.pagina', 1)
  const [data, setData] = useState<Page<Note> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nova, setNova] = useGuardado('notas.nova', false)

  // espera a pessoa parar de digitar antes de buscar
  useEffect(() => {
    const espera = setTimeout(() => setTermo(search), 250)
    return () => clearTimeout(espera)
  }, [search])
  useEffect(() => {
    let off = false
    api<Page<Note>>('/note/get/all', { query: { page: pageNum, limit: PAGE_SIZE, entity_type: type || undefined, search: termo.trim() || undefined } })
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
  }, [type, pageNum, termo, rev, setPageNum])

  const filtrando = !!type || !!termo.trim()
  const novo = <button onClick={() => setNova(true)} disabled={!listas} className="botao botao-principal"><Plus className="size-5" />Nova nota</button>
  return (
    <>
      <Titulo sub="Tudo o que você anotou, com o registro de cada uma." acao={novo}>Notas</Titulo>
      <div className="mb-5 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-cinza" />
          <input type="search" value={search} onChange={e => { setSearch(e.target.value); setPageNum(1) }} placeholder="Buscar nas notas" aria-label="Buscar nas notas" className="campo pl-10" />
        </div>
        <select value={type} onChange={e => { setType(e.target.value); setPageNum(1) }} className="campo sm:w-auto" aria-label="Filtrar por tipo">
          <option value="">Todos os tipos</option>
          {(Object.keys(ENTITY_LABEL) as NoteEntityType[]).map(t => <option key={t} value={t}>{ENTITY_LABEL[t]}</option>)}
        </select>
      </div>
      {error && <Erro>{error}</Erro>}
      {!data || !listas ? !error && <Carregando /> : data.items.length === 0 ? (
        filtrando ? <p className="painel px-5 py-8 text-center text-cinza">Nenhuma nota com esse filtro.</p> : <EmptyState title="Nenhuma nota ainda" sub="Anote combinados, cópias de chave, medidores. A nota também aparece na ficha do registro." action={novo} />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map(n => <NoteItem key={n.id} note={n} showEntity onChanged={mudou} />)}
          </div>
          <div className="mt-3"><Pager total={data.total} pagina={data.page_atual} paginas={data.page_max} onPage={setPageNum} /></div>
        </>
      )}
      {nova && listas && <NovaNota data={listas} onClose={() => setNova(false)} onSaved={() => { setNova(false); mudou() }} />}
    </>
  )
}

// ======================================================================
// Formulário (criar / editar)
// ======================================================================
function FormField({ f, name, values, set, options, onCriar }: { f: FieldDef; name: string; values: Values; set: (key: string, value: string) => void; options: Option[]; onCriar?: () => void }) {
  const value = values[name] ?? ''
  const isSelect = f.type === 'select' || f.type === 'relation'
  const inputMode = f.type === 'money' || f.type === 'int' || f.mask === 'cpf' || f.mask === 'cep' ? 'numeric' : f.type === 'decimal' ? 'decimal' : f.mask === 'phone' ? 'tel' : undefined
  return (
    <label className={`flex flex-col gap-1.5 text-[.875rem] ${f.wide ? 'sm:col-span-2' : ''}`}>
      <span className="font-semibold">{f.label}{!f.required && !f.hint && <span className="font-normal text-cinza"> (opcional)</span>}</span>
      {isSelect ? (
        <select required={f.required} value={value} onChange={e => set(name, e.target.value)} className="campo">
          {f.type === 'relation' && f.relation !== 'column' && <option value="">{f.semOpcao ?? 'Selecione'}</option>}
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
          list={f.sugestoes ? 'condominios' : undefined}
          value={value}
          onChange={e => set(name, applyMask(f, e.target.value))}
          className="campo"
        />
      )}
      {f.hint && <span className="text-[.875rem] text-cinza">{f.hint}</span>}
      {onCriar && <button type="button" onClick={onCriar} className="-ml-1.5 inline-flex min-h-9 items-center gap-1 self-start rounded-md px-1.5 font-semibold text-destaque hover:bg-suave"><Plus className="size-4" />{f.relation === 'property' ? 'Cadastrar um imóvel novo' : 'Cadastrar um cliente novo'}</button>}
    </label>
  )
}

export function FormModal({ page, row, preset, detalhes = false, lookups, onClose, onSaved }: { page: ResourcePageKey; row: Row | null; preset?: Values; detalhes?: boolean; lookups: Lookups; onClose: () => void; onSaved: (salvo: Row) => void }) {
  const def = RESOURCES[page]
  const { mudou } = usePainel()
  const [values, setValues] = useState<Values>(() => {
    if (row) return { ...def.toForm(row), ...(def.extras ? extrasToForm(row.extra_data, def.extras.allDefs) : {}) }
    return { ...Object.fromEntries(def.fields.map(f => [f.key, f.key === 'priority' ? '1' : f.relation === 'column' ? String(lookups.columns.find(c => c.board === 'service')?.id ?? '') : f.type === 'select' ? f.options![0].value : ''])), ...preset }
  })
  // a parte opcional começa aberta se pedirem ou se o registro já tiver algum extra salvo
  const [showAdvanced, setShowAdvanced] = useState(() => detalhes || !!row && !!def.extras?.advanced && Object.keys(extrasToForm(row.extra_data, def.extras.allDefs)).length > 0)
  const [maisOpcoes, setMaisOpcoes] = useState(() => !!row && (row.priority !== undefined && row.priority !== 1 || !!row.due_date))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (key: string, value: string) => setValues(prev => ({ ...prev, [key]: value }))
  // imóvel ou cliente cadastrado sem sair deste formulário; já vem escolhido
  const [criando, setCriando] = useState<'property' | 'client' | null>(null)
  const [criados, setCriados] = useState<{ property: Option[]; client: Option[] }>({ property: [], client: [] })

  const optionsFor = (f: FieldDef): Option[] => {
    if (f.type === 'select') return f.options!
    if (f.relation === 'column') return lookups.columns.filter(c => c.board === 'service').map(c => ({ value: String(c.id), label: c.name }))
    const tipo = f.relation as 'property' | 'client'
    const lista = (tipo === 'property' ? lookups.properties : lookups.clients).map(x => ({ value: String(x.id), label: x.name }))
    return [...lista, ...criados[tipo].filter(c => !lista.some(l => l.value === c.value))].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { numeric: true }))
  }
  const campo = (f: FieldDef) => <FormField key={f.key} f={f} name={f.key} values={values} set={set} options={f.type === 'select' || f.type === 'relation' ? optionsFor(f) : []} onCriar={f.relation === 'property' || f.relation === 'client' ? () => setCriando(f.relation as 'property' | 'client') : undefined} />
  const avancados = def.fields.filter(f => f.avancado)

  const extraDefs = def.extras?.defsFor(values) ?? []

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const payload = def.toPayload(values, row)
      // extra_data: o contrato exige a chave no schema do backend, então sempre enviamos (null quando vazio)
      if (def.extras) payload.extra_data = buildExtra(values, def.extras, row?.extra_data)
      onSaved(row
        ? await api<Row>(`/${def.path}/update/put/${row.id}`, { method: 'PUT', json: payload })
        : await api<Row>(`/${def.path}/register`, { method: 'POST', json: payload }))
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={row ? def.newLabel.replace('Novo', 'Editar') : def.newLabel} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
          {def.fields.filter(f => !f.avancado).map(campo)}
        </div>

        <datalist id="condominios">{condominiosDe(lookups.properties).map(c => <option key={c.chave} value={c.nome} />)}</datalist>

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

        {avancados.length > 0 && (
          <div className="mx-6 border-t border-linha py-4">
            <button type="button" onClick={() => setMaisOpcoes(!maisOpcoes)} aria-expanded={maisOpcoes} className="flex w-full items-center justify-between py-1 text-left font-semibold">
              Opções avançadas<ChevronDown className={`size-4 transition ${maisOpcoes ? 'rotate-180' : ''}`} />
            </button>
            {maisOpcoes && <div className="mt-4 grid gap-4 sm:grid-cols-2">{avancados.map(campo)}</div>}
          </div>
        )}

        {error && <div className="px-6"><Erro>{error}</Erro></div>}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-linha bg-cartao px-6 py-3">
          <button type="button" onClick={onClose} className="botao botao-leve">Cancelar</button>
          <button type="submit" disabled={saving} className="botao botao-principal">
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            Salvar
          </button>
        </div>
      </form>
      {criando && (
        <FormModal
          page={criando === 'property' ? 'Imóveis' : 'Clientes'}
          row={null}
          lookups={lookups}
          onClose={() => setCriando(null)}
          onSaved={novo => {
            setCriados(c => ({ ...c, [criando]: [...c[criando], { value: String(novo.id), label: novo.name }] }))
            set(`${criando}_id`, String(novo.id))
            setCriando(null)
            mudou()
          }}
        />
      )}
    </Modal>
  )
}

// Todos os campos de um registro, para a ficha dele.
export const camposDe = (page: ResourcePageKey, row: Row, data: AppData): [string, string][] => {
  const def = RESOURCES[page]
  return [...def.details(row, data), ...describeExtras(row.extra_data, def.extras, def.toForm(row))]
}

export const linkWhatsApp = (phone: string, texto?: string) => `https://wa.me/55${onlyDigits(phone)}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`

// ======================================================================
// Páginas de lista: Clientes, Contratos e Serviços
// ======================================================================
export const POR_PAGINA = 20

type Aba = { value: string; label: string; passa: (i: Item) => boolean }
type Area = {
  busca: string
  padrao: string
  ordens: Option[]
  abas: (data: AppData) => Aba[]
  vazio: string
  itens: (data: AppData) => Item[]
}

const AREAS: Record<Exclude<ResourcePageKey, 'Imóveis'>, Area> = {
  Clientes: {
    busca: 'Buscar nome, telefone ou imóvel',
    padrao: 'De A a Z',
    ordens: [{ value: 'divida', label: 'Quem deve mais' }],
    vazio: 'Cadastre quem aluga de você. Depois, o contrato liga a pessoa ao imóvel.',
    abas: data => {
      const comContrato = new Set(data.contracts.filter(c => c.status === 'active').map(c => c.client_id))
      const devendo = new Set(data.atrasados.map(r => r.client_id))
      return [
        { value: '', label: 'Todos', passa: () => true },
        { value: 'com', label: 'Com contrato', passa: i => comContrato.has(i.row.id) },
        { value: 'devendo', label: 'Devendo', passa: i => devendo.has(i.row.id) },
        { value: 'sem', label: 'Sem contrato', passa: i => !comContrato.has(i.row.id) },
      ]
    },
    itens: data => data.clients
      .map(c => {
        const onde = [...new Set(data.contracts.filter(k => k.client_id === c.id && k.status === 'active').map(k => propLabel(data, k.property_id)))].join(', ')
        const divida = data.atrasados.filter(r => r.client_id === c.id).reduce((soma, r) => soma + r.value, 0)
        return {
          row: c, titulo: c.name, sub: onde || 'Sem contrato ativo', meio: c.phone ? maskPhone(c.phone) : c.email ?? '', valor: divida ? brl(divida) : undefined,
          selo: divida ? <Selo tom="atraso">Devendo</Selo> : undefined,
          acao: c.phone && <a href={linkWhatsApp(c.phone)} target="_blank" rel="noreferrer" className="botao botao-linha px-3" aria-label={`Abrir WhatsApp de ${c.name}`} title="WhatsApp"><MessageCircle className="size-4.5" /></a>,
          busca: `${c.name} ${c.phone ?? ''} ${c.cpf} ${c.email ?? ''} ${onde}`, ordem: { divida },
        }
      })
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')),
  },
  Contratos: {
    busca: 'Buscar imóvel ou cliente',
    padrao: 'Acaba primeiro',
    ordens: [{ value: 'valor', label: 'Maior aluguel' }],
    vazio: 'O contrato liga um cliente a um imóvel. Com ele, os aluguéis de cada mês aparecem sozinhos no Início.',
    abas: data => {
      const de = (i: Item) => i.row as Contract
      const encerrado = (c: Contract) => c.status === 'expired' || c.status === 'terminated' || (c.status === 'active' && diasAte(c.end_date) < 0 && renovado(data, c))
      return [
        { value: '', label: 'Ativos', passa: i => de(i).status === 'active' && !encerrado(de(i)) },
        { value: 'acabando', label: 'Acabam em 60 dias', passa: i => de(i).status === 'active' && diasAte(de(i).end_date) <= 60 && !renovado(data, de(i)) },
        { value: 'pendentes', label: 'Pendentes', passa: i => de(i).status === 'pending' },
        { value: 'encerrados', label: 'Encerrados', passa: i => encerrado(de(i)) },
        { value: 'todos', label: 'Todos', passa: () => true },
      ]
    },
    itens: data => [...data.contracts]
      .sort((a, b) => (a.status === 'active' && b.status === 'active' ? a.end_date.localeCompare(b.end_date) : Number(b.status === 'active') - Number(a.status === 'active') || b.end_date.localeCompare(a.end_date)))
      .map(c => ({
        row: c, titulo: propLabel(data, c.property_id), sub: clientLabel(data, c.client_id), meio: `${fmtDay(c.start_date)} a ${fmtDay(c.end_date)}`, valor: brl(c.value), selo: <SeloContrato c={c} data={data} />,
        busca: `${propLabel(data, c.property_id)} ${data.properties.find(p => p.id === c.property_id)?.address ?? ''} ${clientLabel(data, c.client_id)}`, ordem: { valor: c.value },
      })),
  },
  Serviços: {
    busca: 'Buscar serviço ou imóvel',
    padrao: 'Prazo mais perto',
    ordens: [{ value: 'valor', label: 'Maior valor' }],
    vazio: '',
    abas: () => {
      const de = (i: Item) => i.row as AppData['services'][number]
      const aberto = (i: Item) => ['pending', 'in_progress'].includes(de(i).status)
      return [
        { value: '', label: 'Todos', passa: () => true },
        { value: 'abertos', label: 'Em aberto', passa: aberto },
        { value: 'atrasados', label: 'Fora do prazo', passa: i => aberto(i) && !!i.prazo && diasAte(i.prazo) < 0 },
        { value: 'urgentes', label: 'Urgentes', passa: i => aberto(i) && i.row.priority === 3 },
      ]
    },
    itens: data => [...data.services]
      .sort((a, b) => (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || b.created_at.localeCompare(a.created_at))
      .map(s => {
        const imovel = s.property_id === null ? undefined : propLabel(data, s.property_id)
        const terminado = s.status === 'completed' || s.status === 'cancelled'
        return {
          row: s, titulo: s.name, sub: imovel ?? 'Sem imóvel', meio: s.due_date ? `Prazo ${fmtDay(s.due_date)}` : '', valor: s.value > 0 ? brl(s.value) : undefined, prazo: s.due_date, terminado,
          tipoSelo: 'coluna', selo: <Selo tom={s.status === 'completed' ? 'ok' : s.status === 'pending' ? 'aviso' : 'neutro'}>{data.columns.find(c => c.id === s.column_id)?.name}</Selo>,
          busca: `${s.name} ${s.description} ${imovel ?? ''}`, ordem: { valor: s.value },
        }
      }),
  },
}

export function Abas({ abas, atual, onMudar, rotulo = 'Filtrar' }: { abas: { value: string; label: string; n?: number }[]; atual: string; onMudar: (v: string) => void; rotulo?: string }) {
  return (
    <div className="mb-3 flex gap-1 overflow-x-auto border-b border-linha pb-2" role="group" aria-label={rotulo}>
      {abas.map(a => <button key={a.value} onClick={() => onMudar(a.value)} aria-pressed={atual === a.value} className="aba">{a.label}{a.n !== undefined && <> <span className="tabular-nums text-cinza">{a.n}</span></>}</button>)}
    </div>
  )
}

export function ResourcePage({ page }: { page: Exclude<ResourcePageKey, 'Imóveis'> }) {
  const { data, mudou, criar } = usePainel()
  const def = RESOURCES[page]
  const area = AREAS[page]
  const [aba, setAba] = useGuardado(`${def.path}.aba`, '')
  const [, setPagina] = useGuardado(`${def.path}.pagina`, 1)
  const itens = useMemo(() => (data ? area.itens(data) : []), [data, area])
  const abas = useMemo(() => (data ? area.abas(data).map(a => ({ ...a, itens: itens.filter(a.passa) })) : []), [data, area, itens])
  const atual = abas.find(a => a.value === aba) ?? abas[0]

  const novo = <button onClick={() => criar(page)} className="botao botao-principal"><Plus className="size-5" />{def.newLabel}</button>
  return (
    <>
      <Titulo sub={def.subtitle} acao={<span className="max-lg:hidden">{novo}</span>}>{def.title}</Titulo>
      {!data ? <Carregando /> : itens.length === 0 && page !== 'Serviços' ? (
        <>
          {page === 'Clientes' && <ExcelBar onImported={mudou} />}
          <EmptyState title={`Nenhum ${page === 'Clientes' ? 'cliente' : 'contrato'} ainda`} sub={area.vazio} action={novo} />
        </>
      ) : (
        <>
          <ExcelBar onImported={page === 'Clientes' ? mudou : undefined} />
          <Abas abas={abas.map(a => ({ ...a, n: a.itens.length }))} atual={atual.value} onMudar={v => { setAba(v); setPagina(1) }} />
          <ListaArea key={atual.value} tela={def.path} tipo={def.path} itens={atual.itens} padrao={area.padrao} ordens={area.ordens} busca={area.busca} filtrado={atual.value !== ''} vistaInicial={page === 'Serviços' ? 'quadro' : 'lista'} />
        </>
      )}
    </>
  )
}
