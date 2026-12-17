// CARRU Anúncios · Tela: Lista de disponíveis (o seletor de carros também é usado aqui).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Seleção (lista e combo) ----------
function seletor(state, onChange, opts = {}) {
  const pool = [...S.cars.values()].filter(c => disponivel(c) && (c.estoque || 'repasse') === 'repasse' && (opts.combo || !c.soCombo));
  const poolIds = new Set(pool.map(c => c._id));
  // ids ainda não carregados (acabaram de ser salvos) ficam guardados até chegarem do banco
  state.ids = state.ids.filter(id => poolIds.has(id) || !S.cars.has(id));
  for (const c of pool.sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')))) if (!state.ids.includes(c._id)) state.ids.push(c._id);
  for (const id of [...state.picked]) if (S.cars.has(id) && !poolIds.has(id)) state.picked.delete(id);
  const visiveis = state.ids.filter(id => poolIds.has(id));
  if (!pool.length) return opts.combo
    ? h('div', { class: 'muted small' }, 'Nenhum carro de repasse disponível no estoque. Use "Combo com carros novos" acima.')
    : h('div', { class: 'empty' }, h('h2', null, 'Nenhum carro de repasse disponível'), h('p', null, 'Cadastre carros no estoque de Repasse para montar a lista.'), h('button', { class: 'btn accent', onclick: () => { S.estoque = 'repasse'; novoCarro(); } }, '+ Novo carro'));
  const all = state.picked.size === pool.length;
  return h('div', { class: 'stack' },
    opts.selectAll !== false ? h('label', { class: 'row', style: 'cursor:pointer;font-weight:600' },
      h('input', { type: 'checkbox', checked: all, style: 'width:22px;height:22px', onchange: e => { if (e.target.checked) pool.forEach(c => state.picked.add(c._id)); else state.picked.clear(); onChange(); } }),
      `Selecionar todos os disponíveis (${pool.length})`) : null,
    h('div', { class: 'stack', style: 'gap:6px' }, visiveis.map(id => {
      const c = S.cars.get(id), i = state.ids.indexOf(id);
      const marcar = v => { v ? state.picked.add(id) : state.picked.delete(id); onChange(); };
      // clicar em qualquer parte do item marca/desmarca (menos nas setas de ordem e na própria caixinha)
      return h('div', { class: 'pick' + (state.picked.has(id) ? ' on' : ''), style: 'cursor:pointer',
          onclick: e => { if (e.target.closest('input, button, a, .mv')) return; marcar(!state.picked.has(id)); } },
        h('input', { type: 'checkbox', checked: state.picked.has(id), 'aria-label': 'Incluir ' + titulo(c), onchange: e => marcar(e.target.checked) }),
        thumbFor(c),
        h('div', { style: 'min-width:0' }, h('div', { style: 'font-weight:600' }, titulo(c)), h('div', { class: 'small muted' }, [c.versao, c.ano, fmtN(c.preco)].filter(Boolean).join(' · ')), h('div', { class: 'chips' }, chipsFor(c))),
        h('div', { class: 'mv' },
          h('button', { 'aria-label': 'Subir', disabled: i === 0 ? true : null, onclick: () => { [state.ids[i - 1], state.ids[i]] = [state.ids[i], state.ids[i - 1]]; onChange(); } }, '▲'),
          h('button', { 'aria-label': 'Descer', disabled: i === state.ids.length - 1 ? true : null, onclick: () => { [state.ids[i + 1], state.ids[i]] = [state.ids[i], state.ids[i + 1]]; onChange(); } }, '▼')));
    })));
}
// Depois de copiar a lista: registra no histórico de cada carro e desconta a etiqueta (REDUZIU)
async function registrarLista(cars) {
  for (const c of cars) {
    const patch = { historico: comHistorico(c, `Incluído na lista de disponíveis de ${hoje()}` + ((c.reduzirRestante || 0) > 0 ? ' com (REDUZIU)' : '')) };
    if ((c.reduzirRestante || 0) > 0) patch.reduzirRestante = c.reduzirRestante - 1;
    try { await atualizar(c._id, patch); } catch {}
  }
}
function vLista() {
  const st = S.lista;
  const right = h('div', { class: 'card stack painel-fixo' });   // rola sozinha, sem depender da lista da esquerda
  const left = h('div');
  const refresh = () => {
    left.replaceChildren(seletor(st, refresh));
    const cars = st.ids.filter(id => st.picked.has(id)).map(id => S.cars.get(id)).filter(c => c && disponivel(c) && !c.soCombo);
    const txt = cars.length ? textoLista(cars) : '';
    fill(right,
      h('h3', null, `Prévia (${cars.length} ${cars.length === 1 ? 'carro' : 'carros'})`),
      // Tocar no texto copia, igual ao botão (e conta para a etiqueta (REDUZIU))
      cars.length ? bubble(txt, 'Lista', () => registrarLista(cars)) : h('div', { class: 'muted' }, 'Marque os carros para montar a lista.'),
      cars.length ? h('div', { class: 'muted small' }, 'Toque no texto para copiar.') : null,
      h('button', { class: 'btn primary block', disabled: cars.length ? null : true, onclick: async () => {
        await copyText(txt, 'Lista');
        registrarLista(cars);
      } }, 'Copiar lista'),
      h('div', { class: 'muted small' }, 'A etiqueta (REDUZIU) sai sozinha depois de aparecer em 2 listas copiadas.'));
  };
  refresh();
  return h('div', { class: 'stack' }, h('div', null, h('h1', null, 'Lista de disponíveis'), h('div', { class: 'muted small' }, 'Só carros de repasse disponíveis. Use ▲▼ para mudar a ordem.')), h('div', { class: 'split' }, left, right));
}
// Registro da tela
TELAS.lista = vLista;
