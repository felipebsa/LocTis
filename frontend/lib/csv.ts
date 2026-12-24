// Planilha CSV aberta pelo Excel em português: separador ; e números com vírgula.
export function baixarCsv(nome: string, linhas: (string | number)[][]) {
  const celula = (v: string | number) => {
    if (typeof v === 'number') return v.toFixed(2).replace(/\.00$/, '').replace('.', ',')
    // texto que começa como fórmula não pode ser executado pelo Excel
    const texto = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
    return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\ufeff' + linhas.map(l => l.map(celula).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
  link.download = `${nome}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
