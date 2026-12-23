'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// <dialog> nativo: prende o foco, fecha no Esc e devolve o foco a quem abriu.
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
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
    <dialog ref={ref} tabIndex={-1} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onPointerDown={e => e.target === e.currentTarget && onClose()} className="max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl bg-white outline-none">
      <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
        <h2 className="pt-1.5 text-[20px] font-semibold leading-tight tracking-[-0.01em]">{title}</h2>
        <button onClick={onClose} className="icone -mr-2" aria-label="Fechar"><X className="size-5" /></button>
      </div>
      {children}
    </dialog>
  )
}
