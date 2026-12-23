'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, House, Wrench, type LucideIcon } from 'lucide-react'
import { Cobranca, desfazer, nomeDoMes, receber, SeloAluguel } from '@/components/alugueis'
import { Carregando, Emblema, Erro } from '@/components/marca'
import { Pager, POR_PAGINA } from '@/components/resources'
import { api, type Dashboard, type Rent } from '@/lib/api'
import { enderecoCurto, prazo } from '@/lib/dashboard'
import { brl } from '@/lib/format'

type Filtro = 'todos' | Rent['status']
const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'late', label: 'Atrasados' },
  { value: 'open', label: 'A vencer' },
  { value: 'paid', label: 'Recebidos' },
]
const ORDEM: Record<Rent['status'], number> = { late: 0, open: 1, paid: 2 }
const PENDENCIAS_VISIVEIS = 6

const mesAtual = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
const mover = (month: string, passo: number) => {
  const [ano, mes] = month.split('-').map(Number)
  const d = new Date(ano, mes - 1 + passo, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
const soma = (rents: Rent[]) => rents.reduce((total, r) => total + r.value, 0)
const quantos = (n: number) => `${n} ${n === 1 ? 'aluguel' : 'aluguéis'}`

export function Inicio({ rev, onImovel, onContrato, onServico, onNovo, onChanged }: {
  rev: number
  onImovel: (id: number) => void
  onContrato: (id: number) => void
  onServico: (id: number) => void
  onNovo: () => void
  onChanged: () => void
}) {
  const [month, setMonth] = useState(mesAtual)
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [pagina, setPagina] = useState(1)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [cobrar, setCobrar] = useState<Rent | null>(null)
  const [todas, setTodas] = useState(false)
  const [aviso, setAviso] = useState<{ texto: string; payment: number } | null>(null)
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    let off = false
    api<Dashboard>('/dashboard', { query: { month } })
      .then(d => { if (!off) { setData(d); setError(null) } })
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => { off = true }
  }, [month, rev])
  useEffect(() => () => clearTimeout(relogio.current), [])

  async function executar(chave: string, tarefa: () => Promise<void>) {
    setOcupado(chave)
    setError(null)
    try {
      await tarefa()
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    } finally {
      setOcupado(null)
    }
  }

  const mudarMes = (m: string) => { setMonth(m); setPagina(1) }
  const chave = (r: Rent) => `${r.contract_id}-${r.month}`
  const marcar = (r: Rent) =>
    executar(chave(r), async () => {
      const pago = await receber(r)
      setAviso({ texto: `${r.client_name}: aluguel recebido`, payment: pago.id })
      clearTimeout(relogio.current)
      relogio.current = setTimeout(() => setAviso(null), 8000)
    })

  if (data && data.counts.properties === 0)
    return (
      <div className="painel grid justify-items-center gap-3 px-6 py-14 text-center">
        <Emblema claro className="size-28" />
        <h1 className="text-[22px] font-semibold">Comece pelo primeiro imóvel</h1>
        <p className="max-w-md text-cinza">Depois cadastre o cliente e o contrato. Os aluguéis de cada mês aparecem aqui sozinhos.</p>
        <button onClick={onNovo} className="botao botao-principal mt-2">Cadastrar imóvel</button>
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

  const pendencias: { key: string; icon: LucideIcon; titulo: string; sub: string; go: () => void }[] = data
    ? [
        ...data.ending_contracts.map(c => ({ key: `k${c.id}`, icon: FileText, titulo: `Contrato: ${prazo(c.end_date).toLowerCase()}`, sub: `${enderecoCurto(c.address)}, ${c.client_name}`, go: () => onContrato(c.id) })),
        ...data.pending_services.map(s => ({ key: `s${s.id}`, icon: Wrench, titulo: s.name, sub: `Serviço pendente em ${enderecoCurto(s.address)}`, go: () => onServico(s.id) })),
        ...data.vacant_properties.map(p => ({ key: `p${p.id}`, icon: House, titulo: 'Imóvel vago', sub: enderecoCurto(p.address), go: () => onImovel(p.id) })),
      ]
    : []

  return (
    <>
      <div className="mb-5 flex items-center gap-1">
        <h1 className="mr-1 text-[24px] font-semibold tracking-[-0.02em]">{nomeDoMes(month)}</h1>
        <button onClick={() => mudarMes(mover(month, -1))} className="icone" aria-label="Mês anterior"><ChevronLeft className="size-5" /></button>
        <button onClick={() => mudarMes(mover(month, 1))} className="icone" aria-label="Próximo mês"><ChevronRight className="size-5" /></button>
        {!atual && <button onClick={() => mudarMes(mesAtual())} className="aba">Hoje</button>}
      </div>
      {error && <Erro>{error}</Erro>}

      {!data ? (
        !error && <Carregando />
      ) : (
        <div className={data.month === month ? '' : 'opacity-60'}>
          <dl className="painel mb-5 grid grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr]">
            <div className="px-5 py-4 max-md:col-span-2 max-md:border-b max-md:border-linha">
              <dt className="text-[14px] text-cinza">Recebido</dt>
              <dd className="text-[30px] font-semibold leading-tight tracking-[-0.02em] tabular-nums">{brl(soma(pagos))} <span className="text-[15px] font-normal tracking-normal text-cinza">de {brl(soma(rents))}</span></dd>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-suave" aria-hidden="true"><i className="block h-full bg-certo transition-[width] duration-200" style={{ width: `${rents.length ? (soma(pagos) / soma(rents)) * 100 : 0}%` }} /></div>
            </div>
            <div className="px-5 py-4 md:border-l md:border-linha">
              <dt className="text-[14px] text-cinza">Atrasado</dt>
              <dd className={`text-[22px] font-semibold tracking-[-0.02em] tabular-nums md:text-[26px] ${atrasados.length ? 'text-telha' : ''}`}>{brl(soma(atrasados))}</dd>
              <dd className="text-[14px] text-cinza">{quantos(atrasados.length)}</dd>
            </div>
            <div className="border-l border-linha px-5 py-4">
              <dt className="text-[14px] text-cinza">A vencer</dt>
              <dd className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums md:text-[26px]">{brl(soma(abertos))}</dd>
              <dd className="text-[14px] text-cinza">{quantos(abertos.length)}</dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
            <section className="painel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3 sm:px-5">
                <h2 className="text-[16px] font-semibold">Aluguéis do mês</h2>
                <div className="-mx-2 flex max-w-[calc(100%+1rem)] overflow-x-auto" role="group" aria-label="Filtrar aluguéis">
                  {FILTROS.map(f => <button key={f.value} onClick={() => { setFiltro(f.value); setPagina(1) }} aria-pressed={filtro === f.value} className="aba">{f.label}</button>)}
                </div>
              </div>
              {lista.length === 0 && <p className="border-t border-linha px-5 py-8 text-center text-cinza">{rents.length + anteriores.length ? 'Nenhum aluguel neste filtro.' : 'Nenhum aluguel neste mês. Eles aparecem quando há um contrato ativo.'}</p>}
              <ul>
                {lista.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA).map(r => (
                  <li key={chave(r)} className="linha relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1fr)_96px_152px_158px]">
                    <button onClick={() => onImovel(r.property_id)} className="min-w-0 text-left after:absolute after:inset-0">
                      <span className="block truncate font-semibold">{enderecoCurto(r.address)}</span>
                      <span className="block truncate text-[14px] text-cinza">{r.month !== month && <b className="font-semibold">{nomeDoMes(r.month, false)}: </b>}{r.client_name}</span>
                    </button>
                    <span className="text-right font-medium tabular-nums">{brl(r.value)}</span>
                    <span className="max-md:col-span-2"><SeloAluguel r={r} /></span>
                    {r.status === 'paid' ? <span className="max-md:hidden" /> : (
                      <span className="z-10 flex justify-end gap-2 max-md:col-span-2 max-md:mt-1.5 max-md:*:flex-1">
                        {r.status === 'late' && <button onClick={() => setCobrar(r)} className="botao botao-linha">Cobrar</button>}
                        <button onClick={() => marcar(r)} disabled={ocupado === chave(r)} className="botao botao-linha" aria-label={`Recebi o aluguel de ${r.client_name}`}>Recebi</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {paginas > 1 && <div className="border-t border-linha px-5 py-1"><Pager total={lista.length} pagina={paginaAtual} paginas={paginas} onPage={setPagina} /></div>}
            </section>

            <section className="painel overflow-hidden">
              <h2 className="px-5 py-4 text-[16px] font-semibold">Para resolver</h2>
              {pendencias.length === 0 && <p className="border-t border-linha px-5 py-6 text-cinza">Tudo em dia.</p>}
              {pendencias.slice(0, todas ? undefined : PENDENCIAS_VISIVEIS).map(({ key, icon: Icon, titulo, sub, go }) => (
                <button key={key} onClick={go} className="linha flex w-full gap-3 px-5 py-3 text-left">
                  <Icon className="mt-0.5 size-4.5 shrink-0 text-cinza" strokeWidth={1.9} />
                  <span className="min-w-0"><span className="block truncate font-semibold">{titulo}</span><span className="block truncate text-[14px] text-cinza">{sub}</span></span>
                </button>
              ))}
              {pendencias.length > PENDENCIAS_VISIVEIS && <button onClick={() => setTodas(!todas)} className="linha w-full px-5 py-3 text-left text-[14px] font-semibold text-petroleo">{todas ? 'Mostrar menos' : `Ver mais ${pendencias.length - PENDENCIAS_VISIVEIS}`}</button>}
            </section>
          </div>
        </div>
      )}

      {cobrar && <Cobranca r={cobrar} onClose={() => setCobrar(null)} />}
      <div role="status" className="fixed inset-x-4 bottom-24 z-50 flex justify-center lg:bottom-6">
        {aviso && (
          <p className="flex items-center gap-4 rounded-lg bg-tinta py-1 pl-4 pr-1 text-white">
            {aviso.texto}
            <button onClick={() => executar('desfazer', async () => { await desfazer(aviso.payment); setAviso(null) })} className="min-h-10 rounded-md px-3 font-semibold underline underline-offset-4">Desfazer</button>
          </p>
        )}
      </div>
    </>
  )
}
