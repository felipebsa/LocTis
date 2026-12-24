'use client'

import { useCallback, useState } from 'react'

// Filtros, busca e página de cada tela. Ficam na memória enquanto o painel está aberto: ao voltar, a tela está como a pessoa deixou.
const memoria = new Map<string, unknown>()

export const lembrar = (chave: string, valor: unknown) => void memoria.set(chave, valor)
export function esquecer(tela = '') {
  for (const chave of [...memoria.keys()]) if (chave.startsWith(tela)) memoria.delete(chave)
}

export function useGuardado<T>(chave: string, inicial: T): [T, (valor: T) => void] {
  const [valor, setValor] = useState<T>(() => (memoria.has(chave) ? (memoria.get(chave) as T) : inicial))
  const mudar = useCallback((novo: T) => {
    memoria.set(chave, novo)
    setValor(novo)
  }, [chave])
  return [valor, mudar]
}

// O jeito de ver (lista ou quadro, ordem) é escolha da pessoa: fica no aparelho para as próximas vezes.
export function usePreferido(chave: string, inicial: string): [string, (valor: string) => void] {
  const [valor, setValor] = useState(() => localStorage.getItem(`nidaris_${chave}`) ?? inicial)
  const mudar = (novo: string) => {
    localStorage.setItem(`nidaris_${chave}`, novo)
    setValor(novo)
  }
  return [valor, mudar]
}
