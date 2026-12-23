// Quem já entrou no painel vê o próprio nome no lugar de "Entrar" e volta direto para ele.
// O painel grava só o primeiro nome neste cookie (frontend/lib/auth.tsx); a sessão nunca passa por aqui.
(() => {
  const entrar = document.querySelector('#topo .e')
  if (!entrar) return
  const criar = [...document.querySelectorAll('a.b[href*="modo=cadastro"]')].map(a => ({ a, texto: a.textContent, href: a.href }))
  const texto = entrar.textContent

  function primeiroNome() {
    const valor = document.cookie.split('; ').find(c => c.startsWith('nidaris_nome='))?.slice(13)
    try {
      return decodeURIComponent(valor ?? '').slice(0, 20)
    } catch {
      return ''
    }
  }

  function atualizar() {
    const nome = primeiroNome()
    entrar.textContent = nome ? `Olá, ${nome}` : texto
    if (nome) entrar.setAttribute('aria-label', `${nome}, abrir meu painel`)
    else entrar.removeAttribute('aria-label')
    for (const c of criar) {
      c.a.textContent = nome ? 'Abrir meu painel' : c.texto
      c.a.href = nome ? entrar.href : c.href
    }
  }

  atualizar()
  // voltar pelo navegador ou trocar de aba depois de entrar ou sair
  addEventListener('pageshow', atualizar)
  document.addEventListener('visibilitychange', () => document.hidden || atualizar())
})()
