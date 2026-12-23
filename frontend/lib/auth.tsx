'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, onUnauthorized, token, TOKEN_KEY, type BlocoSalvo, type PaginaComBlocos, type User } from '@/lib/api'

type AuthValue = {
  user: User | null
  loading: boolean
  semConexao: boolean // há uma sessão guardada, mas a API não respondeu
  tentarDeNovo: () => void
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => void
  trocarSenha: (atual: string, nova: string) => Promise<void>
  excluirConta: (senha: string) => Promise<void>
  salvarBlocos: (page: PaginaComBlocos, blocks: BlocoSalvo[]) => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

// A landing fica em outro endereço e não enxerga a sessão do painel. Este cookie leva só o primeiro nome até ela.
// Em produção, NEXT_PUBLIC_COOKIE_DOMAIN precisa ser o domínio que os dois dividem (ex.: nidaris.com.br).
function avisarLanding(user: User | null) {
  const dominio = process.env.NEXT_PUBLIC_COOKIE_DOMAIN
  const nome = encodeURIComponent(user?.name.trim().split(/\s+/)[0] ?? '')
  document.cookie = `nidaris_nome=${nome}; path=/; max-age=${user ? 60 * 60 * 24 * 30 : 0}; samesite=lax${dominio ? `; domain=${dominio}` : ''}${location.protocol === 'https:' ? '; secure' : ''}`
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [semConexao, setSemConexao] = useState(false)

  // Se já existe token guardado, descobre quem é o usuário.
  const carregar = useCallback(() => {
    setSemConexao(false)
    if (!token.get()) {
      setUser(null)
      setLoading(false)
      return
    }
    setLoading(true)
    api<User>('/auth/me')
      .then(setUser)
      .catch(e => setSemConexao(!(e instanceof ApiError && e.status === 401))) // 401 já limpa o token dentro do api()
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    onUnauthorized(() => setUser(null))
    carregar()
    // entrou ou saiu em outra aba: esta acompanha
    const outraAba = (e: StorageEvent) => (e.key === TOKEN_KEY || e.key === null) && carregar()
    window.addEventListener('storage', outraAba)
    return () => {
      onUnauthorized(null)
      window.removeEventListener('storage', outraAba)
    }
  }, [carregar])

  useEffect(() => {
    if (!loading && !semConexao) avisarLanding(user)
  }, [user, loading, semConexao])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<{ access_token: string }>('/auth/login', {
      method: 'POST',
      form: { username: email, password }, // OAuth2PasswordRequestForm usa o campo "username"
      auth: false,
    })
    token.set(res.access_token)
    setUser(await api<User>('/auth/me'))
  }, [])

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      await api('/auth/register', { method: 'POST', json: { name, email, password }, auth: false })
      await login(email, password)
    },
    [login],
  )

  const logout = useCallback(() => {
    token.clear()
    setSemConexao(false)
    setUser(null)
  }, [])

  // Trocar a senha derruba todos os logins; a resposta traz o novo deste aparelho.
  const trocarSenha = useCallback(async (current: string, password: string) => {
    const res = await api<{ access_token: string }>('/auth/password', { method: 'PUT', json: { current, password } })
    token.set(res.access_token)
  }, [])

  const excluirConta = useCallback(async (password: string) => {
    await api('/auth/delete', { method: 'POST', json: { password } })
    logout()
  }, [logout])

  // Uma gravação por vez, na ordem em que a pessoa mexeu. A tela muda antes de a API responder.
  const fila = useRef<Promise<unknown>>(Promise.resolve())
  const salvarBlocos = useCallback((page: PaginaComBlocos, blocks: BlocoSalvo[]) => {
    setUser(u => u && { ...u, preferences: { ...u.preferences, [page]: blocks } })
    const gravar = fila.current.catch(() => {}).then(() => api('/auth/preferences', { method: 'PUT', json: { page, blocks } }))
    fila.current = gravar
    return gravar.then(() => {})
  }, [])

  const value = useMemo(
    () => ({ user, loading, semConexao, tentarDeNovo: carregar, login, register, logout, trocarSenha, excluirConta, salvarBlocos }),
    [user, loading, semConexao, carregar, login, register, logout, trocarSenha, excluirConta, salvarBlocos],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return ctx
}
