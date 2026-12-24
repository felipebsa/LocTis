'use client'

import { useState } from 'react'
import { ArrowDownToLine, ChartColumn, ChartLine, ChartNoAxesGantt, ChevronRight, Table2, type LucideIcon } from 'lucide-react'
import { semAcento } from '@/components/resources'
import { baixarCsv } from '@/lib/csv'
import { brl, brlCompact } from '@/lib/format'

// As duas cores de série passam na conferência de contraste e daltonismo nos dois modos; o cinza é só para comparação.
export const COR = { principal: 'var(--color-serie-1)', gasto: 'var(--color-serie-2)', comparacao: 'var(--color-serie-3)' }
export type Serie = { nome: string; cor: string }
export type Ponto = { chave: string; label: string; valores: number[]; abrir?: () => void }
type Formato = 'dinheiro' | 'numero' | 'porcento'
type Visao = 'colunas' | 'linhas' | 'barras' | 'tabela'

const VISAO: Record<Visao, { label: string; icon: LucideIcon }> = {
  colunas: { label: 'Colunas', icon: ChartColumn },
  linhas: { label: 'Linhas', icon: ChartLine },
  barras: { label: 'Barras', icon: ChartNoAxesGantt },
  tabela: { label: 'Tabela', icon: Table2 },
}
const formatar = (v: number, f: Formato) => (f === 'dinheiro' ? brl(v) : f === 'porcento' ? `${Math.round(v)}%` : v.toLocaleString('pt-BR'))
const curto = (v: number, f: Formato) => (f === 'dinheiro' ? brlCompact(v) : formatar(v, f))

// Topo do eixo em um número redondo: 1, 2, 2,5 ou 5 vezes uma potência de dez.
function teto(v: number, inteiro: boolean) {
  if (v <= 0) return 0
  const base = 10 ** Math.floor(Math.log10(v))
  const passo = [1, 2, 2.5, 5, 10].map(m => m * base).find(m => m >= v)!
  return inteiro ? Math.max(2, Math.ceil(passo)) : passo
}

// Gráfico de um painel: título, troca de visão, valores do ponto escolhido e download dos números.
export function Grafico({ titulo, sub, pontos, series, formato = 'dinheiro', tempo = false, inicial, vazio = 'Nenhum valor neste período.', acao }: {
  titulo: string
  sub?: string
  pontos: Ponto[]
  series: Serie[]
  formato?: Formato
  tempo?: boolean // true: um ponto por mês; false: comparação entre itens
  inicial?: Visao
  vazio?: string
  acao?: React.ReactNode
}) {
  const visoes: Visao[] = tempo ? ['colunas', 'linhas', 'tabela'] : ['barras', 'tabela']
  const [visao, setVisao] = useState<Visao>(inicial ?? visoes[0])
  const semDados = pontos.every(p => p.valores.every(v => v === 0))
  return (
    <section className="painel min-w-0 p-5">
      <div className={`flex items-start justify-between gap-x-4 gap-y-2 ${acao ? 'flex-wrap' : ''}`}>
        <div className="min-w-0">
          <h2 className="text-[1rem] font-semibold">{titulo}</h2>
          {sub && <p className="text-[.875rem] text-cinza">{sub}</p>}
        </div>
        <div className="-mr-2 -mt-1.5 flex shrink-0 items-center">
          {acao}
          <div role="group" aria-label={`Como mostrar ${titulo}`} className="flex">
            {visoes.map(v => {
              const { label, icon: Icon } = VISAO[v]
              return <button key={v} onClick={() => setVisao(v)} aria-pressed={v === visao} aria-label={label} title={label} className="icone aria-pressed:bg-suave aria-pressed:text-tinta"><Icon className="size-4.5" /></button>
            })}
          </div>
          <button onClick={() => baixarCsv(semAcento(titulo).replace(/[^a-z0-9]+/g, '-'), [[tempo ? 'Mês' : 'Nome', ...series.map(s => s.nome)], ...pontos.map(p => [p.label, ...p.valores])])} disabled={semDados} className="icone" aria-label={`Baixar planilha de ${titulo}`} title="Baixar planilha"><ArrowDownToLine className="size-4.5" /></button>
        </div>
      </div>
      {semDados ? <p className="mt-4 grid min-h-32 place-content-center rounded-lg bg-papel px-4 text-center text-cinza">{vazio}</p>
        : visao === 'tabela' ? <Tabela pontos={pontos} series={series} formato={formato} tempo={tempo} />
        : visao === 'barras' ? <Barras pontos={pontos} series={series} formato={formato} />
        : <NoTempo pontos={pontos} series={series} formato={formato} linhas={visao === 'linhas'} />}
    </section>
  )
}

function NoTempo({ pontos, series, formato, linhas }: { pontos: Ponto[]; series: Serie[]; formato: Formato; linhas: boolean }) {
  const [ativo, setAtivo] = useState<string | null>(null)
  const todos = pontos.flatMap(p => p.valores)
  const max = teto(Math.max(0, ...todos), formato === 'numero')
  const min = -teto(-Math.min(0, ...todos), formato === 'numero')
  const y = (v: number) => ((v - min) / (max - min)) * 100
  const x = (i: number) => ((i + 0.5) / pontos.length) * 100
  const ponto = pontos.find(p => p.chave === ativo) ?? pontos[pontos.length - 1]
  const eixos = [...new Set([max, min < 0 ? 0 : max / 2, min])]
  // em 24 meses os nomes não cabem lado a lado
  const pulo = Math.ceil(pontos.length / 12)
  return (
    <div className="mt-3">
      <dl className="flex min-h-6 flex-wrap gap-x-6 gap-y-1" aria-live="polite">
        <div className="font-semibold capitalize">{ponto.label}</div>
        {series.map((s, i) => <div key={s.nome} className="flex items-center gap-2"><i className={linhas ? 'h-0.5 w-4' : 'size-3 rounded-[3px]'} style={{ background: s.cor }} /><dt className="text-cinza">{s.nome}</dt><dd className="font-semibold tabular-nums">{formatar(ponto.valores[i], formato)}</dd></div>)}
      </dl>
      <div className="mt-4 flex gap-2.5">
        <div className="relative h-44 w-14 shrink-0 text-right text-[.8125rem] tabular-nums text-cinza">{eixos.map(v => <span key={v} className="absolute right-0 translate-y-1/2" style={{ bottom: `${y(v)}%` }}>{curto(v, formato)}</span>)}</div>
        <div className="min-w-0 flex-1" onPointerLeave={() => setAtivo(null)}>
          <div className="relative flex h-44">
            {eixos.map(v => <i key={v} className={`absolute inset-x-0 h-px ${v === 0 ? 'bg-borda' : 'bg-linha'}`} style={{ bottom: `${y(v)}%` }} />)}
            {pontos.map(p => (
              <button key={p.chave} type="button" onPointerEnter={() => setAtivo(p.chave)} onFocus={() => setAtivo(p.chave)} onClick={() => setAtivo(p.chave)} className={`relative min-w-0 flex-1 cursor-default ${p.chave === ponto.chave ? 'bg-suave/60' : ''}`} aria-label={`${p.label}: ${series.map((s, i) => `${s.nome} ${formatar(p.valores[i], formato)}`).join(', ')}`}>
                {!linhas && (
                  <span className="absolute inset-0 flex justify-center gap-0.5 px-[12%]">
                    {p.valores.map((v, i) => (
                      <span key={i} className="relative h-full max-w-6 flex-1">
                        {v !== 0 && <i className={`absolute inset-x-0 ${v > 0 ? 'rounded-t' : 'rounded-b'}`} style={{ background: series[i].cor, bottom: `${Math.min(y(v), y(0))}%`, height: `max(2px, ${Math.abs(y(v) - y(0))}%)` }} />}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            ))}
            {linhas && (
              <>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
                  {series.map((s, i) => <polyline key={s.nome} fill="none" stroke={s.cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" points={pontos.map((p, k) => `${x(k)},${100 - y(p.valores[i])}`).join(' ')} />)}
                </svg>
                {series.map((s, i) => <i key={s.nome} className="pointer-events-none absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-cartao" style={{ background: s.cor, left: `${x(pontos.indexOf(ponto))}%`, bottom: `${y(ponto.valores[i])}%` }} />)}
              </>
            )}
          </div>
          <div className="mt-1.5 flex text-[.8125rem] capitalize text-cinza" aria-hidden="true">
            {pontos.map((p, i) => <span key={p.chave} className="min-w-0 flex-1 whitespace-nowrap text-center"><span className={(pontos.length - 1 - i) % pulo ? 'invisible' : ''}>{p.label.slice(0, 3)}</span></span>)}
          </div>
        </div>
      </div>
    </div>
  )
}

const NO_INICIO = 8

function Barras({ pontos, series, formato }: { pontos: Ponto[]; series: Serie[]; formato: Formato }) {
  const [todos, setTodos] = useState(false)
  const max = Math.max(...pontos.flatMap(p => p.valores.map(Math.abs)))
  return (
    <div className="mt-3">
      {series.length > 1 && <ul className="mb-2 flex flex-wrap gap-x-6">{series.map(s => <li key={s.nome} className="flex items-center gap-2 text-cinza"><i className="size-3 rounded-[3px]" style={{ background: s.cor }} />{s.nome}</li>)}</ul>}
      <ul className="-mx-2">
        {pontos.slice(0, todos ? undefined : NO_INICIO).map(p => {
          const conteudo = (
            <>
              <span className="flex items-center gap-1"><span className="truncate">{p.label}</span>{p.abrir && <ChevronRight className="size-4 shrink-0 text-cinza" aria-hidden="true" />}</span>
              {p.valores.map((v, i) => (
                <span key={i} className="mt-1 flex items-center gap-2.5">
                  <i className="h-2.5 rounded-r" style={{ background: v < 0 ? COR.gasto : series[i].cor, width: v === 0 ? 0 : `max(3px, calc((100% - 6.5rem) * ${Math.abs(v) / max}))` }} />
                  <span className="whitespace-nowrap text-[.875rem] font-medium tabular-nums">{formatar(v, formato)}</span>
                </span>
              ))}
            </>
          )
          return <li key={p.chave}>{p.abrir ? <button onClick={p.abrir} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-papel">{conteudo}</button> : <div className="px-2 py-2">{conteudo}</div>}</li>
        })}
      </ul>
      {pontos.length > NO_INICIO && <button onClick={() => setTodos(!todos)} className="botao botao-leve -ml-3 text-destaque">{todos ? 'Mostrar menos' : `Ver todos (${pontos.length})`}</button>}
    </div>
  )
}

function Tabela({ pontos, series, formato, tempo }: { pontos: Ponto[]; series: Serie[]; formato: Formato; tempo: boolean }) {
  return (
    <div className="mt-3 max-h-80 overflow-auto">
      <table className="w-full text-left">
        <thead className="sticky top-0 bg-cartao text-[.875rem] text-cinza"><tr><th className="py-2 pr-4 font-normal">{tempo ? 'Mês' : 'Nome'}</th>{series.map(s => <th key={s.nome} className="py-2 pl-4 text-right font-normal">{s.nome}</th>)}</tr></thead>
        <tbody>
          {pontos.map(p => (
            <tr key={p.chave} className="border-t border-linha">
              <th className={`py-2 pr-4 font-normal ${tempo ? 'capitalize' : ''}`}>{p.abrir ? <button onClick={p.abrir} className="text-left underline-offset-4 hover:underline">{p.label}</button> : p.label}</th>
              {p.valores.map((v, i) => <td key={i} className="whitespace-nowrap py-2 pl-4 text-right tabular-nums">{formatar(v, formato)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Uma linha de números, o resumo de cada relatório. Os que têm `ir` levam à lista do que foi contado.
export function Numeros({ itens }: { itens: { label: string; valor: string; sub?: string; alerta?: boolean; ir?: () => void }[] }) {
  return (
    <dl className="painel grid grid-cols-2 gap-px overflow-hidden bg-linha @3xl:grid-cols-4">
      {itens.map(i => (
        <div key={i.label} className={`relative min-w-0 bg-cartao px-4 py-4 @3xl:px-5 ${i.ir ? 'hover:bg-sutil' : ''}`}>
          <dt className="flex items-center justify-between gap-1 text-[.875rem] text-cinza">{i.ir ? <button onClick={i.ir} className="text-left after:absolute after:inset-0">{i.label}</button> : i.label}{i.ir && <ChevronRight className="size-4 shrink-0" aria-hidden="true" />}</dt>
          <dd className={`whitespace-nowrap text-[clamp(.9375rem,5cqi,1.25rem)] font-semibold tracking-[-0.02em] tabular-nums @sm:text-[1.25rem] @3xl:text-[1.5rem] ${i.alerta ? 'text-telha' : ''}`}>{i.valor}</dd>
          {i.sub && <dd className="text-[.875rem] text-cinza">{i.sub}</dd>}
        </div>
      ))}
    </dl>
  )
}
