// "Deixe com a sua cara": o painel de exemplo muda de modo, de brilho e de blocos.
// Até a pessoa mexer, ele troca de aparência sozinho enquanto está na tela.
(() => {
  const secao = document.querySelector('#jeito'), mini = document.querySelector('#mini'), grade = document.querySelector('#blocos'), fala = document.querySelector('#jeito-fala')
  const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches
  const radio = valor => secao.querySelector(`[name=j-modo][value=${valor}]`), brilho = document.querySelector('#j-brilho')

  function aplicar() {
    mini.dataset.modo = secao.querySelector('[name=j-modo]:checked').value
    mini.style.setProperty('--luz', Math.max(0, (brilho.value - 50) / 50))
    mini.style.setProperty('--sombra', Math.max(0, (50 - brilho.value) / 50))
    for (const c of secao.querySelectorAll('[type=checkbox]')) grade.querySelector(`[data-b=${c.value}]`).hidden = !c.checked
  }

  // Os blocos deslizam da posição antiga para a nova.
  function comMovimento(mudar, menos) {
    const blocos = [...grade.children].filter(b => !b.hidden && b !== menos), antes = new Map(blocos.map(b => [b, b.getBoundingClientRect()]))
    mudar()
    if (calmo) return
    for (const b of blocos) {
      const a = antes.get(b), d = b.getBoundingClientRect(), x = a.left - d.left, y = a.top - d.top
      if (x || y) b.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' })
    }
  }

  const LOOKS = [['escuro', 50], ['escuro', 0], ['escuro', 100], ['claro', 10], ['claro', 50]]
  let passo = 0, relogio = 0, mexeu = calmo
  const parar = () => { mexeu = true; clearInterval(relogio) }
  secao.addEventListener('change', () => { parar(); comMovimento(aplicar) })
  brilho.addEventListener('input', () => { parar(); aplicar() })
  secao.addEventListener('pointerdown', parar)
  secao.addEventListener('keydown', parar)
  new IntersectionObserver(([e]) => {
    clearInterval(relogio)
    if (!e.isIntersecting || mexeu) return
    relogio = setInterval(() => {
      const [modo, nivel] = LOOKS[passo++ % LOOKS.length]
      radio(modo).checked = true
      brilho.value = nivel
      aplicar()
    }, 2600)
  }, { threshold: .5 }).observe(mini)

  // Arrastar pela alça, com mouse ou dedo; no teclado, as setas trocam de lugar.
  const trocar = (b, outro) => {
    const lista = [...grade.children], depois = lista.indexOf(b) < lista.indexOf(outro)
    comMovimento(() => outro[depois ? 'after' : 'before'](b), b)
  }
  for (const alca of grade.querySelectorAll('.alca')) {
    const b = alca.closest('.bl')
    alca.addEventListener('pointerdown', ev => {
      ev.preventDefault()
      alca.focus({ preventScroll: true })
      alca.setPointerCapture(ev.pointerId)
      b.classList.add('pega')
      let dx = ev.clientX - b.getBoundingClientRect().left, dy = ev.clientY - b.getBoundingClientRect().top
      const segue = e => {
        b.style.transform = ''
        const base = b.getBoundingClientRect()
        b.style.transform = `translate(${e.clientX - dx - base.left}px,${e.clientY - dy - base.top}px)`
      }
      let ultima = 0
      const mover = e => {
        segue(e)
        const alvo = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('.bl')).find(x => x && x !== b && grade.contains(x))
        if (alvo && e.timeStamp - ultima > 300) { ultima = e.timeStamp; trocar(b, alvo); segue(e) }
      }
      const soltar = () => {
        b.classList.remove('pega')
        b.style.transform = ''
        alca.removeEventListener('pointermove', mover)
      }
      alca.addEventListener('pointermove', mover)
      alca.addEventListener('lostpointercapture', soltar, { once: true })
    })
    alca.addEventListener('keydown', ev => {
      const s = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[ev.key], lista = [...grade.children].filter(x => !x.hidden), outro = s && lista[lista.indexOf(b) + s]
      if (!s) return
      ev.preventDefault()
      if (!outro) return
      trocar(b, outro)
      alca.focus()
      fala.textContent = `${b.querySelector('header b').textContent}: posição ${lista.indexOf(b) + s + 1} de ${lista.length}`
    })
  }
  aplicar()
})()
