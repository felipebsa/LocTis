'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, FileText, House, ListChecks, TrendingUp, Wrench, type LucideIcon } from 'lucide-react'
import { Cobranca, desfazer, mesAtual, moverMes, nomeDoMes, receber, Recibo, SeloAluguel } from '@/components/alugueis'
import { avisar, CheckDesenhado } from '@/components/aviso'
import { Blocos, BotaoOrganizar, type Bloco } from '@/components/blocos'
import { BarraDeAcoes, Marcador } from '@/components/lista'
import { Carregando, Emblema, Erro, SeloPrioridade } from '@/components/marca'
import { BlocoRecebidoEGastos, BlocoSituacao } from '@/components/relatorios'
import { Pager, POR_PAGINA } from '@/components/resources'
import { api, type Dashboard, type Payment, type Rent } from '@/lib/api'
import { diasAte, prazo } from '@/lib/dashboard'
import { brl, fmtDay } from '@/lib/format'
import { useGuardado } from '@/lib/guardado'
import { usePainel } from '@/lib/painel'

type Pendencia = { key: string; icon: LucideIcon; titulo: string; sub: string; priority?: number; go: () => void }
type Filtro = 'todos' | Rent['status']
const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'late', label: 'Atrasados' },
  { value: 'open', label: 'A vencer' },
  { value: 'paid', label: 'Recebidos' },
]
const ORDEM: Record<Rent['status'], number> = { late: 0, open: 1, paid: 2 }
const PENDENCIAS_VISIVEIS = 6

const soma = (rents: Rent[]) => rents.reduce((total, r) => total + r.value, 0)
const quantos = (n: number) => `${n} ${n === 1 ? 'aluguel' : 'aluguéis'}`

export function Inicio() {
  const { data: listas, rev, mudou, abrir, ir, criar } = usePainel() // as listas só servem aos gráficos, que começam escondidos
  const [month, setMonth] = useGuardado('inicio.mes', mesAtual())
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useGuardado<Filtro>('inicio.filtro', 'todos')
  const [pagina, setPagina] = useGuardado('inicio.pagina', 1)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [cobrar, setCobrar] = useState<Rent | null>(null)
  const [recibo, setRecibo] = useState<Rent | null>(null)
  const [organizando, setOrganizando] = useState(false)
  const [todas, setTodas] = useState(false)
  const [escolhidos, setEscolhidos] = useState<Set<string> | null>(null) // null: seleção desligada

  useEffect(() => {
    let off = false
    api<Dashboard>('/dashboard', { query: { month } })
      .then(d => { if (!off) { setData(d); setError(null) } })
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => { off = true }
  }, [month, rev])

  async function executar(chave: string, tarefa: () => Promise<void>) {
    setOcupado(chave)
    setError(null)
    try {
      await tarefa()
      mudou()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    } finally {
      setOcupado(null)
    }
  }

  const mudarMes = (m: string) => { setMonth(m); setPagina(1); setEscolhidos(null) }
  const filtrar = (f: Filtro) => { setFiltro(f); setPagina(1) }
  const chave = (r: Rent) => `${r.contract_id}-${r.month}`
  const marcar = (r: Rent) =>
    executar(chave(r), async () => {
      const pago = await receber(r)
      avisar(`${r.client_name}: aluguel recebido`, async () => { await desfazer(pago.id); mudou() }, true)
    })

  if (data && data.counts.properties === 0)
    return (
      <div className="painel grid justify-items-center gap-3 px-6 py-14 text-center">
        <Emblema className="size-28" />
        <h1 className="text-[1.375rem] font-semibold">Comece pelo primeiro imóvel</h1>
        <p className="max-w-md text-cinza">Depois cadastre o cliente e o contrato. Os aluguéis de cada mês aparecem aqui sozinhos.</p>
        <button onClick={() => criar('Imóveis')} className="botao botao-principal mt-2">Cadastrar imóvel</button>
      </div>
    )

  const atual = month === mesAtual()
  const rents = data?.rents ?? []
  const anteriores = atual ? data?.previous_late ?? [] : []
  const pagos = rents.filter(r => r.status === 'paid')
  const abertos = rents.filter(r => r.status === 'open')
  const atrasados = [...anteriores, ...rents.filter(r => r.status === 'late')]
  const lista = [...anteriores, ...rents].filter(r => filtro === 'todos' || r.status === filtro).sort((a, b) => ORDEM[a.status] - ORDEM[b.status])
  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA))
  const paginaAtual = Math.min(pagina, paginas)

  const marcaveis = lista.filter(r => r.status !== 'paid')
  const marcados = marcaveis.filter(r => escolhidos?.has(chave(r)))
  const alternar = (r: Rent) => {
    const novo = new Set(escolhidos)
    if (!novo.delete(chave(r))) novo.add(chave(r))
    setEscolhidos(novo)
  }
  const receberVarios = () =>
    executar('varios', async () => {
      const pagamentos = await api<Payment[]>('/payment/register/many', { method: 'POST', json: { rents: marcados.map(r => ({ contract_id: r.contract_id, month: r.month })) } })
      avisar(marcados.length === 1 ? '1 aluguel recebido' : `${marcados.length} aluguéis recebidos`, async () => { await api('/payment/undo', { method: 'POST', json: { ids: pagamentos.map(p => p.id) } }); mudou() }, true)
      setEscolhidos(null)
    })
  // número do resumo: filtra a lista e leva até ela
  const verNaLista = (f: Filtro) => {
    filtrar(f)
    document.getElementById('alugueis')?.scrollIntoView({ block: 'nearest' })
  }

  const pendencias: Pendencia[] = data
    ? [
        ...data.pending_services.map(s => ({ key: `s${s.id}`, icon: Wrench, titulo: s.name, priority: s.priority, sub: [s.property_name ?? 'Sem imóvel', s.due_date && (diasAte(s.due_date) < 0 ? `atrasado, era ${fmtDay(s.due_date)}` : `prazo ${fmtDay(s.due_date)}`)].filter(Boolean).join(', '), go: () => abrir('service', s.id) })),
        ...data.ending_contracts.map(c => ({ key: `k${c.id}`, icon: FileText, titulo: `Contrato: ${prazo(c.end_date).toLowerCase()}`, sub: `${c.property_name}, ${c.client_name}`, go: () => abrir('contract', c.id) })),
        ...data.adjustments.map(a => ({ key: `a${a.id}`, icon: TrendingUp, titulo: `Reajuste do aluguel em ${fmtDay(a.date).slice(0, 5)}`, sub: `${a.property_name}, ${a.index ?? 'índice não informado'}`, go: () => abrir('contract', a.id) })),
        ...data.vacant_properties.map(p => ({ key: `p${p.id}`, icon: House, titulo: 'Imóvel vago', sub: p.name, priority: p.priority, go: () => abrir('property', p.id) })),
      ]
    : []

  pendencias.sort((a, b) => (b.priority ?? 1) - (a.priority ?? 1))

  const blocos: Bloco[] = !data ? [] : [
    { id: 'resumo', titulo: 'Resumo do mês', size: 3, conteudo: (
      <dl className="painel grid grid-cols-2 overflow-hidden @2xl:grid-cols-[1.4fr_1fr_1fr]">
        <div className="relative px-5 py-4 hover:bg-sutil @max-2xl:col-span-2 @max-2xl:border-b @max-2xl:border-linha">
          <dt className="text-[.875rem] text-cinza"><button onClick={() => verNaLista('paid')} className="flex w-full items-center justify-between after:absolute after:inset-0">Recebido<ChevronRight className="size-4" aria-hidden="true" /></button></dt>
          <dd className="text-[1.875rem] font-semibold leading-tight tracking-[-0.02em] tabular-nums">{brl(soma(pagos))} <span className="text-[.9375rem] font-normal tracking-normal text-cinza">de {brl(soma(rents))}</span></dd>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-suave" aria-hidden="true"><i className="block h-full bg-certo transition-[width] duration-200" style={{ width: `${rents.length ? (soma(pagos) / soma(rents)) * 100 : 0}%` }} /></div>
        </div>
        <div className="relative px-5 py-4 hover:bg-sutil @2xl:border-l @2xl:border-linha">
          <dt className="text-[.875rem] text-cinza"><button onClick={() => verNaLista('late')} className="flex w-full items-center justify-between after:absolute after:inset-0">Atrasado<ChevronRight className="size-4" aria-hidden="true" /></button></dt>
          <dd className={`text-[1.375rem] font-semibold tracking-[-0.02em] tabular-nums @2xl:text-[1.625rem] ${atrasados.length ? 'text-telha' : ''}`}>{brl(soma(atrasados))}</dd>
          <dd className="text-[.875rem] text-cinza">{quantos(atrasados.length)}</dd>
        </div>
        <div className="relative border-l border-linha px-5 py-4 hover:bg-sutil">
          <dt className="text-[.875rem] text-cinza"><button onClick={() => verNaLista('open')} className="flex w-full items-center justify-between after:absolute after:inset-0">A vencer<ChevronRight className="size-4" aria-hidden="true" /></button></dt>
          <dd className="text-[1.375rem] font-semibold tracking-[-0.02em] tabular-nums @2xl:text-[1.625rem]">{brl(soma(abertos))}</dd>
          <dd className="text-[.875rem] text-cinza">{quantos(abertos.length)}</dd>
        </div>
      </dl>
    ) },
    { id: 'alugueis', titulo: 'Aluguéis do mês', size: 2, conteudo: (
      <section id="alugueis" className="painel scroll-mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3 sm:px-5">
          <h2 className="text-[1rem] font-semibold">Aluguéis do mês</h2>
          <div className="-mx-2 flex max-w-[calc(100%+1rem)] overflow-x-auto" role="group" aria-label="Filtrar aluguéis">
            {FILTROS.map(f => <button key={f.value} onClick={() => filtrar(f.value)} aria-pressed={filtro === f.value} className="aba">{f.label}</button>)}
          </div>
          {marcaveis.length > 1 && <button onClick={() => setEscolhidos(escolhidos ? null : new Set())} aria-pressed={!!escolhidos} className="botao botao-linha px-3 aria-pressed:border-destaque @max-2xl:w-full"><ListChecks className="size-4.5" />Marcar vários</button>}
        </div>
        {lista.length === 0 && <p className="border-t border-linha px-5 py-8 text-center text-cinza">{rents.length + anteriores.length ? 'Nenhum aluguel neste filtro.' : 'Nenhum aluguel neste mês. Eles aparecem quando há um contrato ativo.'}{!(rents.length + anteriores.length) && <button onClick={() => criar('Contratos')} className="botao botao-linha mx-auto mt-3 flex">Fazer um contrato</button>}</p>}
        <ul>
          {lista.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA).map(r => (
            <li key={chave(r)} className="linha relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-5 @2xl:grid-cols-[minmax(0,1fr)_96px_152px_158px]">
              <div className="flex min-w-0 items-center gap-3">
                {escolhidos && r.status !== 'paid' && <Marcador marcado={escolhidos.has(chave(r))} onChange={() => alternar(r)} nome={`${r.property_name}, ${nomeDoMes(r.month)}`} />}
                <div className="min-w-0 flex-1">
                  <button onClick={() => (escolhidos && r.status !== 'paid' ? alternar(r) : abrir('property', r.property_id))} className="flex max-w-full items-center gap-2.5 text-left after:absolute after:inset-0"><span className="line-clamp-2 font-semibold">{r.property_name}</span><SeloPrioridade priority={r.priority} /></button>
                  <span className="flex min-w-0 text-[.875rem] text-cinza">{r.month !== month && <b className="mr-1 font-semibold">{nomeDoMes(r.month, false)}:</b>}<button onClick={() => (escolhidos && r.status !== 'paid' ? alternar(r) : abrir('client', r.client_id))} className="relative z-10 -my-1.5 min-w-0 truncate py-1.5 text-left underline-offset-4 hover:underline">{r.client_name}</button></span>
                </div>
              </div>
              <span className="text-right font-medium tabular-nums">{brl(r.value)}</span>
              {r.status === 'paid' ? (
                <>
                  <span><SeloAluguel r={r} /></span>
                  <span className="z-10 flex justify-end"><button onClick={() => setRecibo(r)} className="botao botao-leve -mr-3 text-cinza" aria-label={`Recibo de ${r.client_name}`}>Recibo</button></span>
                </>
              ) : (
                <>
                  <span className="@max-2xl:col-span-2"><SeloAluguel r={r} /></span>
                  <span className="z-10 flex justify-end gap-2 @max-2xl:col-span-2 @max-2xl:mt-1.5 @max-2xl:*:flex-1">
                    {!escolhidos && r.status === 'late' && <button onClick={() => setCobrar(r)} className="botao botao-linha">Cobrar</button>}
                    {!escolhidos && <button onClick={() => marcar(r)} disabled={ocupado === chave(r)} className="botao botao-linha" aria-label={`Recebi o aluguel de ${r.client_name}`}>{ocupado === chave(r) && <CheckDesenhado />}Recebi</button>}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
        {paginas > 1 && <div className="border-t border-linha px-5 py-1"><Pager total={lista.length} pagina={paginaAtual} paginas={paginas} onPage={setPagina} /></div>}
      </section>
    ) },
    { id: 'resolver', titulo: 'Para resolver', size: 1, conteudo: (
      <section className="painel overflow-hidden">
        <h2 className="px-5 py-4 text-[1rem] font-semibold">Para resolver</h2>
        {pendencias.length === 0 && <p className="border-t border-linha px-5 py-6 text-cinza">Tudo em dia.</p>}
        {pendencias.slice(0, todas ? undefined : PENDENCIAS_VISIVEIS).map(({ key, icon: Icon, titulo, sub, priority, go }) => (
          <button key={key} onClick={go} className="linha flex w-full gap-3 px-5 py-3 text-left">
            <Icon className="mt-0.5 size-4.5 shrink-0 text-cinza" strokeWidth={1.9} />
            <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2.5"><span className="truncate font-semibold">{titulo}</span><SeloPrioridade priority={priority ?? 1} /></span><span className="block truncate text-[.875rem] text-cinza">{sub}</span></span>
          </button>
        ))}
        {pendencias.length > PENDENCIAS_VISIVEIS && <button onClick={() => setTodas(!todas)} className="linha w-full px-5 py-3 text-left text-[.875rem] font-semibold text-destaque">{todas ? 'Mostrar menos' : `Ver mais ${pendencias.length - PENDENCIAS_VISIVEIS}`}</button>}
      </section>
    ) },
    { id: 'grafico', titulo: 'Recebido e gastos', size: 2, escondido: true, conteudo: listas ? <BlocoRecebidoEGastos data={listas} /> : <Carregando /> },
    { id: 'situacao', titulo: 'Situação dos imóveis', size: 1, escondido: true, conteudo: listas ? <BlocoSituacao properties={listas.properties} /> : <Carregando /> },
  ]

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-1 max-sm:gap-0">
        <h1 className="mr-1 text-[1.5rem] max-sm:text-[1.3125rem] font-semibold tracking-[-0.02em]">{nomeDoMes(month)}</h1>
        <button onClick={() => mudarMes(moverMes(month, -1))} className="icone" aria-label="Mês anterior"><ChevronLeft className="size-5" /></button>
        <button onClick={() => mudarMes(moverMes(month, 1))} className="icone" aria-label="Próximo mês"><ChevronRight className="size-5" /></button>
        {!atual && <button onClick={() => mudarMes(mesAtual())} className="aba">Hoje</button>}
        <span className="ml-auto"><BotaoOrganizar ativo={organizando} onClick={() => setOrganizando(!organizando)} /></span>
      </div>
      {error && <Erro>{error}</Erro>}

      {!data ? (
        !error && <Carregando />
      ) : (
        <div className={data.month === month ? '' : 'opacity-60'}><Blocos pagina="inicio" blocos={blocos} organizando={organizando} /></div>
      )}

      {recibo && <Recibo r={recibo} onClose={() => setRecibo(null)} />}
      {cobrar && <Cobranca r={cobrar} onClose={() => setCobrar(null)} />}
      {escolhidos && (
        <BarraDeAcoes quantos={marcados.length} total={marcaveis.length} onTodos={() => setEscolhidos(new Set(marcados.length === marcaveis.length ? [] : marcaveis.map(chave)))} onFechar={() => setEscolhidos(null)}>
          <button onClick={receberVarios} disabled={!marcados.length || ocupado === 'varios'} className="botao botao-principal"><Check className="size-4.5" />Recebi {brl(soma(marcados))}</button>
        </BarraDeAcoes>
      )}
    </>
  )
}
