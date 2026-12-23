'use client'

import { Fachada, Passaro, fachadaDe } from '@/components/marca'
import type { AppData, Property } from '@/lib/dashboard'
import { diasAte, enderecoCurto, mesesAte, vigenteDe } from '@/lib/dashboard'

const ESCALA = 0.94
const CHAO = 214 // altura do céu até a calçada

function Tijolos({ meses }: { meses: number }) {
  const vence = meses <= 2
  return (
    <span className="grid w-[92px] grid-cols-2 gap-1" aria-hidden="true">
      {Array.from({ length: Math.min(12, meses) }, (_, i) => (
        <i key={i} className={`tijolo h-[9px] rounded-[2px] ${vence ? 'bg-barro' : 'bg-verdete'}`} style={{ '--i': i } as React.CSSProperties} />
      ))}
    </span>
  )
}

// A rua do locador: uma casa por imóvel. Embaixo, um tijolo para cada mês que falta no contrato (até 12).
// O joão-de-barro pousa na casa cujo contrato acaba primeiro.
export function Rua({ data, onOpen }: { data: AppData; onOpen: (property: Property) => void }) {
  const casas = data.properties.map(p => ({ p, contrato: vigenteDe(data, p.id) }))
  const primeira = casas
    .filter(c => c.contrato && diasAte(c.contrato.end_date) <= 60)
    .sort((a, b) => a.contrato!.end_date.localeCompare(b.contrato!.end_date))[0]?.p.id

  return (
    <div className="escuro overflow-x-auto overscroll-x-contain [scrollbar-color:#4fa59b_transparent] [scrollbar-width:thin]">
      <ul className="relative flex min-w-max px-5 pb-7 sm:px-8">
        <li aria-hidden="true" className="calcada absolute inset-x-0 h-8 border-t-4 border-tinta" style={{ top: CHAO }} />
        <li aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-tinta" style={{ top: CHAO + 32 }} />
        {casas.map(({ p, contrato }) => {
          const dias = contrato ? diasAte(contrato.end_date) : 0
          const meses = contrato ? mesesAte(contrato.end_date) : 0
          const vence = !!contrato && dias <= 60
          const f = fachadaDe(p)
          const texto = contrato ? (vence ? (dias === 0 ? 'Vence hoje' : `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`) : meses > 12 ? 'Mais de 12 meses' : `Faltam ${meses} meses`) : p.status === 'maintenance' ? 'Em manutenção' : p.status === 'inactive' ? 'Inativo' : 'Vago'
          return (
            <li key={p.id} className="relative">
              <button onClick={() => onOpen(p)} className="group flex w-[164px] flex-col items-center rounded-lg text-center text-cal">
                <span className="relative flex w-full items-end justify-center" style={{ height: CHAO }}>
                  {p.id === primeira && <Passaro size={58} className="absolute left-1/2 z-10 -ml-7" style={{ bottom: (f.h - 12) * ESCALA }} />}
                  {p.id === primeira && <span className="sr-only">Primeiro contrato a vencer. </span>}
                  <Fachada casa={p} escala={ESCALA} className={`transition-[translate,opacity] duration-300 ease-sai group-hover:-translate-y-1 ${contrato ? 'acesa' : 'opacity-40 group-hover:opacity-70'}`} style={{ '--t': `${17 + ((p.id * 7) % 19)}s`, '--d': `${(p.id * 5) % 13}s` } as React.CSSProperties} />
                </span>
                <span className="mt-10 flex min-h-[42px] items-end justify-center px-3 text-[15px] font-semibold leading-snug group-hover:underline group-hover:underline-offset-4"><span className="line-clamp-2">{enderecoCurto(p.address)}</span></span>
                <span className={`mb-3 text-[14px] ${vence ? 'font-semibold text-[#ff9a78]' : 'text-cal/80'}`}>{texto}</span>
                {contrato ? <Tijolos meses={Math.max(1, meses)} /> : <span aria-hidden="true" className="h-[48px] w-[92px] rounded border-[1.5px] border-dashed border-pessego" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
