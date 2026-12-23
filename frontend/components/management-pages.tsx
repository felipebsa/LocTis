'use client'

import { useMemo, useState } from 'react'
import { ArrowDownToLine } from 'lucide-react'
import { FinanceChart } from '@/components/finance-chart'
import { Emblema, Erro, Titulo } from '@/components/marca'
import { NotesPage, PROPERTY_STATUS, ResourcePage } from '@/components/resources'
import { useAuth } from '@/lib/auth'
import { enderecoCurto, monthlySeries, useAppData, type AppData } from '@/lib/dashboard'
import { brl } from '@/lib/format'

type PageKey = 'Imóveis' | 'Clientes' | 'Contratos' | 'Serviços' | 'Notas' | 'Relatórios' | 'Configurações'

const STATUS_COLOR: Record<string, string> = { available: 'bg-pessego', rented: 'bg-verdete', maintenance: 'bg-barro', inactive: 'bg-cinza' }

type PeriodKey = '6' | '12' | 'year'
const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: '6', label: 'Últimos 6 meses' },
  { value: '12', label: 'Últimos 12 meses' },
  { value: 'year', label: 'Este ano' },
]

// Relatórios: tudo calculado dos seus contratos e serviços (o backend ainda não tem pagamentos).
// Receita = valor mensal dos contratos (ativos, vencidos ou encerrados) que cobrem o mês.
// Despesas = serviços (exceto cancelados) lançados no mês.
function ReportsPage() {
  const { data, error } = useAppData(true)
  const [period, setPeriod] = useState<PeriodKey>('6')
  const [propertyId, setPropertyId] = useState('')

  const pid = propertyId ? Number(propertyId) : undefined
  const months = period === 'year' ? new Date().getMonth() + 1 : Number(period)
  const series = useMemo(() => monthlySeries(data, months, pid), [data, months, pid])

  const revenue = series.reduce((sum, p) => sum + p.revenue, 0)
  const expenses = series.reduce((sum, p) => sum + p.expenses, 0)
  const activeContracts = data?.contracts.filter(c => c.status === 'active' && (!pid || c.property_id === pid)).length ?? 0
  const openServicesValue =
    data?.services.filter(s => (s.status === 'pending' || s.status === 'in_progress') && (!pid || s.property_id === pid)).reduce((sum, s) => sum + s.value, 0) ?? 0

  const statusCounts = PROPERTY_STATUS.map(s => ({ ...s, count: data?.properties.filter(p => p.status === s.value).length ?? 0 }))
  const totalProps = statusCounts.reduce((sum, s) => sum + s.count, 0)
  const exportCsv = () => {
    const money = (n: number) => n.toFixed(2).replace('.', ',')
    const rows = [['Mês', 'Receita contratada', 'Despesas com serviços', 'Resultado'], ...series.map(p => [p.label, money(p.revenue), money(p.expenses), money(p.revenue - p.expenses)])]
    const csv = '﻿' + rows.map(r => r.join(';')).join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = 'relatorio-nidaris.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const linhas: [string, string][] = [
    ['Aluguéis em contrato', brl(revenue)],
    ['Gastos com serviços', brl(expenses)],
    ['Serviços em aberto', brl(openServicesValue)],
    ['Contratos ativos', String(activeContracts)],
  ]

  return (
    <>
      <Titulo sub="Calculado a partir dos seus contratos e serviços." acao={<button onClick={exportCsv} disabled={!data} className="botao botao-linha"><ArrowDownToLine className="size-4.5" />Baixar planilha</button>}>Relatórios</Titulo>
      {error && <Erro>{error}</Erro>}
      <div className="mb-5 flex flex-wrap gap-3">
        <select value={period} onChange={e => setPeriod(e.target.value as PeriodKey)} className="campo w-auto" aria-label="Período">
          {PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <select value={propertyId} onChange={e => setPropertyId(e.target.value)} className="campo w-auto max-w-full sm:max-w-xs" aria-label="Imóvel">
          <option value="">Todos os imóveis</option>
          {data?.properties.map(p => <option key={p.id} value={p.id}>{enderecoCurto(p.address)}</option>)}
        </select>
      </div>

      <div className="painel grid gap-x-12 gap-y-6 p-6 xl:grid-cols-[320px_1fr]">
        <div>
          <h2 className="font-semibold">Resultado estimado</h2>
          <p className="serifa mt-1 text-[52px]">{data ? brl(revenue - expenses) : '—'}</p>
          <dl className="mt-4">
            {linhas.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-t border-linha py-2.5"><dt className="text-cinza">{label}</dt><dd className="font-semibold tabular-nums">{data ? value : '—'}</dd></div>)}
          </dl>
        </div>
        <div><FinanceChart series={series} /></div>
      </div>

      <section className="painel mt-6 p-6">
        <h2 className="serifa text-[30px]">Como estão os imóveis</h2>
        {totalProps === 0 ? (
          <p className="mt-2 text-cinza">Você ainda não tem imóveis cadastrados.</p>
        ) : (
          <>
            <div className="mt-4 flex h-10 gap-0.5 overflow-hidden rounded-md" aria-hidden="true">
              {statusCounts.filter(s => s.count > 0).map(s => <i key={s.value} className={STATUS_COLOR[s.value]} style={{ flex: s.count }} />)}
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
              {statusCounts.map(s => <li key={s.value} className="flex items-center gap-2"><i className={`size-3 rounded-[3px] ${STATUS_COLOR[s.value]}`} />{s.label} <b className="font-semibold">{s.count}</b></li>)}
            </ul>
          </>
        )}
      </section>
    </>
  )
}

// Configurações: nome e e-mail vêm da conta (somente leitura: o backend não tem rota de edição).
function SettingsPage() {
  const { user } = useAuth()
  return (
    <>
      <Titulo sub="Por enquanto, nome e e-mail não podem ser alterados.">Minha conta</Titulo>
      <div className="painel grid max-w-3xl overflow-hidden sm:grid-cols-[1fr_260px]">
      <dl className="px-6 py-2">
        {[['Nome', user?.name], ['E-mail', user?.email]].map(([label, value]) => (
          <div key={label} className="border-linha py-4 not-first:border-t"><dt className="text-[15px] text-cinza">{label}</dt><dd className="break-words text-[18px] font-semibold">{value}</dd></div>
        ))}
      </dl>
      <div className="grid place-items-center bg-petroleo p-8 max-sm:order-first"><Emblema className="size-36" /></div>
      </div>
    </>
  )
}

export function ManagementPage({ page, data, initialStatus, openId, resetKey = 0, onChanged }: { page: PageKey; data: AppData | null; initialStatus?: string; openId?: number; resetKey?: number; onChanged: () => void }) {
  if (page === 'Notas') return <NotesPage />
  if (page === 'Relatórios') return <ReportsPage />
  if (page === 'Configurações') return <SettingsPage />
  return <ResourcePage key={`${page}-${initialStatus ?? ''}-${resetKey}`} page={page} data={data} initialStatus={initialStatus} openId={openId} onChanged={onChanged} />
}

export type { PageKey }
