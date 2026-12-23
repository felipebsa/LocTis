'use client'

// lib/dashboard.ts: dados do locador e contas feitas no navegador.
// A página inicial usa a rota /dashboard, já com tudo calculado; as outras telas carregam as listas completas.

import { useEffect, useState } from 'react'
import { api, type Contract, type Page, type Payment } from '@/lib/api'

export type Property = {
  id: number
  address: string
  condominium: string | null
  unit: string // como é chamado dentro do condomínio: "Apto 101, bloco A"
  name: string // nome curto das listas
  cep: string
  kind: string
  priority: number
  status: 'available' | 'rented' | 'maintenance' | 'inactive'
  extra_data: Record<string, unknown> | null
  created_at: string
}
export type Client = { id: number; name: string; cpf: string; email: string | null; phone: string | null; created_at: string }
export type Service = {
  id: number
  property_id: number | null // null: cartão livre do quadro
  column_id: number
  position: number | null // null enquanto ninguém arrastou
  priority: number
  due_date: string | null
  name: string
  description: string
  value: number
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
  created_at: string
}

export type Column = { id: number; name: string; status: Service['status']; position: number }

export type AppData = {
  columns: Column[]
  properties: Property[]
  clients: Client[]
  contracts: Contract[]
  services: Service[]
  payments: Payment[]
}

const PAGE_LIMIT = 100 // máximo aceito pelo backend
const MAX_PAGES = 50

async function fetchAll<T>(path: string): Promise<T[]> {
  const first = await api<Page<T>>(path, { query: { page: 1, limit: PAGE_LIMIT } })
  const items = [...first.items]
  const last = Math.min(first.page_max, MAX_PAGES)
  for (let page = 2; page <= last; page++) {
    items.push(...(await api<Page<T>>(path, { query: { page, limit: PAGE_LIMIT } })).items)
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
    Promise.all([
      api<Column[]>('/board/columns'),
      fetchAll<Property>('/property/get/all'),
      fetchAll<Client>('/client/get/all'),
      fetchAll<Contract>('/contract/get/all'),
      fetchAll<Service>('/service/get/all'),
      fetchAll<Payment>('/payment/get/all'),
    ])
      .then(([columns, properties, clients, contracts, services, payments]) => {
        if (off) return
        setData({ columns, properties, clients, contracts, services, payments })
        setError(null)
      })
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => {
      off = true
    }
  }, [enabled, refreshKey])

  return { data, error }
}

// ---------- contagens e vencimentos ----------
// Ativo e ainda não terminado: o status não muda sozinho no backend quando a data passa. O último dia conta.
export const emVigor = (c: Contract) => c.status === 'active' && new Date(c.end_date).getTime() + 86_400_000 > Date.now()

// ---------- contratos ----------
const inicioDoDia = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).getTime()
// Dias de hoje até a data; negativo se ela já passou.
export const diasAte = (d: string) => Math.round((inicioDoDia(d) - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
export const contratoAtivoDe = (data: AppData | null, propertyId: number) =>
  data?.contracts.filter(c => c.property_id === propertyId && c.status === 'active').sort((a, b) => a.end_date.localeCompare(b.end_date))[0]

export function prazo(end: string) {
  const dias = diasAte(end)
  if (dias < 0) return 'Prazo acabou'
  return dias === 0 ? 'Vence hoje' : `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}
