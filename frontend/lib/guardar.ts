import { avisar } from '@/components/aviso'
import { confirmar } from '@/components/confirmar'
import { desistir, sair, voltou } from '@/lib/animar'
import { api, type Shelf, type ShelfType } from '@/lib/api'
import type { AppData } from '@/lib/dashboard'

export type Alvo = { type: ShelfType; id: number }
const POR_PEDIDO = 500 // máximo aceito pelo backend

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const NOME: Record<ShelfType, [string, string]> = { property: ['imóvel', 'imóveis'], client: ['cliente', 'clientes'], contract: ['contrato', 'contratos'], service: ['serviço', 'serviços'], note: ['nota', 'notas'] }
const juntar = (partes: string[]) => partes.join(', ').replace(/, ([^,]*)$/, ' e $1')
const fatiar = <T,>(lista: T[]) => Array.from({ length: Math.ceil(lista.length / POR_PEDIDO) }, (_, i) => lista.slice(i * POR_PEDIDO, (i + 1) * POR_PEDIDO))

// O que sai junto: imóvel leva contratos e serviços; cliente leva contratos.
function consequencias(alvos: Alvo[], data: AppData | null) {
  const de = (tipo: ShelfType) => new Set(alvos.filter(a => a.type === tipo).map(a => a.id))
  const [imoveis, clientes, contratos] = [de('property'), de('client'), de('contract')]
  const levados = (data?.contracts ?? []).filter(c => imoveis.has(c.property_id) || clientes.has(c.client_id))
  const todos = new Set([...contratos, ...levados.map(c => c.id)])
  return {
    contratos: levados.length,
    servicos: (data?.services ?? []).filter(s => s.property_id !== null && imoveis.has(s.property_id)).length,
    recebidos: (data?.payments ?? []).filter(p => todos.has(p.contract_id)).length,
    temContrato: todos.size > 0,
  }
}

export async function restaurar(alvos: Alvo[]) {
  let encerrados = 0
  for (const items of fatiar(alvos)) encerrados += (await api<{ ended_contracts: number }>('/shelf/restore', { method: 'POST', json: { items } })).ended_contracts
  voltou(alvos)
  return encerrados
}
export const avisoDeEncerrados = (n: number) => n === 0 ? '' : n === 1 ? ' Um contrato voltou como encerrado, porque o imóvel já tem outro ativo.' : ` ${n} contratos voltaram como encerrados, porque os imóveis já têm outros ativos.`

// Arquivar ou mandar para a Lixeira, com confirmação antes e Desfazer depois. Retorna false se a pessoa desistiu.
export async function guardar(shelf: Shelf, alvos: Alvo[], data: AppData | null, mudou: () => void) {
  const lixo = shelf === 'trash'
  const [um, varios] = alvos.every(a => a.type === alvos[0].type) ? NOME[alvos[0].type] : ['item', 'itens']
  const quais = plural(alvos.length, um, varios)
  const c = consequencias(alvos, data)
  const leva = [c.contratos && plural(c.contratos, 'contrato', 'contratos'), c.servicos && plural(c.servicos, 'serviço', 'serviços')].filter(x => !!x) as string[]
  const texto = [
    lixo ? 'Vai para a Lixeira, em Configurações. Dá para restaurar enquanto estiver lá.' : 'Sai das listas e fica em Configurações, Arquivados. Dá para restaurar quando quiser.',
    leva.length ? `Vai junto: ${juntar(leva)}.` : '',
    c.recebidos && lixo ? `${c.recebidos === 1 ? 'Um aluguel recebido deixa' : `${c.recebidos} aluguéis recebidos deixam`} de contar nos relatórios e impostos. Para manter esses valores, prefira Arquivar.` : '',
    c.temContrato && !lixo ? 'Não gera mais aluguel. O que você já recebeu continua nos relatórios e impostos.' : '',
  ].filter(Boolean).join(' ')
  if (!(await confirmar({ titulo: `${lixo ? 'Excluir' : 'Arquivar'} ${quais}?`, texto, botao: lixo ? 'Mandar para a Lixeira' : 'Arquivar', perigo: lixo }))) return false
  const animacao = sair(shelf, alvos)
  try {
    for (const items of fatiar(alvos)) await api('/shelf', { method: 'POST', json: { shelf, items } })
  } catch (e) {
    desistir()
    throw e
  }
  await animacao // já está gravado; só a ficha aberta espera terminar de sair
  mudou()
  avisar(lixo ? `${quais} na Lixeira` : `${quais} em Arquivados`, async () => {
    const encerrados = await restaurar(alvos)
    mudou()
    if (encerrados) avisar(avisoDeEncerrados(encerrados).trim())
  })
  return true
}
