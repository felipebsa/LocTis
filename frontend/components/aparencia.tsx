'use client'

import { useState } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { Titulo } from '@/components/marca'
import { APARENCIA_PADRAO, lerAparencia, salvarAparencia, type Aparencia } from '@/lib/aparencia'

type Opcao = { value: string; label: string; sub?: string; amostra?: React.ReactNode }

const CORES = [['petroleo', 'Petróleo'], ['verde', 'Verde'], ['barro', 'Barro'], ['azul', 'Azul'], ['ameixa', 'Ameixa'], ['grafite', 'Grafite']]
const amostraDeCor = (cor: string) => <i data-cor={cor} className="amostra size-5 shrink-0 rounded-full bg-destaque" />

const GRUPOS: { chave: keyof Aparencia; titulo: string; sub: string; colunas: string; opcoes: Opcao[] }[] = [
  {
    chave: 'modo', titulo: 'Modo', sub: 'No automático, o Nidaris acompanha o seu celular ou computador.', colunas: 'sm:grid-cols-3',
    opcoes: [
      { value: 'claro', label: 'Claro', amostra: <Sun className="size-5" /> },
      { value: 'escuro', label: 'Escuro', amostra: <Moon className="size-5" /> },
      { value: 'auto', label: 'Automático', amostra: <Monitor className="size-5" /> },
    ],
  },
  {
    chave: 'cor', titulo: 'Cor de destaque', sub: 'Usada nos botões, nos links e no que está selecionado.', colunas: 'grid-cols-2 sm:grid-cols-3',
    opcoes: CORES.map(([value, label]) => ({ value, label, amostra: amostraDeCor(value) })),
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
]

export function AparenciaPage() {
  const [atual, setAtual] = useState(lerAparencia)
  const mudar = (nova: Aparencia) => {
    salvarAparencia(nova)
    setAtual(nova)
  }
  const padrao = GRUPOS.every(g => atual[g.chave] === APARENCIA_PADRAO[g.chave])
  return (
    <div className="max-w-2xl">
      <Titulo sub="Deixe o painel do seu jeito. As escolhas valem neste aparelho.">Configurações</Titulo>
      <div className="painel px-4 sm:px-6">
        {GRUPOS.map(g => (
          <fieldset key={g.chave} className="border-linha py-6 not-first:border-t">
            <legend className="float-left w-full text-[1rem] font-semibold">{g.titulo}</legend>
            <p className="clear-both text-cinza">{g.sub}</p>
            <div className={`mt-3 grid gap-2 ${g.colunas}`}>
              {g.opcoes.map(o => (
                <label key={o.value} className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-borda px-3 transition-colors hover:border-cinza has-checked:border-destaque has-checked:bg-suave has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-destaque">
                  <input type="radio" name={g.chave} value={o.value} checked={atual[g.chave] === o.value} onChange={() => mudar({ ...atual, [g.chave]: o.value })} className="sr-only" />
                  {o.amostra}
                  <span className="min-w-0 truncate">{o.label}</span>
                  {atual[g.chave] === o.value && <Check className={`ml-auto size-4.5 shrink-0 text-destaque ${g.chave === 'cor' ? 'max-sm:hidden' : ''}`} />}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <button onClick={() => mudar(APARENCIA_PADRAO)} disabled={padrao} className="botao botao-leve -ml-3 mt-3">Voltar ao original</button>
      <p className="mt-2 text-cinza">Para escolher o que aparece no Início e nos Relatórios, abra a página e clique em Organizar.</p>
    </div>
  )
}
