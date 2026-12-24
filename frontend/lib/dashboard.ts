'use client'

// lib/dashboard.ts: dados do locador e contas feitas no navegador.
// A página inicial usa a rota /dashboard, já com tudo calculado; as outras telas carregam as listas completas.

import { useEffect, useState } from 'react'
import { api, type Cartao, type Contract, type Dashboard, type NoteEntityType, type Page, type Payment, type Rent } from '@/lib/api'

export type Property = Cartao & {
  address: string
  condominium: string | null
  unit: string // como é chamado dentro do condomínio: "Apto 101, bloco A"
  name: string // nome curto das listas
  cep: string
  kind: string
  status: 'available' | 'rented' | 'maintenance' | 'inactive'
  extra_data: Record<string, unknown> | null
}
export type Client = Cartao & { name: string; cpf: string; email: string | null; phone: string | null }
export type Service = Cartao & {
  property_id: number | null // null: cartão livre do quadro
  column_id: number
  due_date: string | null
  name: string
  description: string
  value: number
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
}

// status só existe no quadro de serviços; nos outros a coluna apenas organiza
export type Column = { id: number; board: NoteEntityType; name: string; status: Service['status'] | null; position: number }

type Registros = { properties: Property[]; clients: Client[]; contracts: Contract[]; services: Service[] }
export type AppData = Registros & {
  columns: Column[]
  payments: Payment[]
  atrasados: Rent[]
  arquivados: Registros // fora das listas, mas ainda contam no que já aconteceu
}

const PAGE_LIMIT = 100 // máximo aceito pelo backend
const MAX_PAGES = 50

async function fetchAll<T>(path: string, extra: Record<string, string> = {}): Promise<T[]> {
  const first = await api<Page<T>>(path, { query: { ...extra, page: 1, limit: PAGE_LIMIT } })
  const items = [...first.items]
  const last = Math.min(first.page_max, MAX_PAGES)
  for (let page = 2; page <= last; page++) {
    items.push(...(await api<Page<T>>(path, { query: { ...extra, page, limit: PAGE_LIMIT } })).items)
  }
  return items
}

// refreshKey: mude o valor para buscar de novo
export function useAppData(enabled: boolean, refreshKey: unknown = 0) {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let off = false
    const todos = { include_archived: 'true' }
    Promise.all([
      api<Column[]>('/board/columns/all'),
      fetchAll<Property>('/property/get/all', todos),
      fetchAll<Client>('/client/get/all', todos),
      fetchAll<Contract>('/contract/get/all', todos),
      fetchAll<Service>('/service/get/all', todos),
      fetchAll<Payment>('/payment/get/all'),
      api<Dashboard>('/dashboard'),
    ])
      .then(([columns, properties, clients, contracts, services, payments, inicio]) => {
        if (off) return
        const separar = (guardado: boolean): Registros => {
          const daqui = <T extends Cartao>(lista: T[]) => lista.filter(x => (x.shelf !== null) === guardado)
          return { properties: daqui(properties), clients: daqui(clients), contracts: daqui(contracts), services: daqui(services) }
        }
        const atrasados = [...inicio.previous_late, ...inicio.rents.filter(r => r.status === 'late')]
        setData({ columns, payments, atrasados, ...separar(false), arquivados: separar(true) })
        setError(null)
      })
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => {
      off = true
    }
  }, [enabled, refreshKey])

  return { data, error }
}

// Em uso e arquivados juntos, para o que olha o passado (relatórios).
export function comArquivados(data: AppData): AppData {
  const { arquivados: a } = data
  return { ...data, properties: [...data.properties, ...a.properties], clients: [...data.clients, ...a.clients], contracts: [...data.contracts, ...a.contracts], services: [...data.services, ...a.services] }
}

// ---------- contratos ----------
const inicioDoDia = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).getTime()
// Dias de hoje até a data; negativo se ela já passou.
export const diasAte = (d: string) => Math.round((inicioDoDia(d) - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
// Valendo hoje: o status não muda sozinho no backend quando a data passa. O último dia conta.
export const emVigor = (c: Contract) => c.status === 'active' && c.shelf === null && diasAte(c.start_date) <= 0 && diasAte(c.end_date) >= 0
// Já existe o contrato seguinte do mesmo imóvel.
export const renovado = (data: AppData, c: Contract) => data.contracts.some(k => k.property_id === c.property_id && k.status === 'active' && k.start_date >= c.end_date)
// O que vale hoje; sem nenhum, o que ainda vai começar; por último, o que acabou e ninguém encerrou.
export function contratoAtivoDe(data: AppData | null, propertyId: number) {
  const ativos = (data?.contracts ?? []).filter(c => c.property_id === propertyId && c.status === 'active').sort((a, b) => a.end_date.localeCompare(b.end_date))
  return ativos.find(emVigor) ?? ativos.find(c => diasAte(c.start_date) > 0) ?? ativos.at(-1)
}

export function prazo(end: string) {
  const dias = diasAte(end)
  if (dias < 0) return 'Prazo acabou'
  return dias === 0 ? 'Vence hoje' : `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}
