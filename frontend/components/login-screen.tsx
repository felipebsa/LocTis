'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { Emblema, Erro, Fachada } from '@/components/marca'
import { useAuth } from '@/lib/auth'

// Rua de fundo da entrada (a mesma ordem da landing).
const RUA = ['house', 'apartment', 'house', 'commercial_unit', 'house', 'apartment', 'commercial_unit', 'apartment', 'warehouse'].map((kind, i) => ({ id: [0, 0, 1, 0, 2, 1, 1, 2, 0][i], kind }))

export function LoginScreen() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')

  // A landing page abre o app com ?modo=cadastro no botão "Começar agora".
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('modo') === 'cadastro') setMode('register')
  }, [])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (mode === 'login') await login(email, password)
      else await register(name, email, password)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado')
    } finally {
      setBusy(false)
    }
  }

  const entrar = mode === 'login'
  return (
    <main className="escuro flex min-h-svh flex-col overflow-hidden bg-petroleo text-cal">
      <div className="mx-auto grid w-full max-w-[1240px] flex-1 content-center items-center gap-x-20 gap-y-8 px-5 py-8 sm:px-8 lg:grid-cols-[1fr_420px]">
        <div>
          <span className="serifa flex items-center gap-4 text-[44px] lg:text-[56px]"><Emblema className="size-[92px] lg:size-[148px]" />Nidaris</span>
          <p className="serifa mt-6 max-w-[9em] text-[52px] leading-[.96] max-lg:hidden lg:text-[92px]">A casa dos seus aluguéis</p>
        </div>

        <form onSubmit={submit} className="w-full rounded-2xl bg-cal p-6 text-tinta sm:p-8 [&_:focus-visible]:outline-petroleo">
          <h1 className="serifa text-[42px]">{entrar ? 'Entrar' : 'Criar conta'}</h1>
          <p className="mt-1 text-cinza">{entrar ? 'Que bom ver você de volta.' : 'Leva menos de um minuto.'}</p>

          <div className="mt-6 grid gap-4">
            {!entrar && (
              <label className="grid gap-1.5 text-[15px] font-semibold">
                Nome
                <input required value={name} onChange={e => setName(e.target.value)} className="campo font-normal" autoComplete="name" />
              </label>
            )}
            <label className="grid gap-1.5 text-[15px] font-semibold">
              E-mail
              <input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="campo font-normal" autoComplete="email" />
            </label>
            <label className="grid gap-1.5 text-[15px] font-semibold">
              Senha
              <input required type="password" minLength={entrar ? undefined : 8} maxLength={entrar ? undefined : 72} value={password} onChange={e => setPassword(e.target.value)} className="campo font-normal" autoComplete={entrar ? 'current-password' : 'new-password'} />
              {!entrar && <span className="font-normal text-cinza">Pelo menos 8 caracteres.</span>}
            </label>
          </div>

          {error && <div className="mt-4 -mb-4"><Erro>{error}</Erro></div>}

          <button type="submit" disabled={busy} className="botao botao-barro mt-6 min-h-[50px] w-full">
            {busy && <Loader2 className="size-4 animate-spin" />}
            {entrar ? 'Entrar' : 'Criar minha conta'}
          </button>
          <button type="button" onClick={() => { setMode(entrar ? 'register' : 'login'); setError(null) }} className="mt-3 min-h-11 w-full text-[15px] font-semibold underline decoration-1 underline-offset-4 hover:decoration-2">
            {entrar ? 'Ainda não tenho conta' : 'Já tenho conta'}
          </button>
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
