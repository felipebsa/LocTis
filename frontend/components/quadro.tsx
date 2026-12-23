'use client'

import { useEffect, useState } from 'react'
import { Erro } from '@/components/marca'
import { api } from '@/lib/api'
import { enderecoCurto, type AppData, type Service } from '@/lib/dashboard'
import { brl } from '@/lib/format'

type Status = Service['status']
const STATUS: { value: Status; label: string; cor: string }[] = [
  { value: 'pending', label: 'Pendente', cor: 'bg-aviso' },
  { value: 'in_progress', label: 'Em andamento', cor: 'bg-petroleo' },
  { value: 'completed', label: 'Concluído', cor: 'bg-certo' },
  { value: 'cancelled', label: 'Cancelado', cor: 'bg-cinza' },
]
const POR_VEZ = 8

// Serviços em colunas: arraste o cartão ou troque o status na lista dentro dele (funciona no toque e no teclado).
export function Quadro({ data, onOpen, onChanged }: { data: AppData; onOpen: (s: Service) => void; onChanged: () => void }) {
  const [movidos, setMovidos] = useState<Record<number, Status>>({}) // mostra a mudança na hora, antes de a API responder
  const [aba, setAba] = useState<Status>('pending') // no celular, uma situação por vez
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
      <div className="mb-3 flex gap-1 overflow-x-auto md:hidden" role="group" aria-label="Situação">
        {STATUS.map(o => <button key={o.value} onClick={() => setAba(o.value)} aria-pressed={aba === o.value} className="aba">{o.label} {servicos.filter(s => s.status === o.value).length}</button>)}
      </div>
      <div className="grid items-start gap-4 md:auto-cols-fr md:grid-flow-col">
        {STATUS.map(({ value, label, cor }) => {
          const lista = servicos.filter(s => s.status === value)
          const escondida = value === 'cancelled' && lista.length === 0 ? 'md:hidden' : ''
          const limite = visiveis[value] ?? POR_VEZ
          return (
            <section
              key={value}
              aria-label={label}
              onDragOver={e => { e.preventDefault(); setAlvo(value) }}
              onDragLeave={e => !e.currentTarget.contains(e.relatedTarget as Node) && setAlvo(null)}
              onDrop={e => { e.preventDefault(); setAlvo(null); const id = Number(e.dataTransfer.getData('text/plain')); if (id) mover(id, value) }}
              className={`min-w-0 rounded-xl p-2.5 transition-colors md:min-h-80 ${aba === value ? '' : 'max-md:hidden'} ${escondida} ${alvo === value ? 'bg-verdete/25' : 'bg-suave/70'}`}
            >
              <h2 className="flex items-center gap-2 px-1.5 pb-2.5 text-[14px] font-semibold max-md:hidden"><i className={`size-2 rounded-full ${cor}`} />{label}<span className="ml-auto font-normal tabular-nums text-cinza">{lista.length}</span></h2>
              <ul className="grid gap-2.5">
                {lista.slice(0, limite).map(s => (
                  <li key={s.id} draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(s.id)); e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => setAlvo(null)} className="relative cursor-grab rounded-lg border border-linha bg-white p-3.5 active:cursor-grabbing">
                    <button onClick={() => onOpen(s)} className="block w-full text-left font-semibold leading-snug after:absolute after:inset-0 hover:underline hover:underline-offset-4">{s.name}</button>
                    <p className="mt-1 text-[15px] leading-snug text-cinza">{endereco(s.property_id)}</p>
                                        <div className="relative z-10 mt-2 flex items-center justify-between gap-1">
                      <select value={s.status} onChange={e => mover(s.id, e.target.value as Status)} aria-label={`Status de ${s.name}`} className="-ml-1 min-h-10 min-w-0 cursor-pointer rounded-md bg-transparent px-1 text-[15px] hover:bg-tinta/10">
                        {STATUS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <span className="font-medium tabular-nums">{brl(s.value)}</span>
                    </div>
                  </li>
                ))}
              </ul>
              {lista.length === 0 && <p className="px-1.5 py-2 text-[14px] text-cinza">Nenhum serviço aqui.</p>}
              {lista.length > limite && <button onClick={() => setVisiveis(v => ({ ...v, [value]: limite + POR_VEZ }))} className="botao botao-leve mt-2 w-full">Mostrar mais {Math.min(POR_VEZ, lista.length - limite)}</button>}
            </section>
          )
        })}
      </div>
    </>
  )
}
