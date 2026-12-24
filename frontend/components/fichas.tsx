'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Archive, ArrowUpRight, ChevronRight, Mail, MessageCircle, Phone, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Cobranca, desfazer, nomeDoMes, receber, Recibo, SeloAluguel } from '@/components/alugueis'
import { avisar } from '@/components/aviso'
import { confirmar } from '@/components/confirmar'
import { Carregando, Erro, Selo, SeloPrioridade } from '@/components/marca'
import { Modal } from '@/components/modal'
import { camposDe, clientLabel, ENTITY_LABEL, FormModal, KIND, labelOf, linkWhatsApp, nomeDe, propLabel, RecordNotes, SeloContrato, SeloImovel, type ResourcePageKey, type Row } from '@/components/resources'
import { api, type Contract, type NoteEntityType, type Rent, type Shelf } from '@/lib/api'
import { comArquivados, contratoAtivoDe, diasAte, renovado, type AppData } from '@/lib/dashboard'
import { brl, fmtDay, maskCep, maskMoney, maskPhone, moneyToInput, parseMoney } from '@/lib/format'
import { avisoDeEncerrados, guardar, restaurar } from '@/lib/guardar'
import { usePainel, type Ficha } from '@/lib/painel'

const PAGINA: Record<NoteEntityType, ResourcePageKey> = { property: 'Imóveis', client: 'Clientes', contract: 'Contratos', service: 'Serviços' }
const LISTA: Record<NoteEntityType, 'properties' | 'clients' | 'contracts' | 'services'> = { property: 'properties', client: 'clients', contract: 'contracts', service: 'services' }
const secao = 'mx-6 border-t border-linha py-4'
const hoje = () => new Date().toLocaleDateString('en-CA') // AAAA-MM-DD no fuso do aparelho
const mensagem = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')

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

// Leva a outro registro. A seta mostra que dá para tocar.
function Ligacao({ tipo, id, titulo, sub, children }: { tipo: NoteEntityType; id: number; titulo: string; sub?: string; children?: React.ReactNode }) {
  const { abrir } = usePainel()
  return (
    <button onClick={() => abrir(tipo, id)} className="-mx-2.5 flex w-[calc(100%+1.25rem)] items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-suave">
      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{titulo}</span>{sub && <span className="block truncate text-[.875rem] text-cinza">{sub}</span>}</span>
      {children}
      <ChevronRight className="size-4.5 shrink-0 text-cinza" aria-hidden="true" />
    </button>
  )
}

function Cabecalho({ titulo, acao }: { titulo: string; acao?: React.ReactNode }) {
  return <div className="mb-1 flex min-h-10 items-center justify-between gap-3"><h3 className="font-semibold">{titulo}</h3>{acao}</div>
}
const Adicionar = ({ onClick, children = 'Adicionar' }: { onClick: () => void; children?: string }) => <button onClick={onClick} className="botao botao-leve -mr-3"><Plus className="size-4.5" />{children}</button>

// Aluguéis de um imóvel, de um cliente ou de um contrato, com receber, cobrar e recibo.
function Alugueis({ tipo, id, contrato, onCobrar, onRecibo }: { tipo: 'property' | 'client'; id: number; contrato?: number; onCobrar: (r: Rent) => void; onRecibo: (r: Rent) => void }) {
  const { rev, mudou } = usePainel()
  const [todos, setTodos] = useState<Rent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recebendo, setRecebendo] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [abertos, setAbertos] = useState(false)
  useEffect(() => {
    let off = false
    api<Rent[]>(`/dashboard/${tipo}/${id}/rents`)
      .then(r => !off && setTodos(r))
      .catch(e => !off && setError(mensagem(e)))
    return () => { off = true }
  }, [tipo, id, rev])
  async function executar(tarefa: () => Promise<unknown>) {
    setOcupado(true)
    setError(null)
    try {
      await tarefa()
      setRecebendo(null)
      mudou()
    } catch (e) {
      setError(mensagem(e))
    } finally {
      setOcupado(false)
    }
  }
  const rents = todos?.filter(r => contrato === undefined || r.contract_id === contrato)
  const deve = rents?.filter(r => r.status === 'late').reduce((soma, r) => soma + r.value, 0) ?? 0
  return (
    <section className={secao}>
      <Cabecalho titulo="Aluguéis" acao={deve > 0 && <Selo tom="atraso">{brl(deve)} em atraso</Selo>} />
      {error && <Erro>{error}</Erro>}
      {rents?.length === 0 && <p className="text-cinza">Nenhum aluguel nos últimos 12 meses.</p>}
      <ul>
        {rents?.slice(0, abertos ? undefined : 4).map(r => {
          const chave = `${r.contract_id}-${r.month}`
          return (
            <li key={chave} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-linha py-2.5 not-first:border-t">
              <span className="min-w-0"><span className="block">{nomeDoMes(r.month)} <span className="tabular-nums text-cinza">{brl(r.value)}</span></span>{tipo === 'client' && contrato === undefined && <span className="block truncate text-[.875rem] text-cinza">{r.property_name}</span>}{r.charges > 0 && <span className="block text-[.875rem] text-cinza">Inclui {brl(r.charges)} de {r.charges_label ?? 'IPTU e condomínio'}</span>}<SeloAluguel r={r} /></span>
              {recebendo === chave ? null : r.status === 'paid' ? (
                <span className="flex max-sm:flex-col">
                  <button disabled={ocupado} onClick={async () => { if (await confirmar({ titulo: 'Desfazer este recebimento?', texto: `O aluguel de ${nomeDoMes(r.month)} volta a ficar em aberto.`, botao: 'Desfazer' })) await executar(() => desfazer(r.payment_id!)) }} className="botao botao-leve px-2.5 text-cinza">Desfazer</button>
                  <button onClick={() => onRecibo(r)} className="botao botao-leve px-2.5">Recibo</button>
                </span>
              ) : (
                <span className="flex gap-2">
                  {r.status === 'late' && <button onClick={() => onCobrar(r)} className="botao botao-leve px-2.5">Cobrar</button>}
                  <button onClick={() => setRecebendo(chave)} className="botao botao-linha">Recebi</button>
                </span>
              )}
              {recebendo === chave && <Receber r={r} onCancelar={() => setRecebendo(null)} onSalvar={extra => executar(async () => { const pago = await receber(r, extra); avisar('Aluguel recebido', async () => { await desfazer(pago.id); mudou() }, true) })} />}
            </li>
          )
        })}
      </ul>
      {rents && rents.length > 4 && <button onClick={() => setAbertos(!abertos)} className="botao botao-leve -ml-3 text-destaque">{abertos ? 'Mostrar menos' : `Ver os ${rents.length} meses`}</button>}
    </section>
  )
}

function Renovar({ c, data, onClose }: { c: Contract; data: AppData; onClose: () => void }) {
  const { mudou, abrir } = usePainel()
  const inicio = new Date(`${c.end_date.slice(0, 10)}T00:00:00`)
  const [fim, setFim] = useState(() => new Date(inicio.getFullYear() + 1, inicio.getMonth(), inicio.getDate()).toLocaleDateString('en-CA'))
  const [valor, setValor] = useState(moneyToInput(c.value))
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const novo = parseMoney(valor)
  const mudanca = novo > 0 && novo !== c.value ? ((novo / c.value - 1) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2, signDisplay: 'exceptZero' }) : null
  async function salvar(e: FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setError(null)
    try {
      const criado = await api<Contract>(`/contract/renew/${c.id}`, { method: 'POST', json: { end_date: `${fim}T00:00:00`, value: novo } })
      mudou()
      onClose()
      abrir('contract', criado.id)
      avisar('Contrato renovado')
    } catch (err) {
      setError(mensagem(err))
      setOcupado(false)
    }
  }
  return (
    <Modal title="Renovar contrato" onClose={onClose}>
      <form onSubmit={salvar} className="grid gap-4 px-6 pb-6 pt-1 sm:grid-cols-2">
        <p className="text-cinza sm:col-span-2">{nomeDe('contract', c.id, data)}. O novo contrato começa em {fmtDay(c.end_date)}, quando este acaba. O antigo fica no histórico com o valor de hoje.</p>
        <label className="grid content-start gap-1.5 text-[.875rem] font-semibold">Novo término<input type="date" required min={c.end_date.slice(0, 10)} value={fim} onChange={e => setFim(e.target.value)} className="campo font-normal" /></label>
        <label className="grid content-start gap-1.5 text-[.875rem] font-semibold">Novo aluguel (R$)<input required inputMode="numeric" value={valor} onChange={e => setValor(maskMoney(e.target.value))} className="campo font-normal" /><span className="font-normal text-cinza">{mudanca ? `${mudanca}% sobre ${brl(c.value)}` : `Índice do contrato: ${c.extra_data?.indice_reajuste ?? 'não informado'}`}</span></label>
        {error && <div className="sm:col-span-2"><Erro>{error}</Erro></div>}
        <button disabled={ocupado || !(novo > 0)} className="botao botao-principal justify-self-end sm:col-span-2">Renovar</button>
      </form>
    </Modal>
  )
}

function DoImovel({ id, data }: { id: number; data: AppData }) {
  const { criar } = usePainel()
  const imovel = data.properties.find(p => p.id === id)!
  const contratos = data.contracts.filter(c => c.property_id === id)
  const contrato = contratoAtivoDe(data, id)
  const cliente = contrato && data.clients.find(c => c.id === contrato.client_id)
  const outros = contratos.filter(c => c !== contrato).sort((a, b) => b.end_date.localeCompare(a.end_date))
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 pb-4 text-cinza">
        {imovel.address !== imovel.name && <span className="w-full">{imovel.address}</span>}
        <SeloImovel status={imovel.status} />
        <SeloPrioridade priority={imovel.priority} />
        <span>{labelOf(KIND, imovel.kind)}</span>
        {imovel.cep && <span>CEP {maskCep(imovel.cep)}</span>}
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(imovel.address)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 font-semibold text-destaque">Ver no mapa<ArrowUpRight className="size-4" /></a>
      </div>
      <section className={secao}>
        <Cabecalho titulo="Quem mora" acao={!contrato && <Adicionar onClick={() => criar('Contratos', { property_id: String(id) })}>Fazer contrato</Adicionar>} />
        {!contrato && <p className="text-cinza">Sem contrato ativo.</p>}
        {contrato && cliente && (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1"><Ligacao tipo="client" id={cliente.id} titulo={cliente.name} sub={cliente.phone ? maskPhone(cliente.phone) : undefined} /></div>
            {cliente.phone && <a href={linkWhatsApp(cliente.phone)} target="_blank" rel="noreferrer" className="botao botao-linha px-3" aria-label="WhatsApp" title="WhatsApp"><MessageCircle className="size-4.5" /></a>}
          </div>
        )}
        {contrato && <Ligacao tipo="contract" id={contrato.id} titulo={`${brl(contrato.value)} por mês`} sub={`Contrato até ${fmtDay(contrato.end_date)}`}><SeloContrato c={contrato} data={data} /></Ligacao>}
        {outros.length > 0 && <details className="group"><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-destaque">Outros contratos ({outros.length})</summary>{outros.map(c => <Ligacao key={c.id} tipo="contract" id={c.id} titulo={clientLabel(data, c.client_id)} sub={`${fmtDay(c.start_date)} a ${fmtDay(c.end_date)}`}><SeloContrato c={c} data={data} /></Ligacao>)}</details>}
      </section>
    </>
  )
}

function Servicos({ property, data }: { property: number; data: AppData }) {
  const { criar } = usePainel()
  const servicos = data.services.filter(s => s.property_id === property).sort((a, b) => b.created_at.localeCompare(a.created_at))
  return (
    <section className={secao}>
      <Cabecalho titulo="Serviços e tarefas" acao={<Adicionar onClick={() => criar('Serviços', { property_id: String(property) })} />} />
      {servicos.length === 0 && <p className="text-cinza">Nenhum serviço.</p>}
      {servicos.map(s => <Ligacao key={s.id} tipo="service" id={s.id} titulo={s.name} sub={s.value > 0 ? brl(s.value) : undefined}><Selo tom={s.status === 'completed' ? 'ok' : s.status === 'pending' ? 'aviso' : 'neutro'}>{data.columns.find(c => c.id === s.column_id)?.name}</Selo></Ligacao>)}
    </section>
  )
}

function DoCliente({ id, data }: { id: number; data: AppData }) {
  const { criar } = usePainel()
  const cliente = data.clients.find(c => c.id === id)!
  const contratos = data.contracts.filter(c => c.client_id === id).sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active') || b.end_date.localeCompare(a.end_date))
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-6 pb-4">
        {cliente.phone && <><a href={linkWhatsApp(cliente.phone)} target="_blank" rel="noreferrer" className="botao botao-linha"><MessageCircle className="size-4.5" />WhatsApp</a><a href={`tel:+55${cliente.phone}`} className="botao botao-linha"><Phone className="size-4.5" />Ligar</a></>}
        {cliente.email && <a href={`mailto:${cliente.email}`} className="botao botao-linha"><Mail className="size-4.5" />E-mail</a>}
        <SeloPrioridade priority={cliente.priority} />
      </div>
      <section className={secao}>
        <Cabecalho titulo="Contratos" acao={<Adicionar onClick={() => criar('Contratos', { client_id: String(id) })} />} />
        {contratos.length === 0 && <p className="text-cinza">Nenhum contrato ainda.</p>}
        {contratos.map(c => <Ligacao key={c.id} tipo="contract" id={c.id} titulo={propLabel(data, c.property_id)} sub={`${brl(c.value)} por mês, até ${fmtDay(c.end_date)}`}><SeloContrato c={c} data={data} /></Ligacao>)}
      </section>
    </>
  )
}

function DoContrato({ c, data, onRenovar }: { c: Contract; data: AppData; onRenovar: () => void }) {
  const { mudou } = usePainel()
  const [error, setError] = useState<string | null>(null)
  const podeRenovar = (c.status === 'active' || c.status === 'expired') && !renovado(data, c) && diasAte(c.start_date) <= 0
  async function encerrar() {
    if (!(await confirmar({ titulo: 'Encerrar este contrato?', texto: 'O imóvel fica vago e os aluguéis que faltam deixam de ser cobrados, inclusive os atrasados. O que você já recebeu continua nos relatórios.', botao: 'Encerrar' }))) return
    try {
      await api(`/contract/update/patch/${c.id}`, { method: 'PATCH', json: { status: 'terminated' } })
      mudou()
      avisar('Contrato encerrado', async () => { await api(`/contract/update/patch/${c.id}`, { method: 'PATCH', json: { status: c.status } }); mudou() })
    } catch (e) {
      setError(mensagem(e))
    }
  }
  return (
    <>
      {error && <div className="px-6"><Erro>{error}</Erro></div>}
      <div className="flex flex-wrap items-center gap-2 px-6 pb-4">
        <span className="mr-auto flex flex-wrap items-center gap-x-4 gap-y-1"><SeloContrato c={c} data={data} /><SeloPrioridade priority={c.priority} /></span>
        {podeRenovar && <button onClick={onRenovar} className={`botao ${diasAte(c.end_date) <= 60 ? 'botao-principal' : 'botao-linha'}`}>Renovar</button>}
        {c.status === 'active' && <button onClick={encerrar} className="botao botao-linha">Encerrar</button>}
      </div>
      <section className={secao}>
        <Ligacao tipo="property" id={c.property_id} titulo={propLabel(data, c.property_id)} sub="Imóvel" />
        <Ligacao tipo="client" id={c.client_id} titulo={clientLabel(data, c.client_id)} sub="Cliente" />
      </section>
    </>
  )
}

function Campos({ page, row, data, fora }: { page: ResourcePageKey; row: Row; data: AppData; fora: string[] }) {
  const campos = camposDe(page, row, data).filter(([label, value]) => !fora.includes(label) && value !== '—')
  if (!campos.length) return null
  return (
    <dl className={`${secao} grid grid-cols-2 gap-x-6 gap-y-3`}>
      {campos.map(([label, value]) => <div key={label} className={`min-w-0 ${label === 'Descrição' ? 'col-span-2' : ''}`}><dt className="text-[.875rem] text-cinza">{label}</dt><dd className="whitespace-pre-wrap break-words font-semibold">{value}</dd></div>)}
    </dl>
  )
}
// o que a própria ficha já mostra em outro lugar
const JA_APARECE: Record<NoteEntityType, string[]> = { property: ['Endereço', 'CEP', 'Tipo', 'Status', 'Prioridade'], client: ['Nome', 'Prioridade'], contract: ['Imóvel', 'Cliente', 'Prioridade'], service: ['Imóvel', 'Prioridade'] }

// Ficha de qualquer registro, por cima da tela em que a pessoa está. Fechar ou voltar devolve ao mesmo lugar.
export function FichaDe({ ficha: { tipo, id }, coberta, onVoltar, onClose }: { ficha: Ficha; coberta: boolean; onVoltar?: () => void; onClose: () => void }) {
  const { data, mudou } = usePainel()
  const [janela, setJanela] = useState<{ nome: 'editar' | 'renovar' } | { nome: 'cobrar' | 'recibo'; r: Rent } | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!data) return <Modal title={ENTITY_LABEL[tipo]} ficha coberta={coberta} onVoltar={onVoltar} onClose={onClose}><div className="p-6"><Carregando /></div></Modal>

  const row = (data[LISTA[tipo]] as Row[]).find(r => r.id === id)
  if (!row) return <Guardada tipo={tipo} id={id} data={data} coberta={coberta} onVoltar={onVoltar} onClose={onClose} />

  const contrato = tipo === 'contract' ? (row as Contract) : null
  if (janela?.nome === 'editar') return <FormModal page={PAGINA[tipo]} row={row} lookups={data} onClose={() => setJanela(null)} onSaved={() => { setJanela(null); mudou() }} />
  if (janela?.nome === 'renovar' && contrato) return <Renovar c={contrato} data={data} onClose={() => setJanela(null)} />
  if (janela?.nome === 'cobrar') return <Cobranca r={janela.r} onClose={() => setJanela(null)} />
  if (janela?.nome === 'recibo') return <Recibo r={janela.r} onClose={() => setJanela(null)} />

  const sair = async (shelf: Shelf) => {
    setError(null)
    try {
      if (await guardar(shelf, [{ type: tipo, id }], data, mudou)) (onVoltar ?? onClose)()
    } catch (e) {
      setError(mensagem(e))
    }
  }
  const alugueis = { onCobrar: (r: Rent) => setJanela({ nome: 'cobrar', r }), onRecibo: (r: Rent) => setJanela({ nome: 'recibo', r }) }
  const titulo = contrato ? `Contrato de ${clientLabel(data, contrato.client_id)}` : row.name
  return (
    <Modal title={titulo} ficha coberta={coberta} onVoltar={onVoltar} onClose={onClose}>
      {error && <div className="px-6"><Erro>{error}</Erro></div>}
      {tipo === 'property' && <DoImovel id={id} data={data} />}
      {tipo === 'client' && <DoCliente id={id} data={data} />}
      {contrato && <DoContrato c={contrato} data={data} onRenovar={() => setJanela({ nome: 'renovar' })} />}
      {tipo === 'service' && <div className="px-6 pb-3"><SeloPrioridade priority={row.priority} />{row.property_id !== null ? <Ligacao tipo="property" id={row.property_id} titulo={propLabel(data, row.property_id)} sub="Imóvel" /> : <p className="text-cinza">Sem imóvel ligado.</p>}</div>}
      {(tipo === 'property' || tipo === 'client') && <Alugueis tipo={tipo} id={id} {...alugueis} />}
      {contrato && <Alugueis tipo="client" id={contrato.client_id} contrato={id} {...alugueis} />}
      {tipo === 'property' && <Servicos property={id} data={data} />}
      <Campos page={PAGINA[tipo]} row={row} data={data} fora={JA_APARECE[tipo]} />
      <RecordNotes type={tipo} id={id} />
      <div className="sticky bottom-0 z-20 flex items-center gap-1 border-t border-linha bg-cartao px-6 py-3">
        <button onClick={() => sair('trash')} className="botao botao-leve -ml-3 px-3 text-telha"><Trash2 className="size-4.5" />Excluir</button>
        <button onClick={() => sair('archive')} className="botao botao-leve px-3"><Archive className="size-4.5" />Arquivar</button>
        <button onClick={() => setJanela({ nome: 'editar' })} className="botao botao-principal ml-auto">Editar</button>
      </div>
    </Modal>
  )
}

// Quem chega aqui seguiu um nome antigo: o registro foi arquivado ou está na Lixeira.
function Guardada({ tipo, id, data, coberta, onVoltar, onClose }: { tipo: NoteEntityType; id: number; data: AppData; coberta: boolean; onVoltar?: () => void; onClose: () => void }) {
  const { mudou, ir } = usePainel()
  const [error, setError] = useState<string | null>(null)
  const arquivado = (data.arquivados[LISTA[tipo]] as Row[]).some(r => r.id === id)
  // o que foi junto com outro só volta com ele; a tela de Arquivados mostra quem é
  async function trazer() {
    try {
      const encerrados = await restaurar([{ type: tipo, id }])
      mudou()
      avisar(`Restaurado.${avisoDeEncerrados(encerrados)}`)
    } catch {
      setError('Este registro foi arquivado junto com outro. Restaure pela tela de Arquivados.')
    }
  }
  return (
    <Modal title={arquivado ? nomeDe(tipo, id, comArquivados(data)) : ENTITY_LABEL[tipo]} ficha coberta={coberta} onVoltar={onVoltar} onClose={onClose}>
      <div className="grid justify-items-start gap-4 px-6 pb-6">
        {error && <Erro>{error}</Erro>}
        <p className="text-cinza">{arquivado ? 'Está nos Arquivados. Os valores antigos continuam nos relatórios.' : 'Este registro está na Lixeira ou foi apagado.'}</p>
        <span className="flex flex-wrap gap-2">
          {arquivado && <button onClick={trazer} className="botao botao-principal"><RotateCcw className="size-4.5" />Restaurar</button>}
          <button onClick={() => ir('Configurações', undefined, arquivado ? 'arquivados' : 'lixeira')} className="botao botao-linha">{arquivado ? 'Abrir Arquivados' : 'Abrir Lixeira'}</button>
        </span>
      </div>
    </Modal>
  )
}
