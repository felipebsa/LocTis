'use client'

import { useState } from 'react'
import { brl, brlCompact } from '@/lib/format'
import type { MonthPoint } from '@/lib/dashboard'

// Barras por mês: aluguéis em contrato (azul) e serviços (telha). Passe o mouse, toque ou use Tab para ver os valores.
export function FinanceChart({ series }: { series: MonthPoint[] }) {
  const [ativo, setAtivo] = useState<string | null>(null)
  const max = Math.max(0, ...series.flatMap(p => [p.revenue, p.expenses]))

  if (max === 0) {
    return (
      <div className="mt-5 grid h-48 place-content-center gap-1 rounded-lg border-[1.5px] border-dashed border-cinza/60 px-4 text-center">
        <p className="font-semibold">Nenhum valor neste período</p>
        <p className="text-[15px] text-cinza">Cadastre contratos e serviços para ver o gráfico.</p>
      </div>
    )
  }

  const altura = (value: number) => (value > 0 ? `${Math.max((value / max) * 100, 2)}%` : '0%')
  const ponto = series.find(p => p.key === ativo) ?? series[series.length - 1]

  return (
    <div className="mt-5">
      <dl className="flex flex-wrap gap-x-7 gap-y-1 text-[15px]" aria-live="polite">
        <div className="font-semibold capitalize">{ponto.label}</div>
        <div className="flex items-center gap-2"><i className="size-3 rounded-[3px] bg-azul" /><dt>Aluguéis</dt><dd className="font-semibold tabular-nums">{brl(ponto.revenue)}</dd></div>
        <div className="flex items-center gap-2"><i className="size-3 rounded-[3px] bg-telha" /><dt>Serviços</dt><dd className="font-semibold tabular-nums">{brl(ponto.expenses)}</dd></div>
      </dl>
      <div className="mt-4 flex gap-3">
        <div className="flex h-44 w-14 shrink-0 flex-col justify-between text-right text-[13px] text-cinza"><span>{brlCompact(max)}</span><span>R$ 0</span></div>
        <div className="flex min-w-0 flex-1" onPointerLeave={() => setAtivo(null)}>
          {series.map(point => (
            <button key={point.key} type="button" onPointerEnter={() => setAtivo(point.key)} onFocus={() => setAtivo(point.key)} onClick={() => setAtivo(point.key)} className="min-w-0 flex-1 cursor-default rounded-md" aria-label={`${point.label}: aluguéis ${brl(point.revenue)}, serviços ${brl(point.expenses)}`}>
              <span className={`flex h-44 items-end justify-center gap-0.5 border-b-2 border-tinta px-[12%] transition-colors ${point.key === ponto.key ? 'bg-areia/70' : ''}`}>
                <i className="max-w-9 flex-1 rounded-t bg-azul" style={{ height: altura(point.revenue) }} />
                <i className="max-w-9 flex-1 rounded-t bg-telha" style={{ height: altura(point.expenses) }} />
              </span>
              <span className="mt-1.5 block truncate text-center text-[13px] capitalize text-cinza">{point.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
