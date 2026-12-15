// CARRU Anúncios · Navegação entre telas, histórico do navegador (seta voltar) e render().
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Navegação ----------
function navKey() {
  if (['estoque', 'novo', 'editar', 'carro'].includes(S.view)) {
    const c = S.view === 'carro' ? S.cars.get(S.carId) : (S.view === 'estoque' ? null : S.draft && S.draft.data);
    return (c ? c.estoque : S.estoque) === 'loja' ? 'loja' : 'repasse';
  }
  if (S.view === 'comboDet' || S.view === 'comboForm') return 'combo';
  if (['consultorias', 'consultoria', 'consultoriaForm'].includes(S.view)) return 'loja';
  return S.view === 'proprietario' ? 'proprietarios' : S.view;
}
// Histórico do navegador: cada tela vira uma entrada, então a seta "voltar" volta para a tela anterior
// em vez de sair do site. opts.replace troca a entrada atual (ex.: depois de salvar um formulário).
const navState = () => ({ carru: 1, view: S.view, carId: S.carId || null, estoque: S.estoque, tab: S.tab || null, donoId: S.donoId || null, comboId: S.comboId || null, consId: S.consId || null });
const mesmaTela = (a, b) => !!a && !!b && a.view === b.view && a.carId === b.carId && a.estoque === b.estoque && (a.donoId || null) === (b.donoId || null) && (a.comboId || null) === (b.comboId || null) && (a.consId || null) === (b.consId || null);
function go(view, extra, opts) {
  S.view = view;
  Object.assign(S, extra || {});
  const st = navState();
  if (!(opts && opts.fromHistory)) {
    if ((opts && opts.replace) || mesmaTela(history.state, st)) history.replaceState(st, '');
    else history.pushState(st, '');
  }
  const k = navKey();
  document.querySelectorAll('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.go === k ? 'page' : 'false'));
  document.querySelectorAll('#tabbar button').forEach(b => b.setAttribute('aria-current', (b.dataset.go === k || (b.dataset.go === 'mais' && ['lixeira', 'config', 'relatorios', 'proprietarios', 'proprietario'].includes(k))) ? 'page' : 'false'));
  render();
  window.scrollTo(0, 0);
}
function abrirMais() {
  const close = () => { ov.remove(); sh.remove(); };
  const item = (go_, label, svg) => h('button', { class: 'btn', onclick: () => { close(); go(go_); } },
    (() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', svg); s.append(p); return s; })(), label);
  const ov = h('div', { class: 'overlay', onclick: close });
  const sh = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mais opções' },
    item('relatorios', 'Relatórios', 'M4 20V10M10 20V4M16 20v-7M22 20H2'),
    item('proprietarios', 'Clientes', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8'),
    item('lixeira', 'Lixeira', 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3'),
    item('config', 'Configurações', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'),
    h('button', { class: 'btn ghost', style: 'justify-content:center', onclick: close }, 'Fechar'));
  document.body.append(ov, sh);
  sh.querySelector('.btn').focus();
}
function onNav(e) {
  const b = e.target.closest('button[data-go]'); if (!b) return;
  if (b.dataset.go === 'mais') { abrirMais(); return; }
  if (b.dataset.go === 'repasse' || b.dataset.go === 'loja') go('estoque', { estoque: b.dataset.go });
  else go(b.dataset.go);
}
document.getElementById('nav').addEventListener('click', onNav);
document.getElementById('tabbar').addEventListener('click', onNav);
history.replaceState(navState(), '');
window.addEventListener('popstate', e => {
  // Com uma janela aberta (menu "Mais", confirmação, busca FIPE), "voltar" só fecha a janela.
  const abertas = document.querySelectorAll('.overlay');
  if (abertas.length) {
    abertas.forEach(o => o.click());
    document.querySelectorAll('.sheet, .overlay').forEach(el => el.remove());
    history.pushState(navState(), '');
    return;
  }
  const st = e.state;
  if (!st || !st.carru) { go('estoque', null, { replace: true }); return; }
  // Formulário já salvo ou cancelado: não dá para reabrir pelo histórico.
  if (st.view === 'comboForm' && !S.comboDraft) { go(st.comboId ? 'comboDet' : 'combo', { comboId: st.comboId }, { replace: true }); return; }
  if (st.view === 'consultoriaForm' && !S.draftCons) { go(st.consId ? 'consultoria' : 'consultorias', { consId: st.consId }, { replace: true }); return; }
  if ((st.view === 'novo' || st.view === 'editar') && !S.draft) { go(st.carId ? 'carro' : 'estoque', { carId: st.carId, estoque: st.estoque }, { replace: true }); return; }
  go(st.view, { carId: st.carId, estoque: st.estoque, tab: st.tab, donoId: st.donoId || S.donoId, comboId: st.comboId || S.comboId, consId: st.consId || S.consId }, { fromHistory: true });
});

function render() {
  app.replaceChildren();
  if (!S.loaded && S.db) { app.append(h('p', { class: 'loading' }, S.stale ? 'O banco está demorando para responder. Verifique a internet.' : 'Carregando o estoque...')); return; }
  const v = TELAS[S.view] || TELAS.estoque;   // telas registradas pelos arquivos em telas/
  if (!S.db) app.append(h('div', { class: 'notice warn', style: 'margin-bottom:12px' }, 'Sem conexão com o banco de dados: nada será salvo. Verifique a internet.'));
  // Aviso de espaço de fotos e vídeos acima de 80% (confere no máximo a cada 10 minutos)
  if (S.view === 'estoque' && S.admin && typeof carregarEspaco === 'function') try {
    if (!S.espaco || Date.now() - S.espaco.em > 600000) carregarEspaco().then(() => { if (espacoCheio() && S.view === 'estoque') render(); });
    if (espacoCheio()) app.append(h('div', { class: 'notice warn spread', style: 'margin-bottom:12px' },
      h('span', null, h('b', null, espacoEstourado() ? `Espaço de fotos e vídeos cheio (100%): ${mbTxt(S.espaco.bytes)} guardados, o limite do plano é ${mbTxt(limiteEspaco())}.` : `Espaço de fotos e vídeos em ${pctEspaco()}% (${mbTxt(S.espaco.bytes)} de ${mbTxt(limiteEspaco())}).`),
        S.espaco.soltos && S.espaco.soltos.bytes >= 1048576 ? ` Desse total, ${mbTxt(S.espaco.soltos.bytes)} são arquivos soltos que nenhum carro usa: dá para apagar em Configurações.` : ' Libere espaço antes que os envios parem.'),
      h('button', { class: 'btn', onclick: () => go('config') }, 'Ver espaço')));
  } catch (e) { console.error(e); }
  // Aviso no estoque quando o relatório automático do mês que passou fica pronto
  if (S.view === 'estoque') {
    const id = 'mensal-' + RG.mesAnterior(RG.chaveMes(nowISO())), rel = S.relatorios.get(id);
    let visto = null; try { visto = localStorage.getItem('carru-rel-visto'); } catch {}
    if (rel && visto !== id) app.append(h('div', { class: 'notice good spread', style: 'margin-bottom:12px' },
      h('span', null, h('b', null, rel.rotulo + ' pronto.'), ' Os números ficam só dentro de Relatórios.'),
      h('span', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        h('button', { class: 'btn', onclick: () => { try { localStorage.setItem('carru-rel-visto', id); } catch {} S.rel.aba = 'salvos'; S.rel.abertoId = id; go('relatorios'); } }, 'Ver relatório'),
        h('button', { class: 'btn ghost', onclick: () => { try { localStorage.setItem('carru-rel-visto', id); } catch {} render(); } }, 'Dispensar'))));
  }
  app.append(v());
}
