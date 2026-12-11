// CARRU Anúncios · Tela: Relatórios (painel, relatórios salvos, movimentações) e geração de PDF/Excel.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Relatórios: gerar, salvar, baixar ----------
const todosCarros = () => [...S.cars.values()];
const idRelatorio = rel => rel.tipo === 'mensal' ? 'mensal-' + rel.chave : rel.tipo === 'semanal' ? 'semanal-' + rel.chave : 'periodo-' + Date.now().toString(36);
async function salvarRelatorio(opts, silencioso) {
  if (!S.db) { toast(dbErro({ code: 'no_db' })); return null; }
  const rel = RG.criarRelatorio(S.movs, todosCarros(), Object.assign({ fmtR }, opts));
  const id = idRelatorio(rel);
  try { await S.db.collection('relatorios').doc(id).set(rel); if (!silencioso) toast('Relatório salvo'); return Object.assign({ _id: id }, rel); }
  catch (e) { toast(dbErro(e)); return null; }
}
async function baixarPDF(rel) {
  toast('Gerando PDF...');
  try {
    await carregarLib(LIB_PDF[0]); await carregarLib(LIB_PDF[1]);
    RG.gerarPDF(window.jspdf.jsPDF, rel, fmtR).save(nomeArquivo('CARRU ' + rel.rotulo) + '.pdf');
  } catch { toast('Não consegui gerar o PDF. Verifique a internet e tente de novo.'); }
}
async function baixarExcel(rel) {
  toast('Gerando planilha...');
  try {
    await carregarLib(LIB_XLSX);
    const r = rel || RG.criarRelatorio(S.movs, todosCarros(), { tipo: 'mensal', fmtR });
    window.XLSX.writeFile(RG.gerarPlanilha(window.XLSX, { movs: S.movs, cars: todosCarros(), rel: r, fmtR, proprietarios: [...S.proprietarios.values()] }), nomeArquivo('CARRU ' + r.rotulo) + '.xlsx', { compression: true });
  } catch { toast('Não consegui gerar a planilha. Verifique a internet e tente de novo.'); }
}
// Fechamento automático: ao abrir o app num mês novo, salva o relatório do mês anterior (uma vez só)
let fechamentoFeito = false;
async function fechamentoAutomatico() {
  if (fechamentoFeito || !S.db || !S.movsLoaded || !S.loaded || !S.relLoaded || !migracaoOk) return;
  const ant = RG.mesAnterior(RG.chaveMes(nowISO()));
  if (S.relatorios.has('mensal-' + ant)) { fechamentoFeito = true; return; }
  const fimAnt = RG.limitesMes(ant).fim;
  if (!S.movs.some(m => m.em < fimAnt)) return;   // ainda não havia movimentações naquele mês
  fechamentoFeito = true;
  const rel = await salvarRelatorio({ tipo: 'mensal', chave: ant, automatico: true }, true);
  if (rel) toast(`Relatório de ${RG.rotuloMes(ant, true)} salvo automaticamente`);
}
// Primeira vez: cria o histórico de movimentações a partir dos carros que já existem
let migracaoFeita = false, migracaoOk = false;
async function migrarMovimentos() {
  if (migracaoFeita || !S.db || !S.movsLoaded || !S.loaded) return;
  migracaoFeita = true;
  try {
    const flag = await S.db.doc('config/movimentos').get();
    if (!(flag.exists && flag.data().migradoEm)) {
      const ja = new Set(S.movs.map(m => m.carroId).filter(Boolean));
      const novos = RG.movimentosIniciais(todosCarros(), ja);
      for (const n of novos) await S.db.collection('movimentos').doc(n.id).set(n.data);
      await S.db.doc('config/movimentos').set({ migradoEm: nowISO(), importados: novos.length });
      if (novos.length) toast(`Histórico criado com ${todosCarros().length} carros do estoque`);
    }
    migracaoOk = true;
    setTimeout(fechamentoAutomatico, 1500);   // espera as movimentações importadas chegarem
  } catch { migracaoFeita = false; }
}

// ---------- Tela: Relatórios ----------
const fmtPct = v => v == null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
function stat(label, valor, nota, varPct) {
  return h('div', { class: 'stat' },
    h('div', { class: 'stat-l' }, label),
    h('div', { class: 'stat-v' }, valor),
    varPct != null ? h('div', { class: 'stat-n ' + (varPct >= 0 ? 'up' : 'down') }, (varPct >= 0 ? '▲ ' : '▼ ') + Math.abs(varPct).toFixed(0) + '% ' + (nota || '')) :
      nota ? h('div', { class: 'stat-n' }, nota) : null);
}
// Gráfico de barras de uma série (12 meses), com dica ao passar o dedo/mouse e rótulo só no maior e no último mês
function graficoMeses(meses, campo) {
  // No celular o gráfico é desenhado na largura da tela (sem encolher), para os números ficarem legíveis
  const cel = window.innerWidth < 600;
  const W = cel ? 340 : 640, H = cel ? 230 : 230, L = 4, R = 4, T = cel ? 26 : 22, B = cel ? 30 : 26, ch = H - T - B, max = Math.max(1, ...meses.map(m => m[campo] || 0));
  const slot = (W - L - R) / meses.length, bw = Math.min(34, slot * 0.6);
  const dinheiro = campo === 'faturamento' || campo === 'comissoes';
  const NOMES_GRAFICO = { faturamento: 'Faturamento', comissoes: 'Comissões', vendas: 'Vendas' };
  const fmtV = v => dinheiro ? (v >= 1000 ? fmtN(Math.round(v / 1000)) + ' mil' : fmtN(v)) : fmtN(v);
  const NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': (NOMES_GRAFICO[campo] || 'Vendas') + ' nos últimos 12 meses', class: 'chart' });
  for (let i = 1; i <= 3; i++) { const y = T + ch - ch * i / 3; svg.append(el('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'grid' })); }
  svg.append(el('line', { x1: L, x2: W - R, y1: T + ch, y2: T + ch, class: 'axis' }));
  const tip = h('div', { class: 'tip', hidden: true });
  // A caixinha fica sempre dentro do gráfico (no celular estreito ela saía pela direita e alargava a página)
  const posicionar = i => {
    const larg = wrap.clientWidth, lt = tip.offsetWidth;
    const centro = (i + 0.5) / meses.length * larg;
    tip.style.left = Math.max(0, Math.min(larg - lt, centro - lt / 2)) + 'px';
  };
  const iMax = meses.reduce((b, m, i) => (m[campo] || 0) > (meses[b][campo] || 0) ? i : b, 0), iUlt = meses.length - 1;
  meses.forEach((m, i) => {
    const v = m[campo] || 0, hgt = v / max * ch, x = L + i * slot + (slot - bw) / 2, y = T + ch - hgt, r = Math.min(4, hgt, bw / 2);
    if (hgt > 0) svg.append(el('path', { d: `M${x},${T + ch} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${T + ch} Z`, class: 'bar' + (i === iUlt ? ' atual' : '') }));
    const lab = el('text', { x: x + bw / 2, y: H - 8, class: 'lbl', 'text-anchor': 'middle' }); lab.textContent = cel ? String(m.rotulo).split('/')[0] : m.rotulo; svg.append(lab);
    if (v > 0 && (i === iMax || i === iUlt)) { const borda = i === meses.length - 1 ? 'end' : i === 0 ? 'start' : 'middle';   // nas pontas, o valor não pode sair do gráfico
      const t = el('text', { x: borda === 'end' ? x + bw : borda === 'start' ? x : x + bw / 2, y: y - 6, class: 'val', 'text-anchor': borda }); t.textContent = fmtV(v); svg.append(t); }
    const hit = el('rect', { x: L + i * slot, y: T, width: slot, height: ch + B - 4, class: 'hit', tabindex: 0, 'aria-label': `${m.rotulo}: ${dinheiro ? fmtR(v) : v + ' vendas'}` });
    const mostra = () => { tip.hidden = false; fill(tip, h('b', null, RG.rotuloMes(m.chave, true)), h('div', null, `${m.vendas} ${m.vendas === 1 ? 'venda' : 'vendas'} · ${fmtR(m.faturamento)}`), m.lucro != null ? h('div', null, 'Lucro ' + fmtR(m.lucro)) : null, h('div', { class: 'muted' }, `${m.entradas} ${m.entradas === 1 ? 'entrada' : 'entradas'}`)); posicionar(i); };
    hit.addEventListener('mouseenter', mostra); hit.addEventListener('focus', mostra); hit.addEventListener('touchstart', mostra, { passive: true });
    hit.addEventListener('mouseleave', () => { tip.hidden = true; }); hit.addEventListener('blur', () => { tip.hidden = true; });
    svg.append(hit);
  });
  const wrap = h('div', { class: 'chart-wrap' }, svg, tip);
  // No celular não existe "tirar o mouse": tocar fora do gráfico fecha a caixinha
  const fecharFora = e => { if (!wrap.isConnected) { document.removeEventListener('touchstart', fecharFora); return; } if (!wrap.contains(e.target)) tip.hidden = true; };
  document.addEventListener('touchstart', fecharFora, { passive: true });
  return wrap;
}
// Quanto da comissão foi para cada conta e o total em PF e PJ (r = resultado de RG.resumo ou relatório salvo)
function blocoContas(r) {
  const lista = r.porConta || [];
  if (r.comissoes == null) return h('div', { class: 'small muted' }, 'Nenhuma comissão informada no período.');
  return h('div', { class: 'stack' },
    h('div', { class: 'stats' },
      stat('Em conta PF', fmtR(r.comissoesPF || 0), RG.TIPOS_CONTA.PF),
      stat('Em conta PJ', fmtR(r.comissoesPJ || 0), RG.TIPOS_CONTA.PJ),
      r.comissoesSemConta ? stat('Sem conta informada', fmtR(r.comissoesSemConta), 'corrija a venda para dividir') : null),
    tabelaHTML([{ nome: 'Conta', v: x => x.nome }, { nome: 'Tipo', v: x => x.tipo || '—' }, { nome: 'Vendas', num: true, v: x => fmtN(x.vendas) },
      { nome: 'Comissões', num: true, v: x => fmtR(x.comissoes) }, { nome: '% do total', num: true, v: x => r.comissoes ? fmtPct(x.comissoes / r.comissoes * 100) : '—' }], lista, 'Nenhuma comissão informada no período.'));
}
// Consultorias fechadas: faturamento (valor dos carros), comissões e lucro, separados das vendas
function blocoConsultorias(r) {
  const c = r.consultorias;
  if (!c || !c.fechadas) return h('div', { class: 'small muted' }, 'Nenhuma consultoria fechada no período. Elas ficam em Loja / Catálogo → Consultorias.');
  return h('div', { class: 'stack' },
    h('div', { class: 'stats' },
      stat('Concluídas', fmtN(c.fechadas), c.diasMedio != null ? `média de ${fmtN(c.diasMedio)} dias até concluir` : null),
      stat('Faturamento de consultorias', fmtR(c.faturamento), 'valor dos carros (separado das vendas)'),
      stat('Comissões', c.comissoes == null ? '—' : fmtR(c.comissoes), `cliente ${fmtR(c.comissoesCliente || 0)} · fornecedor ${fmtR(c.comissoesFornecedor || 0)}`),
      stat('Lucro de consultorias', c.lucro == null ? '—' : fmtR(c.lucro), 'comissões menos os gastos'),
      stat('Em conta PF', fmtR(c.comissoesPF || 0), c.comissoesSemConta ? `${fmtR(c.comissoesSemConta)} sem conta informada` : RG.TIPOS_CONTA.PF)),
    c.lista ? tabelaHTML([{ nome: 'Data', v: m => new Date(m.em).toLocaleDateString('pt-BR') }, { nome: 'Carro', v: m => m.carro + (m.ano ? ' ' + m.ano : '') }, { nome: 'Cliente', v: m => m.cliente || '—' },
      { nome: 'Valor do carro', num: true, v: m => fmtR(m.valorVenda) }, { nome: 'Comissão', num: true, v: m => m.comissao == null ? '—' : fmtR(m.comissao) }, { nome: 'Lucro', num: true, v: m => m.lucro == null ? '—' : fmtR(m.lucro) }], c.lista.slice().reverse(), '') : null);
}
// Vendas por proprietário (pessoa física ou empresa) e totais PF / PJ
function blocoDonos(r) {
  const lista = r.porProprietario || [], pf = r.proprietariosPF, pj = r.proprietariosPJ, sem = r.semProprietario;
  if (!r.vendas) return h('div', { class: 'small muted' }, 'Nenhuma venda no período.');
  return h('div', { class: 'stack' },
    pf ? h('div', { class: 'stats' },
      stat('Carros de pessoas (PF)', fmtN(pf.vendas) + (pf.vendas === 1 ? ' venda' : ' vendas'), fmtR(pf.faturamento) + ' · comissões ' + fmtR(pf.comissoes)),
      stat('Carros de empresas (PJ)', fmtN(pj.vendas) + (pj.vendas === 1 ? ' venda' : ' vendas'), fmtR(pj.faturamento) + ' · comissões ' + fmtR(pj.comissoes)),
      sem && sem.vendas ? stat('Sem proprietário', fmtN(sem.vendas) + (sem.vendas === 1 ? ' venda' : ' vendas'), 'adicione o proprietário no carro') : null) : null,
    tabelaHTML([{ nome: 'Proprietário', v: x => x.id && S.proprietarios.has(x.id) ? h('a', { href: '#', onclick: e => { e.preventDefault(); go('proprietario', { donoId: x.id }); } }, x.nome) : x.nome },
      { nome: 'Tipo', v: x => x.tipo === 'PJ' ? 'Empresa' : 'Pessoa física' }, { nome: 'Vendas', num: true, v: x => fmtN(x.vendas) },
      { nome: 'Valor vendido', num: true, v: x => fmtR(x.faturamento) }, { nome: 'Comissões', num: true, v: x => fmtR(x.comissoes) }], lista, 'Nenhuma venda com proprietário informado no período.'));
}
// Vendas por comprador (mesmo cadastro de pessoas e empresas dos proprietários)
function blocoCompradores(r) {
  const lista = r.porComprador || [], sem = r.semComprador;
  if (!r.vendas) return h('div', { class: 'small muted' }, 'Nenhuma venda no período.');
  return h('div', { class: 'stack' },
    sem && sem.vendas ? h('div', { class: 'small muted' }, `${fmtN(sem.vendas)} ${sem.vendas === 1 ? 'venda está' : 'vendas estão'} sem comprador informado. Abra o carro vendido e toque em "Adicionar comprador".`) : null,
    tabelaHTML([{ nome: 'Comprador', v: x => x.id && S.proprietarios.has(x.id) ? h('a', { href: '#', onclick: e => { e.preventDefault(); go('proprietario', { donoId: x.id }); } }, x.nome) : x.nome },
      { nome: 'Tipo', v: x => x.tipo === 'PJ' ? 'Empresa' : 'Pessoa física' }, { nome: 'Compras', num: true, v: x => fmtN(x.vendas) },
      { nome: 'Valor comprado', num: true, v: x => fmtR(x.faturamento) }, { nome: 'Comissões', num: true, v: x => fmtR(x.comissoes) }], lista, 'Nenhuma venda com comprador informado no período.'));
}
function tabelaHTML(colunas, linhas, vazio) {
  if (!linhas.length) return h('div', { class: 'small muted' }, vazio || 'Nada por aqui ainda.');
  return h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
    h('thead', null, h('tr', null, colunas.map(c => h('th', { class: c.num ? 'n' : null }, c.nome)))),
    h('tbody', null, linhas.map(l => h('tr', null, colunas.map(c => h('td', { class: c.num ? 'n' : null }, c.v(l) ?? '—')))))));
}
function blocoRelatorio(rel) {
  const kp = RG.indicadores(rel), f = k => k.fmt === 'moeda' ? (k.atual == null ? '—' : fmtR(k.atual)) : k.fmt === 'pct' ? fmtPct(k.atual) : (k.atual == null ? '—' : fmtN(k.atual));
  const fa = k => k.fmt === 'moeda' ? (k.antes == null ? '—' : fmtR(k.antes)) : k.fmt === 'pct' ? fmtPct(k.antes) : (k.antes == null ? '—' : fmtN(k.antes));
  return h('div', { class: 'stack' },
    h('div', { class: 'stats' },
      stat('Vendas', fmtN(rel.atual.vendas), 'vs ' + rel.nomeAnterior, RG.variacao(rel.atual.vendas, rel.anterior.vendas)),
      stat('Faturamento', fmtR(rel.atual.faturamento), 'vs ' + rel.nomeAnterior, RG.variacao(rel.atual.faturamento, rel.anterior.faturamento)),
      stat('Comissões recebidas', rel.atual.comissoes == null ? 'sem comissão' : fmtR(rel.atual.comissoes), rel.atual.comissoes == null ? 'informe a comissão nas vendas' : 'vs ' + rel.nomeAnterior, rel.atual.comissoes == null ? null : RG.variacao(rel.atual.comissoes, rel.anterior.comissoes)),
      stat('Lucro', rel.atual.lucro == null ? 'sem dados' : fmtR(rel.atual.lucro), rel.atual.lucro == null ? 'informe a comissão nas vendas' : `${rel.atual.vendasComCusto} vendas com lucro calculado`),
      stat('Dias médios em estoque', rel.atual.diasMedio == null ? '—' : fmtN(rel.atual.diasMedio))),
    h('div', { class: 'notice info' }, rel.texto),
    h('h3', null, 'Indicadores comparados'),
    tabelaHTML([{ nome: 'Indicador', v: k => k.nome }, { nome: 'Período', num: true, v: f }, { nome: 'Anterior', num: true, v: fa }, { nome: 'Variação', num: true, v: k => k.var == null ? '—' : (k.var >= 0 ? '+' : '') + fmtPct(k.var) }], kp),
    rel.atual.consultorias && rel.atual.consultorias.fechadas ? [h('h3', null, 'Consultorias'), blocoConsultorias(Object.assign({}, rel.atual, { consultorias: Object.assign({}, rel.atual.consultorias, { lista: rel.consultorias || [] }) }))] : null,
    h('h3', null, 'Comissões por conta'),
    blocoContas(rel.atual),
    h('h3', null, 'Vendas por proprietário'),
    blocoDonos(rel.atual),
    h('h3', null, `Vendas do período (${rel.vendas.length})`),
    tabelaHTML([{ nome: 'Data', v: m => new Date(m.em).toLocaleDateString('pt-BR') }, { nome: 'Carro', v: m => m.carro + (m.ano ? ' ' + m.ano : '') }, { nome: 'Estoque', v: m => RG.ESTOQUES[m.estoque] }, { nome: 'Vendido por', num: true, v: m => fmtR(m.valorVenda) }, { nome: 'Comissão', num: true, v: m => m.comissao == null ? '—' : fmtR(m.comissao) }, { nome: 'Para onde foi', v: m => RG.textoDestinos(m.destinos, fmtN) || '—' }, { nome: 'Lucro', num: true, v: m => m.lucro == null ? '—' : fmtR(m.lucro) }, { nome: 'Dias', num: true, v: m => m.diasEmEstoque == null ? '—' : fmtN(m.diasEmEstoque) }],
      rel.vendas.slice().reverse(), 'Nenhuma venda no período.'));
}
// ---------- Bloqueio: os relatórios só abrem com a senha de quem está logado ----------
// Fica aberto por 10 minutos sem uso; fecha na hora quando o app vai para segundo plano (troca de app, tela bloqueada).
const RELATORIO_MINUTOS = 10;
const relatorioAberto = () => (S.relAbertoAte || 0) > Date.now();
function fecharRelatorios() { if (!S.relAbertoAte) return; S.relAbertoAte = 0; if (S.view === 'relatorios') render(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) fecharRelatorios(); });
window.addEventListener('pagehide', fecharRelatorios);
setInterval(() => { if (S.relAbertoAte && !relatorioAberto()) fecharRelatorios(); }, 30000);
function vRelatoriosBloqueado() {
  const st = { busy: false };
  const msg = h('div', { class: 'small', role: 'alert', style: 'color:var(--bad);min-height:1.2em' });
  const senha = h('input', { id: 'rel-senha', type: 'password', autocomplete: 'current-password', placeholder: 'Sua senha do app' });
  const bt = h('button', { type: 'submit', class: 'btn primary' }, 'Abrir relatórios');
  const enviar = async e => {
    e.preventDefault(); if (st.busy) return;
    if (!senha.value) { msg.textContent = 'Digite a senha.'; senha.focus(); return; }
    st.busy = true; bt.disabled = true; bt.textContent = 'Conferindo...'; msg.textContent = '';
    let ok = false; try { ok = !!(S.user && S.user.confirmarSenha && await S.user.confirmarSenha(senha.value)); } catch {}
    senha.value = '';
    if (!ok) { st.busy = false; bt.disabled = false; bt.textContent = 'Abrir relatórios'; msg.textContent = 'Senha incorreta.'; senha.focus(); return; }
    S.relAbertoAte = Date.now() + RELATORIO_MINUTOS * 60000; render();
  };
  setTimeout(() => senha.focus(), 50);
  return h('div', { class: 'stack', style: 'max-width:440px;margin:24px auto 0' },
    h('form', { class: 'card stack', onsubmit: enviar },
      h('h1', null, 'Relatórios protegidos'),
      h('p', { class: 'muted', style: 'margin:0' }, `Para ver vendas, comissões, lucro e a planilha ao vivo, confirme a senha que você usa para entrar no app. Fica aberto por ${RELATORIO_MINUTOS} minutos sem uso e fecha quando você sai do app.`),
      h('div', { class: 'field' }, h('label', { for: 'rel-senha' }, 'Senha'), senha),
      msg,
      h('div', { class: 'actions' }, bt)));
}
function vRelatorios() {
  if (!relatorioAberto()) return vRelatoriosBloqueado();
  S.relAbertoAte = Date.now() + RELATORIO_MINUTOS * 60000;   // usar renova o tempo
  const R = S.rel;
  const seg = (lista, atual, onPick, label) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, lista.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(atual === v), onclick: () => onPick(v) }, l)));
  const abas = seg([['painel', 'Painel'], ['planilha', 'Planilha ao vivo'], ['salvos', `Relatórios salvos (${S.relatorios.size})`], ['movs', 'Movimentações']], R.aba, v => { R.aba = v; R.abertoId = null; render(); }, 'Seção dos relatórios');
  const cabeca = h('div', { class: 'pagehead' }, h('div', null, h('h1', null, 'Relatórios'), h('div', { class: 'muted small' }, 'Atualizados sozinhos a cada carro que entra, é vendido ou sai.')),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => baixarExcel() }, 'Baixar planilha completa (Excel)'),
      h('button', { class: 'btn ghost', onclick: () => { S.relAbertoAte = 0; render(); } }, 'Fechar relatórios')));
  if (!S.movsLoaded) return h('div', { class: 'stack' }, cabeca, h('p', { class: 'loading' }, 'Carregando movimentações...'));

  let corpo;
  if (R.aba === 'planilha') corpo = vPlanilhaAoVivo();   // telas/planilha.js
  else if (R.aba === 'painel') {
    const p = RG.periodo(R.periodo), r = RG.resumo(S.movs, p), est = RG.estoqueAtual(todosCarros());
    const dur = Date.parse(p.fim) - Date.parse(p.ini);
    const pAnt = R.periodo === 'mes' || R.periodo === 'mesPassado' ? RG.limitesMes(RG.mesAnterior(RG.chaveMes(p.ini))) : R.periodo === 'tudo' ? null : { ini: new Date(Date.parse(p.ini) - dur).toISOString(), fim: p.ini };
    const ra = pAnt ? RG.resumo(S.movs, pAnt) : null, vs = R.periodo === 'mes' || R.periodo === 'mesPassado' ? 'vs mês anterior' : 'vs período anterior';
    const meses = RG.porMes(S.movs, 12);
    const gerar = h('div', { class: 'card stack' },
      h('h3', null, 'Gerar relatório'),
      h('div', { class: 'small muted' }, 'O relatório guarda os números de hoje e fica salvo até você apagar. O do mês é salvo sozinho quando o mês fecha.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: async () => { const rel = await salvarRelatorio({ tipo: 'semanal' }); if (rel) { R.aba = 'salvos'; R.abertoId = rel._id; render(); } } }, 'Relatório desta semana'),
        h('button', { class: 'btn', onclick: async () => { const rel = await salvarRelatorio({ tipo: 'semanal', ini: new Date(Date.now() - 7 * 864e5).toISOString() }); if (rel) { R.aba = 'salvos'; R.abertoId = rel._id; render(); } } }, 'Semana passada'),
        h('button', { class: 'btn', onclick: async () => { const rel = await salvarRelatorio({ tipo: 'mensal' }); if (rel) { R.aba = 'salvos'; R.abertoId = rel._id; render(); } } }, 'Mês atual (parcial)'),
        h('button', { class: 'btn', onclick: () => escolherPeriodo() }, 'Escolher datas...')));
    corpo = h('div', { class: 'stack' },
      seg([['mes', 'Este mês'], ['mesPassado', 'Mês passado'], ['90d', '90 dias'], ['ano', 'Este ano'], ['tudo', 'Tudo']], R.periodo, v => { R.periodo = v; render(); }, 'Período'),
      h('div', { class: 'stats' },
        stat('Vendas', fmtN(r.vendas), vs, ra ? RG.variacao(r.vendas, ra.vendas) : null),
        stat('Faturamento', fmtR(r.faturamento), vs, ra ? RG.variacao(r.faturamento, ra.faturamento) : null),
        stat('Comissões recebidas', r.comissoes == null ? 'sem comissão' : fmtR(r.comissoes),
          r.comissoes == null ? 'informe a comissão nas vendas' : `média ${fmtR(r.comissaoMedia)} por carro` + (r.vendasComComissao < r.vendas ? ` · ${r.vendasComComissao} de ${r.vendas} vendas com comissão` : ''),
          ra && r.comissoes != null ? RG.variacao(r.comissoes, ra.comissoes) : null),
        stat('Ticket médio', r.ticketMedio == null ? '—' : fmtR(r.ticketMedio)),
        stat('Lucro das vendas', r.lucro == null ? 'sem dados' : fmtR(r.lucro), r.lucro == null ? 'informe a comissão nas vendas' : `${r.vendasComCusto} de ${r.vendas} vendas com lucro calculado · margem ${fmtPct(r.margemLucro)}`),
        stat('Lucro total', r.lucroTotal == null ? 'sem dados' : fmtR(r.lucroTotal), 'vendas + consultorias'),
        stat('Dias médios até vender', r.diasMedio == null ? '—' : fmtN(r.diasMedio) + ' dias'),
        stat('Entradas no estoque', fmtN(r.entradas), [r.removidos ? `${r.removidos} ${r.removidos === 1 ? 'removido' : 'removidos'} sem venda` : '', r.vendidosFora ? `${r.vendidosFora} vendido${r.vendidosFora === 1 ? '' : 's'} por fora` : ''].filter(Boolean).join(' · ') || null),
        stat('Estoque atual', `${fmtN(est.qtd)} ${est.qtd === 1 ? 'carro' : 'carros'}`, `${fmtR(est.valorPedido)} em preço pedido`),
        stat('Parados há 60+ dias', fmtN(est.parados.length), est.parados.length ? 'veja a lista abaixo' : 'nenhum')),
      h('section', { class: 'card stack' },
        h('div', { class: 'spread' }, h('h3', null, ({ faturamento: 'Faturamento', comissoes: 'Comissões' }[R.grafico] || 'Vendas') + ' nos últimos 12 meses'),
          seg([['faturamento', 'Faturamento'], ['comissoes', 'Comissões'], ['vendas', 'Vendas']], R.grafico, v => { R.grafico = v; render(); }, 'Medida do gráfico')),
        graficoMeses(meses, R.grafico),
        h('details', null, h('summary', { class: 'small' }, 'Ver em tabela'),
          tabelaHTML([{ nome: 'Mês', v: m => RG.rotuloMes(m.chave, true) }, { nome: 'Vendas', num: true, v: m => fmtN(m.vendas) }, { nome: 'Faturamento', num: true, v: m => fmtR(m.faturamento) }, { nome: 'Comissões', num: true, v: m => m.comissoes == null ? '—' : fmtR(m.comissoes) }, { nome: 'Lucro', num: true, v: m => m.lucro == null ? '—' : fmtR(m.lucro) }, { nome: 'Consultorias', num: true, v: m => fmtN(m.consultorias || 0) }, { nome: 'Comissões de consultoria', num: true, v: m => m.comissoesConsultorias == null ? '—' : fmtR(m.comissoesConsultorias) }, { nome: 'Entradas', num: true, v: m => fmtN(m.entradas) }], meses.slice().reverse()))),
      h('section', { class: 'card stack' }, h('h3', null, 'Consultorias no período'), blocoConsultorias(r)),
      h('section', { class: 'card stack' }, h('h3', null, 'Comissões por conta no período'), blocoContas(r)),
      h('section', { class: 'card stack' }, h('h3', null, 'Vendas por proprietário no período'), blocoDonos(r)),
      h('section', { class: 'card stack' }, h('h3', null, 'Vendas por comprador no período'), blocoCompradores(r)),
      h('div', { class: 'grid2', style: 'align-items:start' },
        h('section', { class: 'card stack' }, h('h3', null, 'Mais vendidos no período'),
          tabelaHTML([{ nome: 'Carro', v: x => x.nome }, { nome: 'Vendas', num: true, v: x => fmtN(x.vendas) }, { nome: 'Faturamento', num: true, v: x => fmtR(x.faturamento) }], RG.ranking(r.lista, 'carro'), 'Nenhuma venda no período.'),
          h('h3', null, 'Marcas'),
          tabelaHTML([{ nome: 'Marca', v: x => x.nome }, { nome: 'Vendas', num: true, v: x => fmtN(x.vendas) }, { nome: 'Faturamento', num: true, v: x => fmtR(x.faturamento) }], RG.ranking(r.lista, 'marca'), 'Nenhuma venda no período.')),
        h('section', { class: 'card stack' }, h('h3', null, 'Carros parados há 60 dias ou mais'),
          tabelaHTML([{ nome: 'Carro', v: c => h('a', { href: '#', onclick: e => { e.preventDefault(); go('carro', { carId: c._id, tab: null }); } }, titulo(c) + (c.ano ? ' ' + c.ano : '')) }, { nome: 'Preço', num: true, v: c => fmtR(c.preco) }, { nome: 'Dias', num: true, v: c => fmtN(c._dias) }], est.parados, 'Nenhum carro parado há 60 dias ou mais.'))),
      gerar);
  } else if (R.aba === 'salvos') {
    const lista = [...S.relatorios.values()].sort((a, b) => String(b.ini).localeCompare(String(a.ini)) || String(b.geradoEm).localeCompare(String(a.geradoEm)));
    const aberto = R.abertoId && S.relatorios.get(R.abertoId);
    const acoes = rel => [
      h('button', { class: 'btn', onclick: () => baixarPDF(rel) }, 'PDF'),
      h('button', { class: 'btn', onclick: () => baixarExcel(rel) }, 'Excel'),
      S.admin ? h('button', { class: 'btn danger', 'aria-label': 'Apagar ' + rel.rotulo, onclick: async () => {
        if (!await confirmBox('Apagar relatório?', `"${rel.rotulo}" será apagado. As vendas e movimentações continuam registradas e dá para gerar de novo.`, 'Apagar', true)) return;
        try { await S.db.collection('relatorios').doc(rel._id).delete(); if (R.abertoId === rel._id) R.abertoId = null; toast('Relatório apagado'); } catch (e) { toast(dbErro(e)); }
      } }, 'Apagar') : null];
    corpo = aberto ? h('div', { class: 'stack' },
      h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => { R.abertoId = null; render(); } }, '← Relatórios salvos'),
      h('div', { class: 'pagehead' }, h('div', null, h('h2', { style: 'margin:0' }, aberto.rotulo),
        h('div', { class: 'small muted' }, `Gerado em ${new Date(aberto.geradoEm).toLocaleString('pt-BR')}` + (aberto.automatico ? ' · automático' : '') + (aberto.ate < aberto.fim ? ' · período ainda em andamento' : ''))),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, acoes(aberto))),
      h('section', { class: 'card' }, blocoRelatorio(aberto))) :
      lista.length ? h('div', { class: 'stack', style: 'gap:6px' }, lista.map(rel => h('div', { class: 'rowcard notimg' },
        h('button', { class: 'linklike', style: 'min-width:0;text-align:left', onclick: () => { R.abertoId = rel._id; render(); } },
          h('div', { style: 'font-weight:700' }, rel.rotulo),
          h('div', { class: 'small muted' }, `${fmtN(rel.atual.vendas)} ${rel.atual.vendas === 1 ? 'venda' : 'vendas'} · ${fmtR(rel.atual.faturamento)}` + (rel.atual.lucro != null ? ` · lucro ${fmtR(rel.atual.lucro)}` : '')),
          h('div', { class: 'chips' }, h('span', { class: 'chip' }, { mensal: 'Mensal', semanal: 'Semanal' }[rel.tipo] || 'Período'), rel.automatico ? h('span', { class: 'chip good' }, 'Automático') : null)),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { R.abertoId = rel._id; render(); } }, 'Ver'), acoes(rel))))) :
      h('div', { class: 'empty' }, h('h2', null, 'Nenhum relatório salvo ainda'), h('p', null, 'O relatório de cada mês é salvo sozinho quando o mês fecha. Para gerar agora, use "Gerar relatório" no Painel.'),
        h('button', { class: 'btn primary', onclick: () => { R.aba = 'painel'; render(); } }, 'Ir para o Painel'));
  } else {
    const q = normTxt(R.busca);
    const lista = RG.ordenar(S.movs).reverse().filter(m => (!R.tipo || m.tipo === R.tipo) && (!q || normTxt(m.carro + ' ' + m.versao + ' ' + m.ano).includes(q)));
    corpo = h('div', { class: 'stack' },
      h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('label', { for: 'm-busca' }, 'Buscar carro'), h('input', { id: 'm-busca', type: 'search', value: R.busca, placeholder: 'Ex.: Corolla', oninput: e => { R.busca = e.target.value; clearTimeout(S.buscaT); S.buscaT = setTimeout(() => { render(); const i = document.getElementById('m-busca'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } })),
        h('div', { class: 'field' }, h('label', { for: 'm-tipo' }, 'Tipo'), h('select', { id: 'm-tipo', onchange: e => { R.tipo = e.target.value; render(); } },
          h('option', { value: '' }, 'Todos'), Object.entries(RG.TIPOS).map(([k, l]) => h('option', { value: k, selected: R.tipo === k ? 'selected' : null }, l))))),
      h('div', { class: 'small muted' }, `${lista.length} ${lista.length === 1 ? 'registro' : 'registros'}` + (lista.length > 300 ? ' (mostrando os 300 mais recentes; a planilha tem todos)' : '')),
      tabelaHTML([
        { nome: 'Data', v: m => new Date(m.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) },
        { nome: 'Tipo', v: m => h('span', { class: 'chip ' + ({ venda: 'good', remocao: 'bad', venda_desfeita: 'warn', venda_fora: 'warn', venda_fora_desfeita: 'warn' }[m.tipo] || '') }, RG.TIPOS[m.tipo] || m.tipo) },
        { nome: 'Carro', v: m => m.carro + (m.ano ? ' ' + m.ano : '') }, { nome: 'Estoque', v: m => RG.ESTOQUES[m.estoque] },
        { nome: 'Valor', num: true, v: m => m.tipo === 'venda' ? fmtR(m.valorVenda) : m.preco ? fmtR(m.preco) : '—' },
        { nome: 'Comissão', num: true, v: m => m.tipo === 'venda' && m.comissao != null ? fmtR(m.comissao) : '—' },
        { nome: 'Para onde foi', v: m => m.tipo === 'venda' ? (RG.textoDestinos(m.destinos, fmtN) || '—') : '—' },
        { nome: 'Lucro', num: true, v: m => m.lucro == null ? '—' : fmtR(m.lucro) },
        { nome: 'Por', v: m => m.origem === 'importado' ? 'importado' : (m.usuario || '').split('@')[0] || '—' }
      ], lista.slice(0, 300), 'Nenhuma movimentação encontrada.'));
  }
  return h('div', { class: 'stack' }, cabeca, abas, corpo);
}
function escolherPeriodo() {
  const hojeStr = new Date().toISOString().slice(0, 10), iniStr = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const ini = h('input', { type: 'date', id: 'p-ini', value: iniStr, max: hojeStr }), fim = h('input', { type: 'date', id: 'p-fim', value: hojeStr, max: hojeStr });
  const close = () => ov.remove();
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) close(); } },
    h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escolher período', onsubmit: async e => {
      e.preventDefault();
      if (!ini.value || !fim.value || ini.value > fim.value) { toast('Escolha datas válidas'); return; }
      const [a1, m1, d1] = ini.value.split('-').map(Number), [a2, m2, d2] = fim.value.split('-').map(Number);
      close();
      const rel = await salvarRelatorio({ tipo: 'personalizado', ini: new Date(a1, m1 - 1, d1).toISOString(), fim: new Date(a2, m2 - 1, d2 + 1).toISOString() });
      if (rel) { S.rel.aba = 'salvos'; S.rel.abertoId = rel._id; render(); }
    } },
      h('h2', null, 'Relatório de um período'),
      h('div', { class: 'grid2' }, h('div', { class: 'field' }, h('label', { for: 'p-ini' }, 'De'), ini), h('div', { class: 'field' }, h('label', { for: 'p-fim' }, 'Até'), fim)),
      h('div', { class: 'actions end' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar'), h('button', { type: 'submit', class: 'btn primary' }, 'Gerar e salvar'))));
  document.body.append(ov); ini.focus();
}

// Registro da tela
TELAS.relatorios = vRelatorios;
