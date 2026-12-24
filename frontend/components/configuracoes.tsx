'use client'

import { useState } from 'react'
import { closestCenter, DndContext, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical } from 'lucide-react'
import { AparenciaAba } from '@/components/aparencia'
import { arrumar, FALAS, useSensores } from '@/components/blocos'
import { Guardados } from '@/components/guardados'
import { Erro, Titulo } from '@/components/marca'
import { Abas } from '@/components/resources'
import type { BlocoSalvo } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { NAV } from '@/lib/painel'

const ABAS = [{ value: 'aparencia', label: 'Aparência' }, { value: 'menu', label: 'Menu' }, { value: 'arquivados', label: 'Arquivados' }, { value: 'lixeira', label: 'Lixeira' }]

export function ConfiguracoesPage() {
  // cada aba tem endereço (#configuracoes/lixeira), para outras telas levarem direto a ela
  const [aba, setAba] = useState(() => ABAS.find(a => a.value === location.hash.split('/')[1])?.value ?? 'aparencia')
  const mudar = (nova: string) => {
    history.replaceState(history.state, '', `#configuracoes/${nova}`)
    setAba(nova)
  }
  return (
    <div className="max-w-3xl">
      <Titulo>Configurações</Titulo>
      <Abas abas={ABAS} atual={aba} onMudar={mudar} rotulo="Configurações" />
      {aba === 'aparencia' && <AparenciaAba />}
      {aba === 'menu' && <Menu />}
      {aba === 'arquivados' && <Guardados key="archive" shelf="archive" />}
      {aba === 'lixeira' && <Guardados key="trash" shelf="trash" />}
    </div>
  )
}

function Linha({ b, primeiro, ultimo, onMover, onMostrar }: { b: BlocoSalvo; primeiro: boolean; ultimo: boolean; onMover: (passo: number) => void; onMostrar: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: b.id })
  const { label, icon: Icon } = NAV.find(n => n.id === b.id)!
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={`flex items-center gap-0.5 border-linha bg-cartao px-2 py-1 not-first:border-t ${isDragging ? 'relative z-10' : ''}`}>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Arrastar ${label}`} className={`flex min-h-11 min-w-0 flex-1 cursor-grab touch-manipulation items-center gap-3 px-2 text-left font-semibold active:cursor-grabbing ${b.visible ? '' : 'text-cinza line-through'}`}>
        <GripVertical className="size-4.5 shrink-0 text-cinza" /><Icon className="size-4.5 shrink-0 text-cinza" strokeWidth={1.9} /><span className="truncate">{label}</span>
      </button>
      <button disabled={primeiro} onClick={() => onMover(-1)} className="icone" aria-label={`Subir ${label}`}><ArrowUp className="size-4.5" /></button>
      <button disabled={ultimo} onClick={() => onMover(1)} className="icone" aria-label={`Descer ${label}`}><ArrowDown className="size-4.5" /></button>
      {b.id === 'inicio' ? <span className="w-10" /> : <button onClick={onMostrar} className="icone" aria-label={b.visible ? `Esconder ${label}` : `Mostrar ${label}`} title={b.visible ? 'Esconder' : 'Mostrar'}>{b.visible ? <Eye className="size-4.5" /> : <EyeOff className="size-4.5" />}</button>}
    </li>
  )
}

function Menu() {
  const { user, salvarBlocos } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const sensores = useSensores()
  const ordem = arrumar(NAV.map(n => ({ id: n.id, size: 1 })), user?.preferences?.menu)
  const salvar = (nova: BlocoSalvo[]) => {
    setError(null)
    salvarBlocos('menu', nova).catch(e => setError(`O menu não foi salvo. ${e instanceof Error ? e.message : ''}`))
  }
  const soltar = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) salvar(arrayMove(ordem, ordem.findIndex(b => b.id === active.id), ordem.findIndex(b => b.id === over.id)))
  }
  return (
    <>
      <p className="mb-4 text-cinza">Arraste para mudar a ordem e use o olho para esconder o que você não usa. No celular, os três primeiros ficam na barra de baixo.</p>
      {error && <Erro>{error}</Erro>}
      <DndContext id="menu" sensors={sensores} collisionDetection={closestCenter} onDragEnd={soltar} accessibility={FALAS}>
        <SortableContext items={ordem.map(b => b.id)} strategy={verticalListSortingStrategy}>
          <ul className="painel overflow-hidden">
            {ordem.map((b, i) => <Linha key={b.id} b={b} primeiro={i === 0} ultimo={i === ordem.length - 1} onMover={passo => salvar(arrayMove(ordem, i, i + passo))} onMostrar={() => salvar(ordem.map(x => (x.id === b.id ? { ...x, visible: !x.visible } : x)))} />)}
          </ul>
        </SortableContext>
      </DndContext>
      <button onClick={() => salvar([])} disabled={!user?.preferences?.menu?.length} className="botao botao-leve -ml-3 mt-3">Voltar ao original</button>
      <p className="mt-2 text-cinza">Para escolher o que aparece dentro do Início e dos Relatórios, abra a página e clique em Organizar.</p>
    </>
  )
}
