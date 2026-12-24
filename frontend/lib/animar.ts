import type { Shelf, ShelfType } from '@/lib/api'

// Animações curtas das ações. A gravação nunca espera por elas; servem para mostrar para onde a coisa foi.
type Alvo = { type: ShelfType; id: number }
const DURACAO = 250
const SAI = 'cubic-bezier(0.3, 0, 0.6, 1)'

export const animado = () => document.documentElement.dataset.movimento !== 'desligado' && !matchMedia('(prefers-reduced-motion: reduce)').matches

export const registro = (type: ShelfType, id: number) => `${type}-${id}`
const linhaDe = (a: Alvo) => document.querySelector<HTMLElement>(`main [data-registro="${registro(a.type, a.id)}"]`)
const naTela = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight }

// Linhas que já saíram, escondidas até a lista nova chegar.
let escondidas: Animation[] = []
export function mostrarLinhas() {
  escondidas.forEach(a => a.cancel())
  escondidas = []
}
// Não deu para gravar: tudo volta ao lugar, a ficha também.
let daFicha: Animation | undefined
export function desistir() {
  mostrarLinhas()
  daFicha?.cancel()
}
const esconder = (el: HTMLElement, duration: number) => void escondidas.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' }))

// Termina quando a tela já pode mudar: na hora para as listas, ao fim do movimento para uma ficha aberta.
// O item encolhe na direção de Configurações, onde ficam a Lixeira e os Arquivados. Vários de uma vez só somem juntos.
export async function sair(shelf: Shelf, alvos: Alvo[]) {
  if (!animado()) return
  const destino = [...document.querySelectorAll('[data-destino]')].find(naTela)
  const ficha = [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1)
  const linhas = alvos.map(linhaDe).filter(el => !!el)
  const sozinha = alvos.length === 1 ? ficha ?? linhas.find(naTela) : undefined
  const voa = destino && sozinha
  linhas.forEach(el => esconder(el, voa ? 1 : 200))
  if (!voa) return
  window.dispatchEvent(new CustomEvent('nidaris-guardou', { detail: shelf }))

  const de = sozinha.getBoundingClientRect(), para = destino.getBoundingClientRect()
  const x = para.left + para.width / 2 - de.left - de.width / 2, y = para.top + para.height / 2 - de.top - de.height / 2
  // a lista corta o que sai dela, por isso quem viaja é uma cópia
  const copia = sozinha === ficha ? null : sozinha.cloneNode(true) as HTMLElement
  if (copia) {
    copia.removeAttribute('data-registro')
    copia.inert = true
    Object.assign(copia.style, { position: 'fixed', left: `${de.left}px`, top: `${de.top}px`, width: `${de.width}px`, height: `${de.height}px`, margin: '0', zIndex: '60', listStyle: 'none', borderRadius: '8px', background: 'var(--color-cartao)' })
    document.body.append(copia)
  }
  const voo = (copia ?? sozinha).animate([{ transform: 'none', opacity: 1 }, { opacity: 0.9, offset: 0.6 }, { transform: `translate(${x}px, ${y}px) scale(0.08)`, opacity: 0 }], { duration: DURACAO, easing: SAI, fill: 'forwards' })
  const fim = voo.finished.catch(() => {})
  if (copia) return void fim.then(() => copia.remove())
  daFicha = voo
  await fim
}

// Quem voltou da Lixeira ou dos Arquivados aparece destacado na próxima vez que a lista dele for mostrada.
const LEMBRAR = 60_000
const voltaram = new Map<string, number>()
export function voltou(alvos: Alvo[]) {
  mostrarLinhas()
  for (const a of alvos) voltaram.set(registro(a.type, a.id), Date.now())
}
export function destacarVoltas() {
  mostrarLinhas()
  for (const [chave, quando] of voltaram) {
    if (Date.now() - quando > LEMBRAR) { voltaram.delete(chave); continue }
    const el = document.querySelector<HTMLElement>(`main [data-registro="${chave}"]`)
    if (!el) continue
    voltaram.delete(chave)
    if (animado()) el.animate([{ backgroundColor: 'color-mix(in srgb, var(--color-certo) 22%, var(--color-cartao))' }, { backgroundColor: 'var(--color-cartao)' }], { duration: 1200, easing: 'ease-out' })
  }
}
