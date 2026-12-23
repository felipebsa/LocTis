'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { confirmar } from '@/components/confirmar'

// <dialog> nativo: prende o foco, fecha no Esc e devolve o foco a quem abriu.
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const escreveu = useRef(false)
  // Esc, X ou clique fora sem querer não jogam fora um formulário preenchido.
  const fechar = async () => {
    if (escreveu.current && !(await confirmar({ titulo: 'Sair sem salvar?', texto: 'O que você preencheu nesta janela será perdido.', botao: 'Sair sem salvar', cancelar: 'Continuar preenchendo', perigo: true }))) return
    onClose()
  }
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) {
      d.showModal()
      // formulário: foco no primeiro campo; detalhes: na própria janela
      ;(d.querySelector<HTMLElement>('form input, form select') ?? d).focus()
    }
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={title} onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); fechar() }} onPointerDown={e => e.target === e.currentTarget && fechar()} onInput={e => { if ((e.target as Element).closest('form')) escreveu.current = true }} onSubmit={() => { escreveu.current = false }} className="max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl bg-cartao outline-none">
      <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
        <h2 className="pt-1.5 text-[1.25rem] font-semibold leading-tight tracking-[-0.01em]">{title}</h2>
        <button onClick={fechar} className="icone -mr-2" aria-label="Fechar"><X className="size-5" /></button>
      </div>
      {children}
    </dialog>
  )
}
