'use client'

import { Fragment, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { Carregando, SeloPrioridade, Titulo } from '@/components/marca'
import { condominiosDe, EmptyState, ExcelBar, FormModal, KIND, labelOf, Pager, PLURAL, POR_PAGINA, SeloImovel, semAcento, type Condominio } from '@/components/resources'
import { contratoAtivoDe, type AppData, type Property } from '@/lib/dashboard'
import { brl, maskCep } from '@/lib/format'

const STATUS: { value: Property['status'] | ''; label: string }[] = [
  { value: '', label: 'Todas as situações' },
  { value: 'rented', label: 'Alugados' },
  { value: 'available', label: 'Vagos' },
  { value: 'maintenance', label: 'Em manutenção' },
  { value: 'inactive', label: 'Inativos' },
]
const CONDOMINIOS = 'condominios'

type Item = { p: Property; titulo: string; morador?: string; valor?: number; busca: string }
type Secao = { chave: string; nome: string; resumo: string; itens: Item[] }

const ordenar = (a: Item, b: Item) => b.p.priority - a.p.priority || a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true })
const alugadas = (ps: Property[]) => ps.filter(p => p.status === 'rented').length
const resumoDe = (ps: Property[]) => `${alugadas(ps)} de ${ps.length} ${ps.length === 1 ? 'alugada' : 'alugadas'}`

// Cada imóvel aparece em uma categoria só: o condomínio dele ou, fora de um, o tipo.
export function ImoveisPage({ data, onChanged, onImovel }: { data: AppData | null; onChanged: () => void; onImovel: (id: number) => void }) {
  const [categoria, setCategoria] = useState('')
  const [aberto, setAberto] = useState<string | null>(null) // condomínio aberto
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [pagina, setPagina] = useState(1)
  const [form, setForm] = useState<Record<string, string> | null>(null)

  const condominios = useMemo(() => condominiosDe(data?.properties ?? []), [data])
  const itens = useMemo(() => {
    const clientes = new Map(data?.clients.map(c => [c.id, c.name]))
    return new Map(data?.properties.map(p => {
      const contrato = contratoAtivoDe(data, p.id)
      const morador = contrato && clientes.get(contrato.client_id)
      return [p.id, { p, titulo: p.condominium ? p.unit : p.name, morador, valor: contrato?.value, busca: semAcento(`${p.name} ${p.address} ${morador ?? ''}`) } satisfies Item]
    }))
  }, [data])

  const ir = (nova: string, condominio: string | null = null) => {
    setCategoria(nova)
    setAberto(condominio)
    setPagina(1)
  }
  const novo = <button onClick={() => setForm({})} className="botao botao-principal"><Plus className="size-5" />Novo imóvel</button>
  const titulo = <Titulo sub="Onde fica, quem mora e em que situação está." acao={<span className="max-lg:hidden">{novo}</span>}>Imóveis</Titulo>
  const formulario = form && data && <FormModal page="Imóveis" row={null} preset={form} lookups={data} onClose={() => setForm(null)} onSaved={() => { setForm(null); onChanged() }} />

  if (!data) return <>{titulo}<Carregando /></>
  if (data.properties.length === 0) return <>{titulo}<ExcelBar onImported={onChanged} /><EmptyState title="Nenhum imóvel ainda" action={novo} />{formulario}</>

  const avulsos = data.properties.filter(p => !p.condominium)
  const condominio = condominios.find(c => c.chave === aberto)
  const termo = semAcento(search.trim())
  const passa = (i: Item) => (!status || i.p.status === status) && i.busca.includes(termo)
  const itensDe = (ps: Property[]) => ps.map(p => itens.get(p.id)!).filter(passa).sort(ordenar)

  // em Todos, os de prioridade alta e urgente sobem para uma seção própria; nas categorias, só ficam no topo da deles
  const naFrente = !categoria && !condominio ? data.properties.filter(p => p.priority > 1) : []
  const noLugar = (ps: Property[]) => itensDe(naFrente.length ? ps.filter(p => !naFrente.includes(p)) : ps)

  const secoes: Secao[] = [
    { chave: 'prioridade', nome: 'Com prioridade', resumo: String(naFrente.length), itens: itensDe(naFrente).map(i => ({ ...i, titulo: i.p.name })) },
    ...(condominio ? [condominio] : !categoria || categoria === CONDOMINIOS ? condominios : []).map(c => ({ chave: c.chave, nome: c.nome, resumo: resumoDe(c.unidades), itens: noLugar(c.unidades) })),
    ...KIND.filter(k => !categoria || categoria === k.value).map(k => {
      const ps = avulsos.filter(p => p.kind === k.value)
      return { chave: `tipo-${k.value}`, nome: PLURAL[k.value], resumo: String(ps.length), itens: noLugar(ps) }
    }),
  ]
  const linhas = secoes.flatMap(s => s.itens.map(item => ({ secao: s, item })))
  // na aba Condomínios, sem busca nem filtro, a lista é de prédios
  const listaDePredios = categoria === CONDOMINIOS && !condominio && !termo && !status
  const total = listaDePredios ? condominios.length : linhas.length
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  const atual = Math.min(pagina, paginas)
  const corte = <T,>(lista: T[]) => lista.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA)

  const abas = [
    { value: '', label: 'Todos', n: data.properties.length },
    { value: CONDOMINIOS, label: 'Condomínios', n: condominios.length },
    ...KIND.map(k => ({ value: k.value, label: PLURAL[k.value], n: avulsos.filter(p => p.kind === k.value).length })).filter(a => a.n > 0 || a.value === categoria),
  ]
  const recebe = (c: Condominio) => c.unidades.reduce((soma, p) => soma + (itens.get(p.id)?.valor ?? 0), 0)
  const novaUnidade = (c: Condominio) => {
    const base = c.unidades[0]
    setForm({ condominium: c.nome, address: base.address, cep: maskCep(base.cep), kind: base.kind })
  }

  return (
    <>
      {titulo}
      <ExcelBar onImported={onChanged} />
      <div className="mb-3 flex gap-1 overflow-x-auto border-b border-linha pb-2" role="group" aria-label="Categoria">
        {abas.map(a => <button key={a.value} onClick={() => ir(a.value)} aria-pressed={categoria === a.value} className="aba">{a.label} <span className="tabular-nums text-cinza">{a.n}</span></button>)}
      </div>
      <div className="mb-4 flex flex-wrap gap-x-3 gap-y-2">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-cinza" />
          <input type="search" value={search} onChange={e => { setSearch(e.target.value); setPagina(1) }} placeholder="Buscar imóvel, prédio ou cliente" aria-label="Buscar imóvel, prédio ou cliente" className="campo pl-10" />
        </div>
        <select value={status} onChange={e => { setStatus(e.target.value); setPagina(1) }} aria-label="Situação" className="campo sm:w-auto">
          {STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>

      {condominio && (
        <div className="mb-3">
          <button onClick={() => ir(CONDOMINIOS)} className="botao botao-leve -ml-3 px-3 text-cinza"><ChevronLeft className="size-4.5" />Condomínios</button>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-[1.25rem] font-semibold tracking-[-0.01em]">{condominio.nome}</h2>
              <p className="text-cinza">{resumoDe(condominio.unidades)}, {brl(recebe(condominio))} de aluguel por mês</p>
            </div>
            <button onClick={() => novaUnidade(condominio)} className="botao botao-linha"><Plus className="size-4.5" />Adicionar unidade</button>
          </div>
        </div>
      )}

      {listaDePredios ? (
        condominios.length === 0 ? (
          <div className="painel grid justify-items-center gap-3 px-6 py-10 text-center">
            <p className="font-semibold">Nenhum condomínio ainda</p>
            <p className="max-w-md text-cinza">Preencha “Condomínio ou prédio” no cadastro do imóvel. Os que têm o mesmo nome ficam juntos aqui.</p>
            <button onClick={() => setForm({ kind: 'apartment' })} className="botao botao-linha"><Plus className="size-4.5" />Cadastrar a primeira unidade</button>
          </div>
        ) : (
          <ul className="painel overflow-hidden">
            {corte(condominios).map(c => (
              <li key={c.chave} className="linha relative grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-4 py-3.5 first:border-t-0 sm:px-5">
                <button onClick={() => ir(CONDOMINIOS, c.chave)} className="min-w-0 text-left after:absolute after:inset-0">
                  <span className="block truncate font-semibold">{c.nome}</span>
                  <span className="block truncate text-[.875rem] text-cinza">{resumoDe(c.unidades)}</span>
                </button>
                <span className="text-right font-medium tabular-nums">{brl(recebe(c))}<span className="block text-[.875rem] font-normal text-cinza">por mês</span></span>
                <ChevronRight className="size-5 text-cinza" aria-hidden="true" />
              </li>
            ))}
          </ul>
        )
      ) : linhas.length === 0 ? (
        <p className="painel px-5 py-8 text-center text-cinza">Nada encontrado{termo ? ' com essa busca' : ' neste filtro'}.</p>
      ) : (
        <ul className="painel overflow-hidden">
          {corte(linhas).map(({ secao, item }, i, visiveis) => (
            <Fragment key={item.p.id}>
              {!condominio && (!categoria || categoria === CONDOMINIOS) && visiveis[i - 1]?.secao !== secao && (
                <li className={`flex items-baseline justify-between gap-4 bg-papel px-4 py-2 sm:px-5 ${i ? 'border-t border-linha' : ''}`}>
                  <h2 className="truncate text-[.875rem] font-semibold">{secao.nome}</h2>
                  <span className="whitespace-nowrap text-[.875rem] tabular-nums text-cinza">{secao.resumo}</span>
                </li>
              )}
              <li className="linha relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 px-4 py-3 first:border-t-0 sm:px-5 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_110px_150px]">
                <button onClick={() => onImovel(item.p.id)} className="min-w-0 text-left after:absolute after:inset-0">
                  <span className="flex min-w-0 items-center gap-2.5"><span className="truncate font-semibold">{item.titulo}</span><SeloPrioridade priority={item.p.priority} /></span>
                  <span className="block truncate text-[.875rem] text-cinza md:hidden">{item.morador ?? labelOf(KIND, item.p.kind)}</span>
                </button>
                <span className="truncate text-cinza max-md:hidden">{item.morador ?? labelOf(KIND, item.p.kind)}</span>
                <span className="text-right font-medium tabular-nums">{item.valor !== undefined && brl(item.valor)}</span>
                <span className="max-md:col-span-2"><SeloImovel status={item.p.status} /></span>
              </li>
            </Fragment>
          ))}
        </ul>
      )}

      <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-2 text-[.875rem] text-cinza">
        <Pager total={total} pagina={atual} paginas={paginas} onPage={n => { setPagina(n); window.scrollTo(0, 0) }} />
      </div>
      {formulario}
    </>
  )
}
