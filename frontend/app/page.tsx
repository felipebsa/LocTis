'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ManagementPage, type PageKey } from '@/components/management-pages'
import { FinanceChart } from '@/components/finance-chart'
import { LoginScreen } from '@/components/login-screen'
import { Emblema, Erro, Logo, LogoPequena, Selo, type Tom } from '@/components/marca'
import { Rua } from '@/components/rua'
import { useAuth } from '@/lib/auth'
import { buildActivity, enderecoCurto, monthlySeries, summarize, useAppData, vigenteDe, type Activity, type ActivityKind } from '@/lib/dashboard'
import { brl, timeAgo } from '@/lib/format'
import { Bell, ChartColumn, FileText, House, LogOut, MapPinHouse, Menu, Plus, StickyNote, User, Users, Wrench, X, type LucideIcon } from 'lucide-react'

type View = 'Início' | PageKey

const NAV: { label: View; icon: LucideIcon }[] = [
  { label: 'Início', icon: MapPinHouse },
  { label: 'Imóveis', icon: House },
  { label: 'Clientes', icon: Users },
  { label: 'Contratos', icon: FileText },
  { label: 'Serviços', icon: Wrench },
  { label: 'Notas', icon: StickyNote },
  { label: 'Relatórios', icon: ChartColumn },
]

// Para cada tipo de atividade: ícone e a página que abre ao clicar.
const ACTIVITY_META: Record<ActivityKind, { icon: LucideIcon; page: PageKey }> = {
  property: { icon: House, page: 'Imóveis' },
  client: { icon: User, page: 'Clientes' },
  contract: { icon: FileText, page: 'Contratos' },
  service: { icon: Wrench, page: 'Serviços' },
  note: { icon: StickyNote, page: 'Notas' },
}

function ActivityRow({ item, onGo, novo }: { item: Activity; onGo: (page: PageKey) => void; novo?: boolean }) {
  const { icon: Icon, page } = ACTIVITY_META[item.kind]
  return (
    <button onClick={() => onGo(page)} className="flex w-full items-center gap-3.5 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-areia/60">
      <Icon className="size-5 shrink-0 text-cinza" strokeWidth={1.9} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{item.title}{novo && <span className="ml-2 rounded bg-barro px-1.5 py-0.5 text-[12px]">Novo</span>}</span>
        <span className="block truncate text-[15px] text-cinza">{item.desc}</span>
      </span>
      <span className="shrink-0 text-[14px] text-cinza">{timeAgo(item.at)}</span>
    </button>
  )
}

// Sino: mesma lista da "Atividade recente", com contador do que chegou depois da última vez que o sino foi aberto.
// O "visto em" fica só neste navegador (localStorage), pois o backend não guarda leitura de notificações.
function NotificationsBell({ activity, userId, onGo }: { activity: Activity[]; userId: number; onGo: (page: PageKey) => void }) {
  const storageKey = `loctis_notif_seen_${userId}`
  const [open, setOpen] = useState(false)
  const [seenAt, setSeenAt] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      setSeenAt(Number(window.localStorage.getItem(storageKey)) || 0)
    } catch {
      /* localStorage indisponível: tudo conta como novo */
    }
  }, [storageKey])

  const unread = activity.filter(a => a.at.getTime() > seenAt).length

  function close() {
    setOpen(false)
    const now = Date.now()
    setSeenAt(now)
    try {
      window.localStorage.setItem(storageKey, String(now))
    } catch {
      /* ignora */
    }
  }

  // Fecha ao clicar fora SEM cobrir a tela com uma camada: assim o mesmo clique ainda funciona no que estava embaixo.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <div className="relative" ref={box} onKeyDown={e => e.key === 'Escape' && open && close()}>
      <button onClick={() => (open ? close() : setOpen(true))} className="icone relative" aria-label={unread ? `Notificações (${unread} novas)` : 'Notificações'} aria-expanded={open}>
        <Bell className="size-5" strokeWidth={1.9} />
        {unread > 0 && <span className="absolute right-0 top-0 min-w-5 rounded-full bg-barro px-1 text-center text-[12px] font-bold leading-5 text-tinta">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="fixed right-4 top-[68px] lg:left-[244px] lg:right-auto lg:top-4 z-50 w-[24rem] max-w-[calc(100vw-2rem)] rounded-xl bg-cal p-2 text-tinta shadow-[0_24px_60px_-20px_#0a2a33b3] [&_:focus-visible]:outline-petroleo">
          <h2 className="px-3 py-2 font-semibold">Notificações</h2>
          <div className="max-h-96 overflow-y-auto">
            {activity.length === 0 ? <p className="px-3 pb-4 text-[15px] text-cinza">Nada novo por aqui.</p> : activity.slice(0, 12).map(item => <ActivityRow key={item.key} item={item} novo={item.at.getTime() > seenAt} onGo={page => { close(); onGo(page) }} />)}
          </div>
        </div>
      )}
    </div>
  )
}

export default function Page() {
  const [menu, setMenu] = useState(false)
  const [view, setView] = useState<{ page: View; status?: string; openId?: number; tick: number }>({ page: 'Início', tick: 0 })
  const [rev, setRev] = useState(0)
  const { user, loading, logout } = useAuth()
  // busca de novo a cada troca de página e a cada cadastro, para a rua e os números ficarem em dia
  const { data, error } = useAppData(!!user, `${view.page}-${rev}`)
  const summary = useMemo(() => summarize(data), [data])
  const activity = useMemo(() => buildActivity(data), [data])
  const series = useMemo(() => monthlySeries(data, 6), [data])

  const navigate = (page: View, opts: { status?: string; openId?: number } = {}) => {
    // tick novo a cada clique: até clicar na aba da página atual reinicia a tela e fecha janelas abertas
    setView({ page, ...opts, tick: Date.now() })
    setMenu(false)
    window.scrollTo(0, 0)
  }

  // (hooks sempre antes dos returns antecipados)
  if (loading) return <main className="grid min-h-svh place-items-center bg-petroleo"><Emblema className="size-36" /></main>
  if (!user) return <LoginScreen />

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const total: Partial<Record<View, number>> = data ? { Imóveis: data.properties.length, Clientes: data.clients.length, Contratos: data.contracts.length, Serviços: data.services.length, Notas: data.notes.length } : {}
  const alugados = data?.properties.filter(p => vigenteDe(data, p.id)).length ?? 0
  const endereco = (id: number) => enderecoCurto(data?.properties.find(p => p.id === id)?.address ?? `Imóvel #${id}`)

  const pendencias: { key: string; icon: LucideIcon; title: string; sub: string; tom: Tom; selo: string; go: () => void }[] = data
    ? [
        ...summary.expiring.map(c => {
          const contrato = data.contracts.find(x => x.id === c.id)!
          return {
            key: `k${c.id}`,
            icon: FileText,
            title: endereco(contrato.property_id),
            sub: `Contrato com ${data.clients.find(x => x.id === contrato.client_id)?.name ?? 'cliente'}`,
            tom: 'vence' as const,
            selo: c.daysLeft === 0 ? 'Vence hoje' : `Vence em ${c.daysLeft} ${c.daysLeft === 1 ? 'dia' : 'dias'}`,
            go: () => navigate('Contratos', { openId: c.id }),
          }
        }),
        ...data.services.filter(x => x.status === 'pending').map(x => ({ key: `s${x.id}`, icon: Wrench, title: x.name, sub: endereco(x.property_id), tom: 'pend' as const, selo: 'Serviço pendente', go: () => navigate('Serviços', { openId: x.id }) })),
        ...data.properties.filter(p => p.status === 'available').map(p => ({ key: `p${p.id}`, icon: House, title: enderecoCurto(p.address), sub: 'Pronto para receber um inquilino', tom: 'vago' as const, selo: 'Vago', go: () => navigate('Imóveis', { openId: p.id }) })),
      ]
    : []

  const current = view.page
  const nav = (
    <>
      <nav aria-label="Navegação principal" className="grid gap-1">
        {NAV.map(({ label, icon: Icon }) => (
          <button key={label} onClick={() => navigate(label)} aria-current={label === current ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left transition-colors ${label === current ? 'bg-barro font-semibold text-tinta' : 'text-cal hover:bg-cal/12'}`}>
            <Icon className="size-5 shrink-0" strokeWidth={1.9} />
            <span className="flex-1">{label}</span>
            {total[label] !== undefined && <span className={`text-[14px] tabular-nums ${label === current ? '' : 'text-cal/75'}`}>{total[label]}</span>}
          </button>
        ))}
      </nav>
      <Emblema className="mx-auto my-auto size-40 lg:hidden" />
      <div className="flex items-center gap-1 pt-6 lg:mt-auto">
        <button onClick={() => navigate('Configurações')} aria-current={current === 'Configurações' ? 'page' : undefined} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left hover:bg-cal/12">
          <span className="grid size-9 shrink-0 place-items-center rounded-t-full rounded-b bg-pessego font-bold text-tinta" aria-hidden="true">{user.name[0]?.toUpperCase()}</span>
          <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{user.name}</span><span className="block text-[14px] text-cal/80">Minha conta</span></span>
        </button>
        <button onClick={() => { logout(); navigate('Início') }} className="icone" aria-label="Sair" title="Sair"><LogOut className="size-5" strokeWidth={1.9} /></button>
      </div>
    </>
  )

  return (
    <div className="min-h-svh lg:pl-[236px]">
      <aside className="escuro fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col overflow-y-auto bg-petroleo p-4 text-cal lg:flex">
        <div className="mb-5 flex items-center justify-between"><button onClick={() => navigate('Início')} aria-label="Nidaris, ir para o início"><Logo /></button><NotificationsBell activity={activity} userId={user.id} onGo={navigate} /></div>
        {nav}
      </aside>

      <header className="escuro sticky top-0 z-40 bg-petroleo text-cal lg:hidden">
        <div className="flex h-16 items-center gap-1 px-4">
          <button onClick={() => navigate('Início')} className="mr-auto" aria-label="Nidaris, ir para o início"><LogoPequena /></button>
          <NotificationsBell activity={activity} userId={user.id} onGo={navigate} />
          <button onClick={() => setMenu(!menu)} className="icone" aria-label={menu ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menu}>{menu ? <X /> : <Menu />}</button>
        </div>
        {menu && <div className="absolute inset-x-0 top-full flex h-[calc(100svh-4rem)] flex-col overflow-y-auto bg-petroleo p-4 text-[18px]">{nav}</div>}
      </header>

      <main>
        {current !== 'Início' ? (
          <div className="mx-auto max-w-[1320px] px-5 py-8 sm:px-8"><ManagementPage page={current} data={data} initialStatus={view.status} openId={view.openId} resetKey={view.tick} onChanged={() => setRev(r => r + 1)} /></div>
        ) : (
          <>
            <section className="escuro bg-petroleo text-cal lg:border-l lg:border-cal/15">
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 px-5 pb-2 pt-7 sm:px-8">
                <h1 className="serifa text-[46px] sm:text-[60px]">{greeting}, {user.name.split(' ')[0]}</h1>
                {data && data.properties.length > 0 && (
                  <dl className="flex gap-9">
                    <div className="flex flex-col-reverse"><dt className="text-[15px]">em contratos no mês</dt><dd className="serifa text-[38px]">{brl(summary.monthlyRevenue).replace(/,00$/, '')}</dd></div>
                    <div className="flex flex-col-reverse"><dt className="text-[15px]">{alugados === 1 ? 'alugado' : 'alugados'}</dt><dd className="serifa text-[38px]">{alugados} de {data.properties.length}</dd></div>
                  </dl>
                )}
              </div>
              {!data ? (
                <div className="h-[410px]">{error && <div className="px-5 pt-4 sm:px-8"><Erro>{error}</Erro></div>}</div>
              ) : data.properties.length === 0 ? (
                <div className="px-5 pb-12 pt-6 sm:px-8">
                  <Emblema className="mb-6 size-44" />
                  <p className="max-w-md text-[18px]">Sua rua ainda está vazia. Cadastre o primeiro imóvel e ele aparece aqui como uma casa.</p>
                  <button onClick={() => navigate('Imóveis')} className="botao botao-barro mt-5"><Plus className="size-5" />Cadastrar imóvel</button>
                </div>
              ) : (
                <Rua data={data} onOpen={p => navigate('Imóveis', { openId: p.id })} />
              )}
            </section>

            <div className="grid grid-cols-1 items-start gap-6 px-5 py-7 sm:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
              <section className="painel p-3 pb-4">
                <h2 className="serifa px-3 pb-2 pt-2 text-[30px]">Para resolver</h2>
                {data && pendencias.length === 0 && <p className="px-3 pb-3 text-cinza">Tudo em dia. Nenhum contrato perto de vencer nem serviço pendente.</p>}
                {pendencias.slice(0, 6).map(({ key, icon: Icon, title, sub, tom, selo, go }) => (
                  <button key={key} onClick={go} className="flex w-full items-center gap-x-3.5 gap-y-1.5 max-sm:flex-wrap rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-areia/60">
                    <Icon className="size-5 shrink-0 text-cinza" strokeWidth={1.9} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{title}</span><span className="block truncate text-[15px] text-cinza">{sub}</span></span>
                    <span className="max-sm:ml-[34px] max-sm:w-full"><Selo tom={tom}>{selo}</Selo></span>
                  </button>
                ))}
                {pendencias.length > 6 && <p className="px-3 pt-2 text-[15px] text-cinza">E mais {pendencias.length - 6}.</p>}
              </section>

              <section className="painel p-6">
                <div className="flex items-start justify-between gap-4">
                  <h2 className="serifa text-[30px]">Últimos 6 meses</h2>
                  <button onClick={() => navigate('Relatórios')} className="min-h-8 text-[15px] font-semibold underline underline-offset-4 hover:decoration-2">Ver relatórios</button>
                </div>
                <FinanceChart series={series} />
              </section>

              <section className="painel p-3 pb-4 xl:col-span-2">
                <h2 className="serifa px-3 pb-2 pt-2 text-[30px]">Últimos cadastros</h2>
                {data && activity.length === 0 && <p className="px-3 pb-3 text-cinza">O que você cadastrar aparece aqui.</p>}
                <div className="grid grid-cols-1 gap-x-6 xl:grid-cols-2">{activity.slice(0, 6).map(item => <ActivityRow key={item.key} item={item} onGo={navigate} />)}</div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
