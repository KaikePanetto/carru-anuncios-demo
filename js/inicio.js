// CARRU Anúncios · Inicialização: conecta ao banco e começa a ouvir as coleções. Carregado por último.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Inicialização ----------
render();
(async () => {
  const cl = window.claude;
  if (!cl || !cl.use) { S.loaded = true; render(); return; }
  const [db, user, assets, sample, dictation] = await Promise.all(['db', 'user', 'assets', 'sample', 'dictation'].map(n => cl.use(n).catch(() => null)));
  S.db = db; S.assets = assets; S.sample = sample; S.dictation = dictation;
  S.user = user;
  if (user) { try { S.admin = !!(await user.canEdit()); } catch { S.admin = false; } }
  if (dictation) {
    // o ditado escreve na caixa de descrição ativa (cadastro do carro ou combo novo)
    dictation.onFinal(({ text }) => { const t = S.dictTarget; if (!t) return; const cur = t.get() || ''; t.set(cur + (cur ? text : text.trimStart())); const ta = document.getElementById(t.id); if (ta) ta.value = t.get(); });
    dictation.onPartial(({ text }) => { const t = S.dictTarget; if (!t) return; const ta = document.getElementById(t.id); if (ta) ta.value = (t.get() || '') + (text ? ' ' + text : ''); });
    dictation.onState(() => { if (['novo', 'editar', 'combo'].includes(S.view)) render(); });
  }
  if (!db) { S.loaded = true; render(); return; }
  const timer = setTimeout(() => { if (!S.loaded) { S.stale = true; render(); } }, 10000);
  db.doc('config/geral').onSnapshot(s => { S.cfg = Object.assign({ ...DEFAULT_CFG }, s.exists ? s.data() : {}); if (S.view !== 'config' && S.view !== 'novo' && S.view !== 'editar') render(); }, () => {});
  db.collection('combos').onSnapshot(snap => {
    S.combos = new Map(snap.docs.map(d => [d.id, Object.assign({ _id: d.id }, d.data())]));
    if (S.view === 'combo' && !document.activeElement?.closest('input, textarea')) render();
  }, () => {});
  db.collection('consultorias').onSnapshot(snap => {
    S.consultorias = new Map(snap.docs.map(d => [d.id, Object.assign({ _id: d.id }, d.data())]));
    if ((['consultorias', 'consultoria'].includes(S.view) || (S.view === 'estoque' && S.estoque === 'loja')) && !document.activeElement?.closest('input, textarea, select')) render();
  }, () => {});
  db.collection('proprietarios').onSnapshot(snap => {
    S.proprietarios = new Map(snap.docs.map(d => [d.id, Object.assign({ _id: d.id }, d.data())]));
    if (['proprietarios', 'proprietario', 'carro'].includes(S.view) && !document.activeElement?.closest('input, textarea, select')) render();
  }, () => {});
  // Movimentações e relatórios salvos (alimentam a tela de Relatórios)
  const telaUsa = () => S.view === 'relatorios' && !document.activeElement?.closest('input, textarea, select');
  db.collection('movimentos').onSnapshot(snap => {
    S.movs = snap.docs.map(d => Object.assign({ _id: d.id }, d.data()));
    S.movsLoaded = true;
    migrarMovimentos(); fechamentoAutomatico();
    if (telaUsa()) render();
  }, () => { S.movsLoaded = true; });
  db.collection('relatorios').onSnapshot(snap => {
    S.relatorios = new Map(snap.docs.map(d => [d.id, Object.assign({ _id: d.id }, d.data())]));
    S.relLoaded = true;
    fechamentoAutomatico();
    if (telaUsa() || S.view === 'estoque') render();
  }, () => {});
  db.doc('config/planilha').onSnapshot(s => {   // link secreto da planilha ao vivo (telas/planilha.js)
    const novo = s.exists ? s.data() : null;
    if ((novo && novo.token) !== (S.planilha && S.planilha.token)) S.planilhaStatus = null;
    S.planilha = novo;
    if (telaUsa()) render();
  }, () => {});
  db.collection('carros').onSnapshot(snap => {
    S.cars = new Map(snap.docs.map(d => [d.id, Object.assign({ _id: d.id }, d.data())]));
    if (!snap.metadata.fromCache) { S.loaded = true; S.stale = false; clearTimeout(timer); }
    else if (!S.loaded && snap.size) S.loaded = true;
    if (S.loaded) { migrarMovimentos(); fechamentoAutomatico(); }
    if (!['novo', 'editar', 'config', 'combo', 'consultoriaForm'].includes(S.view) || !S.loaded) render();
    else if (S.view === 'combo' && !document.activeElement?.closest('input, textarea')) render();
  }, e => { S.loaded = true; clearTimeout(timer); app.prepend(h('div', { class: 'notice bad' }, 'Não consegui carregar o estoque. Recarregue a página.')); });
})();
