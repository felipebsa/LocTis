'use client'

import { useEffect, useState } from 'react'
import { Archive, Building2, FileText, RotateCcw, StickyNote, Trash2, User, Wrench, type LucideIcon } from 'lucide-react'
import { avisar } from '@/components/aviso'
import { confirmar } from '@/components/confirmar'
import { BarraDeAcoes, Marcador } from '@/components/lista'
import { Carregando, Erro } from '@/components/marca'
import { Pager, POR_PAGINA } from '@/components/resources'
import { mostrarLinhas, registro } from '@/lib/animar'
import { api, type Guardado, type Page, type Shelf, type ShelfType } from '@/lib/api'
import { fmtDateTime } from '@/lib/format'
import { avisoDeEncerrados, guardar, plural, restaurar } from '@/lib/guardar'
import { usePainel } from '@/lib/painel'

const TIPOS: Record<ShelfType, { label: string; plural: string; icon: LucideIcon }> = {
  property: { label: 'Imóvel', plural: 'Imóveis', icon: Building2 },
  client: { label: 'Cliente', plural: 'Clientes', icon: User },
  contract: { label: 'Contrato', plural: 'Contratos', icon: FileText },
  service: { label: 'Serviço', plural: 'Serviços', icon: Wrench },
  note: { label: 'Nota', plural: 'Notas', icon: StickyNote },
}
const chaveDe = (g: Guardado) => `${g.type}-${g.id}`
const alvo = ({ type, id }: Guardado) => ({ type, id })
const levaJunto = (g: Pick<Guardado, 'contracts' | 'services' | 'payments'>) =>
  [g.contracts && plural(g.contracts, 'contrato', 'contratos'), g.services && plural(g.services, 'serviço', 'serviços'), g.payments && plural(g.payments, 'aluguel recebido', 'aluguéis recebidos')].filter(Boolean).join(', ')

// Lixeira e Arquivados: a mesma lista, com ações diferentes. Só aqui algo é apagado de verdade.
export function Guardados({ shelf }: { shelf: Shelf }) {
  const { data: listas, rev, mudou } = usePainel()
  const lixo = shelf === 'trash'
  const [tipo, setTipo] = useState('')
  const [pagina, setPagina] = useState(1)
  const [data, setData] = useState<Page<Guardado> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set())
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    let off = false
    api<Page<Guardado>>('/shelf', { query: { shelf, type: tipo || undefined, page: pagina, limit: POR_PAGINA } })
      .then(r => {
        if (off) return
        if (r.items.length === 0 && pagina > 1) return setPagina(pagina - 1)
        setData(r)
        setEscolhidos(new Set())
        setError(null)
      })
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => { off = true }
  }, [shelf, tipo, pagina, rev])

  useEffect(mostrarLinhas, [data])

  async function executar(tarefa: () => Promise<unknown>) {
    setOcupado(true)
    setError(null)
    try {
      await tarefa()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    } finally {
      setOcupado(false)
    }
  }
  const trazer = (itens: Guardado[]) => executar(async () => {
    const encerrados = await restaurar(itens.map(alvo))
    mudou()
    avisar(`${itens.length === 1 ? 'Restaurado' : `${itens.length} itens restaurados`}.${avisoDeEncerrados(encerrados)}`)
  })
  const apagar = (itens: Guardado[]) => executar(async () => {
    const soma = itens.reduce((t, g) => ({ contracts: t.contracts + g.contracts, services: t.services + g.services, payments: t.payments + g.payments }), { contracts: 0, services: 0, payments: 0 })
    const junto = levaJunto(soma)
    if (!(await confirmar({ titulo: `Apagar ${itens.length === 1 ? `"${itens[0].name.slice(0, 60)}"` : `${itens.length} itens`} para sempre?`, texto: `${junto ? `Também apaga: ${junto}. ` : ''}Não dá para desfazer.`, botao: 'Apagar para sempre', perigo: true }))) return
    await api('/shelf/purge', { method: 'POST', json: { items: itens.map(alvo) } })
    mudou()
    avisar(itens.length === 1 ? 'Apagado para sempre' : `${itens.length} itens apagados para sempre`)
  })
  const esvaziar = () => executar(async () => {
    if (!(await confirmar({ titulo: 'Esvaziar a Lixeira?', texto: 'Tudo o que está nela, com os contratos, serviços, notas e aluguéis recebidos ligados, é apagado para sempre. Não dá para desfazer.', botao: 'Esvaziar para sempre', perigo: true }))) return
    await api('/shelf/trash', { method: 'DELETE' })
    mudou()
    avisar('Lixeira vazia')
  })
  const excluir = (itens: Guardado[]) => executar(() => guardar('trash', itens.map(alvo), listas && { ...listas, ...listas.arquivados }, mudou))
  const itens = data?.items ?? []
  const marcados = itens.filter(g => escolhidos.has(chaveDe(g)))
  const alternar = (g: Guardado) => {
    const novo = new Set(escolhidos)
    if (!novo.delete(chaveDe(g))) novo.add(chaveDe(g))
    setEscolhidos(novo)
  }
  const Vazio = lixo ? Trash2 : Archive
  return (
    <>
      <p className="mb-4 max-w-2xl text-cinza">{lixo ? 'O que você exclui fica aqui, fora das listas e das contas, até você restaurar ou apagar para sempre.' : 'Fora das listas e sem gerar aluguel novo. O que você já recebeu continua nos relatórios e impostos.'}</p>
      {error && <Erro>{error}</Erro>}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <select value={tipo} onChange={e => { setTipo(e.target.value); setPagina(1) }} className="campo w-auto" aria-label="Filtrar por tipo">
          <option value="">Todos os tipos</option>
          {(Object.keys(TIPOS) as ShelfType[]).filter(t => lixo || t !== 'note').map(t => <option key={t} value={t}>{TIPOS[t].plural}</option>)}
        </select>
        {lixo && !tipo && !!data?.total && <button disabled={ocupado} onClick={esvaziar} className="botao botao-leve text-telha"><Trash2 className="size-4.5" />Esvaziar a Lixeira</button>}
      </div>
      {!data ? !error && <Carregando /> : itens.length === 0 ? (
        <div className="painel grid justify-items-center gap-3 px-6 py-12 text-center text-cinza"><Vazio className="size-7" strokeWidth={1.6} /><p>{lixo ? 'A Lixeira está vazia.' : 'Nada arquivado.'}{tipo && ' Pelo menos deste tipo.'}</p></div>
      ) : (
        <>
          <ul className="painel overflow-hidden">
            {itens.map(g => {
              const Icon = TIPOS[g.type].icon
              const junto = levaJunto(g)
              return (
                <li key={chaveDe(g)} data-registro={registro(g.type, g.id)} className="linha flex items-center gap-3 px-4 py-3 first:border-t-0 sm:px-5">
                  <Marcador marcado={escolhidos.has(chaveDe(g))} onChange={() => alternar(g)} nome={g.name} />
                  <Icon className="size-4.5 shrink-0 text-cinza max-sm:hidden" strokeWidth={1.9} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{g.name}</p>
                    <p className="truncate text-[.875rem] text-cinza">{[TIPOS[g.type].label, g.detail !== g.name && g.detail].filter(Boolean).join(', ')}</p>
                    <p className="text-[.875rem] text-cinza">{junto ? `Com ${junto}. ` : ''}{lixo ? 'Excluído' : 'Arquivado'} em {fmtDateTime(g.shelved_at)}</p>
                  </div>
                  <span className="flex shrink-0 max-sm:flex-col">
                    <button disabled={ocupado} onClick={() => trazer([g])} className="botao botao-leve px-2.5"><RotateCcw className="size-4.5 max-sm:hidden" />Restaurar</button>
                    <button disabled={ocupado} onClick={() => (lixo ? apagar([g]) : excluir([g]))} className="botao botao-leve px-2.5 text-telha">{lixo ? 'Apagar' : 'Excluir'}</button>
                  </span>
                </li>
              )
            })}
          </ul>
          <div className="mt-3"><Pager total={data.total} pagina={data.page_atual} paginas={data.page_max} onPage={setPagina} /></div>
        </>
      )}
      {marcados.length > 0 && (
        <BarraDeAcoes quantos={marcados.length} total={itens.length} onTodos={() => setEscolhidos(new Set(marcados.length === itens.length ? [] : itens.map(chaveDe)))} onFechar={() => setEscolhidos(new Set())}>
          <button disabled={ocupado} onClick={() => trazer(marcados)} className="botao botao-linha px-3"><RotateCcw className="size-4.5" />Restaurar</button>
          <button disabled={ocupado} onClick={() => lixo ? apagar(marcados) : excluir(marcados)} className="botao botao-linha px-3 text-telha"><Trash2 className="size-4.5" />{lixo ? 'Apagar para sempre' : 'Excluir'}</button>
        </BarraDeAcoes>
      )}
    </>
  )
}
