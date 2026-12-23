import type { CSSProperties } from 'react'
import { Flag } from 'lucide-react'

// Desenhos da landing (casas, joão-de-barro e ninho) ficam em public/desenhos.svg.
// Medidas de cada fachada, na ordem dos desenhos: largura, altura e em quais tipos de imóvel ela aparece.
const FACHADAS: { w: number; h: number; kinds: string[] }[] = [
  { w: 162, h: 174, kinds: ['house'] },
  { w: 130, h: 190, kinds: ['apartment'] },
  { w: 148, h: 196, kinds: ['house'] },
  { w: 124, h: 146, kinds: ['commercial_unit'] },
  { w: 170, h: 180, kinds: ['house'] },
  { w: 132, h: 240, kinds: ['apartment'] },
  { w: 158, h: 163, kinds: ['commercial_unit'] },
  { w: 126, h: 183, kinds: ['apartment'] },
  { w: 152, h: 153, kinds: ['warehouse'] },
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

export function Simbolo({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M5 57V34a27 27 0 0 1 54 0v23z" fill="var(--traco)" />
      <path d="M27 57V37a11 11 0 0 1 22 0v20z" fill="#FF6B3D" />
      <path d="M35 57c-2-9 0-16 6-19 3 5 3 12 3 19z" fill="var(--fundo)" />
    </svg>
  )
}

// Emblema completo (ninho com o joão-de-barro). O traço e o fundo vêm do modo claro ou escuro (globals.css).
export function Emblema({ className = 'size-16' }: { className?: string }) {
  return <svg className={`block shrink-0 ${className}`} aria-hidden="true"><use href="/desenhos.svg#ninho" /></svg>
}

export function Logo() {
  return <span className="serifa flex items-center gap-2.5 text-[1.6875rem]"><Simbolo className="size-7" />Nidaris</span>
}

export type Tom = 'ok' | 'atraso' | 'aviso' | 'neutro'
const TOM: Record<Tom, string> = { ok: 'text-certo', atraso: 'text-telha', aviso: 'text-aviso', neutro: 'text-cinza' }

// Situação: sempre ponto colorido junto do texto.
export function Selo({ tom, children }: { tom: Tom; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-2 whitespace-nowrap text-[.875rem] font-semibold ${TOM[tom]}`}><i className="size-2 shrink-0 rounded-full bg-current" />{children}</span>
}

export const PRIORIDADES = [
  { value: '0', label: 'Baixa' },
  { value: '1', label: 'Normal' },
  { value: '2', label: 'Alta' },
  { value: '3', label: 'Urgente' },
]

// Só aparece quando a prioridade foi aumentada; normal e baixa não precisam de aviso.
export function SeloPrioridade({ priority }: { priority: number }) {
  if (priority < 2) return null
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[.875rem] font-semibold ${priority === 3 ? 'text-telha' : 'text-aviso'}`}><Flag className="size-3.5 fill-current" />{PRIORIDADES[priority].label}</span>
}

export function Titulo({ children, sub, acao }: { children: React.ReactNode; sub?: string; acao?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.02em]">{children}</h1>
        {sub && <p className="mt-0.5 text-cinza">{sub}</p>}
      </div>
      {acao}
    </div>
  )
}

export function Carregando() {
  return <div className="painel h-72 animate-pulse" role="status"><span className="sr-only">Carregando</span></div>
}

export function Erro({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mb-4 rounded-lg bg-perigo px-4 py-3 text-[.9375rem] font-medium text-cal">{children}</p>
}
