'use client'

import { useEffect, useMemo, useState } from 'react'
import { Blocos, BotaoOrganizar, type Bloco } from '@/components/blocos'
import { COR, Grafico, Numeros, type Ponto } from '@/components/graficos'
import { mesAtual, moverMes } from '@/components/alugueis'
import { Carregando, Erro, PRIORIDADES, Titulo } from '@/components/marca'
import { condominiosDe, KIND, PLURAL, PROPERTY_STATUS, semAcento } from '@/components/resources'
import { api, type PaginaComBlocos, type Rent } from '@/lib/api'
import { comArquivados, diasAte, emVigor, type AppData, type Property } from '@/lib/dashboard'
import { brl, onlyDigits, parseServerDate } from '@/lib/format'
import { useGuardado } from '@/lib/guardado'
import { usePainel } from '@/lib/painel'

type Aba = Exclude<PaginaComBlocos, 'inicio' | 'menu'>
const ABAS: { value: Aba; label: string }[] = [
  { value: 'financeiro', label: 'Financeiro' },
  { value: 'imoveis', label: 'Imóveis' },
  { value: 'clientes', label: 'Clientes' },
  { value: 'contratos', label: 'Contratos' },
  { value: 'servicos', label: 'Serviços' },
]
const PERIODOS = [
  { value: '3', label: 'Últimos 3 meses' },
  { value: '6', label: 'Últimos 6 meses' },
  { value: '12', label: 'Últimos 12 meses' },
  { value: '24', label: 'Últimos 24 meses' },
  { value: 'ano', label: 'Este ano' },
  { value: 'passado', label: 'Ano passado' },
]
const semMes = 'Nenhum aluguel neste período. Eles contam a partir do mês em que o contrato foi cadastrado.'

function mesesDe(periodo: string): string[] {
  const agora = mesAtual()
  const ano = Number(agora.slice(0, 4))
  const fim = periodo === 'passado' ? `${ano - 1}-12-01` : agora
  const quantos = periodo === 'passado' ? 12 : periodo === 'ano' ? Number(agora.slice(5, 7)) : Number(periodo)
  return Array.from({ length: quantos }, (_, i) => moverMes(fim, i - quantos + 1))
}
const rotuloMes = (m: string) => `${new Date(`${m}T00:00:00`).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}/${m.slice(2, 4)}`
const mesDoServidor = (s: string) => {
  const d = parseServerDate(s)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
const soma = <T,>(lista: T[], valor: (t: T) => number) => lista.reduce((total, x) => total + valor(x), 0)
const doMaior = (a: Ponto, b: Ponto) => b.valores[0] - a.valores[0]
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000)

// Só o aluguel: IPTU e condomínio pagos junto passam pela conta, mas não são receita.
const liquido = (r: Rent) => r.value - r.charges
const pagos = (rents: Rent[]) => rents.filter(r => r.status === 'paid')
const atrasados = (rents: Rent[]) => rents.filter(r => r.status === 'late')

function agrupar<T>(lista: T[], chave: (t: T) => number): Map<number, T[]> {
  const grupos = new Map<number, T[]>()
  for (const x of lista) grupos.set(chave(x), [...(grupos.get(chave(x)) ?? []), x])
  return grupos
}

// Filtro único de imóveis: um condomínio, um tipo ou um imóvel só.
function doGrupo(properties: Property[], grupo: string): Property[] {
  const [tipo, valor] = [grupo.slice(0, grupo.indexOf(':')), grupo.slice(grupo.indexOf(':') + 1)]
  if (tipo === 'cond') return properties.filter(p => p.condominium && semAcento(p.condominium) === valor)
  if (tipo === 'tipo') return properties.filter(p => p.kind === valor)
  if (tipo === 'id') return properties.filter(p => p.id === Number(valor))
  return properties
}

// `properties` e `data` incluem os arquivados, que contam no dinheiro que já entrou; situação e ocupação olham só os em uso.
const emUso = <T extends { shelf: unknown }>(lista: T[]) => lista.filter(x => x.shelf === null)
type Dados = { data: AppData; rents: Rent[]; meses: string[]; properties: Property[]; filtrado: boolean }

// Cada condomínio e, fora deles, cada tipo. Abrir um grupo leva à mesma categoria em Imóveis.
const gruposDe = (properties: Property[], ir: ReturnType<typeof usePainel>['ir']) => [
  ...condominiosDe(properties).map(c => ({ chave: c.chave, label: c.nome, ps: c.unidades, abrir: () => ir('Imóveis', { 'property.categoria': 'condominios', 'property.condominio': c.chave }) })),
  ...KIND.map(k => ({ chave: k.value, label: PLURAL[k.value], ps: properties.filter(p => !p.condominium && p.kind === k.value), abrir: () => ir('Imóveis', { 'property.categoria': k.value }) })),
]

function useCalculos({ data, rents, meses, properties, filtrado }: Dados) {
  return useMemo(() => {
    const ids = new Set(properties.map(p => p.id))
    const meus = rents.filter(r => ids.has(r.property_id))
    const contratos = data.contracts.filter(c => ids.has(c.property_id))
    // cartão sem imóvel só entra quando a página não está filtrada
    const servicos = data.services.filter(s => (s.property_id === null ? !filtrado : ids.has(s.property_id)))
    const noPeriodo = servicos.filter(s => s.status !== 'cancelled' && meses.includes(mesDoServidor(s.created_at)))
    return { meus, contratos, servicos, noPeriodo }
  }, [data, rents, meses, properties, filtrado])
}

type Gasto = { created_at: string; value: number }

function RecebidoEGastos({ rents, gastos, meses }: { rents: Rent[]; gastos: Gasto[]; meses: string[] }) {
  const pontos = meses.map(m => ({
    chave: m,
    label: rotuloMes(m),
    valores: [soma(pagos(rents).filter(r => r.month === m), liquido), soma(gastos.filter(s => mesDoServidor(s.created_at) === m), s => s.value)],
  }))
  return <Grafico titulo="Recebido e gastos por mês" tempo pontos={pontos} series={[{ nome: 'Recebido', cor: COR.principal }, { nome: 'Gastos', cor: COR.gasto }]} vazio="Marque aluguéis como recebidos para ver o gráfico." />
}

export function BlocoSituacao({ properties }: { properties: Property[] }) {
  const { ir } = usePainel()
  const pontos = PROPERTY_STATUS.map(s => ({ chave: s.value, label: s.label, valores: [properties.filter(p => p.status === s.value).length], abrir: () => ir('Imóveis', { 'property.status': s.value }) })).filter(p => p.valores[0] > 0)
  return <Grafico titulo="Situação dos imóveis" formato="numero" pontos={pontos} series={[{ nome: 'Imóveis', cor: COR.principal }]} vazio="Nenhum imóvel cadastrado." />
}

function Financeiro(d: Dados): Bloco[] {
  const { meses, properties } = d
  const { ir } = usePainel()
  const { meus, noPeriodo } = useCalculos(d)
  const recebido = soma(pagos(meus), liquido)
  const gastos = soma(noPeriodo, s => s.value)
  const emAtraso = atrasados(meus)
  const resultados = meses.map(m => soma(pagos(meus).filter(r => r.month === m), liquido) - soma(noPeriodo.filter(s => mesDoServidor(s.created_at) === m), s => s.value))
  const porOrigem = gruposDe(properties, ir).map(g => ({ chave: g.chave, label: g.label, abrir: g.abrir, valores: [soma(pagos(meus).filter(r => g.ps.some(p => p.id === r.property_id)), liquido)] })).filter(p => p.valores[0] > 0).sort(doMaior)
  return [
    { id: 'numeros', titulo: 'Resumo', size: 3, conteudo: <Numeros itens={[
      { label: 'Recebido', valor: brl(recebido), sub: 'Sem IPTU e condomínio' },
      { label: 'Gastos com serviços', valor: brl(gastos), ir: () => ir('Serviços') },
      { label: 'Resultado', valor: brl(recebido - gastos), alerta: recebido < gastos },
      { label: 'Em atraso', valor: brl(soma(emAtraso, r => r.value)), sub: `${emAtraso.length} ${emAtraso.length === 1 ? 'aluguel' : 'aluguéis'}`, alerta: emAtraso.length > 0, ir: () => ir('Imóveis', { 'property.status': 'atraso' }) },
    ]} /> },
    { id: 'mes', titulo: 'Recebido e gastos por mês', size: 2, conteudo: <RecebidoEGastos rents={meus} gastos={noPeriodo} meses={meses} /> },
    { id: 'origem', titulo: 'De onde vem o dinheiro', size: 1, conteudo: <Grafico titulo="De onde vem o dinheiro" pontos={porOrigem} series={[{ nome: 'Recebido', cor: COR.principal }]} /> },
    { id: 'previsto', titulo: 'Previsto e recebido', size: 2, conteudo: <Grafico titulo="Previsto e recebido" sub="Quanto os contratos cobravam e quanto entrou" tempo pontos={meses.map(m => ({ chave: m, label: rotuloMes(m), valores: [soma(meus.filter(r => r.month === m), liquido), soma(pagos(meus).filter(r => r.month === m), liquido)] }))} series={[{ nome: 'Previsto', cor: COR.comparacao }, { nome: 'Recebido', cor: COR.principal }]} vazio={semMes} /> },
    { id: 'acumulado', titulo: 'Resultado somado', size: 1, conteudo: <Grafico titulo="Resultado somado" sub="Recebido menos gastos, mês após mês" tempo inicial="linhas" pontos={meses.map((m, i) => ({ chave: m, label: rotuloMes(m), valores: [soma(resultados.slice(0, i + 1), v => v)] }))} series={[{ nome: 'Resultado', cor: COR.principal }]} /> },
  ]
}

const MEDIDAS = ['Recebido', 'Gastos', 'Resultado', 'Em atraso'] as const

function Imoveis(d: Dados): Bloco[] {
  const { meses, properties } = d
  const { ir, abrir } = usePainel()
  const usados = emUso(properties)
  const { meus, contratos, noPeriodo } = useCalculos(d)
  const [medida, setMedida] = useState<(typeof MEDIDAS)[number]>('Recebido')
  const alugados = usados.filter(p => p.status === 'rented').length
  const vagos = usados.filter(p => p.status === 'available').length
  const vigentes = contratos.filter(emVigor)
  const ranking = useMemo(() => {
    const [aluguel, gasto] = [agrupar(meus, r => r.property_id), agrupar(noPeriodo.filter(s => s.property_id !== null), s => s.property_id!)]
    return properties.map(p => {
      const [entrou, saiu] = [soma(pagos(aluguel.get(p.id) ?? []), liquido), soma(gasto.get(p.id) ?? [], s => s.value)]
      const valor = { Recebido: entrou, Gastos: saiu, Resultado: entrou - saiu, 'Em atraso': soma(atrasados(aluguel.get(p.id) ?? []), r => r.value) }[medida]
      return { chave: String(p.id), label: p.name, valores: [valor], abrir: () => abrir('property', p.id) }
    }).filter(p => p.valores[0] !== 0).sort(doMaior)
  }, [meus, noPeriodo, properties, medida, abrir])
  const ocupacao = gruposDe(usados, ir).filter(g => g.ps.length > 0).map(g => ({ chave: g.chave, label: `${g.label} (${g.ps.length})`, abrir: g.abrir, valores: [(g.ps.filter(p => p.status === 'rented').length / g.ps.length) * 100] })).sort(doMaior)
  return [
    { id: 'numeros', titulo: 'Resumo', size: 3, conteudo: <Numeros itens={[
      { label: 'Imóveis', valor: String(usados.length), ir: () => ir('Imóveis') },
      { label: 'Alugados', valor: usados.length ? `${Math.round((alugados / usados.length) * 100)}%` : '0%', sub: `${alugados} de ${usados.length}`, ir: () => ir('Imóveis', { 'property.status': 'rented' }) },
      { label: 'Vagos', valor: String(vagos), alerta: vagos > 0, ir: () => ir('Imóveis', { 'property.status': 'available' }) },
      { label: 'Aluguel médio', valor: brl(vigentes.length ? soma(vigentes, c => c.value) / vigentes.length : 0) },
    ]} /> },
    { id: 'ranking', titulo: 'Comparar imóveis', size: 2, conteudo: <Grafico key={medida} titulo="Comparar imóveis" pontos={ranking} series={[{ nome: medida, cor: medida === 'Gastos' || medida === 'Em atraso' ? COR.gasto : COR.principal }]} acao={<select value={medida} onChange={e => setMedida(e.target.value as typeof medida)} aria-label="O que comparar" className="mr-1 min-h-10 rounded-md bg-transparent px-1 font-semibold hover:bg-suave">{MEDIDAS.map(m => <option key={m}>{m}</option>)}</select>} /> },
    { id: 'ocupacao', titulo: 'Ocupação', size: 1, conteudo: <Grafico titulo="Ocupação" sub="Quanto de cada grupo está alugado hoje" formato="porcento" pontos={ocupacao} series={[{ nome: 'Alugado', cor: COR.principal }]} vazio="Nenhum imóvel alugado." /> },
    { id: 'situacao', titulo: 'Situação dos imóveis', size: 1, conteudo: <BlocoSituacao properties={usados} /> },
    { id: 'gastos', titulo: 'Gastos por mês', size: 2, conteudo: <GastosPorMes servicos={noPeriodo.filter(s => s.property_id !== null)} meses={meses} /> },
  ]
}

const GastosPorMes = ({ servicos, meses }: { servicos: Gasto[]; meses: string[] }) => (
  <Grafico titulo="Gastos por mês" tempo pontos={meses.map(m => ({ chave: m, label: rotuloMes(m), valores: [soma(servicos.filter(s => mesDoServidor(s.created_at) === m), s => s.value)] }))} series={[{ nome: 'Gastos', cor: COR.gasto }]} vazio="Nenhum serviço com valor neste período." />
)

function Clientes(d: Dados): Bloco[] {
  const { data } = d
  const { ir, abrir } = usePainel()
  const { meus, contratos } = useCalculos(d)
  const porCliente = [...agrupar(meus, r => r.client_id)].flatMap(([id, rents]) => {
    const cliente = data.clients.find(c => c.id === id)
    if (!cliente) return []
    const feitos = pagos(rents)
    const emDia = feitos.filter(r => r.paid_at! <= r.due_date).length
    const vencidos = feitos.length + atrasados(rents).length
    return [{ id, nome: cliente.name, recebido: soma(feitos, liquido), aberto: soma(atrasados(rents), r => r.value), vencidos, emDia, dias: feitos.length ? soma(feitos, r => Math.max(0, diasEntre(r.due_date, r.paid_at!))) / feitos.length : 0 }]
  })
  const comAluguel = porCliente.filter(c => c.vencidos > 0)
  const ativos = new Set(contratos.filter(emVigor).map(c => c.client_id))
  const vencidos = soma(porCliente, c => c.vencidos)
  const devendo = porCliente.filter(c => c.aberto > 0)
  const empresa = (id: number) => onlyDigits(data.clients.find(c => c.id === id)?.cpf ?? '').length === 14
  const empresas = [...ativos].filter(empresa).length
  const ponto = (c: (typeof porCliente)[number], valor: number) => ({ chave: String(c.id), label: c.nome, valores: [valor], abrir: () => abrir('client', c.id) })
  return [
    { id: 'numeros', titulo: 'Resumo', size: 3, conteudo: <Numeros itens={[
      { label: 'Clientes com contrato', valor: String(ativos.size), sub: empresas === 1 ? '1 é empresa' : `${empresas} são empresas`, ir: () => ir('Clientes', { 'client.aba': 'com' }) },
      { label: 'Pagos em dia', valor: vencidos ? `${Math.round((soma(porCliente, c => c.emDia) / vencidos) * 100)}%` : '—', sub: `${soma(porCliente, c => c.emDia)} de ${vencidos} aluguéis` },
      { label: 'Devendo hoje', valor: String(devendo.length), alerta: devendo.length > 0, ir: () => ir('Clientes', { 'client.aba': 'devendo' }) },
      { label: 'Total em aberto', valor: brl(soma(devendo, c => c.aberto)), alerta: devendo.length > 0 },
    ]} /> },
    { id: 'pontualidade', titulo: 'Quem paga em dia', size: 1, conteudo: <Grafico titulo="Quem paga em dia" sub="Parte dos aluguéis paga até o vencimento" formato="porcento" pontos={comAluguel.map(c => ponto(c, (c.emDia / c.vencidos) * 100)).sort((a, b) => a.valores[0] - b.valores[0])} series={[{ nome: 'Em dia', cor: COR.principal }]} vazio={semMes} /> },
    { id: 'recebido', titulo: 'Recebido de cada cliente', size: 1, conteudo: <Grafico titulo="Recebido de cada cliente" pontos={porCliente.map(c => ponto(c, c.recebido)).filter(p => p.valores[0] > 0).sort(doMaior)} series={[{ nome: 'Recebido', cor: COR.principal }]} /> },
    { id: 'aberto', titulo: 'Quem está devendo', size: 1, conteudo: <Grafico titulo="Quem está devendo" pontos={devendo.map(c => ponto(c, c.aberto)).sort(doMaior)} series={[{ nome: 'Em aberto', cor: COR.gasto }]} vazio="Ninguém devendo neste período." /> },
    { id: 'atraso', titulo: 'Dias de atraso ao pagar', size: 2, escondido: true, conteudo: <Grafico titulo="Dias de atraso ao pagar" sub="Média, só dos aluguéis já pagos" formato="numero" pontos={porCliente.map(c => ponto(c, Math.round(c.dias))).filter(p => p.valores[0] > 0).sort(doMaior)} series={[{ nome: 'Dias', cor: COR.gasto }]} vazio="Todos pagaram até o vencimento." /> },
  ]
}

const FAIXAS: [string, number][] = [['Até R$ 1.000', 1000], ['R$ 1.000 a 2.000', 2000], ['R$ 2.000 a 3.000', 3000], ['R$ 3.000 a 5.000', 5000], ['Mais de R$ 5.000', Infinity]]

function Contratos(d: Dados): Bloco[] {
  const { data } = d
  const { ir, abrir } = usePainel()
  const { contratos } = useCalculos(d)
  const vigentes = contratos.filter(emVigor)
  const proximos = Array.from({ length: 12 }, (_, i) => moverMes(mesAtual(), i))
  const acabando = vigentes.filter(c => diasAte(c.end_date) <= 60)
  const nome = (id: number) => data.properties.find(p => p.id === id)?.name ?? ''
  const semReajuste = vigentes.filter(c => !c.extra_data?.indice_reajuste).length
  return [
    { id: 'numeros', titulo: 'Resumo', size: 3, conteudo: <Numeros itens={[
      { label: 'Contratos em vigor', valor: String(vigentes.length), ir: () => ir('Contratos') },
      { label: 'Aluguel por mês', valor: brl(soma(vigentes, c => c.value)) },
      { label: 'Acabam em 60 dias', valor: String(acabando.length), alerta: acabando.length > 0, ir: () => ir('Contratos', { 'contract.aba': 'acabando' }) },
      { label: 'Sem índice de reajuste', valor: String(semReajuste) },
    ]} /> },
    { id: 'fim', titulo: 'Contratos que acabam', size: 2, conteudo: <Grafico titulo="Contratos que acabam" sub="Nos próximos 12 meses" formato="numero" tempo pontos={proximos.map(m => ({ chave: m, label: rotuloMes(m), valores: [vigentes.filter(c => c.end_date.slice(0, 7) === m.slice(0, 7)).length] }))} series={[{ nome: 'Contratos', cor: COR.principal }]} vazio="Nenhum contrato acaba nos próximos 12 meses." /> },
    { id: 'faixas', titulo: 'Valor dos aluguéis', size: 1, conteudo: <Grafico titulo="Valor dos aluguéis" sub="Quantos contratos em cada faixa" formato="numero" pontos={FAIXAS.map(([label, ate], i) => ({ chave: label, label, valores: [vigentes.filter(c => c.value <= ate && c.value > (FAIXAS[i - 1]?.[1] ?? 0)).length] }))} series={[{ nome: 'Contratos', cor: COR.principal }]} vazio="Nenhum contrato em vigor." /> },
    { id: 'dias', titulo: 'Próximos a acabar', size: 3, conteudo: <Grafico titulo="Próximos a acabar" sub="Dias que faltam para o fim" formato="numero" pontos={[...vigentes].sort((a, b) => a.end_date.localeCompare(b.end_date)).map(c => ({ chave: String(c.id), label: nome(c.property_id), valores: [Math.max(0, diasAte(c.end_date))], abrir: () => abrir('contract', c.id) }))} series={[{ nome: 'Dias', cor: COR.principal }]} vazio="Nenhum contrato em vigor." /> },
  ]
}

function Servicos(d: Dados): Bloco[] {
  const { data, meses, properties } = d
  const { ir, abrir } = usePainel()
  const { servicos: todos, noPeriodo } = useCalculos(d)
  const servicos = emUso(todos)
  const abertos = servicos.filter(s => s.status === 'pending' || s.status === 'in_progress')
  const fora = abertos.filter(s => s.due_date && diasAte(s.due_date) < 0)
  const porImovel = agrupar(noPeriodo.filter(s => s.property_id !== null), s => s.property_id!)
  return [
    { id: 'numeros', titulo: 'Resumo', size: 3, conteudo: <Numeros itens={[
      { label: 'Em aberto', valor: String(abertos.length), sub: brl(soma(abertos, s => s.value)), ir: () => ir('Serviços', { 'service.aba': 'abertos' }) },
      { label: 'Urgentes', valor: String(abertos.filter(s => s.priority === 3).length), alerta: abertos.some(s => s.priority === 3), ir: () => ir('Serviços', { 'service.aba': 'urgentes' }) },
      { label: 'Fora do prazo', valor: String(fora.length), alerta: fora.length > 0, ir: () => ir('Serviços', { 'service.aba': 'atrasados' }) },
      { label: 'Gasto no período', valor: brl(soma(noPeriodo, s => s.value)) },
    ]} /> },
    { id: 'gastos', titulo: 'Gastos por mês', size: 2, conteudo: <GastosPorMes servicos={noPeriodo} meses={meses} /> },
    { id: 'colunas', titulo: 'Cartões por coluna', size: 1, conteudo: <Grafico titulo="Cartões por coluna" formato="numero" pontos={data.columns.filter(c => c.board === 'service').map(c => ({ chave: String(c.id), label: c.name, valores: [servicos.filter(s => s.column_id === c.id).length], abrir: () => ir('Serviços') }))} series={[{ nome: 'Cartões', cor: COR.principal }]} vazio="Nenhum cartão no quadro." /> },
    { id: 'imoveis', titulo: 'Gastos por imóvel', size: 2, conteudo: <Grafico titulo="Gastos por imóvel" pontos={properties.map(p => ({ chave: String(p.id), label: p.name, abrir: () => abrir('property', p.id), valores: [soma(porImovel.get(p.id) ?? [], s => s.value)] })).filter(p => p.valores[0] > 0).sort(doMaior)} series={[{ nome: 'Gastos', cor: COR.gasto }]} vazio="Nenhum serviço com valor neste período." /> },
    { id: 'prioridade', titulo: 'Em aberto por prioridade', size: 1, conteudo: <Grafico titulo="Em aberto por prioridade" formato="numero" pontos={[...PRIORIDADES].reverse().map(p => ({ chave: p.value, label: p.label, valores: [abertos.filter(s => s.priority === Number(p.value)).length] }))} series={[{ nome: 'Cartões', cor: COR.principal }]} vazio="Nada em aberto." /> },
  ]
}

// Um componente por aba, para cada uma ter os próprios hooks.
const VISTAS: Record<Aba, (p: Dados & { organizando: boolean }) => React.ReactNode> = {
  financeiro: function VistaFinanceiro(p) { return <Blocos pagina="financeiro" blocos={Financeiro(p)} organizando={p.organizando} /> },
  imoveis: function VistaImoveis(p) { return <Blocos pagina="imoveis" blocos={Imoveis(p)} organizando={p.organizando} /> },
  clientes: function VistaClientes(p) { return <Blocos pagina="clientes" blocos={Clientes(p)} organizando={p.organizando} /> },
  contratos: function VistaContratos(p) { return <Blocos pagina="contratos" blocos={Contratos(p)} organizando={p.organizando} /> },
  servicos: function VistaServicos(p) { return <Blocos pagina="servicos" blocos={Servicos(p)} organizando={p.organizando} /> },
}

function useAlugueis(meses: string[], versao: unknown) {
  const [rents, setRents] = useState<Rent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [start, end] = [meses[0], meses[meses.length - 1]]
  useEffect(() => {
    let off = false
    api<Rent[]>('/dashboard/rents', { query: { start, end } })
      .then(r => { if (!off) { setRents(r); setError(null) } })
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => { off = true }
  }, [start, end, versao])
  return { rents, error }
}

// O gráfico que a pessoa pode ligar no Início.
export function BlocoRecebidoEGastos({ data }: { data: AppData }) {
  const meses = useMemo(() => mesesDe('6'), [])
  const { rents, error } = useAlugueis(meses, data)
  if (error) return <Erro>{error}</Erro>
  return rents ? <RecebidoEGastos rents={rents} gastos={comArquivados(data).services.filter(s => s.status !== 'cancelled')} meses={meses} /> : <Carregando />
}

export function RelatoriosPage() {
  const { data: listas } = usePainel()
  const data = useMemo(() => listas && comArquivados(listas), [listas])
  const [aba, setAba] = useState<Aba>(() => ABAS.find(a => location.hash === `#relatorios/${a.value}`)?.value ?? 'financeiro')
  const [periodo, setPeriodo] = useGuardado('relatorios.periodo', '6')
  const [grupo, setGrupo] = useGuardado('relatorios.grupo', '')
  const [organizando, setOrganizando] = useState(false)
  const meses = useMemo(() => mesesDe(periodo), [periodo])
  const { rents, error } = useAlugueis(meses, data)
  const properties = useMemo(() => doGrupo(data?.properties ?? [], grupo), [data, grupo])
  const Vista = VISTAS[aba]
  const trocar = (nova: Aba) => {
    setAba(nova)
    history.replaceState(history.state, '', `#relatorios/${nova}`)
  }
  const semPeriodo = aba === 'contratos'
  return (
    <>
      <Titulo sub="Escolha o assunto e o período. Cada gráfico pode virar tabela ou planilha." acao={<BotaoOrganizar ativo={organizando} onClick={() => setOrganizando(!organizando)} />}>Relatórios</Titulo>
      <div className="mb-3 flex gap-1 overflow-x-auto border-b border-linha pb-2" role="group" aria-label="Assunto">
        {ABAS.map(a => <button key={a.value} onClick={() => trocar(a.value)} aria-pressed={aba === a.value} className="aba">{a.label}</button>)}
      </div>
      <div className="mb-5 flex flex-wrap gap-3">
        {!semPeriodo && <select value={periodo} onChange={e => setPeriodo(e.target.value)} className="campo sm:w-auto" aria-label="Período">{PERIODOS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</select>}
        <select value={grupo} onChange={e => setGrupo(e.target.value)} className="campo sm:w-auto sm:max-w-xs" aria-label="Quais imóveis">
          <option value="">Todos os imóveis</option>
          {data && condominiosDe(data.properties).length > 0 && <optgroup label="Condomínios">{condominiosDe(data.properties).map(c => <option key={c.chave} value={`cond:${c.chave}`}>{c.nome}</option>)}</optgroup>}
          <optgroup label="Tipos">{KIND.filter(k => data?.properties.some(p => p.kind === k.value)).map(k => <option key={k.value} value={`tipo:${k.value}`}>{PLURAL[k.value]}</option>)}</optgroup>
          <optgroup label="Um imóvel">{data?.properties.map(p => <option key={p.id} value={`id:${p.id}`}>{p.name}</option>)}</optgroup>
        </select>
      </div>
      {error && <Erro>{error}</Erro>}
      {!data || !rents ? !error && <Carregando /> : <Vista key={aba} data={data} rents={rents.filter(r => meses.includes(r.month))} meses={meses} properties={properties} filtrado={grupo !== ''} organizando={organizando} />}
    </>
  )
}
