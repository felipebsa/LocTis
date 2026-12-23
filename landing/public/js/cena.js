// Landing do Nidaris: a rolagem conta a história da rua, das telas do sistema e do ninho.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const R = v => 'R$ ' + v.toLocaleString('pt-BR');
// ===== A página contada pela rolagem =====
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, liso = t => t * t * (3 - 2 * t), trecho = (v, a, b) => lim((v - a) / (b - a));
// Rolagem por cenas só em aparelhos de toque; com mouse ou trackpad a página rola livre.
const toque = matchMedia('(pointer: coarse)').matches, porCena = toque && !calmo;
const rolagem = calmo ? null : new Lenis({ lerp: .11, anchors: false });
document.addEventListener('click', ev => {
  const a = ev.target.closest('.pag a[href^="#"]'), e = a && document.getElementById(a.hash.slice(1)); if (!e) return;
  ev.preventDefault(); const y = e.getBoundingClientRect().top + scrollY;
  if (porCena) ir(paradas.findIndex(p => p.y >= y - 2), 1.6); else rolagem ? rolagem.scrollTo(y, { duration: 1.6 }) : scrollTo(0, y);
});
// A rua: x é a posição da casa no desenho, topo é onde o passarinho pousa, fins são os meses em que cada contrato acaba.
const RUA = [
  { nome: 'Casa Jatobá', x: 0, l: 150, topo: -164, v: 2400, c: [[0, 9], [9, 21]] }, { nome: 'Kitnet Azul', x: 157, l: 118, topo: -190, v: 950, c: [[0, 7], [7, 19]] },
  { nome: 'Casarão', x: 282, l: 136, topo: -186, v: 3200, c: [[0, 3], [3, 15]] }, { nome: 'Sala 4', x: 425, l: 112, topo: -140, v: 1500, c: [[0, 11], [11, 23]] },
  { nome: 'Casa da Vila', x: 544, l: 158, topo: -170, v: 1900, c: [[0, 5], [9, 21]] }, { nome: 'Apto Horizonte', x: 709, l: 120, topo: -213, v: 1850, c: [[0, 8], [8, 20]] },
  { nome: 'Loja da Esquina', x: 836, l: 146, topo: -161, v: 3600, c: [[0, 12], [12, 24]] }, { nome: 'Casa do Sol', x: 989, l: 114, topo: -176, v: 1600, c: [[0, 10], [10, 22]] },
  { nome: 'Ateliê', x: 1110, l: 140, topo: -150, v: 2100, c: [[0, 6], [6, 18]] }];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NS = 'http://www.w3.org/2000/svg', cria = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
const mundo = $('#mundo'), chao = $('#chao'), abre = $('#abre'), luz = $('#luz'), mesT = $('#mes'), folhaE = $('#folhaE'), folhaD = $('#folhaD');
RUA.forEach((r, i) => {
  const m = r.x + r.l / 2, g = cria('g', {}, chao), lb = Math.min(96, r.l - 16);
  r.rotulo = cria('text', { x: m, y: 74, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 600, fill: '#FBF1DE' }, g); r.rotulo.textContent = r.nome;
  r.oco = cria('rect', { class: 'oco', x: m - lb / 2, y: 90, width: lb, height: 56, rx: 4 }, g); r.tj = [];
  for (let n = 0; n < 12; n++) { const t = cria('rect', { class: 'tj', x: m - lb / 2, y: 90 + n * 19, width: lb, height: 15, rx: 3 }, g); t.style.setProperty('--n', n); r.tj.push(t); }
  r.pl = cria('g', { class: 'pl' }, $('#placas')); const w = 104; cria('rect', { x: m - w / 2, y: 98, width: w, height: 40, rx: 6, fill: 'none' }, r.pl); r.plt = cria('text', { x: m, y: 124, 'text-anchor': 'middle', 'font-size': 16, 'font-weight': 700, fill: '#F6B394' }, r.pl);
  r.casa = $(`#c${i}`);
});
// Roteiro da cena, em alturas de tela. m é o mês; cada capítulo tem um céu, um texto e um pouso.
const T = { some: .62, desce: 1.45, m: [[1.45, 0], [2, .9], [2.95, 3], [3.75, 5], [4.75, 9], [5.45, 11.6]], porta: 5.5, fim: 6.6 };
const mesDe = p => { const a = T.m; if (p <= a[0][0]) return 0; for (let i = 1; i < a.length; i++) if (p < a[i][0]) return mix(a[i - 1][1], a[i][1], trecho(p, a[i - 1][0], a[i][0])); return 11.6; };
const CAPS = $$('.cap'), CEUS = $$('.ceu'), POUSO = [5, 2, 2, 4, 4], CLARO = [0, 1, 1, 0, 0], CORMES = ['#127084', '#0C4350', '#B93F22', '#0C4350', '#127084'];
let vw = 1, vh = 1, movel = false, cam = { x: 660, y: 0, w: 1400 }, capAtual = -2, capPula = false, mesAtual = -1;
const olha = (cx, w, g) => ({ x: cx, w, y: w * vh / vw * (.5 - g) });
function camera(p) {
  const largo = Math.max(1400, 640 * vw / vh), ini = movel ? olha(1360 - 276, 552, .83) : olha(660, 1400, .875), k = lim(vh / 900, .7, 1.1);
  const seg = i => { const r = RUA[i]; return r.x + r.l / 2; }, wm = vw > 600 ? 760 : 460;
  const meio = q => movel ? olha(q, wm, vh < 720 ? .58 : .55) : olha(628, largo, vh < 820 ? .585 : .57);
  const c0 = meio(seg(5) - 60), c1 = meio(seg(2)), c2 = meio(seg(4)), pt = { x: 623, y: -40, w: Math.min(34, 74 * vw / vh * .96) };
  const vai = (a, b, t) => { t = liso(t); return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), w: Math.exp(mix(Math.log(a.w), Math.log(b.w), t)) }; };
  if (calmo) return p < T.some ? ini : p < 2 ? c0 : p < 3.75 ? c1 : c2;
  if (p < T.desce) return vai(ini, c0, trecho(p, .25, T.desce));
  if (p < T.porta) return p < 2.9 ? vai(c0, c1, trecho(p, 1.95, 2.3)) : vai(c1, c2, trecho(p, 3.55, 3.95));
  // Entrar pela porta: mira na porta logo no começo e só depois acelera.
  const t = trecho(p, T.porta, T.fim), z = Math.exp(mix(Math.log(c2.w), Math.log(pt.w), t * t * (2 - t))), f = trecho(z, c2.w, pt.w) ** .9;
  return { x: mix(c2.x, pt.x, f), y: mix(c2.y, pt.y, f), w: z };
}
const naTela = (x, y) => ({ x: vw / 2 + (x - cam.x) * vw / cam.w, y: vh / 2 + (y - cam.y) * vw / cam.w });
function mostraMes(m, ligada) {
  const chave = ligada ? Math.floor(m * 4) : -1; if (chave === mesAtual) return; mesAtual = chave; let soma = 0, n = 0;
  for (const [i, r] of RUA.entries()) {
    const c = r.c.find(c => m >= c[0] && m < c[1]), falta = c ? Math.min(12, Math.ceil(c[1] - m)) : 0; if (c) { soma += r.v; n++; }
    r.tj.forEach((t, k) => { t.classList.toggle('on', ligada && k < falta); t.classList.toggle('v', falta <= 2); });
    r.casa.classList.toggle('vago', ligada && !c); r.oco.classList.toggle('on', ligada && !c); r.pl.classList.toggle('on', ligada && !c); r.plt.textContent = 'Vago';
    r.rotulo.setAttribute('fill', c && falta <= 2 && ligada ? '#FF9A78' : '#FBF1DE');
  }
  $('#hv').textContent = R(soma); $('#hn').textContent = `${n} de 9`; mesT.textContent = MESES[Math.min(11, Math.floor(m))];
}
function cena(p) {
  cam = camera(p); const h = cam.w * vh / vw; mundo.setAttribute('viewBox', `${cam.x - cam.w / 2} ${cam.y - h / 2} ${cam.w} ${h}`);
  const s = trecho(p, .08, T.some); abre.style.opacity = 1 - s; abre.style.transform = `translateY(${-s * 16}vh)`; abre.style.visibility = s >= 1 ? 'hidden' : '';
  const m = mesDe(p), dentro = p > 1.1 && p < T.porta + .28, cap = !dentro ? (p < 1.1 ? -1 : 5) : m < .9 ? 0 : m < 3 ? 1 : m < 5 ? 2 : m < 9 ? 3 : 4;
  mostraMes(m, p > .95); mesT.style.opacity = trecho(p, 1, 1.4) * (1 - trecho(p, T.porta, T.porta + .2));
  mesT.setAttribute('x', movel ? cam.x : 1228); mesT.setAttribute('text-anchor', movel ? 'middle' : 'end'); mesT.setAttribute('font-size', movel ? 150 : vh < 820 ? 178 : 214); mesT.style.display = movel && vh < 720 ? 'none' : ''; mesT.setAttribute('y', movel ? -196 : -176);
  const pula = saltando(); if (cap !== capAtual || pula !== capPula) {
    capPula = pula; capAtual = cap; const c = cap < 0 ? 0 : Math.min(cap, 4); CAPS.forEach((e, i) => { e.classList.toggle('on', i === cap && !pula); e.classList.toggle('foi', i < cap); });
    CEUS.forEach((e, i) => e.classList.toggle('on', c > i)); $('#conta-rua').classList.toggle('esc-t', !!CLARO[c]); mundo.classList.toggle('noite', c === 4 || cap < 0); mesT.setAttribute('fill', CORMES[c]); $('#hud').classList.toggle('on', cap >= 0 && cap < 5 && !pula);
  }
  const ab = calmo ? 0 : liso(trecho(p, T.porta + .1, T.porta + .62)); folhaE.setAttribute('transform', `translate(60 0) scale(${1 - ab * .93} 1) translate(-60 0)`); folhaD.setAttribute('transform', `translate(98 0) scale(${1 - ab * .93} 1) translate(-98 0)`);
  luz.style.opacity = calmo ? +(p > T.porta + .3) : trecho(p, T.fim - .2, T.fim);
}
// ----- por dentro: cada recurso mostra a sua tela
const ponto = ([tom, t]) => `<em class="${tom}">${t}</em>`, numeros = l => `<div class="kp">${l.map(([t, v, c]) => `<span>${t}<strong class="${c || ''}">${v}</strong></span>`).join('')}</div>`;
const lista = l => `<ul class="tb">${l.map((x, i) => x.length === 1 ? `<li class="gr sb" style="--i:${i}">${x[0]}</li>` : `<li class="sb" style="--i:${i}"><span>${x[0]}<small>${x[1]}</small></span><b>${x[2]}</b>${ponto(x[3])}</li>`).join('')}</ul>`;
const MESES6 = [['Jul', 17200, 1200], ['Ago', 17200, 480], ['Set', 17200, 2350], ['Out', 19100, 900], ['Nov', 19100, 650], ['Dez', 14550, 1850]];
// As telas seguem as do painel e usam os mesmos imóveis da rua.
const TELAS = [
  ['Dezembro de 2026', () => numeros([['Recebido', 'R$ 14.550'], ['Atrasado', 'R$ 1.500', 'al'], ['A vencer', 'R$ 3.050']]) + lista([['Casa Jatobá', 'Marina Duarte', 'R$ 2.400', ['ok', 'Recebido em 05/12']], ['Sala 4', 'Ótica Lume', 'R$ 1.500', ['al', '3 dias de atraso']], ['Kitnet Azul', 'Caio Ferraz', 'R$ 950', ['', 'Vence dia 28']], ['Ateliê', 'Bruno Sales', 'R$ 2.100', ['', 'Vence dia 30']], ['Casarão', 'Lívia Prado', 'R$ 3.200', ['ok', 'Recebido em 08/12']], ['Casa do Sol', 'Nair Lopes', 'R$ 1.600', ['ok', 'Recebido em 10/12']]])],
  ['Imóveis', () => lista([['Casas'], ['Casa Jatobá', 'Marina Duarte', 'R$ 2.400', ['ok', 'Alugado']], ['Casa da Vila', 'Rui Campos', 'R$ 1.900', ['ok', 'Alugado']], ['Edifício Horizonte'], ['Apto 31, bloco A', 'Júlia Reis', 'R$ 1.850', ['ok', 'Alugado']], ['Apto 42, bloco A', 'Sem inquilino', '', ['av', 'Disponível']], ['Comerciais e galpões'], ['Loja da Esquina', 'Padaria do Largo', 'R$ 3.600', ['ok', 'Alugado']], ['Ateliê', 'Bruno Sales', 'R$ 2.100', ['ok', 'Alugado']]])],
  ['Contratos', () => lista([['Loja da Esquina', '01/01/2026 a 01/01/2027', 'R$ 3.600', ['av', 'Vence em 9 dias']], ['Sala 4', '01/12/2025 a 30/11/2027', 'R$ 1.500', ['ok', 'Ativo']], ['Casarão', '01/04/2026 a 31/03/2027', 'R$ 3.200', ['ok', 'Ativo']], ['Casa da Vila', '01/10/2026 a 30/09/2027', 'R$ 1.900', ['ok', 'Ativo']], ['Casa do Sol', '01/11/2026 a 31/10/2027', 'R$ 1.600', ['ok', 'Ativo']], ['Ateliê', '01/07/2026 a 30/06/2027', 'R$ 2.100', ['ok', 'Ativo']], ['Casa Jatobá', '01/10/2026 a 30/09/2027', 'R$ 2.400', ['ok', 'Ativo']]])],
  ['Serviços e tarefas', () => `<div class="qd">${[['Pendente', 'av', [['Vazamento na cozinha', 'Casa do Sol', 'Urgente'], ['Pintar a fachada', 'Casa da Vila'], ['Trocar a fechadura', 'Kitnet Azul']]], ['Aguardando orçamento', 'av', [['Toldo novo', 'Loja da Esquina', 'Alta'], ['Portão do galpão', 'Ateliê']]], ['Concluído', 'ok', [['Revisão elétrica', 'Sala 4'], ['Limpar a calha', 'Casarão'], ['Dedetização', 'Edifício Horizonte']]]].map((c, k) => `<div><h4 class="${c[1]}">${c[0]}</h4>${c[2].map((x, i) => `<p class="sb" style="--i:${k * 2 + i}">${x[2] ? ponto([x[2] === 'Urgente' ? 'al' : 'av', x[2]]) : ''}${x[0]}<small>${x[1]}</small></p>`).join('')}</div>`).join('')}</div>`],
  ['Impostos', () => `<div class="im sb" style="--i:0"><h4>Imposto de renda do mês</h4><small>Sobre o aluguel que pessoas pagam a você.</small><strong>R$ 1.935,54</strong>${ponto(['av', 'Pagar até 29/01/2027'])}<dl><div><dt>Aluguéis recebidos de pessoas</dt><dd>R$ 10.950,00</dd></div><div><dt>Desconto simplificado</dt><dd>− R$ 607,20</dd></div><div><dt>Base do imposto</dt><dd>R$ 10.342,80</dd></div></dl></div><div class="im sb" style="--i:3"><h4>Pago por empresa: R$ 3.600,00</h4><small>Fica fora da conta: quando há imposto, a empresa desconta e paga por você.</small></div>`],
  ['Relatórios', () => `${numeros([['Recebido', 'R$ 104.350'], ['Gastos', 'R$ 7.430'], ['Resultado', 'R$ 96.920']])}<div class="gf"><h4>Recebido e gastos por mês</h4><div class="lg"><span><i style="background:var(--g1)"></i>Recebido</span><span><i style="background:var(--g2)"></i>Gastos</span></div><div class="ar"><div class="ex"><span>R$ 20 mil</span><span>R$ 10 mil</span><span>R$ 0</span></div><div class="co">${MESES6.map(([m, a, b], i) => `<div style="--i:${i}"><i style="--h:${a / 200}%;background:var(--g1)"></i><i style="--h:${b / 200}%;background:var(--g2)"></i><span>${m}</span></div>`).join('')}</div></div></div>`]];
const NOMES = $$('.nomes li'), ICO = $$('#janela aside i:not(.fim)'); let telaAtual = -1;
function porDentro(p) {
  const n = lim(Math.floor(trecho(p, .25, 4.5) * 6), 0, 5), e = calmo ? 1 : liso(trecho(p, -.95, -.05));
  $('#janela').style.transform = e < 1 ? `translateY(${(1 - e) * 10}vh) rotateX(${(1 - e) * 34}deg) scale(${mix(.8, 1, e)})` : '';
  if (n !== telaAtual && !(saltando() && telaAtual >= 0)) { telaAtual = n; NOMES.forEach((x, i) => { x.classList.toggle('on', i === n); }); ICO.forEach((x, i) => x.classList.toggle('on', i === n)); $('#tela').innerHTML = `<h3>${TELAS[n][0]}</h3>${TELAS[n][1]()}`; }
}
NOMES.forEach((x, i) => x.firstElementChild.addEventListener('click', () => { if (porCena) return ir(6 + i); const y = toque ? paradas[6 + i].y : $('#recursos').offsetTop + (.25 + 4.25 * (i + .4) / 6) * vh; rolagem ? rolagem.scrollTo(y) : scrollTo(0, y); }));
// ----- azulejo: a parede se fecha em diagonal e vira o fundo do fim
let ladr = [];
function azulejo() {
  const l = movel ? 78 : 112, c = Math.ceil(vw / l), r = Math.ceil(vh / l), g = $('#grade'); g.style.cssText = `grid-template:repeat(${r},${l}px)/repeat(${c},${l}px)`;
  g.innerHTML = Array(c * r).fill('<svg viewBox="0 0 44 44"><path d="M-.3-.3H44.300V44.300H-.3Z" fill="#0C4350"/><path d="M22 4.400Q39.600 4.400 39.600 22Q39.600 39.600 22 39.600Q4.400 39.600 4.400 22Q4.400 4.400 22 4.400ZM22 4.400Q20.200 20.200 4.400 22Q20.200 23.800 22 39.600Q23.800 23.800 39.600 22Q23.800 20.200 22 4.400Z" fill-rule="evenodd" fill="#4FA59B"/></svg>').join('');
  ladr = [...g.children].map((e, i) => ({ e, f: e.lastElementChild, d: ((i % c) / c + Math.floor(i / c) / r) / 2, a: -1, b: -1 }));
}
function parede(p) {
  for (const x of ladr) {
    const a = calmo ? 1 : liso(trecho(p, -.55 + x.d * .75, -.2 + x.d * .75)), b = calmo ? +(p > .8) : liso(trecho(p, .55 + (1 - x.d) * .3, .78 + (1 - x.d) * .3));
    if (a !== x.a) { x.a = a; x.e.style.transform = `scale(${a}) rotate(${(1 - a) * -90}deg)`; } if (b !== x.b) { x.b = b; x.f.style.transform = `scale(${1 - b}) rotate(${b * 90}deg)`; }
  }
}
// ----- ninho: as camadas de barro se fecham e a câmera se afasta
const nin = $('#nin'), arcos = $$('#nin .arc'), fimt = $('#fimt'); arcos.forEach(a => { a.setAttribute('pathLength', 1); a.style.strokeDasharray = '1 1'; });
function ninhoFecha(p) {
  const t = calmo ? 1 : trecho(p, 0, 1.15); arcos.forEach((a, i) => { const k = liso(trecho(t, (17 - i) / 17 * .74, (17 - i) / 17 * .74 + .26)); a.style.strokeDashoffset = 1 - k; a.style.visibility = k ? '' : 'hidden'; });
  const z = calmo ? 1 : mix(movel ? 1.7 : 2.6, 1, liso(trecho(p, 0, 1.15))), dx = calmo || movel ? 0 : (1 - liso(trecho(p, .55, 1.2))) * 25; nin.style.transform = `translate(${dx}vw,0) scale(${z})`;
  NIN.classList.toggle('on', p > -.02); const o = calmo ? 1 : trecho(p, 1, 1.3); fimt.style.opacity = o; fimt.style.transform = `translateY(${(1 - o) * 40}px)`; fimt.style.visibility = o ? '' : 'hidden';
}
// ----- o joão-de-barro: voa em tempo real até o pouso do trecho, então aparece inteiro mesmo rolando rápido
const ave = $('#joao'), A = { corpo: $('#ave .corpo'), pernas: $('#ave .pernas'), fechada: $('#ave .asa-fechada'), perto: $('#ave .asa-perto'), longe: $('#ave .asa-longe') };
const QM = $$('.qm'), CENA = $('#cena'), REC = $('#recursos'), AZUL = $('#azul'), NIN = $('#ninho');
let voo = null, chave = '', pos = { x: -90, y: 260, s: 1.8 }, lado = -1, fase = 0, aPousar = 0;
function pouso(pc, pr, pa, pn) {
  if (saltando()) return ['longe', () => ({ x: vw * 1.12, y: vh * .2, s: 2, some: 1 })];
  if (pc < .5) return ['poste', () => ({ ...naTela(1292.25, -317.7), s: vw / cam.w, lado: 1 })];
  if (pc < T.porta + .12) { const i = POUSO[lim(capAtual, 0, 4)], r = RUA[i]; return ['casa' + i, () => ({ ...naTela(r.x + r.l / 2, r.topo), s: Math.max(1.05, vw / cam.w) * 1.15 })]; }
  if (pr < -.3) return ['porta', () => ({ ...naTela(623, -14), s: .5 * Math.min(2, vw / cam.w), some: 1 })];
  if (pr < 4.75) return ['janela', () => { const b = $('#janela').getBoundingClientRect(); return { x: b.left + b.width * (movel ? .84 : .86), y: b.top, s: movel ? 1.35 : 1.9, lado: 1 }; }];
  if (pa < -.35 && QM[0].getBoundingClientRect().top > vh * .62) return ['jeito', () => { const b = $('#mini').getBoundingClientRect(); return { x: b.left + b.width * .86, y: b.top, s: movel ? 1.35 : 1.9, lado: 1 }; }];
  if (pa < -.35) { const i = lim(QM.findLastIndex(q => q.getBoundingClientRect().top < vh * .62), 0, 2); return ['quem' + i, () => { const b = QM[i].querySelectorAll('.r svg')[[1, 2, 1][i]].getBoundingClientRect(), t = QM[i].querySelector('.r').getBoundingClientRect(); return { x: b.left + b.width / 2, y: t.bottom - b.height * [.965, .888, .99][i], s: 1.5 }; }]; }
  if (pn < .6) return ['longe', () => ({ x: vw * 1.12, y: vh * .2, s: 2, some: 1 })];
  return ['ninho', () => { const b = nin.getBoundingClientRect(), k = b.width / 400; return { x: b.left + 198.500 * k, y: b.top + 122 * k, s: 2.66 * k, lado: 1 }; }];
}
const giraAsa = (el, v) => el.setAttribute('transform', `rotate(30 0 -20) translate(0 -20) scale(${mix(1, .82, Math.abs(v))} ${v}) translate(0 20)`);
const asas = s => { A.perto.style.display = A.longe.style.display = s ? '' : 'none'; A.fechada.style.display = s ? 'none' : ''; };
function passaro(agora, dt, alvo) {
  const [k, onde] = alvo, d = onde();
  if (k !== chave) {
    const primeiro = !chave; chave = k; if (primeiro && k === 'poste') pos = { x: -90, y: d.y + 70, s: 1.9 }; else if (primeiro) pos = { x: d.x, y: d.y, s: d.s };
    const dist = Math.hypot(d.x - pos.x, d.y - pos.y); voo = calmo || (primeiro && k !== 'poste') ? null : { de: { ...pos }, t: 0, dura: primeiro ? lim(dist / 330, 2, 4) : lim(dist / 620, .7, 1.5), alto: primeiro ? 30 : Math.min(130, dist * .22), ondas: primeiro ? 1 : 0 }; ave.style.opacity = 1;
    if (!voo) asas(false); else asas(true);
  }
  if (voo) {
    voo.t += dt / voo.dura; const t = lim(voo.t), u = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, e = voo.ondas ? 1 - (1 - t) ** 1.5 : mix(u, t, .35), chega = liso(trecho(t, .76, 1));
    const x = mix(voo.de.x, d.x, e), y = mix(voo.de.y, d.y, e) - Math.sin(Math.PI * e) * voo.alto + (voo.ondas ? Math.sin(e * Math.PI * 3) * 26 * (1 - e) : 0), s = mix(voo.de.s, d.s, liso(t));
    const dx = x - pos.x, dy = y - pos.y; if (Math.abs(d.x - voo.de.x) > 6) lado = d.x > voo.de.x ? -1 : 1;
    const plana = voo.ondas ? liso(trecho(t, .3, .36)) * (1 - liso(trecho(t, .46, .52))) : 0; fase += dt * mix(27, 5, plana) * mix(1, 1.3, chega); const bate = mix(Math.sin(fase), .6, plana);
    giraAsa(A.perto, mix(bate * .9 + .12, bate * .7 + .28, chega)); giraAsa(A.longe, bate * .85 + .2); A.pernas.setAttribute('transform', `translate(0 -8) scale(1 ${trecho(t, .8, .93)}) translate(0 8)`);
    const inc = lim(Math.atan2(dy, Math.max(2, Math.abs(dx))) * 57.3, -32, 32) * .5; pos = { x, y, s };
    ave.setAttribute('transform', `translate(${x} ${y - Math.sin(fase) * 2 * s * (1 - chega)}) scale(${lado * s} ${s}) rotate(${mix(-30 - inc, 0, chega)} 0 -16)`);
    if (d.some) ave.style.opacity = 1 - trecho(t, .7, 1);
    if (t >= 1) { voo = null; aPousar = agora; if (d.some) ave.style.opacity = 0; asas(false); A.pernas.removeAttribute('transform'); }
    return;
  }
  const s = (agora - aPousar) / 1000; if (d.lado && s > .7) lado = d.lado;
  const pulo = d.lado && s > .6 && s < .85 ? Math.sin((s - .6) / .25 * Math.PI) * 6 : 0, espia = calmo ? 0 : Math.max(0, Math.sin(s * 1.1 - 1)) ** 12 * -9, cede = calmo ? 1 : 1 - Math.exp(-s * 8) * Math.sin(s * 22) * .12;
  pos = { x: d.x, y: d.y, s: d.s }; ave.setAttribute('transform', `translate(${d.x} ${d.y - pulo * d.s}) scale(${lado * d.s} ${d.s * cede}) rotate(${espia} 0 -8)`); if (!d.some) ave.style.opacity = 1; else ave.style.opacity = 0;
}
// ----- rolagem por cenas: um gesto curto basta e a cena termina sozinha na parada seguinte
// Quanto se rola (em telas) em cada trecho e o ponto do roteiro a que isso corresponde.
const MAPA = {
  cena: [[0, 0], [.5, 1.7], [1, 2.33], [1.5, 3.35], [2, 4.2], [2.5, 5], [3.3, 6.6]],
  recursos: [[0, 0], ...[0, 1, 2, 3, 4, 5].map(i => [.3 + i * .35, .25 + 4.25 * (i + .5) / 6]), [2.4, 4.6]],
  azul: [[0, 0], [.5, 1]], ninho: [[0, 0], [.9, 1.4]]
};
function noMapa(m, s) {
  if (!toque || s <= 0) return s; const f = m[m.length - 1]; if (s >= f[0]) return f[1] + s - f[0];
  const i = m.findIndex(x => s < x[0]); return mix(m[i - 1][1], m[i][1], trecho(s, m[i - 1][0], m[i][0]));
}
const GATILHO = .18, RAPIDO = .35; // parte do caminho que dispara a cena; velocidade de um toque rápido, em px/ms
const macio = t => mix(liso(t), 1 - (1 - t) ** 3, .5);
let paradas = [], livreDe = 0, livreAte = 0, viagem = null, dedo = null, parada = 0, sentido = 0, ultY = scrollY, mexeuEm = 0;
// Cada parada guarda a duração da chegada até ela. Os trechos "do seu jeito" e "para quem" são texto comum e rolam livres.
function medeParadas() {
  const p = (y, d = .9, curva = macio) => ({ y: Math.round(y), d, curva }), t = topos, fim = document.documentElement.scrollHeight - innerHeight;
  livreDe = Math.round($('#jeito').offsetTop); livreAte = Math.max(livreDe, Math.round(t.azul - vh));
  // Entrar pela porta: primeiro o zoom, depois a página sobe com a tela já clara.
  const porta = u => u < .6 ? .38 * liso(u / .6) : .38 + .62 * macio((u - .6) / .4);
  paradas = [p(0), p(t.cena + .5 * vh, 1.3), ...[1, 1.5, 2, 2.5].map(s => p(t.cena + s * vh)), p(t.recursos + .3 * vh, 2.2, porta), ...[1, 2, 3, 4, 5].map(i => p(t.recursos + (.3 + i * .35) * vh, .7)), p(livreDe, 1)];
  if (livreAte > livreDe + 4) paradas.push(p(livreAte, .7)); paradas.push(p(t.ninho + .9 * vh, 2.4, liso)); if (fim > t.ninho + .9 * vh + 4) paradas.push(p(fim, .6));
  if (parada >= 0 && !viagem && !dedo && mexeuEm && porCena) scrollTo(0, paradas[Math.min(parada, paradas.length - 1)].y);
}
const seguinte = (y, s) => s > 0 ? paradas.findIndex(p => p.y > y + 2) : paradas.findLastIndex(p => p.y < y - 2);
// O trecho livre fica com a rolagem normal do aparelho.
const porCenas = (y, s) => s > 0 ? !(y >= livreDe - 2 && y < livreAte - 2) && seguinte(y, 1) >= 0 : !(y > livreDe + 2 && y <= livreAte + 2) && seguinte(y, -1) >= 0;
// Num salto longo (menu, Home, End) as cenas do caminho não disparam: só a de destino.
const saltando = () => !!viagem?.longa && viagem.t < .8;
const yAgora = () => viagem ? viagem.y : scrollY;
const gatilho = (y, s) => { const a = paradas[seguinte(y, s)], b = paradas[seguinte(a.y, -s)]; return lim(Math.abs(a.y - (b ? b.y : y)) * GATILHO, 40, vh * .11); };
function ir(i, dura) {
  if (i < 0 || !paradas[i]) return; const de = yAgora(), para = paradas[i].y, s = Math.sign(para - de); if (Math.abs(para - de) < 1) { viagem = null; return; }
  const trechoI = s > 0 ? i : i + 1, info = paradas[trechoI] || paradas[i], ant = paradas[s > 0 ? i - 1 : i + 1], falta = ant ? lim(Math.abs(para - de) / Math.abs(para - ant.y)) : 1;
  const inteira = falta > .75, c = inteira ? info.curva : macio; if (rolagem?.isScrolling === 'smooth') rolagem.scrollTo(de, { immediate: true, force: true });
  const longa = paradas.filter(p => p.y > Math.min(de, para) + 2 && p.y < Math.max(de, para) - 2).length > 0;
  viagem = { longa, de, para, y: de, i, s, t: 0, dura: dura || info.d * Math.max(.4, falta), curva: s > 0 || !inteira ? c : u => 1 - c(1 - u) }; parada = -1;
}
function conduz(agora, dt) {
  if (viagem) {
    const v = viagem; v.t = Math.min(1, v.t + dt / v.dura); v.y = mix(v.de, v.para, v.curva(v.t)); scrollTo(0, v.y); ultY = v.y; mexeuEm = agora;
    if (v.t >= 1) { parada = v.i; sentido = 0; viagem = null; }
    return;
  }
  const y = scrollY; if (Math.abs(y - ultY) > .6) { sentido = Math.sign(y - ultY); ultY = y; mexeuEm = agora; parada = -1; }
  // Parou no meio por outro caminho (inércia do trecho livre): termina a cena.
  if (parada >= 0 || dedo || agora - mexeuEm < 350 || rolagem?.isScrolling === 'smooth') return;
  const perto = paradas.findIndex(p => Math.abs(p.y - y) <= 2); if (perto >= 0) { parada = perto; return; }
  if (y > livreDe && y < livreAte) return;
  const s = sentido || 1, a = seguinte(y, -s), b = seguinte(y, s); if (b < 0) return ir(a); if (a < 0) return ir(b);
  ir(Math.abs(y - paradas[a].y) >= gatilho(y, s) ? b : a);
}
function avanca(s) { // um gesto, uma cena; o sentido contrário interrompe na hora
  if (viagem && viagem.s === s) { if (viagem.t < .65) return false; ir(viagem.i + s); return true; }
  ir(seguinte(yAgora(), s)); return true;
}
if (porCena) {
  const naPagina = () => ativa, op = { passive: false, capture: true };
  addEventListener('touchstart', ev => {
    if (!naPagina() || ev.target.closest?.('.alca')) return; const t = ev.touches[0];
    if (ev.touches.length > 1) { if (dedo) dedo.modo = 'nativo'; return; }
    dedo = { x: t.clientX, y: t.clientY, base: scrollY, modo: '', feito: false, pts: [[ev.timeStamp, t.clientY]] };
  }, { passive: true, capture: true });
  addEventListener('touchmove', ev => {
    if (!dedo || ev.touches.length > 1) return; const t = ev.touches[0], d = dedo.y - t.clientY, s = Math.sign(d);
    if (!dedo.modo) { if (!d && t.clientX === dedo.x) return; dedo.modo = ev.cancelable && Math.abs(d) >= Math.abs(t.clientX - dedo.x) && (viagem || porCenas(scrollY, s)) ? 'cena' : 'nativo'; if (dedo.modo === 'cena' && rolagem?.isScrolling === 'smooth') rolagem.scrollTo(scrollY, { immediate: true, force: true }); }
    if (dedo.modo !== 'cena') return; if (ev.cancelable) ev.preventDefault(); ev.stopPropagation();
    dedo.pts.push([ev.timeStamp, t.clientY]); if (dedo.pts.length > 6) dedo.pts.shift(); if (dedo.feito) return;
    if (viagem) { if (Math.abs(d) > 24) dedo.feito = avanca(s); return; }
    const i = seguinte(dedo.base, s); if (i < 0) return;
    if (Math.abs(d) >= gatilho(dedo.base, s)) { dedo.feito = true; ir(i); } else scrollTo(0, dedo.base + d);
  }, op);
  const solta = ev => {
    if (!dedo || ev.touches.length) return; const g = dedo; dedo = null; if (g.modo !== 'cena' || g.feito || viagem) return;
    const [t0, y0] = g.pts[0], [t1, y1] = g.pts[g.pts.length - 1], v = (y0 - y1) / Math.max(8, t1 - t0), d = g.y - y1;
    if (ev.type === 'touchend' && Math.abs(v) > RAPIDO && Math.abs(d) > 10 && v * d > 0) return ir(seguinte(g.base, Math.sign(d)));
    ir(paradas.reduce((m, p, i) => Math.abs(p.y - g.base) < Math.abs(paradas[m].y - g.base) ? i : m, 0));
  };
  addEventListener('touchend', solta, true); addEventListener('touchcancel', solta, true);
}
// ----- um só laço para a página
let antesT = 0, yS = scrollY, yA = scrollY, ativa = false, topos = {};
function mede() {
  vw = document.documentElement.clientWidth; vh = $('.fica').clientHeight || innerHeight; movel = vw <= 900; mesAtual = -1; capAtual = -2;
  if (vw) { azulejo(); topos = Object.fromEntries([CENA, REC, AZUL, NIN].map(e => [e.id, e.offsetTop])); rolagem?.resize(); medeParadas(); }
}
function quadro(agora) {
  if (!ativa) return; const dt = Math.min(.05, (agora - antesT) / 1000 || .016); antesT = agora; rolagem?.raf(agora);
  if (porCena) conduz(agora, dt);
  const y = viagem ? viagem.y : scrollY; yS = calmo || viagem || Math.abs(y - yS) > vh * 3 ? y : mix(y, yS, Math.exp(-dt * 14)); if (Math.abs(y - yS) < .3) yS = y;
  const de = id => noMapa(MAPA[id], (yS - topos[id]) / vh), pc = de('cena'), pr = de('recursos'), pa = de('azul'), pn = de('ninho');
  if (pc < 7.6) cena(Math.max(0, pc)); if (pr > -1.1 && pr < 5.7) porDentro(pr); if (pa > -1.1 && pa < 2.2) parede(pa); if (pn > -1.1) ninhoFecha(pn);
  if (pr > 4) QM.forEach(q => q.getBoundingClientRect().top < vh * .74 && q.classList.add('on'));
  if (Math.abs(y - yA) > 4) { const t = $('#topo'); t.classList.toggle('some', y > yA && y > vh * .3); t.classList.toggle('fixo', y > vh * .3); yA = y; }
  passaro(agora, dt, pouso(pc, pr, pa, pn)); requestAnimationFrame(quadro);
}
let larg = 0; addEventListener('resize', () => { if (ativa && (innerWidth !== larg || !movel)) { larg = innerWidth; mede(); } });
ativa = true; larg = innerWidth; mede(); requestAnimationFrame(quadro); document.fonts?.ready.then(mede);
