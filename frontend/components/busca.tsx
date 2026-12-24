'use client'

import { useState } from 'react'
import { Building2, FileText, Search, User, Wrench, type LucideIcon } from 'lucide-react'
import { Carregando } from '@/components/marca'
import { Modal } from '@/components/modal'
import { nomeDe, semAcento } from '@/components/resources'
import { contratoAtivoDe } from '@/lib/dashboard'
import { brl, fmtDay, onlyDigits } from '@/lib/format'
import { usePainel } from '@/lib/painel'

const POR_GRUPO = 5
type Achado = { key: string; icon: LucideIcon; titulo: string; sub: string; abrir: () => void }

// Busca única: imóveis, clientes, contratos e serviços. Enter abre o primeiro resultado.
export function Busca({ onClose }: { onClose: () => void }) {
  const { data, abrir: abrirFicha } = usePainel()
  const [texto, setTexto] = useState('')
  const termo = semAcento(texto.trim())
  const digitos = onlyDigits(texto)
  const acha = (...campos: (string | null | undefined)[]) => semAcento(campos.join(' ')).includes(termo)

  const achados: Achado[] = !data || !termo ? [] : [
    ...data.properties.filter(p => acha(p.name, p.address)).slice(0, POR_GRUPO).map(p => {
      const contrato = contratoAtivoDe(data, p.id)
      return { key: `i${p.id}`, icon: Building2, titulo: p.name, sub: data.clients.find(c => c.id === contrato?.client_id)?.name ?? p.address, abrir: () => abrirFicha('property', p.id) }
    }),
    ...data.clients.filter(c => acha(c.name, c.email) || (digitos.length >= 4 && (c.cpf.includes(digitos) || c.phone?.includes(digitos)))).slice(0, POR_GRUPO).map(c => ({ key: `c${c.id}`, icon: User, titulo: c.name, sub: 'Cliente', abrir: () => abrirFicha('client', c.id) })),
    ...data.contracts.filter(c => acha(nomeDe('contract', c.id, data))).slice(0, POR_GRUPO).map(c => ({ key: `k${c.id}`, icon: FileText, titulo: nomeDe('contract', c.id, data), sub: `Contrato, ${brl(c.value)} por mês, até ${fmtDay(c.end_date)}`, abrir: () => abrirFicha('contract', c.id) })),
    ...data.services.filter(s => acha(s.name, s.description)).slice(0, POR_GRUPO).map(s => ({ key: `s${s.id}`, icon: Wrench, titulo: s.name, sub: data.properties.find(p => p.id === s.property_id)?.name ?? 'Sem imóvel', abrir: () => abrirFicha('service', s.id) })),
  ]
  const abrir = (a: Achado | undefined) => {
    if (!a) return
    onClose()
    a.abrir()
  }
  return (
    <Modal title="Buscar" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); abrir(achados[0]) }} className="relative px-6 pb-3">
        <Search className="pointer-events-none absolute left-9 top-[21px] size-4.5 -translate-y-1/2 text-cinza" />
        <input type="search" value={texto} onChange={e => setTexto(e.target.value)} placeholder="Imóvel, cliente, contrato ou serviço" aria-label="Buscar em tudo" autoComplete="off" className="campo pl-10" />
      </form>
      <div className="min-h-56 px-3.5 pb-4" aria-live="polite">
        {!data ? <Carregando /> : termo && achados.length === 0 ? <p className="px-2.5 py-6 text-center text-cinza">Nada encontrado.</p> : achados.map(a => (
          <button key={a.key} onClick={() => abrir(a)} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left hover:bg-suave">
            <a.icon className="size-4.5 shrink-0 text-cinza" strokeWidth={1.9} />
            <span className="min-w-0"><span className="block truncate font-semibold">{a.titulo}</span><span className="block truncate text-[.875rem] text-cinza">{a.sub}</span></span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
