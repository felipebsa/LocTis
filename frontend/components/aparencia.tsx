'use client'

import { Fragment, useState } from 'react'
import { Check, Monitor, Moon, Sun, SunDim, SunMedium } from 'lucide-react'
import { APARENCIA_PADRAO, lerAparencia, salvarAparencia, type Aparencia } from '@/lib/aparencia'

type Opcao = { value: string; label: string; sub?: string; amostra?: React.ReactNode }

const GRUPOS: { chave: Exclude<keyof Aparencia, 'brilho'>; titulo: string; sub: string; colunas: string; opcoes: Opcao[] }[] = [
  {
    chave: 'modo', titulo: 'Modo', sub: 'No automático, o Nidaris acompanha o seu celular ou computador.', colunas: 'sm:grid-cols-3',
    opcoes: [
      { value: 'claro', label: 'Claro', amostra: <Sun className="size-5" /> },
      { value: 'escuro', label: 'Escuro', amostra: <Moon className="size-5" /> },
      { value: 'auto', label: 'Automático', amostra: <Monitor className="size-5" /> },
    ],
  },
  {
    chave: 'fundo', titulo: 'Tom do fundo', sub: 'Quente puxa para o papel; neutro é cinza.', colunas: 'grid-cols-2',
    opcoes: [{ value: 'quente', label: 'Quente' }, { value: 'neutro', label: 'Neutro' }],
  },
  {
    chave: 'letra', titulo: 'Tamanho da letra', sub: 'Aumenta tudo na tela, na mesma proporção.', colunas: 'grid-cols-2',
    opcoes: [{ value: 'normal', label: 'Normal' }, { value: 'grande', label: 'Grande' }],
  },
  {
    chave: 'espaco', titulo: 'Espaço entre os itens', sub: 'Compacto mostra mais linhas de uma vez no computador.', colunas: 'grid-cols-2',
    opcoes: [{ value: 'normal', label: 'Confortável' }, { value: 'compacto', label: 'Compacto' }],
  },
  {
    chave: 'movimento', titulo: 'Animações', sub: 'Mostram para onde vai o que você arquiva, exclui ou recebe. Se o seu aparelho estiver com as animações desligadas, elas não aparecem aqui.', colunas: 'grid-cols-2',
    opcoes: [{ value: 'ligado', label: 'Ligadas' }, { value: 'desligado', label: 'Desligadas' }],
  },
]

function Brilho({ valor, onMudar }: { valor: number; onMudar: (v: number) => void }) {
  const texto = valor === 50 ? 'Original' : valor < 50 ? `${50 - valor} mais escuro` : `${valor - 50} mais claro`
  return (
    <div className="border-t border-linha py-6">
      <div className="flex items-baseline justify-between gap-3"><label htmlFor="brilho" className="text-[1rem] font-semibold">Brilho</label><output htmlFor="brilho" className="text-[.875rem] tabular-nums text-cinza">{texto}</output></div>
      <p className="text-cinza">Escurece ou clareia o fundo e os cartões. O texto se ajusta para continuar fácil de ler.</p>
      <div className="mt-2 flex items-center gap-3 text-cinza">
        <SunDim className="size-5 shrink-0" aria-hidden="true" />
        <input id="brilho" type="range" min={0} max={100} step={5} value={valor} onChange={e => onMudar(Number(e.target.value))} aria-valuetext={texto} className="barra" />
        <SunMedium className="size-6 shrink-0" aria-hidden="true" />
      </div>
    </div>
  )
}

export function AparenciaAba() {
  const [atual, setAtual] = useState(lerAparencia)
  const mudar = (nova: Aparencia) => {
    salvarAparencia(nova)
    setAtual(nova)
  }
  const padrao = atual.brilho === APARENCIA_PADRAO.brilho && GRUPOS.every(g => atual[g.chave] === APARENCIA_PADRAO[g.chave])
  return (
    <div className="max-w-2xl">
      <p className="mb-4 text-cinza">As escolhas valem neste aparelho.</p>
      <div className="painel px-4 sm:px-6">
        {GRUPOS.map(g => (
          <Fragment key={g.chave}>
          <fieldset className="border-linha py-6 not-first:border-t">
            <legend className="float-left w-full text-[1rem] font-semibold">{g.titulo}</legend>
            <p className="clear-both text-cinza">{g.sub}</p>
            <div className={`mt-3 grid gap-2 ${g.colunas}`}>
              {g.opcoes.map(o => (
                <label key={o.value} className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-borda px-3 transition-colors hover:border-cinza has-checked:border-destaque has-checked:bg-suave has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-destaque">
                  <input type="radio" name={g.chave} value={o.value} checked={atual[g.chave] === o.value} onChange={() => mudar({ ...atual, [g.chave]: o.value })} className="sr-only" />
                  {o.amostra}
                  <span className="min-w-0 truncate">{o.label}</span>
                  {atual[g.chave] === o.value && <Check className="ml-auto size-4.5 shrink-0 text-destaque" />}
                </label>
              ))}
            </div>
          </fieldset>
          {g.chave === 'modo' && <Brilho valor={atual.brilho} onMudar={brilho => mudar({ ...atual, brilho })} />}
          </Fragment>
        ))}
      </div>
      <button onClick={() => mudar(APARENCIA_PADRAO)} disabled={padrao} className="botao botao-leve -ml-3 mt-3">Voltar ao original</button>
    </div>
  )
}
