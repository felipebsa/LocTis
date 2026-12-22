// Landing do Nidaris: a rolagem conta a história da rua, das telas do sistema e do ninho.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const casa = i => $('#moldes').children[i].outerHTML, sel = ([c, t]) => `<span class="sel ${c}">${t}</span>`, R = v => 'R$ ' + v.toLocaleString('pt-BR');
// Dados de exemplo das telas. fachada é o índice do molde da casa.
const IMOVEIS = [
  { nome: 'Rua das Acácias, 12', fachada: 0, est: ['ok', 'Alugado'] }, { nome: 'Apartamento Horizonte', fachada: 1, est: ['vence', 'Vence em 12 dias'] },
  { nome: 'Sala Centro', fachada: 2, est: ['vence', 'Vence em 18 dias'] }, { nome: 'Casa da Vila', fachada: 3, est: ['vago', 'Vago'] }, { nome: 'Rua do Sol, 48', fachada: 4, est: ['ok', 'Alugado'] }];
// ===== A página contada pela rolagem =====
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, liso = t => t * t * (3 - 2 * t), trecho = (v, a, b) => lim((v - a) / (b - a));
const rolagem = calmo ? null : new Lenis({ lerp: .11, anchors: false });
document.addEventListener('click', ev => {
  const a = ev.target.closest('.pag a[href^="#"]'), e = a && document.getElementById(a.hash.slice(1)); if (!e) return;
  ev.preventDefault(); const y = e.getBoundingClientRect().top + scrollY; rolagem ? rolagem.scrollTo(y, { duration: 1.6 }) : scrollTo(0, y);
});
// A rua: x é a posição da casa no desenho, topo é onde o passarinho pousa, fins são os meses em que cada contrato acaba.
const RUA = [
  { nome: 'Casa Jatobá', x: 0, l: 150, topo: -164, v: 2400, c: [[0, 9], [9, 21]] }, { nome: 'Kitnet Azul', x: 157, l: 118, topo: -158, v: 950, c: [[0, 7], [7, 19]] },
  { nome: 'Casarão', x: 282, l: 136, topo: -186, v: 3200, c: [[0, 3], [3, 15]] }, { nome: 'Sala 4', x: 425, l: 112, topo: -134, v: 1500, c: [[0, 11], [11, 23]] },
  { nome: 'Casa da Vila', x: 544, l: 158, topo: -170, v: 1900, c: [[0, 5], [9, 21]] }, { nome: 'Apto Horizonte', x: 709, l: 120, topo: -172, v: 1850, c: [[0, 8], [8, 20]] },
  { nome: 'Loja da Esquina', x: 836, l: 146, topo: -160, v: 3600, c: [[0, 12], [12, 24]] }, { nome: 'Casa do Sol', x: 989, l: 114, topo: -175, v: 1600, c: [[0, 10], [10, 22]] },
  { nome: 'Ateliê', x: 1110, l: 140, topo: -138, v: 2100, c: [[0, 6], [6, 18]] }];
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
let vw = 1, vh = 1, movel = false, cam = { x: 660, y: 0, w: 1400 }, capAtual = -2, mesAtual = -1, somaV = 0;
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
  if (cap !== capAtual) {
    capAtual = cap; const c = cap < 0 ? 0 : Math.min(cap, 4); CAPS.forEach((e, i) => { e.classList.toggle('on', i === cap); e.classList.toggle('foi', i < cap); });
    CEUS.forEach((e, i) => e.classList.toggle('on', c > i)); $('#conta-rua').classList.toggle('esc-t', !!CLARO[c]); mundo.classList.toggle('noite', c === 4 || cap < 0); mesT.setAttribute('fill', CORMES[c]); $('#hud').classList.toggle('on', cap >= 0 && cap < 5);
  }
  const ab = calmo ? 0 : liso(trecho(p, T.porta + .1, T.porta + .62)); folhaE.setAttribute('transform', `translate(60 0) scale(${1 - ab * .93} 1) translate(-60 0)`); folhaD.setAttribute('transform', `translate(98 0) scale(${1 - ab * .93} 1) translate(-98 0)`);
  luz.style.opacity = calmo ? +(p > T.porta + .3) : trecho(p, T.fim - .2, T.fim);
}
// ----- por dentro: cada recurso mostra a sua tela
const TELAS = [
  ['Imóveis', () => `<ul class="casas">${[...IMOVEIS.slice(0, 5), { nome: 'Loja da Esquina', fachada: 0, est: ['ok', 'Alugado'] }].map((x, i) => `<li class="sb" style="--i:${i}">${casa(x.fachada)}<div><strong>${x.nome}</strong>${sel(x.est)}</div></li>`).join('')}</ul>`],
  ['Clientes', () => `<ul class="ln">${[['Marina Duarte', 'Rua das Acácias, 12', 'barro'], ['Caio Ferraz', 'Apartamento Horizonte', 'verdete'], ['Ótica Lume', 'Sala Centro', 'pessego'], ['Lívia Prado', 'Rua do Sol, 48', 'verdete'], ['Padaria do Largo', 'Loja da Esquina', 'barro']].map((x, i) => `<li class="sb" style="--i:${i}"><span class="av2" style="--k:var(--${x[2]})">${x[0][0]}</span><span class="q"><b>${x[0]}</b><small>${x[1]}</small></span>${sel(['ok', 'Ativo'])}</li>`).join('')}</ul>`],
  ['Contratos', () => `<div class="gt"><div class="ms"><span></span><span class="mm"><span>jun</span><span>set</span><span>dez</span><span>mar</span></span></div>${[['Horizonte', 0, 26, 'R$ 1.850', 'v'], ['Sala Centro', 0, 33, 'R$ 3.200', 'v'], ['Acácias, 12', 0, 88, 'R$ 2.400', ''], ['Casa da Vila', 44, 56, 'a começar', 'n'], ['Rua do Sol, 48', 0, 62, 'R$ 1.600', ''], ['Loja da Esquina', 0, 100, 'R$ 3.600', '']].map((x, i) => `<div><b>${x[0]}<small>${x[3]}</small></b><span class="fx"><i class="${x[4]}" style="--i:${i};--a:${x[1]}%;--l:${x[2]}%"></i></span></div>`).join('')}<span class="hj"></span></div>`],
  ['Serviços', () => `<div class="kn">${[['Pendente', 'barro', [['Troca de fechadura', 'Rua das Acácias, 12'], ['Pintura da fachada', 'Casa da Vila']]], ['Em andamento', 'pessego', [['Vazamento na cozinha', 'Rua do Sol, 48']]], ['Concluído', 'verdete', [['Revisão elétrica', 'Sala Centro'], ['Limpeza da calha', 'Loja da Esquina']]]].map((c, k) => `<div><h4>${c[0]}</h4>${c[2].map((x, i) => `<p class="sb" style="--i:${k * 2 + i};--k:var(--${c[1]})">${x[0]}<small>${x[1]}</small></p>`).join('')}</div>`).join('')}</div>`],
  ['Notas', () => `<div class="nt">${[['Combinar a vistoria antes da renovação', 'Apartamento Horizonte', 'pessego'], ['Cópia da chave do portão com a vizinha do 14', 'Rua das Acácias, 12', 'verdete'], ['Prefere contato depois das 18h', 'Lívia Prado', 'areia'], ['Pediu orçamento de toldo para a entrada', 'Loja da Esquina', 'pessego']].map((x, i) => `<p class="sb" style="--i:${i};--k:var(--${x[2]})">${x[0]}<small>${x[1]}</small></p>`).join('')}</div>`],
  ['Relatórios', () => { const h = [48, 52, 50, 61, 66, 64, 72, 70, 78, 84, 88, 100]; return `<div class="rl"><div>Aluguéis em contrato<span class="serifa">R$ 24.680</span></div><div class="co">${h.map((v, i) => `<i style="--i:${i};--h:${v}%"></i>`).join('')}</div><div>${'jul ago set out nov dez jan fev mar abr mai jun'.split(' ').map(x => `<span>${x}</span>`).join('')}</div></div>`; }]];
const NOMES = $$('.nomes li'), ICO = $$('#janela aside i'); let telaAtual = -1;
function porDentro(p) {
  const n = lim(Math.floor(trecho(p, .25, 4.5) * 6), 0, 5), e = calmo ? 1 : liso(trecho(p, -.95, -.05));
  $('#janela').style.transform = e < 1 ? `translateY(${(1 - e) * 10}vh) rotateX(${(1 - e) * 34}deg) scale(${mix(.8, 1, e)})` : '';
  if (n !== telaAtual) { telaAtual = n; NOMES.forEach((x, i) => { x.classList.toggle('on', i === n); }); ICO.forEach((x, i) => x.classList.toggle('on', i === n)); $('#tela').innerHTML = `<h3>${TELAS[n][0]}</h3><div>${TELAS[n][1]()}</div>`; }
}
NOMES.forEach((x, i) => x.firstElementChild.addEventListener('click', () => { const y = $('#recursos').offsetTop + (.25 + 4.25 * (i + .4) / 6) * vh; rolagem ? rolagem.scrollTo(y) : scrollTo(0, y); }));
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
  const e = vw / cam.w;
  if (pc < .5) return ['poste', () => ({ ...naTela(1292.25, -317.7), s: vw / cam.w, lado: 1 })];
  if (pc < T.porta + .12) { const i = POUSO[lim(capAtual, 0, 4)], r = RUA[i]; return ['casa' + i, () => ({ ...naTela(r.x + r.l / 2, r.topo), s: Math.max(1.05, vw / cam.w) * 1.15 })]; }
  if (pr < -.3) return ['porta', () => ({ ...naTela(623, -14), s: .5 * Math.min(2, vw / cam.w), some: 1 })];
  if (pr < 4.75) return ['janela', () => { const b = $('#janela').getBoundingClientRect(); return { x: b.left + b.width * (movel ? .84 : .86), y: b.top, s: movel ? 1.35 : 1.9, lado: 1 }; }];
  if (pa < -.35) { const i = lim(QM.findLastIndex(q => q.getBoundingClientRect().top < vh * .62), 0, 2); return ['quem' + i, () => { const b = QM[i].querySelectorAll('.r svg')[[1, 3, 1][i]].getBoundingClientRect(), t = QM[i].querySelector('.r').getBoundingClientRect(); return { x: b.left + b.width / 2, y: t.bottom - b.height * [.905, .905, .925][i] + (i === 0 ? 0 : 0), s: 1.5 }; }]; }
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
// ----- um só laço para a página
let antesT = 0, yS = scrollY, yA = scrollY, ativa = false, topos = {};
function mede() {
  vw = document.documentElement.clientWidth; vh = $('.fica').clientHeight || innerHeight; movel = vw <= 900; mesAtual = -1; capAtual = -2;
  if (vw) { azulejo(); topos = Object.fromEntries([CENA, REC, AZUL, NIN].map(e => [e.id, e.offsetTop])); rolagem?.resize(); }
}
function quadro(agora) {
  if (!ativa) return; const dt = Math.min(.05, (agora - antesT) / 1000 || .016); antesT = agora; rolagem?.raf(agora);
  const y = scrollY; yS = calmo || Math.abs(y - yS) > vh * 3 ? y : mix(y, yS, Math.exp(-dt * 14)); if (Math.abs(y - yS) < .3) yS = y;
  const de = id => (yS - topos[id]) / vh, pc = de('cena'), pr = de('recursos'), pa = de('azul'), pn = de('ninho');
  if (pc < 7.6) cena(Math.max(0, pc)); if (pr > -1.1 && pr < 5.7) porDentro(pr); if (pa > -1.1 && pa < 2.2) parede(pa); if (pn > -1.1) ninhoFecha(pn);
  if (pr > 4) QM.forEach(q => q.getBoundingClientRect().top < vh * .74 && q.classList.add('on'));
  if (Math.abs(y - yA) > 4) { const t = $('#topo'); t.classList.toggle('some', y > yA && y > vh * .3); t.classList.toggle('fixo', y > vh * .3); yA = y; }
  passaro(agora, dt, pouso(pc, pr, pa, pn)); requestAnimationFrame(quadro);
}
let larg = 0; addEventListener('resize', () => { if (ativa && (innerWidth !== larg || !movel)) { larg = innerWidth; mede(); } });
ativa = true; larg = innerWidth; mede(); requestAnimationFrame(quadro); document.fonts?.ready.then(mede);
