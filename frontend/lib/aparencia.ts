// Aparência do painel. Vale para este aparelho e fica guardada no navegador.
export const CHAVE_APARENCIA = 'nidaris_aparencia'

export type Aparencia = { modo: 'claro' | 'escuro' | 'auto'; cor: string; fundo: 'quente' | 'neutro'; letra: 'normal' | 'grande'; espaco: 'normal' | 'compacto' }
export const APARENCIA_PADRAO: Aparencia = { modo: 'auto', cor: 'petroleo', fundo: 'quente', letra: 'normal', espaco: 'normal' }

// Passa as escolhas para atributos do <html>, que o globals.css traduz em cores e medidas.
// Também roda como script solto no <head>, antes da primeira pintura: por isso não usa nada de fora da função.
export function aplicarAparencia(chave: string) {
  let a: Record<string, string> = {}
  try {
    a = JSON.parse(localStorage.getItem(chave) || '{}') || {}
  } catch {}
  const html = document.documentElement
  const escuro = a.modo === 'escuro' || (a.modo !== 'claro' && matchMedia('(prefers-color-scheme: dark)').matches)
  html.dataset.modo = escuro ? 'escuro' : 'claro'
  html.dataset.cor = String(a.cor || 'petroleo')
  html.dataset.fundo = String(a.fundo || 'quente')
  html.dataset.letra = String(a.letra || 'normal')
  html.dataset.espaco = String(a.espaco || 'normal')
}

export function lerAparencia(): Aparencia {
  try {
    return { ...APARENCIA_PADRAO, ...JSON.parse(localStorage.getItem(CHAVE_APARENCIA) ?? '{}') }
  } catch {
    return APARENCIA_PADRAO
  }
}

export function salvarAparencia(a: Aparencia) {
  localStorage.setItem(CHAVE_APARENCIA, JSON.stringify(a))
  aplicarAparencia(CHAVE_APARENCIA)
}

// Acompanha o aparelho (modo automático) e as outras abas.
export function acompanharAparencia() {
  const aplicar = () => aplicarAparencia(CHAVE_APARENCIA)
  const aparelho = matchMedia('(prefers-color-scheme: dark)')
  const outraAba = (e: StorageEvent) => (e.key === CHAVE_APARENCIA || e.key === null) && aplicar()
  aplicar()
  aparelho.addEventListener('change', aplicar)
  window.addEventListener('storage', outraAba)
  return () => {
    aparelho.removeEventListener('change', aplicar)
    window.removeEventListener('storage', outraAba)
  }
}
