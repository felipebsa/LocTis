import type { CSSProperties } from 'react'

// Desenhos da landing (casas, joão-de-barro e ninho) ficam em public/desenhos.svg.
// Medidas de cada fachada, na ordem dos desenhos: largura, altura e em quais tipos de imóvel ela aparece.
const FACHADAS: { w: number; h: number; kinds: string[] }[] = [
  { w: 162, h: 174, kinds: ['house'] },
  { w: 130, h: 168, kinds: ['apartment'] },
  { w: 148, h: 196, kinds: ['house'] },
  { w: 124, h: 144, kinds: ['commercial_unit'] },
  { w: 170, h: 180, kinds: ['house'] },
  { w: 132, h: 182, kinds: ['apartment'] },
  { w: 158, h: 170, kinds: ['commercial_unit'] },
  { w: 126, h: 185, kinds: ['apartment'] },
  { w: 152, h: 148, kinds: ['warehouse'] },
]

export type Casa = { id: number; kind: string }

// A mesma casa sempre recebe a mesma fachada: depende só do tipo e do id.
export function fachadaDe({ id, kind }: Casa) {
  const opcoes = FACHADAS.map((f, i) => ({ ...f, i })).filter(f => f.kinds.includes(kind))
  const lista = opcoes.length ? opcoes : FACHADAS.map((f, i) => ({ ...f, i }))
  return lista[id % lista.length]
}

export function Fachada({ casa, escala = 1, className = '', style }: { casa: Casa; escala?: number; className?: string; style?: CSSProperties }) {
  const f = fachadaDe(casa)
  return <svg width={f.w * escala} height={f.h * escala} className={`block max-w-full ${className}`} style={style} aria-hidden="true"><use href={`/desenhos.svg#casa-${f.i}`} /></svg>
}

export function Passaro({ size = 52, className = '', style }: { size?: number; className?: string; style?: CSSProperties }) {
  return <svg width={size} height={(size * 37) / 52} className={`passaro block ${className}`} style={style} aria-hidden="true"><use href="/desenhos.svg#joao" /></svg>
}

export function Simbolo({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M5 57V34a27 27 0 0 1 54 0v23z" fill="#FBF1DE" />
      <path d="M27 57V37a11 11 0 0 1 22 0v20z" fill="#FF6B3D" />
      <path d="M35 57c-2-9 0-16 6-19 3 5 3 12 3 19z" fill="#0C4350" />
    </svg>
  )
}

// Emblema completo (ninho com o joão-de-barro). Em fundo claro, passe `claro` para escurecer o traço.
export function Emblema({ claro, className = 'size-16' }: { claro?: boolean; className?: string }) {
  const cores = claro ? ({ '--traco': '#0C4350', '--fundo': '#FBF1DE' } as CSSProperties) : undefined
  return <svg className={`block shrink-0 ${className}`} style={cores} aria-hidden="true"><use href="/desenhos.svg#ninho" /></svg>
}

export function Logo() {
  return <span className="serifa flex items-center gap-2 text-[34px] text-cal"><Emblema className="size-[62px]" />Nidaris</span>
}

// Só para espaços muito pequenos, como a barra do celular.
export function LogoPequena() {
  return <span className="serifa flex items-center gap-2.5 text-[32px] text-cal"><Simbolo />Nidaris</span>
}

export type Tom = 'ok' | 'vence' | 'pend' | 'vago'
const TOM: Record<Tom, string> = {
  ok: 'border-transparent bg-verdete',
  vence: 'border-transparent bg-barro',
  pend: 'border-transparent bg-pessego',
  vago: 'border-cinza',
}

export function Selo({ tom, children }: { tom: Tom; children: React.ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-md border px-2.5 py-1 text-[13px] font-semibold leading-tight text-tinta ${TOM[tom]}`}>{children}</span>
}

export function Titulo({ children, sub, acao }: { children: React.ReactNode; sub?: string; acao?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div>
        <h1 className="serifa text-[44px] sm:text-[52px]">{children}</h1>
        {sub && <p className="mt-1.5 text-cinza">{sub}</p>}
      </div>
      {acao}
    </div>
  )
}

export function Erro({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mb-4 rounded-lg bg-telha px-4 py-3 text-[15px] font-medium text-cal">{children}</p>
}
