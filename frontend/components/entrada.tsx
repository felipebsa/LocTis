'use client'

import { Emblema } from '@/components/marca'
import { useAuth } from '@/lib/auth'
import { SITE_URL } from '@/lib/site'

// Quem chega da landing com uma conta já aberta confere em qual conta vai entrar.
export function Entrada({ onContinuar }: { onContinuar: () => void }) {
  const { user, logout } = useAuth()
  const nome = user!.name.trim().split(/\s+/)[0]
  return (
    <main className="grid min-h-svh place-items-center px-4 py-8">
      <div className="w-full max-w-md text-center">
        <a href={SITE_URL} aria-label="Nidaris, voltar para o site" className="inline-block rounded-lg"><Emblema className="size-24" /></a>
        <h1 className="mt-4 text-[1.5rem] font-semibold leading-tight tracking-[-0.02em]">Esta é a sua conta?</h1>
        <div className="painel mt-6 p-6">
          <p className="break-words text-[1.125rem] font-semibold">{user!.name}</p>
          <p className="break-words text-cinza">{user!.email}</p>
          <button autoFocus onClick={onContinuar} className="botao botao-principal mt-6 min-h-12 w-full"><span className="truncate">Continuar como {nome}</span></button>
          <button onClick={logout} className="botao botao-linha mt-2 min-h-12 w-full">Usar outra conta</button>
        </div>
        <p className="mt-4 text-cinza">Ao usar outra conta, esta é desconectada deste aparelho.</p>
      </div>
    </main>
  )
}
