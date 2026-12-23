'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { closestCorners, DndContext, DragOverlay, type DragEndEvent, type DragOverEvent, type DragStartEvent } from '@dnd-kit/core'
import { arrayMove, horizontalListSortingStrategy, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarClock, Ellipsis, GripVertical, Plus, Trash2 } from 'lucide-react'
import { confirmar } from '@/components/confirmar'
import { FALAS, useSensores } from '@/components/blocos'
import { Erro, SeloPrioridade } from '@/components/marca'
import { Modal } from '@/components/modal'
import { api } from '@/lib/api'
import { diasAte, type AppData, type Column, type Service } from '@/lib/dashboard'
import { brl, fmtDay } from '@/lib/format'

type Status = Service['status']
const SIGNIFICADO: { value: Status; label: string; cor: string }[] = [
  { value: 'pending', label: 'A fazer', cor: 'bg-aviso' },
  { value: 'in_progress', label: 'Em andamento', cor: 'bg-destaque' },
  { value: 'completed', label: 'Terminado', cor: 'bg-certo' },
  { value: 'cancelled', label: 'Cancelado', cor: 'bg-cinza' },
]
const POR_VEZ = 15
const idColuna = (id: number) => `coluna-${id}`

// Quem ainda não foi arrastado vem primeiro, por prioridade e prazo; o resto segue a ordem escolhida à mão.
export const ordemDoQuadro = (a: Service, b: Service) =>
  a.position === null || b.position === null
    ? Number(a.position !== null) - Number(b.position !== null) || b.priority - a.priority || (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || b.created_at.localeCompare(a.created_at)
    : a.position - b.position

function Cartao({ s, imovel, columns, onOpen, onMover, solto }: { s: Service; imovel?: string; columns: Column[]; onOpen?: () => void; onMover?: (coluna: number) => void; solto?: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: s.id, disabled: solto })
  const aberto = s.status === 'pending' || s.status === 'in_progress'
  const dias = s.due_date ? diasAte(s.due_date) : null
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      onMouseDown={listeners?.onMouseDown as React.MouseEventHandler}
      onTouchStart={listeners?.onTouchStart as React.TouchEventHandler}
      className={`group relative cursor-grab touch-manipulation select-none rounded-lg border border-linha bg-cartao p-3.5 pb-1.5 ${isDragging ? 'opacity-40' : ''} ${solto ? 'rotate-1 cursor-grabbing shadow-lg' : ''}`}
    >
      <SeloPrioridade priority={s.priority} />
      <button onClick={onOpen} className="block w-full break-words pr-5 text-left font-semibold leading-snug after:absolute after:inset-0 hover:underline hover:underline-offset-4">{s.name}</button>
      <button ref={setActivatorNodeRef} {...attributes} onKeyDown={listeners?.onKeyDown as React.KeyboardEventHandler} aria-label={`Mover ${s.name}`} className="absolute right-1.5 top-2.5 z-10 p-1 text-cinza opacity-0 focus-visible:opacity-100 group-hover:opacity-100"><GripVertical className="size-4" /></button>
      {imovel && <p className="mt-1 text-[.875rem] leading-snug text-cinza">{imovel}</p>}
      {dias !== null && (
        <p className={`mt-1.5 flex items-center gap-1.5 text-[.875rem] ${aberto && dias < 0 ? 'font-semibold text-telha' : aberto && dias <= 3 ? 'font-semibold text-aviso' : 'text-cinza'}`}>
          <CalendarClock className="size-4" />{aberto && dias < 0 ? `Atrasado, era ${fmtDay(s.due_date!)}` : dias === 0 ? 'Prazo hoje' : `Prazo ${fmtDay(s.due_date!)}`}
        </p>
      )}
      <div className="relative z-10 mt-1.5 flex items-center justify-between gap-1">
        <select value={s.column_id} onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()} onChange={e => onMover?.(Number(e.target.value))} aria-label={`Coluna de ${s.name}`} className="-ml-1 min-h-10 min-w-0 cursor-pointer rounded-md bg-transparent px-1 text-[.875rem] text-cinza hover:bg-tinta/10">
          {columns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {s.value > 0 && <span className="font-medium tabular-nums">{brl(s.value)}</span>}
      </div>
    </li>
  )
}

function NovoCartao({ coluna, onCriar }: { coluna: Column; onCriar: (nome: string) => Promise<void> }) {
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState(false)
  if (!aberto) return <button onClick={() => setAberto(true)} className="botao botao-leve mt-2 w-full justify-start px-2 text-cinza"><Plus className="size-4.5" />Adicionar cartão</button>
  async function criar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim() || ocupado) return
    setOcupado(true)
    try {
      await onCriar(nome.trim())
      setNome('') // continua aberto, para escrever vários seguidos
    } catch { /* o erro aparece no topo do quadro e o texto fica */ } finally {
      setOcupado(false)
    }
  }
  return (
    <form onSubmit={criar} className="mt-2 grid gap-2">
      <input autoFocus value={nome} maxLength={120} onChange={e => setNome(e.target.value)} onKeyDown={e => e.key === 'Escape' && setAberto(false)} placeholder="O que precisa ser feito?" aria-label={`Novo cartão em ${coluna.name}`} className="campo" />
      <span className="flex gap-2"><button disabled={ocupado} className="botao botao-principal">Adicionar</button><button type="button" onClick={() => setAberto(false)} className="botao botao-leve">Fechar</button></span>
    </form>
  )
}

function Coluna({ coluna, total, ids, escondidos, children, onEditar, onMais, onCriar }: { coluna: Column; total: number; ids: number[]; escondidos: number; children: React.ReactNode; onEditar: () => void; onMais: () => void; onCriar: (nome: string) => Promise<void> }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: idColuna(coluna.id), data: { coluna: coluna.id } })
  return (
    <section ref={setNodeRef} aria-label={coluna.name} style={{ transform: CSS.Translate.toString(transform), transition }} className={`flex max-h-[calc(100svh-13rem)] w-[82vw] max-w-[20rem] shrink-0 snap-center flex-col rounded-xl bg-suave/70 p-2.5 sm:w-[18.125rem] ${isDragging ? 'z-10 opacity-60' : ''}`}>
      <header className="flex items-center gap-1 pb-1.5">
        <h2 className="min-w-0 flex-1 text-[.875rem] font-semibold">
          <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Mover coluna ${coluna.name}`} className="flex min-h-10 w-full cursor-grab touch-manipulation items-center gap-2 px-1.5 text-left active:cursor-grabbing">
            <i className={`size-2 shrink-0 rounded-full ${SIGNIFICADO.find(s => s.value === coluna.status)!.cor}`} /><span className="truncate">{coluna.name}</span><span className="font-normal tabular-nums text-cinza">{total}</span>
          </button>
        </h2>
        <button onClick={onEditar} className="icone" aria-label={`Opções da coluna ${coluna.name}`}><Ellipsis className="size-5" /></button>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="grid min-h-6 grid-cols-1 content-start gap-2.5 overflow-y-auto">{children}</ul>
      </SortableContext>
      {escondidos > 0 && <button onClick={onMais} className="botao botao-leve mt-2 w-full">Mostrar mais {Math.min(POR_VEZ, escondidos)}</button>}
      <NovoCartao coluna={coluna} onCriar={onCriar} />
    </section>
  )
}

function EditarColuna({ coluna, onClose, onChanged }: { coluna: Column | null; onClose: () => void; onChanged: () => void }) {
  const [name, setName] = useState(coluna?.name ?? '')
  const [status, setStatus] = useState<Status>(coluna?.status ?? 'in_progress')
  const [error, setError] = useState<string | null>(null)
  async function executar(tarefa: () => Promise<unknown>) {
    setError(null)
    try {
      await tarefa()
      onChanged()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    }
  }
  const salvar = (e: FormEvent) => {
    e.preventDefault()
    executar(() => api(coluna ? `/board/columns/${coluna.id}` : '/board/columns', { method: coluna ? 'PUT' : 'POST', json: { name, status } }))
  }
  return (
    <Modal title={coluna ? 'Editar coluna' : 'Nova coluna'} onClose={onClose}>
      <form onSubmit={salvar} className="grid gap-4 px-6 pb-6 pt-2">
        <label className="grid gap-1.5 text-[.875rem] font-semibold">Nome<input required maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="Aguardando orçamento" className="campo font-normal" /></label>
        <label className="grid gap-1.5 text-[.875rem] font-semibold">
          O que está nesta coluna conta como
          <select value={status} onChange={e => setStatus(e.target.value as Status)} className="campo font-normal">{SIGNIFICADO.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
          <span className="font-normal text-cinza">Serve para os avisos do Início e para os relatórios.</span>
        </label>
        {error && <Erro>{error}</Erro>}
        <div className="flex flex-wrap items-center gap-2">
          {coluna && <button type="button" onClick={async () => { if (await confirmar({ titulo: `Excluir a coluna "${coluna.name}"?`, texto: 'Os cartões dela vão para outra coluna.', botao: 'Excluir coluna', perigo: true })) await executar(() => api(`/board/columns/${coluna.id}`, { method: 'DELETE' })) }} className="botao botao-leve -ml-3 text-telha"><Trash2 className="size-4.5" />Excluir</button>}
          {coluna && <button type="button" onClick={() => executar(() => api(`/board/columns/${coluna.id}/sort`, { method: 'POST' }))} className="botao botao-leve">Ordenar por prioridade</button>}
          <button className="botao botao-principal ml-auto">Salvar</button>
        </div>
      </form>
    </Modal>
  )
}

// Quadro de serviços e tarefas. `filtrando`: com a busca ligada só dá para trocar de coluna, porque a ordem mostrada não é a completa.
export function Quadro({ data, filtrando, onOpen, onChanged }: { data: AppData; filtrando: boolean; onOpen: (s: Service) => void; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [visiveis, setVisiveis] = useState<Record<number, number>>({})
  const [editando, setEditando] = useState<{ coluna: Column | null } | null>(null)
  const [pego, setPego] = useState<Service | null>(null)
  // mostra a mudança na hora, antes de a API responder; dados novos do servidor passam a valer
  const [local, setLocal] = useState<Record<number, number[]> | null>(null)
  const [colunasLocais, setColunasLocais] = useState<number[] | null>(null)
  useEffect(() => { setLocal(null); setColunasLocais(null) }, [data.services, data.columns])
  const sensores = useSensores()

  const servicos = useMemo(() => new Map(data.services.map(s => [s.id, s])), [data.services])
  const doServidor = useMemo(() => Object.fromEntries(data.columns.map(c => [c.id, data.services.filter(s => s.column_id === c.id).sort(ordemDoQuadro).map(s => s.id)])), [data.columns, data.services])
  const ordem: Record<number, number[]> = local ?? doServidor
  const columns = colunasLocais ? colunasLocais.map(id => data.columns.find(c => c.id === id)!).filter(Boolean) : data.columns
  const colunaDe = (id: number | string, lista = ordem) => typeof id === 'string' ? Number(id.slice(7)) : Number(Object.keys(lista).find(c => lista[Number(c)].includes(id)))
  const imovelDe = (s: Service) => (s.property_id === null ? undefined : data.properties.find(p => p.id === s.property_id)?.name)

  async function gravar(tarefa: () => Promise<unknown>) {
    setError(null)
    try {
      await tarefa()
      onChanged()
    } catch (e) {
      setLocal(null)
      setColunasLocais(null)
      setError(e instanceof Error ? e.message : 'Erro inesperado')
      throw e
    }
  }
  const mover = (id: number, column_id: number, order?: number[]) => gravar(() => api(`/board/cards/${id}`, { method: 'PATCH', json: { column_id, order } })).catch(() => {})

  const aoPegar = ({ active }: DragStartEvent) => {
    if (typeof active.id === 'number') {
      setPego(servicos.get(active.id) ?? null)
      setLocal(ordem)
    }
  }
  const aoPassar = ({ active, over }: DragOverEvent) => {
    if (!over || typeof active.id !== 'number') return
    const id = active.id
    setLocal(l => {
      const lista = l ?? ordem
      const de = colunaDe(id, lista), para = colunaDe(over.id as number | string, lista)
      if (de === para || !lista[para]) return lista
      const destino = [...lista[para]]
      const indice = typeof over.id === 'number' ? destino.indexOf(over.id) : destino.length
      destino.splice(indice, 0, id)
      return { ...lista, [de]: lista[de].filter(x => x !== id), [para]: destino }
    })
  }
  const aoSoltar = ({ active, over }: DragEndEvent) => {
    setPego(null)
    if (typeof active.id === 'string') {
      const ids = columns.map(c => c.id)
      const para = over && colunaDe(over.id as number | string)
      if (!para || idColuna(para) === active.id) return
      const nova = arrayMove(ids, ids.indexOf(colunaDe(active.id)), ids.indexOf(para))
      setColunasLocais(nova)
      gravar(() => api('/board/columns/order', { method: 'PUT', json: { ids: nova } })).catch(() => {})
      return
    }
    if (!over || !local) return setLocal(null)
    const id = active.id
    const coluna = colunaDe(id)
    let lista = ordem[coluna]
    if (typeof over.id === 'number' && over.id !== id && lista.includes(over.id)) lista = arrayMove(lista, lista.indexOf(id), lista.indexOf(over.id))
    if (coluna === servicos.get(id)?.column_id && lista.join() === doServidor[coluna].join()) return setLocal(null)
    setLocal({ ...ordem, [coluna]: lista })
    mover(id, coluna, filtrando ? undefined : lista)
  }

  return (
    <>
      {error && <Erro>{error}</Erro>}
      <DndContext id="quadro" sensors={sensores} collisionDetection={closestCorners} onDragStart={aoPegar} onDragOver={aoPassar} onDragEnd={aoSoltar} onDragCancel={() => { setPego(null); setLocal(null) }} accessibility={FALAS}>
        <div className={`-mx-4 flex items-start gap-3.5 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8 ${pego ? '' : 'max-sm:snap-x max-sm:snap-mandatory'}`}>
          <SortableContext items={columns.map(c => idColuna(c.id))} strategy={horizontalListSortingStrategy}>
            {columns.map(c => {
              const ids = ordem[c.id] ?? []
              const limite = visiveis[c.id] ?? POR_VEZ
              return (
                <Coluna key={c.id} coluna={c} total={ids.length} ids={ids.slice(0, limite)} escondidos={ids.length - limite} onEditar={() => setEditando({ coluna: c })} onMais={() => setVisiveis(v => ({ ...v, [c.id]: limite + POR_VEZ }))} onCriar={name => gravar(() => api('/service/register', { method: 'POST', json: { name, column_id: c.id } }))}>
                  {ids.slice(0, limite).map(id => servicos.get(id)).filter(s => !!s).map(s => <Cartao key={s.id} s={s} imovel={imovelDe(s)} columns={columns} onOpen={() => onOpen(s)} onMover={coluna => mover(s.id, coluna)} />)}
                </Coluna>
              )
            })}
          </SortableContext>
          <button onClick={() => setEditando({ coluna: null })} className="botao botao-leve w-[12.5rem] shrink-0 justify-start border border-dashed border-borda"><Plus className="size-4.5" />Nova coluna</button>
        </div>
        <DragOverlay>{pego && <ul><Cartao s={pego} imovel={imovelDe(pego)} columns={columns} solto /></ul>}</DragOverlay>
      </DndContext>
      {editando && <EditarColuna coluna={editando.coluna} onClose={() => setEditando(null)} onChanged={onChanged} />}
    </>
  )
}
