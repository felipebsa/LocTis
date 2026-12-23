'use client'

import { useMemo, useState } from 'react'
import { ArrowDownToLine } from 'lucide-react'
import { FinanceChart } from '@/components/finance-chart'
import { ImoveisPage } from '@/components/imoveis'
import { ImpostosPage } from '@/components/impostos'
import { Titulo } from '@/components/marca'
import { NotesPage, PROPERTY_STATUS, ResourcePage } from '@/components/resources'
import { useAuth } from '@/lib/auth'
import { emVigor, monthlySeries, type AppData } from '@/lib/dashboard'
import { brl } from '@/lib/format'

type PageKey = 'Imóveis' | 'Clientes' | 'Contratos' | 'Serviços' | 'Notas' | 'Impostos' | 'Relatórios' | 'Configurações'

const STATUS_COLOR: Record<string, string> = { available: 'bg-linha', rented: 'bg-petroleo', maintenance: 'bg-aviso', inactive: 'bg-cinza' }

type PeriodKey = '6' | '12' | 'year'
const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: '6', label: 'Últimos 6 meses' },
  { value: '12', label: 'Últimos 12 meses' },
  { value: 'year', label: 'Este ano' },
]

// Receita = aluguéis marcados como recebidos, no mês a que se referem.
// Despesas = serviços (exceto cancelados) lançados no mês.
function ReportsPage({ data }: { data: AppData | null }) {
  const [period, setPeriod] = useState<PeriodKey>('6')
  const [propertyId, setPropertyId] = useState('')

  const pid = propertyId ? Number(propertyId) : undefined
  const months = period === 'year' ? new Date().getMonth() + 1 : Number(period)
  const series = useMemo(() => monthlySeries(data, months, pid), [data, months, pid])

  const revenue = series.reduce((sum, p) => sum + p.revenue, 0)
  const expenses = series.reduce((sum, p) => sum + p.expenses, 0)
  const vigentes = data?.contracts.filter(c => emVigor(c) && (!pid || c.property_id === pid)) ?? []
  const openServicesValue =
    data?.services.filter(s => (s.status === 'pending' || s.status === 'in_progress') && (!pid || s.property_id === pid)).reduce((sum, s) => sum + s.value, 0) ?? 0

  const statusCounts = PROPERTY_STATUS.map(s => ({ ...s, count: data?.properties.filter(p => p.status === s.value).length ?? 0 }))
  const totalProps = statusCounts.reduce((sum, s) => sum + s.count, 0)
  const exportCsv = () => {
    const money = (n: number) => n.toFixed(2).replace('.', ',')
    const rows = [['Mês', 'Aluguéis recebidos', 'Despesas com serviços', 'Resultado'], ...series.map(p => [p.label, money(p.revenue), money(p.expenses), money(p.revenue - p.expenses)])]
    const csv = '﻿' + rows.map(r => r.join(';')).join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = 'relatorio-nidaris.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const linhas: [string, string][] = [
    ['Aluguéis recebidos', brl(revenue)],
    ['Gastos com serviços', brl(expenses)],
    ['Serviços em aberto', brl(openServicesValue)],
    ['Contratos em vigor', String(vigentes.length)],
    ['Aluguel por mês em contrato', brl(vigentes.reduce((sum, c) => sum + c.value, 0))],
  ]

  return (
    <>
      <Titulo sub="Aluguéis marcados como recebidos, menos os gastos com serviços. O IPTU e o condomínio pagos junto ficam de fora." acao={<button onClick={exportCsv} disabled={!data} className="botao botao-linha"><ArrowDownToLine className="size-4.5" />Baixar planilha</button>}>Relatórios</Titulo>
      <div className="mb-5 flex flex-wrap gap-3">
        <select value={period} onChange={e => setPeriod(e.target.value as PeriodKey)} className="campo w-auto" aria-label="Período">
          {PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <select value={propertyId} onChange={e => setPropertyId(e.target.value)} className="campo w-auto max-w-full sm:max-w-xs" aria-label="Imóvel">
          <option value="">Todos os imóveis</option>
          {data?.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      <div className="painel grid gap-x-12 gap-y-6 p-6 xl:grid-cols-[320px_1fr]">
        <div>
          <h2 className="font-semibold">Resultado do período</h2>
          <p className="mt-1 text-[34px] font-semibold tracking-[-0.02em] tabular-nums">{data ? brl(revenue - expenses) : '—'}</p>
          <dl className="mt-4">
            {linhas.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-t border-linha py-2.5"><dt className="text-cinza">{label}</dt><dd className="font-semibold tabular-nums">{data ? value : '—'}</dd></div>)}
          </dl>
        </div>
        <div><FinanceChart series={series} /></div>
      </div>

      <section className="painel mt-6 p-6">
        <h2 className="font-semibold">Como estão os imóveis</h2>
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
      <dl className="painel max-w-xl px-6 py-2">
        {[['Nome', user?.name], ['E-mail', user?.email]].map(([label, value]) => (
          <div key={label} className="border-linha py-4 not-first:border-t"><dt className="text-[15px] text-cinza">{label}</dt><dd className="break-words font-semibold">{value}</dd></div>
        ))}
      </dl>
    </>
  )
}

export function ManagementPage({ page, data, openId, resetKey, onChanged, onImovel }: { page: PageKey; data: AppData | null; openId?: number; resetKey: number; onChanged: () => void; onImovel: (id: number) => void }) {
  if (page === 'Notas') return <NotesPage />
  if (page === 'Impostos') return <ImpostosPage data={data} onChanged={onChanged} />
  if (page === 'Relatórios') return <ReportsPage data={data} />
  if (page === 'Configurações') return <SettingsPage />
  if (page === 'Imóveis') return <ImoveisPage key={resetKey} data={data} onChanged={onChanged} onImovel={onImovel} />
  return <ResourcePage key={`${page}-${resetKey}`} page={page} data={data} openId={openId} onChanged={onChanged} />
}

export type { PageKey }
