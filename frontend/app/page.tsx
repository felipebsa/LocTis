'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Aviso, avisar } from '@/components/aviso'
import { arrumar } from '@/components/blocos'
import { confirmar, Confirmacao } from '@/components/confirmar'
import { Entrada } from '@/components/entrada'
import { Busca } from '@/components/busca'
import { FichaDe } from '@/components/fichas'
import { Inicio } from '@/components/inicio'
import { LoginScreen } from '@/components/login-screen'
import { ManagementPage } from '@/components/management-pages'
import { Emblema, Erro, Logo } from '@/components/marca'
import { Modal } from '@/components/modal'
import { FormModal, type ResourcePageKey } from '@/components/resources'
import { useAuth } from '@/lib/auth'
import type { Shelf } from '@/lib/api'
import { acompanharAparencia } from '@/lib/aparencia'
import { useAppData } from '@/lib/dashboard'
import { esquecer, lembrar } from '@/lib/guardado'
import { NAV, PainelProvider, type Ficha, type Pagina } from '@/lib/painel'
import { SITE_URL } from '@/lib/site'
import { Archive, Building2, Ellipsis, FileText, LogOut, Plus, Search, Settings, StickyNote, Trash2, User, Wrench, type LucideIcon } from 'lucide-react'

const NOVOS: { page: ResourcePageKey; label: string; icon: LucideIcon }[] = [
  { page: 'Imóveis', label: 'Imóvel', icon: Building2 },
  { page: 'Clientes', label: 'Cliente', icon: User },
  { page: 'Contratos', label: 'Contrato', icon: FileText },
  { page: 'Serviços', label: 'Serviço ou tarefa', icon: Wrench },
]

const SALVO: Record<ResourcePageKey, string> = { Imóveis: 'Imóvel cadastrado', Clientes: 'Cliente cadastrado', Contratos: 'Contrato cadastrado', Serviços: 'Serviço cadastrado' }

// Cada página tem um endereço (#imoveis), para o voltar do navegador e o recarregar funcionarem.
const ENDERECO: Record<Pagina, string> = { Início: '', Imóveis: 'imoveis', Clientes: 'clientes', Contratos: 'contratos', Serviços: 'servicos', Notas: 'notas', Impostos: 'impostos', Relatórios: 'relatorios', Configurações: 'configuracoes', 'Minha conta': 'conta' }
const paginaDoEndereco = () => (Object.keys(ENDERECO) as Pagina[]).find(p => ENDERECO[p] === location.hash.slice(1).split('/')[0]) ?? 'Início'
// Nome com que cada tela guarda os filtros dela (lib/guardado.ts).
const TELA: Partial<Record<Pagina, string>> = { Início: 'inicio.', Imóveis: 'property.', Clientes: 'client.', Contratos: 'contract.', Serviços: 'service.', Notas: 'notas.', Impostos: 'impostos.', Relatórios: 'relatorios.' }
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
  return conferir ? <Entrada onContinuar={() => setConferir(false)} /> : <><Painel key={user.id} /><Aviso /><Confirmacao /></>
}

// Um lugar do histórico: `n` conta os passos, `tela` muda a cada troca de página e `fichas` são as abertas por cima, da primeira à última.
type Lugar = { n: number; tela: number; page: Pagina; fichas: Ficha[] }
const noHistorico = ({ n, tela, fichas }: Lugar) => ({ n, tela, fichas })
const lugarAtual = (): Lugar => {
  const s = history.state as Partial<Lugar> | null
  return { n: s?.n ?? 0, tela: s?.tela ?? 0, fichas: s?.fichas ?? [], page: paginaDoEndereco() }
}

function useHistorico() {
  const [lugar, setLugar] = useState(lugarAtual)
  const aqui = useRef(lugar)
  const rolagens = useRef(new Map<number, number>())
  const mudar = (novo: Lugar) => {
    if (novo.tela !== aqui.current.tela) rolagens.current.set(aqui.current.tela, window.scrollY)
    aqui.current = novo
    setLugar(novo)
  }
  useEffect(() => {
    history.scrollRestoration = 'manual'
    history.replaceState(noHistorico(aqui.current), '', irPara(location.hash.slice(1))) // tira o ?entrar ou ?modo=cadastro que vem da landing
    let voltando = false
    const passou = () => {
      if (voltando) { voltando = false; return }
      const novo = lugarAtual()
      // com um formulário ou outra janela aberta, o voltar fecha só ela
      const janela = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1)
      if (janela && !janela.dataset.ficha && novo.n < aqui.current.n) {
        voltando = true
        history.go(aqui.current.n - novo.n)
        janela.dispatchEvent(new Event('cancel', { cancelable: true }))
        return
      }
      mudar(novo)
    }
    window.addEventListener('popstate', passou)
    return () => window.removeEventListener('popstate', passou)
  }, [])

  // ao voltar para uma tela, espera a lista aparecer e devolve a rolagem
  useLayoutEffect(() => {
    const alvo = rolagens.current.get(lugar.tela) ?? 0
    window.scrollTo(0, alvo)
    if (!alvo) return
    const limite = performance.now() + 3000
    let quadro = 0
    const tentar = () => {
      window.scrollTo(0, alvo)
      if (Math.abs(window.scrollY - alvo) > 1 && performance.now() < limite) quadro = requestAnimationFrame(tentar)
    }
    const parar = () => cancelAnimationFrame(quadro)
    tentar()
    for (const e of ['wheel', 'touchstart', 'keydown']) window.addEventListener(e, parar, { once: true, passive: true })
    return parar
  }, [lugar.tela])

  return {
    lugar,
    ir: (page: Pagina, sub?: string) => {
      const antes = aqui.current
      const mesma = page === antes.page && !antes.fichas.length && !sub // clicar na página atual só reinicia a tela
      const novo: Lugar = { n: antes.n + (mesma ? 0 : 1), tela: Date.now(), page, fichas: [] }
      history[mesma ? 'replaceState' : 'pushState'](noHistorico(novo), '', irPara([ENDERECO[page], sub].filter(Boolean).join('/')))
      mudar(novo)
    },
    abrir: (ficha: Ficha) => {
      const antes = aqui.current
      const topo = antes.fichas.at(-1)
      if (topo?.tipo === ficha.tipo && topo.id === ficha.id) return
      const novo = { ...antes, n: antes.n + 1, fichas: [...antes.fichas, ficha] }
      history.pushState(noHistorico(novo), '', location.href)
      mudar(novo)
    },
    voltar: () => history.back(),
    fechar: () => history.go(-aqui.current.fichas.length),
  }
}

// Lixeira e Arquivados moram em Configurações (no celular, dentro de Mais): o ícone de lá reage quando algo chega.
function IconeDestino({ padrao: Padrao, className }: { padrao: LucideIcon; className: string }) {
  const [chegou, setChegou] = useState<Shelf | null>(null)
  useEffect(() => {
    let relogio: ReturnType<typeof setTimeout>
    const mostrar = (e: Event) => {
      setChegou((e as CustomEvent<Shelf>).detail)
      clearTimeout(relogio)
      relogio = setTimeout(() => setChegou(null), 1100)
    }
    window.addEventListener('nidaris-guardou', mostrar)
    return () => {
      window.removeEventListener('nidaris-guardou', mostrar)
      clearTimeout(relogio)
    }
  }, [])
  const Icone = chegou === 'trash' ? Trash2 : chegou === 'archive' ? Archive : Padrao
  return <span data-destino className="grid shrink-0"><Icone key={chegou ?? ''} className={`${className} ${chegou ? 'chegou text-destaque' : ''}`} strokeWidth={1.9} /></span>
}

function Painel() {
  const { user, logout } = useAuth()
  const { lugar, ir, abrir, voltar, fechar } = useHistorico()
  const [janela, setJanela] = useState<'mais' | 'adicionar' | 'busca' | null>(null)
  const [novo, setNovo] = useState<{ page: ResourcePageKey; preset?: Record<string, string> } | null>(null)
  const [rev, setRev] = useState(0)

  const current = lugar.page
  // A página inicial tem a própria rota; as listas só são carregadas quando alguma tela precisa delas.
  const graficosNoInicio = !!user!.preferences?.inicio?.some(b => b.visible && (b.id === 'grafico' || b.id === 'situacao'))
  const precisaDasListas = !!novo || janela === 'busca' || graficosNoInicio || lugar.fichas.length > 0 || (current !== 'Início' && current !== 'Minha conta')
  const { data, error } = useAppData(precisaDasListas, rev)

  const acoes = useRef({ ir, abrir })
  acoes.current = { ir, abrir }
  const painel = useMemo(() => ({
    data,
    rev,
    mudou: () => setRev(r => r + 1),
    abrir: (tipo: Ficha['tipo'], id: number) => { setJanela(null); acoes.current.abrir({ tipo, id }) },
    ir: (pagina: Pagina, filtros: Record<string, unknown> = {}, sub?: string) => {
      if (TELA[pagina]) esquecer(TELA[pagina])
      for (const [chave, valor] of Object.entries(filtros)) lembrar(chave, valor)
      setJanela(null)
      acoes.current.ir(pagina, sub)
    },
    criar: (page: ResourcePageKey, preset?: Record<string, string>) => { setJanela(null); setNovo({ page, preset }) },
  }), [data, rev])

  const sair = async () => {
    if (!(await confirmar({ titulo: `Sair da conta de ${user!.name}?`, texto: `Para voltar, você vai precisar da senha de ${user!.email}.`, botao: 'Sair da conta', cancelar: 'Continuar aqui' }))) return
    history.replaceState(null, '', irPara(''))
    esquecer()
    logout()
  }
  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) setJanela('busca')
      }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [])

  // a ordem e o que aparece vêm de Configurações, Menu
  const menu = arrumar(NAV.map(n => ({ id: n.id, size: 1 })), user!.preferences?.menu).filter(b => b.visible).map(b => NAV.find(n => n.id === b.id)!)
  const naBarra = menu.slice(0, 3)
  const item = (label: Pagina, Icon: LucideIcon) => (
    <button key={label} onClick={() => painel.ir(label)} aria-current={label === current ? 'page' : undefined} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-cinza transition-colors hover:bg-suave aria-[current]:bg-suave aria-[current]:font-semibold aria-[current]:text-tinta max-lg:min-h-12">
      {label === 'Configurações' ? <IconeDestino padrao={Icon} className="size-4.5" /> : <Icon className="size-4.5 shrink-0" strokeWidth={1.9} />}{label}
    </button>
  )
  const conta = (
    <>
      {item('Configurações', Settings)}
      <div className="mt-0.5 flex items-center gap-1">
        <button onClick={() => painel.ir('Minha conta')} aria-current={current === 'Minha conta' ? 'page' : undefined} className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left hover:bg-suave aria-[current]:bg-suave">
          <span className="block truncate font-semibold">{user!.name}</span><span className="block text-[.875rem] text-cinza">Minha conta</span>
        </button>
        <button onClick={sair} className="icone" aria-label="Sair" title="Sair"><LogOut className="size-4.5" strokeWidth={1.9} /></button>
      </div>
    </>
  )
  const aba = (label: string, Icon: LucideIcon, ativa: boolean, go: () => void) => (
    <button key={label} onClick={go} aria-current={ativa ? 'page' : undefined} className="grid min-h-14 min-w-0 content-center justify-items-center gap-0.5 text-[.8125rem] text-cinza aria-[current]:font-semibold aria-[current]:text-destaque">{label === 'Mais' ? <IconeDestino padrao={Icon} className="size-5" /> : <Icon className="size-5" strokeWidth={1.9} />}<span className="max-w-full truncate">{label}</span></button>
  )
  const abas = naBarra.map(n => aba(n.label, n.icon, current === n.label, () => painel.ir(n.label)))

  return (
    <PainelProvider value={painel}>
      <div className="min-h-svh lg:pl-[13.75rem]">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[13.75rem] flex-col overflow-y-auto border-r border-linha p-3 lg:flex">
          <a href={SITE_URL} aria-label="Nidaris, voltar para o site" title="Voltar para o site" className="mb-4 self-start px-2 pt-2"><Logo /></a>
          <button onClick={() => setJanela('adicionar')} className="botao botao-linha mb-4"><Plus className="size-4.5" />Adicionar</button>
          <button onClick={() => setJanela('busca')} className="mb-0.5 flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-cinza transition-colors hover:bg-suave"><Search className="size-4.5" strokeWidth={1.9} />Buscar<kbd className="ml-auto font-sans text-[.8125rem]">Ctrl K</kbd></button>
          <nav aria-label="Navegação principal" className="mb-auto grid gap-0.5 pb-4">{menu.map(n => item(n.label, n.icon))}</nav>
          {conta}
        </aside>

        <main className="mx-auto max-w-[77.5rem] px-4 pb-32 pt-5 sm:px-8 lg:pb-16 lg:pt-7">
          {error && <Erro>{error}</Erro>}
          {current === 'Início' ? <Inicio key={lugar.tela} /> : <ManagementPage key={`${current}-${lugar.tela}`} page={current} />}
        </main>

        <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center border-t border-linha bg-cartao px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
          {abas.slice(0, 2)}
          <button onClick={() => setJanela('adicionar')} aria-label="Adicionar" className="col-start-3 mx-auto grid size-12 place-items-center rounded-xl bg-barro text-[#0a2a33]"><Plus className="size-6" /></button>
          {abas[2]}
          <span className="col-start-5 grid min-w-0">{aba('Mais', Ellipsis, !naBarra.some(n => n.label === current), () => setJanela('mais'))}</span>
        </nav>

        {janela === 'busca' && <Busca onClose={() => setJanela(null)} />}
        {janela && janela !== 'busca' && (
          <Modal title={janela === 'mais' ? 'Mais' : 'Adicionar'} onClose={() => setJanela(null)}>
            <div className="grid gap-0.5 px-3.5 pb-4">
              {janela === 'mais'
                ? <><button onClick={() => setJanela('busca')} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2.5 text-left text-cinza hover:bg-suave"><Search className="size-4.5" strokeWidth={1.9} />Buscar</button>{menu.slice(3).map(n => item(n.label, n.icon))}<div className="mt-2 border-t border-linha pt-2">{conta}<a href={SITE_URL} className="flex min-h-12 items-center px-2.5 text-cinza"><Logo /><span className="ml-auto text-[.875rem]">Voltar para o site</span></a></div></>
                : <>
                    {NOVOS.map(({ page, label, icon: Icon }) => <button key={page} onClick={() => painel.criar(page)} className="flex min-h-12 items-center gap-3 rounded-lg px-2.5 text-left hover:bg-suave"><Icon className="size-4.5 text-cinza" strokeWidth={1.9} />{label}</button>)}
                    <button onClick={() => painel.ir('Notas', { 'notas.nova': true })} className="flex min-h-12 items-center gap-3 rounded-lg px-2.5 text-left hover:bg-suave"><StickyNote className="size-4.5 text-cinza" strokeWidth={1.9} />Nota</button>
                  </>}
            </div>
          </Modal>
        )}
        {lugar.fichas.map((f, i) => <FichaDe key={`${i}-${f.tipo}-${f.id}`} ficha={f} coberta={i < lugar.fichas.length - 1} onVoltar={i ? voltar : undefined} onClose={fechar} />)}
        {novo && data && <FormModal page={novo.page} row={null} preset={novo.preset} lookups={data} onClose={() => setNovo(null)} onSaved={() => { setNovo(null); painel.mudou(); avisar(SALVO[novo.page]) }} />}
      </div>
    </PainelProvider>
  )
}
