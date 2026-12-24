'use client'

import { useState } from 'react'
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, EyeOff, GripVertical, LayoutGrid, Plus } from 'lucide-react'
import { Erro } from '@/components/marca'
import type { BlocoSalvo, PaginaComBlocos } from '@/lib/api'
import { useAuth } from '@/lib/auth'

export type Bloco = { id: string; titulo: string; size: number; escondido?: boolean; conteudo: React.ReactNode }

// No toque, segurar um instante começa o arraste; assim a rolagem com o dedo continua funcionando.
export function useSensores() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
}

export const FALAS = {
  screenReaderInstructions: { draggable: 'Aperte espaço para pegar, as setas para mover, espaço para soltar e Esc para cancelar.' },
  announcements: {
    onDragStart: () => 'Item pego.',
    onDragOver: () => 'Item mudou de lugar.',
    onDragEnd: () => 'Item solto.',
    onDragCancel: () => 'Movimento cancelado.',
  },
}

const LARGURA: Record<number, string> = { 1: '', 2: 'xl:col-span-2', 3: 'xl:col-span-3' }

function Item({ bloco, size, organizando, primeiro, ultimo, onMover, onLargura, onEsconder }: { bloco: Bloco; size: number; organizando: boolean; primeiro: boolean; ultimo: boolean; onMover: (passo: number) => void; onLargura: (n: number) => void; onEsconder: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: bloco.id, disabled: !organizando })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={`@container min-w-0 ${LARGURA[size]} ${isDragging ? 'relative z-20 opacity-90' : ''}`}>
      {organizando && (
        <div className="mb-1.5 flex items-center gap-0.5 rounded-lg bg-suave px-1">
          <button ref={setActivatorNodeRef} {...attributes} {...listeners} className="flex min-h-11 min-w-0 flex-1 cursor-grab touch-manipulation items-center gap-2 px-1.5 text-left font-semibold active:cursor-grabbing" aria-label={`Arrastar ${bloco.titulo}`}>
            <GripVertical className="size-4.5 shrink-0 text-cinza" /><span className="truncate">{bloco.titulo}</span>
          </button>
          <select value={size} onChange={e => onLargura(Number(e.target.value))} aria-label={`Largura de ${bloco.titulo}`} className="min-h-10 rounded-md bg-transparent px-1 text-[.875rem] max-xl:hidden">
            <option value={1}>Pequeno</option><option value={2}>Médio</option><option value={3}>Inteiro</option>
          </select>
          <button disabled={primeiro} onClick={() => onMover(-1)} className="icone" aria-label={`Subir ${bloco.titulo}`}><ArrowUp className="size-4.5" /></button>
          <button disabled={ultimo} onClick={() => onMover(1)} className="icone" aria-label={`Descer ${bloco.titulo}`}><ArrowDown className="size-4.5" /></button>
          <button onClick={onEsconder} className="icone" aria-label={`Esconder ${bloco.titulo}`} title="Esconder"><EyeOff className="size-4.5" /></button>
        </div>
      )}
      <div inert={organizando} className={organizando ? 'max-h-72 overflow-hidden rounded-xl opacity-70' : ''}>{bloco.conteudo}</div>
    </div>
  )
}

// A arrumação salva vem primeiro; blocos criados depois dela entram no fim.
export function arrumar(padrao: Pick<Bloco, 'id' | 'size' | 'escondido'>[], salvos: BlocoSalvo[] | undefined): BlocoSalvo[] {
  const existe = new Set(padrao.map(b => b.id))
  const guardados = (salvos ?? []).filter(b => existe.has(b.id))
  const vistos = new Set(guardados.map(b => b.id))
  return [...guardados, ...padrao.filter(b => !vistos.has(b.id)).map(b => ({ id: b.id, visible: !b.escondido, size: b.size }))]
}

export const BotaoOrganizar = ({ ativo, onClick }: { ativo: boolean; onClick: () => void }) => (
  <button onClick={onClick} aria-pressed={ativo} className={`botao ${ativo ? 'botao-principal' : 'botao-linha'}`}><LayoutGrid className="size-4.5" /><span className={ativo ? '' : 'max-sm:sr-only'}>{ativo ? 'Pronto' : 'Organizar'}</span></button>
)

// Página feita de blocos. No modo Organizar dá para arrastar, mudar a largura e esconder; fora dele, nada disso aparece.
export function Blocos({ pagina, blocos, organizando }: { pagina: PaginaComBlocos; blocos: Bloco[]; organizando: boolean }) {
  const { user, salvarBlocos } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const sensores = useSensores()
  const ordem = arrumar(blocos, user?.preferences?.[pagina])
  const visiveis = ordem.filter(b => b.visible)
  const escondidos = ordem.filter(b => !b.visible)
  const blocoDe = (id: string) => blocos.find(b => b.id === id)!

  const salvar = (nova: BlocoSalvo[]) => {
    setError(null)
    salvarBlocos(pagina, nova).catch(e => setError(`A arrumação não foi salva. ${e instanceof Error ? e.message : ''}`))
  }
  const mudar = (id: string, campos: Partial<BlocoSalvo>) => salvar(ordem.map(b => (b.id === id ? { ...b, ...campos } : b)))
  const mover = (de: number, para: number) => salvar([...arrayMove(visiveis, de, para), ...escondidos])
  const soltar = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) mover(visiveis.findIndex(b => b.id === active.id), visiveis.findIndex(b => b.id === over.id))
  }

  return (
    <>
      {error && <Erro>{error}</Erro>}
      {organizando && (
        <div className="painel mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <p className="mr-auto">Arraste os blocos para trocar de lugar.</p>
          {escondidos.map(b => <button key={b.id} onClick={() => salvar([...visiveis, { ...b, visible: true }, ...escondidos.filter(x => x.id !== b.id)])} className="botao botao-linha"><Plus className="size-4.5" />{blocoDe(b.id).titulo}</button>)}
          <button onClick={() => salvar([])} className="botao botao-leve text-cinza">Voltar ao padrão</button>
        </div>
      )}
      <DndContext id={`blocos-${pagina}`} sensors={sensores} collisionDetection={closestCenter} onDragEnd={soltar} accessibility={FALAS}>
        <SortableContext items={visiveis.map(b => b.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3">
            {visiveis.map((b, i) => (
              <Item key={b.id} bloco={blocoDe(b.id)} size={b.size} organizando={organizando} primeiro={i === 0} ultimo={i === visiveis.length - 1} onMover={passo => mover(i, i + passo)} onLargura={size => mudar(b.id, { size })} onEsconder={() => mudar(b.id, { visible: false })} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {visiveis.length === 0 && !organizando && <p className="painel px-5 py-8 text-center text-cinza">Todos os blocos estão escondidos. Use Organizar para mostrar de novo.</p>}
    </>
  )
}
