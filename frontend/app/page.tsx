'use client'

import { useEffect, useState } from 'react'
import { confirmar, Confirmacao } from '@/components/confirmar'
import { Entrada } from '@/components/entrada'
import { Busca } from '@/components/busca'
import { FichaImovel } from '@/components/ficha-imovel'
import { Inicio } from '@/components/inicio'
import { LoginScreen } from '@/components/login-screen'
import { ManagementPage, type PageKey } from '@/components/management-pages'
import { Emblema, Erro, Logo } from '@/components/marca'
import { Modal } from '@/components/modal'
import { FormModal, type ResourcePageKey } from '@/components/resources'
import { useAuth } from '@/lib/auth'
import { acompanharAparencia } from '@/lib/aparencia'
import { useAppData } from '@/lib/dashboard'
import { SITE_URL } from '@/lib/site'
import { Building2, CalendarCheck, ChartColumn, Ellipsis, FileText, Landmark, LogOut, Plus, Search, Settings, StickyNote, User, Users, Wrench, type LucideIcon } from 'lucide-react'

type View = 'Início' | PageKey

const NAV: { label: View; icon: LucideIcon }[] = [
  { label: 'Início', icon: CalendarCheck },
  { label: 'Imóveis', icon: Building2 },
  { label: 'Clientes', icon: Users },
  { label: 'Contratos', icon: FileText },
  { label: 'Serviços', icon: Wrench },
  { label: 'Notas', icon: StickyNote },
  { label: 'Impostos', icon: Landmark },
  { label: 'Relatórios', icon: ChartColumn },
]
const NOVOS: { page: ResourcePageKey; label: string; icon: LucideIcon }[] = [
  { page: 'Imóveis', label: 'Imóvel', icon: Building2 },
  { page: 'Clientes', label: 'Cliente', icon: User },
  { page: 'Contratos', label: 'Contrato', icon: FileText },
  { page: 'Serviços', label: 'Serviço ou tarefa', icon: Wrench },
]

// Cada página tem um endereço (#imoveis), para o voltar do navegador e o recarregar funcionarem.
const ENDERECO: Record<View, string> = { Início: '', Imóveis: 'imoveis', Clientes: 'clientes', Contratos: 'contratos', Serviços: 'servicos', Notas: 'notas', Impostos: 'impostos', Relatórios: 'relatorios', Configurações: 'configuracoes', 'Minha conta': 'conta' }
const paginaDoEndereco = () => (Object.keys(ENDERECO) as View[]).find(v => ENDERECO[v] === location.hash.slice(1).split('/')[0]) ?? 'Início'
const irPara = (hash: string) => `${location.pathname}${hash ? `#${hash}` : ''}`

export default function Page() {
  const { user, loading, semConexao, tentarDeNovo, logout } = useAuth()
  // a landing abre o painel com ?entrar ou ?modo=cadastro
  const [conferir, setConferir] = useState(false)
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    setConferir(q.has('entrar') || q.has('modo'))
    return acompanharAparencia()
  }, [])
  // quem entrou agora, digitando a senha, já sabe em qual conta está
  useEffect(() => {
    if (!loading && !semConexao && !user) setConferir(false)
  }, [loading, semConexao, user])
  // link de senha nova aberto com alguém já logado: sai da conta para mostrar o formulário
  useEffect(() => {
    if (user && location.hash.startsWith('#senha=')) logout()
  }, [user, logout])

  if (loading) return <main className="grid min-h-svh place-items-center"><Emblema className="size-28" /></main>
  if (semConexao)
    return (
      <main className="grid min-h-svh place-content-center justify-items-center gap-3 px-6 text-center">
        <Emblema className="size-24" />
        <h1 className="text-[1.375rem] font-semibold">Sem conexão com o Nidaris</h1>
        <p className="max-w-sm text-cinza">Você continua na sua conta. Confira a internet e tente de novo.</p>
        <button onClick={tentarDeNovo} className="botao botao-principal mt-2">Tentar de novo</button>
      </main>
    )
  // key: outra conta começa com o painel zerado
  if (!user) return <LoginScreen />
  return conferir ? <Entrada onContinuar={() => setConferir(false)} /> : <><Painel key={user.id} /><Confirmacao /></>
}

function Painel() {
  const { user, logout } = useAuth()
  const [view, setView] = useState<{ page: View; openId?: number; tick: number }>(() => ({ page: paginaDoEndereco(), tick: 0 }))
  const [janela, setJanela] = useState<'mais' | 'adicionar' | 'busca' | null>(null)
  const [novo, setNovo] = useState<ResourcePageKey | null>(null)
  const [imovel, setImovel] = useState<number | null>(null)
  const [rev, setRev] = useState(0)

  const current = view.page
  // A página inicial tem a própria rota; as listas só são carregadas quando alguma tela precisa delas.
  const graficosNoInicio = !!user!.preferences?.inicio?.some(b => b.visible && (b.id === 'grafico' || b.id === 'situacao'))
  const precisaDasListas = !!novo || janela === 'busca' || graficosNoInicio || imovel !== null || !['Início', 'Notas', 'Configurações', 'Minha conta'].includes(current)
  const { data, error } = useAppData(precisaDasListas, rev)

  const mudou = () => setRev(r => r + 1)
  const navigate = (page: View, openId?: number) => {
    // tick novo a cada clique: até clicar na página atual reinicia a tela
    if (page !== view.page) history.pushState(null, '', irPara(ENDERECO[page]))
    setView({ page, openId, tick: view.tick + 1 })
    setJanela(null)
    window.scrollTo(0, 0)
  }
  const sair = async () => {
    if (!(await confirmar({ titulo: `Sair da conta de ${user!.name}?`, texto: `Para voltar, você vai precisar da senha de ${user!.email}.`, botao: 'Sair da conta', cancelar: 'Continuar aqui' }))) return
    history.replaceState(null, '', irPara(''))
    logout()
  }
  useEffect(() => {
    history.replaceState(null, '', irPara(location.hash.slice(1))) // tira o ?entrar ou ?modo=cadastro que vem da landing
    const voltar = () => {
      setView(v => ({ page: paginaDoEndereco(), tick: v.tick + 1 }))
      setJanela(null)
      setNovo(null)
      setImovel(null)
    }
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) setJanela('busca')
      }
    }
    window.addEventListener('popstate', voltar)
    window.addEventListener('keydown', atalho)
    return () => {
      window.removeEventListener('popstate', voltar)
      window.removeEventListener('keydown', atalho)
    }
  }, [])
  const item = (label: View, Icon: LucideIcon) => (
    <button key={label} onClick={() => navigate(label)} aria-current={label === current ? 'page' : undefined} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-cinza transition-colors hover:bg-suave aria-[current]:bg-suave aria-[current]:font-semibold aria-[current]:text-tinta max-lg:min-h-12">
      <Icon className="size-4.5 shrink-0" strokeWidth={1.9} />{label}
    </button>
  )
  const conta = (
    <>
      {item('Configurações', Settings)}
      <div className="mt-0.5 flex items-center gap-1">
        <button onClick={() => navigate('Minha conta')} aria-current={current === 'Minha conta' ? 'page' : undefined} className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left hover:bg-suave aria-[current]:bg-suave">
          <span className="block truncate font-semibold">{user!.name}</span><span className="block text-[.875rem] text-cinza">Minha conta</span>
        </button>
        <button onClick={sair} className="icone" aria-label="Sair" title="Sair"><LogOut className="size-4.5" strokeWidth={1.9} /></button>
      </div>
    </>
  )
  const aba = (label: string, Icon: LucideIcon, ativa: boolean, go: () => void) => (
    <button onClick={go} aria-current={ativa ? 'page' : undefined} className="grid min-h-14 content-center justify-items-center gap-0.5 text-[.8125rem] text-cinza aria-[current]:font-semibold aria-[current]:text-destaque"><Icon className="size-5" strokeWidth={1.9} />{label}</button>
  )

  return (
    <div className="min-h-svh lg:pl-[13.75rem]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[13.75rem] flex-col overflow-y-auto border-r border-linha p-3 lg:flex">
        <a href={SITE_URL} aria-label="Nidaris, voltar para o site" title="Voltar para o site" className="mb-4 self-start px-2 pt-2"><Logo /></a>
        <button onClick={() => setJanela('adicionar')} className="botao botao-linha mb-4"><Plus className="size-4.5" />Adicionar</button>
        <button onClick={() => setJanela('busca')} className="mb-0.5 flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-cinza transition-colors hover:bg-suave"><Search className="size-4.5" strokeWidth={1.9} />Buscar<kbd className="ml-auto font-sans text-[.8125rem]">Ctrl K</kbd></button>
        <nav aria-label="Navegação principal" className="mb-auto grid gap-0.5 pb-4">{NAV.map(n => item(n.label, n.icon))}</nav>
        {conta}
      </aside>

      <main className="mx-auto max-w-[77.5rem] px-4 pb-32 pt-5 sm:px-8 lg:pb-16 lg:pt-7">
        {error && <Erro>{error}</Erro>}
        {current === 'Início' ? (
          <Inicio rev={rev} listas={data} onImovel={setImovel} onContrato={id => navigate('Contratos', id)} onServico={id => navigate('Serviços', id)} onNovo={() => setNovo('Imóveis')} onChanged={mudou} />
        ) : (
          <ManagementPage page={current} data={data} openId={view.openId} resetKey={view.tick} onChanged={mudou} onImovel={setImovel} onCliente={id => navigate('Clientes', id)} onContrato={id => navigate('Contratos', id)} />
        )}
      </main>

      <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center border-t border-linha bg-cartao px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {aba('Início', CalendarCheck, current === 'Início', () => navigate('Início'))}
        {aba('Imóveis', Building2, current === 'Imóveis', () => navigate('Imóveis'))}
        <button onClick={() => setJanela('adicionar')} aria-label="Adicionar" className="mx-auto grid size-12 place-items-center rounded-xl bg-barro text-[#0a2a33]"><Plus className="size-6" /></button>
        {aba('Contratos', FileText, current === 'Contratos', () => navigate('Contratos'))}
        {aba('Mais', Ellipsis, !['Início', 'Imóveis', 'Contratos'].includes(current), () => setJanela('mais'))}
      </nav>

      {janela === 'busca' && <Busca data={data} onClose={() => setJanela(null)} onImovel={setImovel} onCliente={id => navigate('Clientes', id)} onServico={id => navigate('Serviços', id)} />}
      {janela && janela !== 'busca' && (
        <Modal title={janela === 'mais' ? 'Mais' : 'Adicionar'} onClose={() => setJanela(null)}>
          <div className="grid gap-0.5 px-3.5 pb-4">
            {janela === 'mais'
              ? <><button onClick={() => setJanela('busca')} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2.5 text-left text-cinza hover:bg-suave"><Search className="size-4.5" strokeWidth={1.9} />Buscar</button>{NAV.filter(n => !['Início', 'Imóveis', 'Contratos'].includes(n.label)).map(n => item(n.label, n.icon))}<div className="mt-2 border-t border-linha pt-2">{conta}<a href={SITE_URL} className="flex min-h-12 items-center px-2.5 text-cinza"><Logo /><span className="ml-auto text-[.875rem]">Voltar para o site</span></a></div></>
              : NOVOS.map(({ page, label, icon: Icon }) => <button key={page} onClick={() => { setJanela(null); setNovo(page) }} className="flex min-h-12 items-center gap-3 rounded-lg px-2.5 text-left hover:bg-suave"><Icon className="size-4.5 text-cinza" strokeWidth={1.9} />{label}</button>)}
          </div>
        </Modal>
      )}
      {novo && data && <FormModal page={novo} row={null} lookups={data} onClose={() => setNovo(null)} onSaved={() => { setNovo(null); mudou() }} />}
      {imovel !== null && <FichaImovel key={imovel} id={imovel} data={data} rev={rev} onClose={() => setImovel(null)} onChanged={mudou} />}
    </div>
  )
}
