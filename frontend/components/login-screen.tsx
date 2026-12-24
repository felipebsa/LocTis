'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { Emblema, Erro, Fachada } from '@/components/marca'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { SITE_URL } from '@/lib/site'

// Rua de fundo da entrada (a mesma ordem da landing).
const RUA = ['house', 'apartment', 'house', 'commercial_unit', 'house', 'apartment', 'commercial_unit', 'apartment', 'warehouse'].map((kind, i) => ({ id: [0, 0, 1, 0, 2, 1, 1, 2, 0][i], kind }))

type Modo = 'login' | 'register' | 'esqueci' | 'nova'
const TEXTOS: Record<Modo, { titulo: string; sub: string; botao: string }> = {
  login: { titulo: 'Entrar', sub: 'Que bom ver você de volta.', botao: 'Entrar' },
  register: { titulo: 'Criar conta', sub: 'Leva menos de um minuto.', botao: 'Criar minha conta' },
  esqueci: { titulo: 'Recuperar senha', sub: 'Enviamos um link para o seu e-mail.', botao: 'Enviar link' },
  nova: { titulo: 'Nova senha', sub: 'Escolha a senha que você vai usar daqui em diante.', botao: 'Salvar senha' },
}

export function LoginScreen() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<Modo>('login')
  const [aviso, setAviso] = useState<string | null>(null)
  const [link, setLink] = useState('') // código que veio no link do e-mail

  // O link do e-mail de recuperação abre o painel com #senha=<código>. O código sai da barra de endereço logo depois.
  useEffect(() => {
    const codigo = new URLSearchParams(window.location.hash.slice(1)).get('senha')
    if (!codigo) return
    setLink(codigo)
    setMode('nova')
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  // A landing page abre o app com ?entrar ou ?modo=cadastro. O endereço é limpo para o cadastro não voltar depois de sair da conta.
  useEffect(() => {
    if (!window.location.search) return
    if (new URLSearchParams(window.location.search).get('modo') === 'cadastro') setMode('register')
    window.history.replaceState(null, '', window.location.pathname)
  }, [])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function trocar(modo: Modo, texto: string | null = null) {
    setMode(modo)
    setAviso(texto)
    setError(null)
    setPassword('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setAviso(null)
    setBusy(true)
    try {
      if (mode === 'login') await login(email, password)
      else if (mode === 'register') await register(name, email, password)
      else if (mode === 'esqueci') {
        await api('/auth/forgot', { method: 'POST', json: { email }, auth: false })
        trocar('login', 'Se houver uma conta com este e-mail, o link chega em alguns minutos. Ele vale por 30 minutos.')
      } else {
        await api('/auth/reset', { method: 'POST', json: { token: link, password }, auth: false })
        trocar('login', 'Senha nova salva. Agora é só entrar.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    } finally {
      setBusy(false)
    }
  }

  const entrar = mode === 'login'
  const texto = TEXTOS[mode]
  return (
    <main className="escuro cores-fixas flex min-h-svh flex-col overflow-hidden bg-petroleo text-cal">
      <div className="mx-auto grid w-full max-w-[77.5rem] flex-1 content-center items-center gap-x-20 gap-y-8 px-5 py-8 sm:px-8 lg:grid-cols-[1fr_420px]">
        <div>
          <a href={SITE_URL} aria-label="Nidaris, voltar para o site" className="serifa inline-flex items-center gap-4 rounded-lg text-[2.75rem] lg:text-[3.5rem]"><Emblema className="size-[92px] lg:size-[148px]" />Nidaris</a>
          <p className="serifa mt-6 max-w-[9em] text-[3.25rem] leading-[.96] max-lg:hidden lg:text-[5.75rem]">A casa dos seus aluguéis</p>
        </div>

        <form onSubmit={submit} className="w-full rounded-2xl bg-cal p-6 text-tinta sm:p-8 [&_:focus-visible]:outline-petroleo">
          <h1 className="serifa text-[2.625rem]">{texto.titulo}</h1>
          <p className="mt-1 text-cinza">{texto.sub}</p>

          <div className="mt-6 grid gap-4">
            {mode === 'register' && (
              <label className="grid gap-1.5 text-[.9375rem] font-semibold">
                Nome
                <input required value={name} onChange={e => setName(e.target.value)} className="campo font-normal" autoComplete="name" />
              </label>
            )}
            {mode !== 'nova' && (
            <label className="grid gap-1.5 text-[.9375rem] font-semibold">
              E-mail
              <input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="campo font-normal" autoComplete="email" />
            </label>
            )}
            {mode !== 'esqueci' && (
            <label className="grid gap-1.5 text-[.9375rem] font-semibold">
              Senha
              <input required type="password" minLength={entrar ? undefined : 8} maxLength={entrar ? undefined : 72} value={password} onChange={e => setPassword(e.target.value)} className="campo font-normal" autoComplete={entrar ? 'current-password' : 'new-password'} />
              {!entrar && <span className="font-normal text-cinza">Pelo menos 8 caracteres.</span>}
            </label>
            )}
          </div>

          {aviso && <p role="status" className="mt-4 rounded-lg bg-areia px-4 py-3 text-[.9375rem]">{aviso}</p>}
          {error && <div className="mt-4 -mb-4"><Erro>{error}</Erro></div>}

          <button type="submit" disabled={busy} className="botao botao-barro mt-6 min-h-[50px] w-full">
            {busy && <Loader2 className="size-4 animate-spin" />}
            {texto.botao}
          </button>
          <div className="mt-3 flex flex-wrap justify-center gap-x-6 text-[.9375rem] font-semibold *:min-h-11 *:underline *:decoration-1 *:underline-offset-4">
            {entrar && <button type="button" onClick={() => trocar('esqueci')}>Esqueci a senha</button>}
            <button type="button" onClick={() => trocar(entrar ? 'register' : 'login')}>{entrar ? 'Ainda não tenho conta' : 'Voltar para entrar'}</button>
          </div>
        </form>
      </div>

      <div aria-hidden="true" className="shrink-0">
        <div className="flex items-end justify-center">
          {RUA.map((casa, i) => <Fachada key={i} casa={casa} className="acesa max-w-none shrink-0 max-lg:h-[110px] max-lg:w-auto" style={{ '--t': `${15 + ((i * 7) % 17)}s`, '--d': `${(i * 5) % 11}s` } as React.CSSProperties} />)}
        </div>
        <div className="calcada h-8 border-t-4 border-tinta" />
        <div className="h-6 bg-tinta" />
      </div>
    </main>
  )
}
