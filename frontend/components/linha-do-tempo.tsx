'use client'

import { Selo, type Tom } from '@/components/marca'
import type { Contract } from '@/lib/api'
import { diasAte } from '@/lib/dashboard'
import { brl, fmtDay } from '@/lib/format'

const MESES = 14 // janela visível: 2 meses para trás e 12 para a frente

const local = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`)

export function situacao(c: Contract): { tom: Tom; texto: string } {
  if (c.status === 'pending') return { tom: 'pend', texto: 'Pendente' }
  if (c.status === 'expired') return { tom: 'vago', texto: 'Vencido' }
  if (c.status === 'terminated') return { tom: 'vago', texto: 'Encerrado' }
  if (local(c.end_date).getTime() + 86_400_000 < Date.now()) return { tom: 'vence', texto: 'Prazo acabou' }
  const dias = diasAte(c.end_date)
  return dias <= 60 ? { tom: 'vence', texto: dias === 0 ? 'Vence hoje' : `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}` } : { tom: 'ok', texto: 'Ativo' }
}

// Cada contrato é uma faixa no calendário; a linha escura é hoje.
export function LinhaDoTempo({ contratos, imovel, cliente, onOpen, acoes }: { contratos: Contract[]; imovel: (id: number) => string; cliente: (id: number) => string; onOpen: (c: Contract) => void; acoes: (c: Contract) => React.ReactNode }) {
  const hoje = new Date()
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - 2, 1)
  const fim = new Date(inicio.getFullYear(), inicio.getMonth() + MESES, 1)
  const pos = (d: Date) => Math.min(100, Math.max(0, ((d.getTime() - inicio.getTime()) / (fim.getTime() - inicio.getTime())) * 100))
  const meses = Array.from({ length: MESES }, (_, i) => new Date(inicio.getFullYear(), inicio.getMonth() + i, 1))
  const grade = 'grid gap-x-5 lg:grid-cols-[230px_minmax(0,1fr)_128px_84px]'

  return (
    <div className="painel p-3 sm:p-4">
      <div className={`${grade} px-2 pb-2 text-[13px] text-cinza max-lg:hidden`} aria-hidden="true">
        <span />
        <span className="flex">{meses.map((m, i) => <span key={i} className="flex-1">{m.toLocaleString('pt-BR', { month: 'short' }).replace('.', '')}{(m.getMonth() === 0 || i === 0) && <b className="font-semibold text-tinta">/{String(m.getFullYear()).slice(2)}</b>}</span>)}</span>
      </div>
      <ul>
        {contratos.map(c => {
          const a = pos(local(c.start_date))
          const b = pos(new Date(local(c.end_date).getTime() + 86_400_000))
          const s = situacao(c)
          const cor = c.status === 'pending' ? 'border-[1.5px] border-dashed border-cinza' : s.tom === 'vence' ? 'bg-barro' : s.tom === 'ok' ? 'bg-verdete' : 'bg-linha'
          // a data fica no fim da faixa; sem espaço depois de hoje, vai para fora dela
          const h = pos(hoje)
          const fora = b - Math.max(a, h) < 34
          const prazo = `até ${fmtDay(c.end_date)}`
          return (
            <li key={c.id} className="relative border-t border-linha">
              <div className={`${grade} items-center gap-y-2 rounded-lg px-2 py-3 transition-colors hover:bg-areia/50`}>
                <button onClick={() => onOpen(c)} className="min-w-0 text-left after:absolute after:inset-0 max-lg:pr-24">
                  <span className="block truncate font-semibold">{imovel(c.property_id)}</span>
                  <span className="block truncate text-[15px] text-cinza">{cliente(c.client_id)}, {brl(c.value)}</span>
                </button>
                <span className="relative block h-9 rounded-md bg-[linear-gradient(90deg,#dcc29799_1px,transparent_1px)]" style={{ backgroundSize: `${100 / MESES}% 100%` }}>
                  {b > a ? (
                    <span className={`absolute inset-y-0.5 rounded-md ${cor}`} style={{ left: `${a}%`, width: `${b - a}%` }}>
                      {!fora && <span className="absolute inset-y-0 right-0 flex items-center whitespace-nowrap px-2.5 text-[14px] font-semibold">{prazo}</span>}
                    </span>
                  ) : (
                    <span className="absolute inset-y-0 left-0 flex items-center px-2.5 text-[14px] text-cinza">{fmtDay(c.start_date)} {prazo}</span>
                  )}
                  {b > a && fora && <span className="absolute inset-y-0 flex items-center whitespace-nowrap px-2.5 text-[14px] font-semibold" style={a > 60 ? { right: `${100 - a}%` } : { left: `${Math.max(b, h)}%` }}>{prazo}</span>}
                  <i className="absolute -inset-y-3 w-0.5 bg-tinta max-lg:inset-y-0" style={{ left: `${h}%` }} />
                </span>
                <span className="lg:justify-self-start"><Selo tom={s.tom}>{s.texto}</Selo></span>
                <span className="z-10 flex justify-end max-lg:absolute max-lg:right-0 max-lg:top-3">{acoes(c)}</span>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="flex items-center gap-2 border-t border-linha px-2 pt-3 text-[14px] text-cinza"><i className="h-4 w-0.5 bg-tinta" />Hoje, {hoje.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</p>
    </div>
  )
}
