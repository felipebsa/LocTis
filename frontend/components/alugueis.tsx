'use client'

import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Selo } from '@/components/marca'
import { Modal } from '@/components/modal'
import { linkWhatsApp } from '@/components/resources'
import { api, type Payment, type Rent } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { diasAte } from '@/lib/dashboard'
import { brl, fmtDay, maskCpf } from '@/lib/format'

export const nomeDoMes = (month: string, comAno = true) => {
  const nome = new Date(`${month}T00:00:00`).toLocaleDateString('pt-BR', comAno ? { month: 'long', year: 'numeric' } : { month: 'long' })
  return nome[0].toUpperCase() + nome.slice(1)
}

export const mesAtual = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
export const moverMes = (month: string, passo: number) => {
  const [ano, mes] = month.split('-').map(Number)
  const d = new Date(ano, mes - 1 + passo, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

export const receber = (r: Rent, extra: { amount?: number; paid_at?: string } = {}) =>
  api<Payment>('/payment/register', { method: 'POST', json: { contract_id: r.contract_id, month: r.month, ...extra } })
export const desfazer = (paymentId: number) => api(`/payment/delete/${paymentId}`, { method: 'DELETE' })

export function SeloAluguel({ r }: { r: Rent }) {
  if (r.status === 'paid') return <Selo tom="ok">Recebido em {fmtDay(r.paid_at!).slice(0, 5)}</Selo>
  const dias = diasAte(r.due_date)
  if (r.status === 'late') return <Selo tom="atraso">{-dias} {dias === -1 ? 'dia' : 'dias'} de atraso</Selo>
  return <Selo tom="neutro">{dias === 0 ? 'Vence hoje' : `Vence dia ${fmtDay(r.due_date).slice(0, 5)}`}</Selo>
}

// Mensagem pronta para o dono revisar e enviar pelo WhatsApp dele.
export function Cobranca({ r, onClose }: { r: Rent; onClose: () => void }) {
  const [texto, setTexto] = useState(
    `Oi, ${r.client_name.split(' ')[0]}! O aluguel de ${nomeDoMes(r.month, false).toLowerCase()} de ${r.property_name}, no valor de ${brl(r.value)}${r.charges ? ` (${brl(r.value - r.charges)} de aluguel e ${brl(r.charges)} de ${r.charges_label ?? 'IPTU e condomínio'})` : ''}, venceu em ${fmtDay(r.due_date)}. Consegue me enviar o comprovante hoje?`,
  )
  const [copiado, setCopiado] = useState(false)
  return (
    <Modal title={`Cobrar ${r.client_name}`} onClose={onClose}>
      <div className="px-6 pb-6">
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={5} aria-label="Mensagem" className="campo mt-2 py-2.5" />
        {!r.client_phone && <p className="mt-2 text-[.875rem] text-cinza">Este cliente não tem telefone cadastrado. Copie a mensagem ou cadastre o número em Clientes.</p>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiado(true)).catch(() => {})} className="botao botao-linha">{copiado ? 'Copiada' : 'Copiar mensagem'}</button>
          {r.client_phone && <a href={linkWhatsApp(r.client_phone, texto)} target="_blank" rel="noreferrer" onClick={onClose} className="botao botao-principal">Abrir no WhatsApp</a>}
        </div>
      </div>
    </Modal>
  )
}

// Recibo de um aluguel recebido: imprime (ou salva em PDF) só o papel, ou manda o texto pelo WhatsApp.
export function Recibo({ r, onClose }: { r: Rent; onClose: () => void }) {
  const { user } = useAuth()
  const [documento, setDocumento] = useState('')
  const inclui = r.charges > 0 ? ` O valor inclui ${brl(r.charges)} de ${r.charges_label ?? 'IPTU e condomínio'}.` : ''
  const corpo = `Recebi de ${r.client_name} a quantia de ${brl(r.value)}, referente ao aluguel de ${nomeDoMes(r.month).toLowerCase()} do imóvel ${r.property_name}, paga em ${fmtDay(r.paid_at!)}.${inclui}`
  const assinatura = `${user!.name}${documento.trim() ? `, CPF/CNPJ ${documento.trim()}` : ''}`
  return (
    <Modal title="Recibo de aluguel" onClose={onClose}>
      <div className="px-6 pb-6">
        <article className="recibo cores-fixas bg-cartao mt-2 rounded-lg border border-linha p-6">
          <h3 className="flex items-baseline justify-between gap-4 text-[1.125rem] font-semibold">Recibo<span className="tabular-nums">{brl(r.value)}</span></h3>
          <p className="mt-4 leading-relaxed">{corpo}</p>
          <p className="mt-12 border-t border-tinta pt-2 text-center">{assinatura}</p>
        </article>
        <label className="mt-4 grid gap-1.5 text-[.875rem] font-semibold">Seu CPF ou CNPJ<input value={documento} maxLength={18} onChange={e => setDocumento(maskCpf(e.target.value))} inputMode="numeric" autoComplete="off" className="campo font-normal" /><span className="font-normal text-cinza">Opcional. Sai só neste recibo e não fica guardado.</span></label>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {r.client_phone && <a href={linkWhatsApp(r.client_phone, `RECIBO DE ALUGUEL\n\n${corpo}\n\n${assinatura}`)} target="_blank" rel="noreferrer" className="botao botao-linha">Enviar pelo WhatsApp</a>}
          <button onClick={() => window.print()} className="botao botao-principal"><Printer className="size-4.5" />Imprimir ou salvar PDF</button>
        </div>
      </div>
    </Modal>
  )
}
