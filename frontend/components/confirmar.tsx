'use client'

import { useEffect, useRef, useState } from 'react'

type Pergunta = { titulo: string; texto?: string; botao: string; cancelar?: string; perigo?: boolean }
type Aberta = Pergunta & { responder: (sim: boolean) => void }

let abrir: ((p: Aberta) => void) | null = null

// Pergunta antes de algo que não tem volta. Uso: if (!(await confirmar({ ... }))) return
export const confirmar = (p: Pergunta) => new Promise<boolean>(responder => (abrir ? abrir({ ...p, responder }) : responder(false)))

export function Confirmacao() {
  const [p, setP] = useState<Aberta | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    abrir = setP
    return () => { abrir = null }
  }, [])
  useEffect(() => {
    if (p && !ref.current?.open) ref.current?.showModal()
  }, [p])
  if (!p) return null
  const responder = (sim: boolean) => {
    ref.current?.close() // devolve o foco a quem abriu
    setP(null)
    p.responder(sim)
  }
  return (
    <dialog ref={ref} role="alertdialog" aria-labelledby="pergunta" onCancel={e => { e.preventDefault(); responder(false) }} onPointerDown={e => e.target === e.currentTarget && responder(false)} className="w-[calc(100%-2rem)] max-w-md rounded-xl bg-cartao">
      <div className="p-6">
        <h2 id="pergunta" className="text-[1.25rem] font-semibold leading-tight tracking-[-0.01em]">{p.titulo}</h2>
        {p.texto && <p className="mt-2 break-words text-cinza">{p.texto}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button autoFocus onClick={() => responder(false)} className="botao botao-linha">{p.cancelar ?? 'Cancelar'}</button>
          <button onClick={() => responder(true)} className={`botao ${p.perigo ? 'botao-perigo' : 'botao-principal'}`}>{p.botao}</button>
        </div>
      </div>
    </dialog>
  )
}
