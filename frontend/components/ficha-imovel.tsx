'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { MessageCircle, Plus, Trash2 } from 'lucide-react'
import { confirmar } from '@/components/confirmar'
import { Cobranca, desfazer, nomeDoMes, receber, Recibo, SeloAluguel } from '@/components/alugueis'
import { Carregando, Erro, Selo, SeloPrioridade } from '@/components/marca'
import { Modal } from '@/components/modal'
import { excluirRegistro, FormModal, KIND, labelOf, linkWhatsApp, RecordNotes, SeloContrato, SeloImovel, type ResourcePageKey } from '@/components/resources'
import { api, type Rent } from '@/lib/api'
import { contratoAtivoDe, type AppData } from '@/lib/dashboard'
import { brl, fmtDay, maskCep, maskMoney, maskPhone, moneyToInput, parseMoney } from '@/lib/format'

const hoje = () => new Date().toLocaleDateString('en-CA') // AAAA-MM-DD no fuso do aparelho

function Receber({ r, onSalvar, onCancelar }: { r: Rent; onSalvar: (extra: { amount: number; paid_at: string }) => void; onCancelar: () => void }) {
  const [valor, setValor] = useState(moneyToInput(r.value))
  const [data, setData] = useState(hoje)
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    onSalvar({ amount: parseMoney(valor), paid_at: data })
  }
  return (
    <form onSubmit={enviar} className="col-span-full grid grid-cols-2 gap-3 pt-2 sm:grid-cols-[1fr_1fr_auto]">
      <label className="grid gap-1 text-[.875rem] font-semibold">Valor recebido<input autoFocus required inputMode="numeric" value={valor} onChange={e => setValor(maskMoney(e.target.value))} className="campo font-normal" /></label>
      <label className="grid gap-1 text-[.875rem] font-semibold">Data<input required type="date" max={hoje()} value={data} onChange={e => setData(e.target.value)} className="campo font-normal" /></label>
      <span className="flex items-end justify-end gap-2 max-sm:col-span-2"><button type="button" onClick={onCancelar} className="botao botao-leve">Cancelar</button><button className="botao botao-principal">Salvar</button></span>
    </form>
  )
}

// Tudo de um imóvel em uma janela: quem mora, contrato, aluguéis, serviços e notas.
export function FichaImovel({ id, data, rev, onClose, onChanged }: { id: number; data: AppData | null; rev: number; onClose: () => void; onChanged: () => void }) {
  const [rents, setRents] = useState<Rent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<{ page: ResourcePageKey; row: Record<string, unknown> | null } | null>(null)
  const [recebendo, setRecebendo] = useState<string | null>(null)
  const [cobrar, setCobrar] = useState<Rent | null>(null)
  const [recibo, setRecibo] = useState<Rent | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    let off = false
    api<Rent[]>(`/dashboard/property/${id}/rents`)
      .then(r => !off && setRents(r))
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => { off = true }
  }, [id, rev])

  async function executar(tarefa: () => Promise<unknown>) {
    setOcupado(true)
    setError(null)
    try {
      await tarefa()
      setRecebendo(null)
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    } finally {
      setOcupado(false)
    }
  }

  const imovel = data?.properties.find(p => p.id === id)
  if (!data || !imovel) return <Modal title="Imóvel" onClose={onClose}><div className="p-6">{data ? <p className="text-cinza">Este imóvel não existe mais.</p> : <Carregando />}</div></Modal>

  if (form) return <FormModal page={form.page} row={form.row} preset={form.row ? undefined : { property_id: String(id) }} lookups={data} onClose={() => setForm(null)} onSaved={() => { setForm(null); onChanged() }} />
  if (cobrar) return <Cobranca r={cobrar} onClose={() => setCobrar(null)} />
  if (recibo) return <Recibo r={recibo} onClose={() => setRecibo(null)} />

  const contrato = contratoAtivoDe(data, id)
  const cliente = contrato && data.clients.find(c => c.id === contrato.client_id)
  const servicos = data.services.filter(s => s.property_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const secao = 'mx-6 border-t border-linha py-4'

  return (
    <Modal title={imovel.name} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 pb-4 text-cinza">
        {imovel.address !== imovel.name && <span className="w-full">{imovel.address}</span>}
        <SeloImovel status={imovel.status} />
        <SeloPrioridade priority={imovel.priority} />
        <span>{labelOf(KIND, imovel.kind)}</span>
        {imovel.cep && <span>CEP {maskCep(imovel.cep)}</span>}
      </div>
      {error && <div className="px-6"><Erro>{error}</Erro></div>}

      <section className={secao}>
        {contrato ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">{cliente?.name ?? 'Cliente'}</h3>
              <p className="text-cinza">{brl(contrato.value)} por mês, até {fmtDay(contrato.end_date)}</p>
              <SeloContrato c={contrato} />
            </div>
            <span className="flex gap-2">
              {cliente?.phone && <a href={linkWhatsApp(cliente.phone)} target="_blank" rel="noreferrer" className="botao botao-linha" title={maskPhone(cliente.phone)}><MessageCircle className="size-4.5" />WhatsApp</a>}
              <button onClick={() => setForm({ page: 'Contratos', row: contrato })} className="botao botao-linha">Contrato</button>
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-cinza">Sem contrato ativo.</p>
            <button onClick={() => setForm({ page: 'Contratos', row: null })} className="botao botao-linha"><Plus className="size-4.5" />Contrato</button>
          </div>
        )}
      </section>

      <section className={secao}>
        <h3 className="font-semibold">Aluguéis</h3>
        {rents?.length === 0 && <p className="mt-1 text-cinza">Nenhum aluguel nos últimos 12 meses.</p>}
        <ul className="mt-1">
          {rents?.map(r => {
            const chave = `${r.contract_id}-${r.month}`
            return (
              <li key={chave} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-linha py-2.5 not-first:border-t">
                <span className="min-w-0"><span className="block">{nomeDoMes(r.month)} <span className="tabular-nums text-cinza">{brl(r.value)}</span></span>{r.charges > 0 && <span className="block text-[.875rem] text-cinza">Inclui {brl(r.charges)} de {r.charges_label ?? 'IPTU e condomínio'}</span>}<SeloAluguel r={r} /></span>
                {recebendo === chave ? null : r.status === 'paid' ? (
                  <span className="flex">
                    <button disabled={ocupado} onClick={async () => { if (await confirmar({ titulo: 'Desfazer este recebimento?', texto: `O aluguel de ${nomeDoMes(r.month)} volta a ficar em aberto.`, botao: 'Desfazer' })) await executar(() => desfazer(r.payment_id!)) }} className="botao botao-leve px-2.5 text-cinza">Desfazer</button>
                    <button onClick={() => setRecibo(r)} className="botao botao-leve px-2.5">Recibo</button>
                  </span>
                ) : (
                  <span className="flex gap-2">
                    {r.status === 'late' && <button onClick={() => setCobrar(r)} className="botao botao-leve">Cobrar</button>}
                    <button onClick={() => setRecebendo(chave)} className="botao botao-linha">Recebi</button>
                  </span>
                )}
                {recebendo === chave && <Receber r={r} onCancelar={() => setRecebendo(null)} onSalvar={extra => executar(() => receber(r, extra))} />}
              </li>
            )
          })}
        </ul>
      </section>

      <section className={secao}>
        <div className="flex items-center justify-between"><h3 className="font-semibold">Serviços e tarefas</h3><button onClick={() => setForm({ page: 'Serviços', row: null })} className="botao botao-leve -mr-3"><Plus className="size-4.5" />Adicionar</button></div>
        {servicos.length === 0 && <p className="text-cinza">Nenhum serviço.</p>}
        <ul>
          {servicos.map(s => (
            <li key={s.id} className="border-linha not-first:border-t">
              <button onClick={() => setForm({ page: 'Serviços', row: s })} className="flex w-full flex-wrap items-center justify-between gap-x-3 py-2.5 text-left">
                <span className="min-w-0 flex-1 truncate">{s.name} {s.value > 0 && <span className="tabular-nums text-cinza">{brl(s.value)}</span>}</span>
                <Selo tom={s.status === 'completed' ? 'ok' : s.status === 'pending' ? 'aviso' : 'neutro'}>{data.columns.find(c => c.id === s.column_id)?.name}</Selo>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <RecordNotes type="property" id={id} />
      <div className="sticky bottom-0 flex gap-2 border-t border-linha bg-cartao px-6 py-3">
        <button disabled={ocupado} onClick={() => executar(async () => { if (await excluirRegistro('property', id)) onClose() })} className="botao botao-leve -ml-3 mr-auto text-telha"><Trash2 className="size-4.5" />Excluir</button>
        <button onClick={() => setForm({ page: 'Imóveis', row: imovel })} className="botao botao-principal">Editar imóvel</button>
      </div>
    </Modal>
  )
}
