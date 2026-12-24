'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { Archive, ArrowUpDown, Check, Columns3, List, ListChecks, Search, Trash2, X } from 'lucide-react'
import { avisar } from '@/components/aviso'
import { Erro, PRIORIDADES, SeloPrioridade } from '@/components/marca'
import { Quadro } from '@/components/quadro'
import { Pager, POR_PAGINA, semAcento } from '@/components/resources'
import { api, type Cartao, type NoteEntityType } from '@/lib/api'
import { destacarVoltas, registro } from '@/lib/animar'
import { useGuardado, usePreferido } from '@/lib/guardado'
import { guardar, plural } from '@/lib/guardar'
import { usePainel } from '@/lib/painel'

// Um registro do jeito que as listas e os quadros mostram, igual para imóveis, clientes, contratos e serviços.
export type Item = {
  row: Cartao
  titulo: string
  sub?: string
  meio?: string
  valor?: string
  selo?: React.ReactNode
  tipoSelo?: 'coluna' // o selo é o nome da coluna: no quadro ele já está escrito em cima
  acao?: React.ReactNode
  prazo?: string | null
  terminado?: boolean // o prazo não corre mais
  busca: string
  ordem?: Record<string, string | number> // valores para as opções de ordem; maior primeiro nos números
}
export type Secao = { chave: string; nome: string; resumo: string }
type Ordem = { value: string; label: string }

export type Selecao = { ligada: boolean; tem: (id: number) => boolean; alternar: (id: number) => void }

export function Marcador({ marcado, onChange, nome }: { marcado: boolean; onChange: () => void; nome: string }) {
  return <input type="checkbox" checked={marcado} onChange={onChange} onMouseDown={e => e.stopPropagation()} aria-label={`Selecionar ${nome}`} className="relative z-10 size-5 shrink-0 cursor-pointer" />
}

const comparar = (chave: string) => (a: Item, b: Item) => {
  const [x, y] = [a.ordem?.[chave] ?? 0, b.ordem?.[chave] ?? 0]
  return (typeof x === 'number' ? Number(y) - x : String(x).localeCompare(String(y), 'pt-BR', { numeric: true })) || a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true })
}
const ORDENS: Ordem[] = [{ value: 'prioridade', label: 'Prioridade' }, { value: 'nome', label: 'Nome' }, { value: 'novos', label: 'Mais novos' }]
const PADRAO = ''

function comum(i: Item, chave: string) {
  if (chave === 'prioridade') return i.row.priority
  if (chave === 'nome') return i.titulo
  if (chave === 'novos') return Date.parse(i.row.created_at)
  return i.ordem?.[chave] ?? 0
}

// Lista ou quadro de uma área, com busca, ordem e ações em vários de uma vez.
export function ListaArea({ tela, tipo, itens, ordens = [], padrao, secaoDe, filtros, filtrado = false, aoMudarBusca, busca: rotuloBusca, alternativa, vistaInicial = 'lista' }: {
  tela: string // nome usado para lembrar busca, página e jeito de ver
  tipo: NoteEntityType
  itens: Item[] // já passados pelos filtros da tela e na ordem padrão dela
  ordens?: Ordem[]
  padrao: string // nome da ordem padrão
  secaoDe?: (i: Item) => Secao
  filtros?: React.ReactNode
  filtrado?: boolean
  aoMudarBusca?: () => void
  busca: string
  alternativa?: React.ReactNode // no lugar da lista enquanto não há busca (ex.: lista de condomínios)
  vistaInicial?: 'lista' | 'quadro'
}) {
  const { data, mudou, abrir } = usePainel()
  const [search, setSearch] = useGuardado(`${tela}.busca`, '')
  const [pagina, setPagina] = useGuardado(`${tela}.pagina`, 1)
  const [vista, setVista] = usePreferido(`vista_${tela}`, vistaInicial)
  const [ordem, setOrdem] = usePreferido(`ordem_${tela}`, PADRAO)
  const [escolhidos, setEscolhidos] = useState<Set<number> | null>(null) // null: seleção desligada
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const quadro = vista === 'quadro'
  const termo = semAcento(search.trim())
  const achados = useMemo(() => {
    const lista = termo ? itens.filter(i => semAcento(i.busca).includes(termo)) : itens
    if (ordem === PADRAO) return lista
    return lista.map(i => ({ ...i, ordem: { ...i.ordem, [ordem]: comum(i, ordem) } })).sort(comparar(ordem))
  }, [itens, termo, ordem])
  const marcados = escolhidos ? achados.filter(i => escolhidos.has(i.row.id)) : [] // só o que está à vista dos filtros
  const paginas = Math.max(1, Math.ceil(achados.length / POR_PAGINA))
  const atual = Math.min(pagina, paginas) // a última página pode sumir depois de uma exclusão
  const comAlternativa = !!alternativa && !termo && !quadro && !escolhidos

  const selecao: Selecao = {
    ligada: !!escolhidos,
    tem: id => !!escolhidos?.has(id),
    alternar: id => setEscolhidos(antes => {
      const novo = new Set(antes)
      if (!novo.delete(id)) novo.add(id)
      return novo
    }),
  }
  async function executar(tarefa: () => Promise<unknown>) {
    setOcupado(true)
    setError(null)
    try {
      await tarefa()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    } finally {
      setOcupado(false)
    }
  }
  const ids = marcados.map(i => i.row.id)
  const sair = (shelf: 'archive' | 'trash') => executar(async () => { if (await guardar(shelf, ids.map(id => ({ type: tipo, id })), data, mudou)) setEscolhidos(null) })
  const mudarVarios = (campos: { priority?: number; column_id?: number }, feito: string) => executar(async () => {
    for (let i = 0; i < ids.length; i += 500) await api(`/board/${tipo}/cards`, { method: 'PATCH', json: { ids: ids.slice(i, i + 500), ...campos } })
    mudou()
    avisar(`${feito}: ${plural(ids.length, 'item', 'itens')}`)
    setEscolhidos(null)
  })
  const colunas = data!.columns.filter(c => c.board === tipo)
  useEffect(destacarVoltas, [itens, atual, quadro])
  const visiveis = achados.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA)

  return (
    <>
      {error && <Erro>{error}</Erro>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-cinza" />
          <input type="search" value={search} onChange={e => { setSearch(e.target.value); setPagina(1); aoMudarBusca?.() }} placeholder={rotuloBusca} aria-label={rotuloBusca} className="campo pl-10" />
        </div>
        {filtros}
        <div className="flex max-sm:w-full items-center gap-2 sm:ml-auto">
          {!quadro && (
            <label className="relative min-w-0 max-sm:flex-1">
              <span className="sr-only">Ordem</span>
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-cinza" />
              <select value={ordem} onChange={e => { setOrdem(e.target.value); setPagina(1) }} className="campo pl-9">
                <option value={PADRAO}>{padrao}</option>
                {[...ordens, ...ORDENS].map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          )}
          <div role="group" aria-label="Como ver" className="flex rounded-lg border border-borda bg-cartao p-0.5 max-sm:last:ml-auto">
            <button onClick={() => setVista('lista')} aria-pressed={!quadro} aria-label="Ver em lista" title="Lista" className="icone alternador"><List className="size-4.5" /></button>
            <button onClick={() => setVista('quadro')} aria-pressed={quadro} aria-label="Ver em quadro" title="Quadro" className="icone alternador"><Columns3 className="size-4.5" /></button>
          </div>
          <button onClick={() => setEscolhidos(escolhidos ? null : new Set())} aria-pressed={!!escolhidos} disabled={!itens.length} className="botao botao-linha px-3 aria-pressed:border-destaque"><ListChecks className="size-4.5 max-sm:hidden" /><span className="sm:max-xl:sr-only">Selecionar</span></button>
        </div>
      </div>

      {quadro ? (
        <Quadro tipo={tipo} itens={achados} filtrando={!!termo || filtrado} selecao={selecao} onOpen={id => abrir(tipo, id)} onChanged={mudou} />
      ) : comAlternativa ? alternativa : achados.length === 0 ? (
        <div className="painel grid justify-items-center gap-2 px-5 py-8 text-center text-cinza">
          <p>Nada encontrado{termo ? ' com essa busca' : ' neste filtro'}.</p>
          {termo && <button onClick={() => { setSearch(''); setPagina(1) }} className="botao botao-leve text-destaque">Limpar a busca</button>}
        </div>
      ) : (
        <ul className="painel overflow-hidden">
          {visiveis.map((i, n) => {
            const secao = ordem === PADRAO ? secaoDe?.(i) : undefined
            const nova = secao && (n === 0 || secaoDe!(visiveis[n - 1]).chave !== secao.chave)
            return (
              <Fragment key={i.row.id}>
                {nova && (
                  <li className={`flex items-baseline justify-between gap-4 bg-papel px-4 py-2 sm:px-5 ${n ? 'border-t border-linha' : ''}`}>
                    <h2 className="truncate text-[.875rem] font-semibold">{secao.nome}</h2>
                    <span className="whitespace-nowrap text-[.875rem] tabular-nums text-cinza">{secao.resumo}</span>
                  </li>
                )}
                <li data-registro={registro(tipo, i.row.id)} className={`linha relative flex items-center gap-3 px-4 py-3 first:border-t-0 sm:px-5 ${selecao.tem(i.row.id) ? 'bg-sutil' : ''}`}>
                  {escolhidos && <Marcador marcado={selecao.tem(i.row.id)} onChange={() => selecao.alternar(i.row.id)} nome={i.titulo} />}
                  <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_110px_150px]">
                    <button onClick={() => (escolhidos ? selecao.alternar(i.row.id) : abrir(tipo, i.row.id))} className="min-w-0 text-left after:absolute after:inset-0">
                      <span className="flex min-w-0 items-center gap-2.5"><span className="font-semibold max-md:line-clamp-2 md:truncate">{i.titulo}</span><SeloPrioridade priority={i.row.priority} /></span>
                      {i.sub && <span className="block truncate text-[.875rem] text-cinza">{i.sub}</span>}
                    </button>
                    <span className="truncate text-cinza max-md:hidden">{i.meio}</span>
                    <span className={`text-right font-medium tabular-nums ${i.valor ? '' : 'max-md:hidden'}`}>{i.valor}</span>
                    <span className={`flex items-center justify-between gap-2 md:justify-end ${i.valor || i.selo ? 'max-md:col-span-2' : 'max-md:-order-1 max-md:col-start-2 max-md:row-start-1'}`}>{i.selo}{!escolhidos && i.acao && <span className="relative z-10 ml-auto">{i.acao}</span>}</span>
                  </div>
                </li>
              </Fragment>
            )
          })}
        </ul>
      )}
      {!quadro && !comAlternativa && (
        <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-2 text-[.875rem] text-cinza">
          <Pager total={achados.length} pagina={atual} paginas={paginas} onPage={n => { setPagina(n); window.scrollTo(0, 0) }} />
        </div>
      )}

      {escolhidos && (
        <BarraDeAcoes quantos={ids.length} total={achados.length} onTodos={() => setEscolhidos(new Set(ids.length === achados.length ? [] : achados.map(i => i.row.id)))} onFechar={() => setEscolhidos(null)}>
          <button disabled={ocupado || !ids.length} onClick={() => sair('archive')} className="botao botao-linha px-3"><Archive className="size-4.5" />Arquivar</button>
          <button disabled={ocupado || !ids.length} onClick={() => sair('trash')} className="botao botao-linha px-3 text-telha"><Trash2 className="size-4.5" />Excluir</button>
          <Escolha rotulo="Prioridade" disabled={ocupado || !ids.length} opcoes={PRIORIDADES} onEscolher={v => mudarVarios({ priority: Number(v) }, 'Prioridade mudada')} />
          <Escolha rotulo="Coluna" disabled={ocupado || !ids.length} opcoes={colunas.map(c => ({ value: String(c.id), label: c.name }))} onEscolher={v => mudarVarios({ column_id: Number(v) }, 'Movidos')} />
        </BarraDeAcoes>
      )}
    </>
  )
}

// Um seletor que age na hora e volta ao nome dele.
function Escolha({ rotulo, opcoes, disabled, onEscolher }: { rotulo: string; opcoes: Ordem[]; disabled: boolean; onEscolher: (v: string) => void }) {
  return (
    <select value="" disabled={disabled} onChange={e => onEscolher(e.target.value)} aria-label={`Mudar ${rotulo.toLowerCase()}`} className="campo w-auto font-semibold disabled:opacity-55">
      <option value="" disabled>{rotulo}</option>
      {opcoes.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

// Fica presa embaixo enquanto a pessoa escolhe. No celular, acima do menu.
export function BarraDeAcoes({ quantos, total, onTodos, onFechar, children }: { quantos: number; total: number; onTodos: () => void; onFechar: () => void; children: React.ReactNode }) {
  return (
    <>
      <div className="h-24" />
      <div role="region" aria-label="Ações dos selecionados" className="acoes fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-linha bg-cartao px-4 py-2.5 lg:bottom-0 lg:left-[13.75rem] lg:px-8">
        <div className="mx-auto flex max-w-[73.5rem] flex-wrap items-center gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-1 max-sm:w-full max-sm:flex-none">
            <b className="whitespace-nowrap font-semibold tabular-nums" aria-live="polite">{quantos} de {total}</b>
            <button onClick={onTodos} className="botao botao-leve px-3 text-destaque"><Check className="size-4.5" />{quantos === total && total > 0 ? 'Desmarcar' : 'Todos'}</button>
            <button onClick={onFechar} className="icone sm:hidden max-sm:ml-auto" aria-label="Sair da seleção"><X className="size-5" /></button>
          </span>
          <span className="flex max-w-full gap-2 overflow-x-auto">{children}</span>
          <button onClick={onFechar} className="icone max-sm:hidden" aria-label="Sair da seleção"><X className="size-5" /></button>
        </div>
      </div>
    </>
  )
}
