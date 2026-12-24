'use client'

import { useEffect, useRef } from 'react'
import { ChevronLeft, X } from 'lucide-react'
import { confirmar } from '@/components/confirmar'

const descartar = () => confirmar({ titulo: 'Sair sem salvar?', texto: 'O que você preencheu nesta janela será perdido.', botao: 'Sair sem salvar', cancelar: 'Continuar preenchendo', perigo: true })

// <dialog> nativo: prende o foco, fecha no Esc e devolve o foco a quem abriu.
// `ficha` marca as que têm lugar no histórico: o voltar do navegador fecha uma por vez. `coberta` é a que tem outra por cima.
export function Modal({ title, ficha, coberta, onVoltar, onClose, children }: { title: string; ficha?: boolean; coberta?: boolean; onVoltar?: () => void; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const escreveu = useRef(false)
  // Esc, X ou clique fora sem querer não jogam fora um formulário preenchido.
  const fechar = async () => {
    if (escreveu.current && !(await descartar())) return
    escreveu.current = false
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
  // uma janela aberta de dentro desta tem o próprio rascunho
  const daqui = (alvo: EventTarget) => (alvo as Element).closest('dialog') === ref.current
  return (
    <dialog ref={ref} tabIndex={-1} data-ficha={ficha || undefined} aria-label={title} onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); fechar() }} onPointerDown={e => e.target === e.currentTarget && fechar()} onInput={e => { if ((e.target as Element).closest('form') && daqui(e.target)) escreveu.current = true }} onSubmit={e => { if (daqui(e.target)) escreveu.current = false }} className={`max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl bg-cartao outline-none ${coberta ? 'invisible' : ''}`}>
      <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
        {onVoltar && <button onClick={onVoltar} className="icone -ml-2 -mr-2 shrink-0" aria-label="Voltar para a ficha anterior"><ChevronLeft className="size-5" /></button>}
        <h2 className="mr-auto min-w-0 break-words pt-1.5 text-[1.25rem] font-semibold leading-tight tracking-[-0.01em]">{title}</h2>
        <button onClick={fechar} className="icone -mr-2" aria-label="Fechar"><X className="size-5" /></button>
      </div>
      {children}
    </dialog>
  )
}
