'use client'

import { useState, type FormEvent } from 'react'
import { AparenciaPage } from '@/components/aparencia'
import { ImoveisPage } from '@/components/imoveis'
import { ImpostosPage } from '@/components/impostos'
import { Erro, Titulo } from '@/components/marca'
import { RelatoriosPage } from '@/components/relatorios'
import { NotesPage, ResourcePage } from '@/components/resources'
import { useAuth } from '@/lib/auth'
import type { AppData } from '@/lib/dashboard'

type PageKey = 'Imóveis' | 'Clientes' | 'Contratos' | 'Serviços' | 'Notas' | 'Impostos' | 'Relatórios' | 'Configurações' | 'Minha conta'

// Minha conta: dados, troca de senha e exclusão.
function ContaPage() {
  const { user, trocarSenha, excluirConta } = useAuth()
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [confirma, setConfirma] = useState('')
  const [excluindo, setExcluindo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<{ onde: 'senha' | 'excluir'; texto: string } | null>(null)

  const executar = (onde: 'senha' | 'excluir', tarefa: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault()
    setOcupado(true)
    setError(null)
    setAviso(null)
    try {
      await tarefa()
    } catch (err) {
      setError({ onde, texto: err instanceof Error ? err.message : 'Erro inesperado' })
    } finally {
      setOcupado(false)
    }
  }
  const salvarSenha = executar('senha', async () => {
    await trocarSenha(atual, nova)
    setAtual('')
    setNova('')
    setAviso('Senha trocada. Os outros aparelhos foram desconectados.')
  })

  return (
    <div className="max-w-xl">
      <Titulo>Minha conta</Titulo>
      <dl className="painel px-6 py-2">
        {[['Nome', user?.name], ['E-mail', user?.email]].map(([label, value]) => (
          <div key={label} className="border-linha py-4 not-first:border-t"><dt className="text-[.9375rem] text-cinza">{label}</dt><dd className="break-words font-semibold">{value}</dd></div>
        ))}
      </dl>

      <form onSubmit={salvarSenha} className="painel mt-5 grid gap-4 p-6">
        <div><h2 className="text-[1rem] font-semibold">Trocar senha</h2><p className="text-cinza">Também serve para sair de um celular ou computador perdido.</p></div>
        <input type="email" value={user?.email ?? ''} readOnly hidden autoComplete="username" />
        <label className="grid gap-1.5 text-[.875rem] font-semibold">Senha atual<input required type="password" autoComplete="current-password" value={atual} onChange={e => setAtual(e.target.value)} className="campo font-normal" /></label>
        <label className="grid gap-1.5 text-[.875rem] font-semibold">Senha nova<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={nova} onChange={e => setNova(e.target.value)} className="campo font-normal" /><span className="font-normal text-cinza">Pelo menos 8 caracteres.</span></label>
        {aviso && <p role="status" className="font-semibold text-certo">{aviso}</p>}
        {error?.onde === 'senha' && <Erro>{error.texto}</Erro>}
        <button disabled={ocupado} className="botao botao-principal justify-self-start">Trocar senha</button>
      </form>

      <section className="painel mt-5 p-6">
        <h2 className="text-[1rem] font-semibold">Excluir conta</h2>
        <p className="mt-0.5 text-cinza">Apaga para sempre a conta, os imóveis, clientes, contratos, aluguéis, serviços e notas. Se quiser guardar uma cópia, exporte a planilha em Imóveis antes.</p>
        {!excluindo ? <button onClick={() => setExcluindo(true)} className="botao botao-leve -ml-3 mt-3 text-telha">Quero excluir minha conta</button> : (
          <form onSubmit={executar('excluir', () => excluirConta(confirma))} className="mt-4 grid gap-4">
            <label className="grid gap-1.5 text-[.875rem] font-semibold">Digite sua senha para confirmar<input autoFocus required type="password" autoComplete="current-password" value={confirma} onChange={e => setConfirma(e.target.value)} className="campo font-normal" /></label>
            {error?.onde === 'excluir' && <Erro>{error.texto}</Erro>}
            <span className="flex flex-wrap gap-2"><button disabled={ocupado} className="botao botao-perigo">Excluir tudo para sempre</button><button type="button" onClick={() => { setExcluindo(false); setConfirma('') }} className="botao botao-leve">Cancelar</button></span>
          </form>
        )}
      </section>
    </div>
  )
}

export function ManagementPage({ page, data, openId, resetKey, onChanged, onImovel, onCliente, onContrato }: { page: PageKey; data: AppData | null; openId?: number; resetKey: number; onChanged: () => void; onImovel: (id: number) => void; onCliente: (id: number) => void; onContrato: (id: number) => void }) {
  if (page === 'Notas') return <NotesPage />
  if (page === 'Impostos') return <ImpostosPage data={data} onChanged={onChanged} />
  if (page === 'Relatórios') return <RelatoriosPage key={resetKey} data={data} onImovel={onImovel} onCliente={onCliente} onContrato={onContrato} />
  if (page === 'Configurações') return <AparenciaPage />
  if (page === 'Minha conta') return <ContaPage />
  if (page === 'Imóveis') return <ImoveisPage key={resetKey} data={data} onChanged={onChanged} onImovel={onImovel} />
  return <ResourcePage key={`${page}-${resetKey}`} page={page} data={data} openId={openId} onChanged={onChanged} />
}

export type { PageKey }
