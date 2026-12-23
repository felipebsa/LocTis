'use client'

import { useEffect, useState } from 'react'
import { Erro } from '@/components/marca'
import { api } from '@/lib/api'
import { enderecoCurto, type AppData, type Service } from '@/lib/dashboard'
import { brl } from '@/lib/format'

type Status = Service['status']
const STATUS: { value: Status; label: string; cor: string }[] = [
  { value: 'pending', label: 'Pendente', cor: 'border-barro' },
  { value: 'in_progress', label: 'Em andamento', cor: 'border-pessego' },
  { value: 'completed', label: 'Concluído', cor: 'border-verdete' },
  { value: 'cancelled', label: 'Cancelado', cor: 'border-cinza' },
]
const POR_VEZ = 8

// Serviços em colunas: arraste o cartão ou troque o status na lista dentro dele (funciona no toque e no teclado).
export function Quadro({ data, onOpen, acoes, onChanged }: { data: AppData; onOpen: (s: Service) => void; acoes: (s: Service) => React.ReactNode; onChanged: () => void }) {
  const [movidos, setMovidos] = useState<Record<number, Status>>({}) // mostra a mudança na hora, antes de a API responder
  const [alvo, setAlvo] = useState<Status | null>(null)
  const [visiveis, setVisiveis] = useState<Partial<Record<Status, number>>>({})
  const [error, setError] = useState<string | null>(null)

  // chegaram dados novos do servidor: eles passam a valer
  useEffect(() => setMovidos({}), [data])

  const servicos = data.services.map(s => ({ ...s, status: movidos[s.id] ?? s.status })).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const endereco = (id: number) => enderecoCurto(data.properties.find(p => p.id === id)?.address ?? `Imóvel #${id}`)

  async function mover(id: number, status: Status) {
    if (servicos.find(s => s.id === id)?.status === status) return
    setError(null)
    setMovidos(m => ({ ...m, [id]: status }))
    try {
      await api(`/service/update/patch/${id}`, { method: 'PATCH', json: { status } })
      onChanged()
    } catch (e) {
      setMovidos(({ [id]: _, ...resto }) => resto)
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    }
  }

  return (
    <>
      {error && <Erro>{error}</Erro>}
      <div className="painel grid items-stretch gap-3 p-3 sm:p-4 md:auto-cols-fr md:grid-flow-col">
        {STATUS.map(({ value, label, cor }) => {
          const lista = servicos.filter(s => s.status === value)
          if (value === 'cancelled' && lista.length === 0) return null
          const limite = visiveis[value] ?? POR_VEZ
          return (
            <section
              key={value}
              aria-label={label}
              onDragOver={e => { e.preventDefault(); setAlvo(value) }}
              onDragLeave={e => !e.currentTarget.contains(e.relatedTarget as Node) && setAlvo(null)}
              onDrop={e => { e.preventDefault(); setAlvo(null); const id = Number(e.dataTransfer.getData('text/plain')); if (id) mover(id, value) }}
              className={`min-w-0 rounded-[10px] p-3 transition-colors md:min-h-80 ${alvo === value ? 'bg-verdete/35' : 'bg-tinta/5'}`}
            >
              <h2 className="flex justify-between px-1 pb-3 font-semibold">{label}<span className="font-normal tabular-nums text-cinza">{lista.length}</span></h2>
              <ul className="grid gap-2.5">
                {lista.slice(0, limite).map(s => (
                  <li key={s.id} draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(s.id)); e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => setAlvo(null)} className={`relative cursor-grab rounded-lg border-t-4 bg-areia p-3.5 active:cursor-grabbing ${cor}`}>
                    <button onClick={() => onOpen(s)} className="block w-full text-left font-semibold leading-snug after:absolute after:inset-0 hover:underline hover:underline-offset-4">{s.name}</button>
                    <p className="mt-1 text-[15px] leading-snug text-cinza">{endereco(s.property_id)}</p>
                    <p className="mt-2 font-semibold tabular-nums">{brl(s.value)}</p>
                    <div className="relative z-10 mt-2 flex items-center justify-between gap-1">
                      <select value={s.status} onChange={e => mover(s.id, e.target.value as Status)} aria-label={`Status de ${s.name}`} className="-ml-1 min-h-10 min-w-0 cursor-pointer rounded-md bg-transparent px-1 text-[15px] hover:bg-tinta/10">
                        {STATUS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <span className="-mr-2 flex">{acoes(s)}</span>
                    </div>
                  </li>
                ))}
              </ul>
              {lista.length === 0 && <p className="px-1 text-[15px] text-cinza">Nenhum serviço aqui.</p>}
              {lista.length > limite && <button onClick={() => setVisiveis(v => ({ ...v, [value]: limite + POR_VEZ }))} className="botao botao-leve mt-2 w-full">Mostrar mais {Math.min(POR_VEZ, lista.length - limite)}</button>}
            </section>
          )
        })}
      </div>
    </>
  )
}
