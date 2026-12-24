'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type Mensagem = { texto: string; desfazer?: () => Promise<unknown>; recebido?: boolean }
// Com uma janela aberta, só o que está dentro dela recebe cliques: o aviso mora na janela da frente.
const janelaDaFrente = () => [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1) ?? document.body
let mostrar: ((m: Mensagem) => void) | null = null

// Diz o que acabou de acontecer, com a chance de voltar atrás. Uso: avisar('2 imóveis na Lixeira', () => restaurar(...))
export const avisar = (texto: string, desfazer?: () => Promise<unknown>, recebido = false) => mostrar?.({ texto, desfazer, recebido })

export const CheckDesenhado = () => <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="check" pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" /></svg>

export function Aviso() {
  const [m, setM] = useState<Mensagem | null>(null)
  const [casa, setCasa] = useState<HTMLElement>(() => document.body)
  const [ocupado, setOcupado] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    mostrar = nova => { setCasa(janelaDaFrente()); setM(nova); setOcupado(false) }
    return () => { mostrar = null }
  }, [])
  useEffect(() => {
    if (!m) return
    if (!casa.isConnected) return setCasa(janelaDaFrente()) // a janela fechou antes de o aviso entrar
    // popover fica na camada de cima: aparece por cima da janela
    ref.current?.hidePopover()
    ref.current?.showPopover()
    const mudarDeCasa = () => setCasa(janelaDaFrente())
    casa.addEventListener('close', mudarDeCasa)
    return () => casa.removeEventListener('close', mudarDeCasa)
  }, [m, casa])
  useEffect(() => {
    if (!m) return
    const relogio = setTimeout(() => setM(null), m.desfazer ? 9000 : 6000)
    return () => clearTimeout(relogio)
  }, [m])
  async function desfazer() {
    setOcupado(true)
    const feito = m
    try {
      await feito!.desfazer!()
      setM(atual => (atual === feito ? null : atual))
    } catch (e) {
      setM({ texto: e instanceof Error ? e.message : 'Não deu para desfazer.' })
      setOcupado(false)
    }
  }
  return createPortal(
    <div ref={ref} popover="manual" role="status" className={`aviso ${m ? '' : 'hidden'}`}>
      {m && <p className="flex items-center gap-4 rounded-lg bg-tinta py-1 pl-4 pr-1 text-papel shadow-lg">
        <span className="flex items-center gap-2.5 py-2 pr-2">{m.recebido && <CheckDesenhado />}{m.texto}</span>
        {m.desfazer && <button disabled={ocupado} onClick={desfazer} className="min-h-10 rounded-md px-3 font-semibold underline underline-offset-4">Desfazer</button>}
      </p>}
    </div>,
    casa,
  )
}
