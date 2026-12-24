'use client'

import { useMemo } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { ListaArea, type Item, type Secao } from '@/components/lista'
import { Carregando, Selo, Titulo } from '@/components/marca'
import { Abas, condominiosDe, EmptyState, ExcelBar, KIND, labelOf, PLURAL, SeloImovel, type Condominio } from '@/components/resources'
import { contratoAtivoDe, type Property } from '@/lib/dashboard'
import { brl, maskCep } from '@/lib/format'
import { useGuardado } from '@/lib/guardado'
import { usePainel } from '@/lib/painel'

const STATUS: { value: string; label: string }[] = [
  { value: '', label: 'Todas as situações' },
  { value: 'rented', label: 'Alugados' },
  { value: 'available', label: 'Vagos' },
  { value: 'maintenance', label: 'Em manutenção' },
  { value: 'inactive', label: 'Inativos' },
  { value: 'atraso', label: 'Com aluguel atrasado' },
]
const CONDOMINIOS = 'condominios'

type ItemImovel = Item & { row: Property; aluguel: number; secao: Secao }

const ordenar = (a: Item, b: Item) => b.row.priority - a.row.priority || a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true })
const alugadas = (ps: Property[]) => ps.filter(p => p.status === 'rented').length
const resumoDe = (ps: Property[]) => `${alugadas(ps)} de ${ps.length} ${ps.length === 1 ? 'alugada' : 'alugadas'}`

// Cada imóvel aparece em uma categoria só: o condomínio dele ou, fora de um, o tipo.
export function ImoveisPage() {
  const { data, mudou, criar } = usePainel()
  const [categoria, setCategoria] = useGuardado('property.categoria', '')
  const [aberto, setAberto] = useGuardado<string | null>('property.condominio', null) // condomínio aberto
  const [status, setStatus] = useGuardado('property.status', '')
  const [, setPagina] = useGuardado('property.pagina', 1)

  const condominios = useMemo(() => condominiosDe(data?.properties ?? []), [data])
  const itens = useMemo(() => {
    if (!data) return []
    const clientes = new Map(data.clients.map(c => [c.id, c.name]))
    const devendo = new Set(data.atrasados.map(r => r.property_id))
    const nada = { chave: '', nome: '', resumo: '' }
    return data.properties.map((p): ItemImovel => {
      const contrato = contratoAtivoDe(data, p.id)
      const morador = contrato && clientes.get(contrato.client_id)
      return {
        row: p, titulo: p.name, sub: morador ?? labelOf(KIND, p.kind), meio: labelOf(KIND, p.kind), aluguel: contrato?.value ?? 0, valor: contrato && brl(contrato.value),
        selo: devendo.has(p.id) ? <Selo tom="atraso">Aluguel atrasado</Selo> : <SeloImovel status={p.status} />,
        busca: `${p.name} ${p.address} ${morador ?? ''}`, ordem: { aluguel: contrato?.value ?? 0 }, secao: nada,
      }
    })
  }, [data])

  const ir = (nova: string, condominio: string | null = null) => {
    setCategoria(nova)
    setAberto(condominio)
    setPagina(1)
  }
  const novo = <button onClick={() => criar('Imóveis')} className="botao botao-principal"><Plus className="size-5" />Novo imóvel</button>
  const titulo = <Titulo sub="Onde fica, quem mora e em que situação está." acao={<span className="max-lg:hidden">{novo}</span>}>Imóveis</Titulo>

  if (!data) return <>{titulo}<Carregando /></>
  if (data.properties.length === 0) return <>{titulo}<ExcelBar onImported={mudou} /><EmptyState title="Nenhum imóvel ainda" sub="Cadastre um por vez ou importe uma planilha com todos." action={novo} /></>

  const avulsos = data.properties.filter(p => !p.condominium)
  const condominio = condominios.find(c => c.chave === aberto)
  const atrasados = new Set(data.atrasados.map(r => r.property_id))
  const passa = (p: Property) => !status || (status === 'atraso' ? atrasados.has(p.id) : p.status === status)

  // em Todos, os de prioridade alta e urgente sobem para uma seção própria; nas categorias, só ficam no topo da deles
  const naFrente = !categoria && !condominio ? data.properties.filter(p => p.priority > 1) : []
  const secoes: { secao: Secao; imoveis: Property[]; dentro?: boolean }[] = [
    { secao: { chave: 'prioridade', nome: 'Com prioridade', resumo: String(naFrente.length) }, imoveis: naFrente },
    ...(condominio ? [condominio] : !categoria || categoria === CONDOMINIOS ? condominios : []).map(c => ({ secao: { chave: c.chave, nome: c.nome, resumo: resumoDe(c.unidades) }, imoveis: c.unidades.filter(p => !naFrente.includes(p)), dentro: true })),
    ...KIND.filter(k => !condominio && (!categoria || categoria === k.value)).map(k => {
      const ps = avulsos.filter(p => p.kind === k.value)
      return { secao: { chave: `tipo-${k.value}`, nome: PLURAL[k.value], resumo: String(ps.length) }, imoveis: ps.filter(p => !naFrente.includes(p)) }
    }),
  ]
  const porId = new Map(itens.map(i => [i.row.id, i]))
  const visiveis = secoes.flatMap(({ secao, imoveis }) => imoveis.filter(passa).map(p => ({ ...porId.get(p.id)!, secao })).sort(ordenar))
  const comSecoes = !condominio && (!categoria || categoria === CONDOMINIOS)

  const abas = [
    { value: '', label: 'Todos', n: data.properties.length },
    { value: CONDOMINIOS, label: 'Condomínios', n: condominios.length },
    ...KIND.map(k => ({ value: k.value, label: PLURAL[k.value], n: avulsos.filter(p => p.kind === k.value).length })).filter(a => a.n > 0 || a.value === categoria),
  ]
  const recebe = (c: Condominio) => c.unidades.reduce((soma, p) => soma + porId.get(p.id)!.aluguel, 0)
  const novaUnidade = (c: Condominio) => {
    const base = c.unidades[0]
    criar('Imóveis', { condominium: c.nome, address: base.address, cep: maskCep(base.cep), kind: base.kind })
  }
  // na aba Condomínios, sem busca nem filtro, a lista é de prédios
  const predios = categoria !== CONDOMINIOS || condominio || status ? undefined : condominios.length === 0 ? (
    <div className="painel grid justify-items-center gap-3 px-6 py-10 text-center">
      <p className="font-semibold">Nenhum condomínio ainda</p>
      <p className="max-w-md text-cinza">Preencha “Condomínio ou prédio” no cadastro do imóvel. Os que têm o mesmo nome ficam juntos aqui.</p>
      <button onClick={() => criar('Imóveis', { kind: 'apartment' })} className="botao botao-linha"><Plus className="size-4.5" />Cadastrar a primeira unidade</button>
    </div>
  ) : (
    <ul className="painel overflow-hidden">
      {condominios.map(c => (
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

  return (
    <>
      {titulo}
      <ExcelBar onImported={mudou} />
      <Abas abas={abas} atual={categoria} onMudar={v => ir(v)} rotulo="Categoria" />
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
      <ListaArea
        key={`${categoria}-${aberto}`}
        tela="property" tipo="property" itens={visiveis} busca="Buscar imóvel, prédio ou cliente"
        padrao={condominio || categoria && categoria !== CONDOMINIOS ? 'Prioridade e nome' : 'Por prédio e tipo'} ordens={[{ value: 'aluguel', label: 'Maior aluguel' }]}
        secaoDe={comSecoes ? i => (i as ItemImovel).secao : undefined}
        filtrado={!!status || !!categoria} alternativa={predios}
        filtros={<select value={status} onChange={e => { setStatus(e.target.value); setPagina(1) }} aria-label="Situação" className="campo sm:w-auto">{STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select>}
      />
    </>
  )
}
