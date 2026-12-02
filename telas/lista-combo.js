// CARRU Anúncios · Telas: Lista e Combo.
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
  const right = h('div', { class: 'card stack', style: 'position:sticky;top:80px' });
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
function vCombo() {
  const st = S.combo;
  const right = h('div', { class: 'card stack', style: 'position:sticky;top:80px' });
  const left = h('div');
  const tituloIn = h('input', { id: 'combo-titulo', type: 'text', value: st.titulo, oninput: e => { st.titulo = e.target.value; refreshPreview(); } });
  const valorIn = h('input', { id: 'combo-valor', type: 'text', inputmode: 'numeric', value: st.valor, placeholder: '83.500', oninput: e => { st.valor = e.target.value; refreshPreview(); } });
  const refreshPreview = () => {
    const cars = st.ids.filter(id => st.picked.has(id)).map(id => S.cars.get(id)).filter(c => c && disponivel(c));
    const soma = cars.reduce((a, c) => a + (parseNum(c.preco) || 0), 0), somaF = cars.reduce((a, c) => a + (parseNum(c.fipe) || 0), 0);
    const txt = cars.length ? textoCombo(cars, st.titulo, st.valor) : '';
    const focused = document.activeElement, caret = focused && focused.selectionStart;
    fill(right,
      h('div', { class: 'grid2' }, h('div', { class: 'field' }, h('label', { for: 'combo-titulo' }, 'Título do combo'), tituloIn), h('div', { class: 'field' }, h('label', { for: 'combo-valor' }, 'Valor do combo (R$)'), valorIn)),
      cars.length ? h('div', { class: 'muted small' }, `Referência: soma dos preços ${fmtN(soma)} · soma das FIPEs ${fmtN(somaF)}`) : null,
      h('h3', null, `Prévia (${cars.length} ${cars.length === 1 ? 'carro' : 'carros'})`),
      cars.length < 2 ? h('div', { class: 'muted' }, 'Marque pelo menos 2 carros para montar o combo.') : parseNum(st.valor) ? bubble(txt, 'Combo', () => registrarCombo()) : bubble(txt),
      cars.length >= 2 && parseNum(st.valor) ? h('div', { class: 'muted small' }, 'Toque no texto para copiar.') : null,
      cars.length >= 2 && !parseNum(st.valor) ? h('div', { class: 'notice warn' }, 'Informe o valor do combo.') : null,
      h('button', { class: 'btn primary block', disabled: cars.length >= 2 && parseNum(st.valor) ? null : true, onclick: async () => {
        await copyText(txt, 'Combo');
        registrarCombo();
      } }, 'Copiar combo'));
    // Depois de copiar o combo (botão ou toque no texto): salva o combo e registra no histórico dos carros
    async function registrarCombo() {
      await salvarCombo(st, cars);
      for (const c of cars) { try { await atualizar(c._id, { historico: comHistorico(c, `Incluído no combo "${st.titulo}" por ${fmtN(parseNum(st.valor))} (${hoje()})`) }); } catch {} }
    }
    if (focused === tituloIn || focused === valorIn) { focused.focus(); try { focused.setSelectionRange(caret, caret); } catch {} }
  };
  const refresh = () => { fill(left, h('h3', { style: 'margin-bottom:8px' }, 'Carros do combo'), seletor(st, refresh, { selectAll: false, combo: true })); refreshPreview(); };
  refresh();
  return h('div', { class: 'stack' },
    h('div', { class: 'pagehead' },
      h('div', null, h('h1', null, 'Combos'), h('div', { class: 'muted small' }, 'Monte com carros do estoque ou com carros novos que o cliente só vende junto.')),
      h('button', { class: 'btn', onclick: () => { S.combo = novoComboState(); render(); } }, 'Começar combo do zero')),
    combosSalvos(),
    comboNovoBox(),
    st.docId ? h('div', { class: 'notice info' }, `Editando o combo salvo "${st.titulo}". Copiar atualiza o combo salvo.`) : null,
    h('div', { class: 'split' }, left, right));
}
function novoComboState() { return { ids: [], picked: new Set(), titulo: 'CARROS BARATOS', valor: '', docId: null, novo: { texto: '', busy: false, msg: null, carros: null } }; }
async function salvarCombo(st, cars) {
  const data = { titulo: st.titulo, valor: parseNum(st.valor), ids: cars.map(c => c._id), status: 'aberto', atualizadoEm: nowISO() };
  try {
    if (st.docId) await S.db.collection('combos').doc(st.docId).update(data);
    else { data.criadoEm = data.atualizadoEm; const ref = S.db.collection('combos').doc(); await ref.set(data); st.docId = ref.id; }
  } catch (e) { toast(dbErro(e)); }
}
function combosSalvos() {
  const list = [...S.combos.values()].sort((a, b) => String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || '')));
  if (!list.length) return null;
  const abertos = list.filter(x => x.status !== 'vendido'), vendidos = list.filter(x => x.status === 'vendido');
  const linha = cb => {
    const cars = (cb.ids || []).map(id => S.cars.get(id)).filter(Boolean);
    return h('div', { class: 'rowcard notimg' },
      h('div', { style: 'min-width:0' },
        h('div', { style: 'font-weight:600' }, `${cb.titulo || 'Combo'} · ${fmtN(cb.valor)}`),
        h('div', { class: 'small muted' }, cars.map(titulo).join(', ') || 'Carros removidos'),
        cb.status === 'vendido' ? h('div', { class: 'chips' }, h('span', { class: 'chip bad' }, 'Vendido')) : null),
      h('div', { class: 'actions' },
        cb.status !== 'vendido' ? h('button', { class: 'btn', onclick: () => {
          const st = novoComboState(); st.docId = cb._id; st.titulo = cb.titulo || ''; st.valor = cb.valor ? fmtN(cb.valor) : '';
          st.ids = (cb.ids || []).slice(); st.picked = new Set(cb.ids || []); S.combo = st; render(); window.scrollTo(0, 0);
        } }, 'Abrir') : null,
        cb.status !== 'vendido' ? h('button', { class: 'btn', onclick: async () => {
          if (!cars.length) { toast('Os carros deste combo não estão mais no estoque'); return; }
          // comissão do combo vem sugerida pela soma das comissões combinadas dos carros
          const comCombinada = cars.filter(c => parseNum(c.comissao) != null);
          const venda = await vendaBox(null, { combo: cb.titulo || 'Combo', valor: parseNum(cb.valor), comissao: comCombinada.length ? comCombinada.reduce((a, c) => a + parseNum(c.comissao), 0) : null });
          if (!venda) return;
          try {
            // divide o valor e a comissão do combo entre os carros, na proporção do preço pedido de cada um
            const totalPedido = cars.reduce((a, c) => a + (parseNum(c.preco) || 0), 0);
            const peso = c => totalPedido ? (parseNum(c.preco) || 0) / totalPedido : 1 / cars.length;
            let resto = venda.valorVenda, restoCom = venda.comissao;
            for (const [i, c] of cars.entries()) {
              const ultimo = i === cars.length - 1;
              const parte = ultimo ? resto : Math.round(venda.valorVenda * peso(c));
              const parteCom = venda.comissao == null ? null : ultimo ? restoCom : Math.round(venda.comissao * peso(c));
              resto -= parte; if (parteCom != null) restoCom -= parteCom;
              const destCarro = parteCom == null ? [] : RG.escalarDestinos(venda.destinos, parteCom);   // mesma divisão entre contas, na parte deste carro
              const patch = Object.assign({ status: 'vendido', vendidoEm: nowISO(), valorVenda: parte, comissaoRecebida: parteCom, compradorId: venda.compradorId || null, comprador: venda.comprador || null,
                historico: comHistorico(c, `Vendido no combo "${cb.titulo}" (combo por ${fmtN(venda.valorVenda)}, parte deste carro ${fmtN(parte)}` + (parteCom != null ? `, comissão ${fmtN(parteCom)}` : '') + ')') }, destinosNoCarro({ destinos: destCarro }));
              await atualizar(c._id, patch);
              registrarMov('venda', Object.assign({}, c, patch), { valorVenda: parte, comissao: parteCom, combo: cb.titulo || 'Combo', destinos: destCarro });
            }
            await S.db.collection('combos').doc(cb._id).update({ status: 'vendido', vendidoEm: nowISO(), valorVendido: venda.valorVenda, comissaoRecebida: venda.comissao, comissaoDestinos: venda.destinos || [], compradorId: venda.compradorId || null, comprador: venda.comprador ? venda.comprador.nome : '' });
            if (S.combo.docId === cb._id) S.combo = novoComboState();
            toast('Combo marcado como vendido');
          } catch (e) { toast(dbErro(e)); }
        } }, 'Vendido') : null,
        S.admin ? h('button', { class: 'btn danger', 'aria-label': 'Apagar combo salvo', onclick: async () => {
          if (!await confirmBox('Apagar combo salvo?', 'Só o combo salvo some. Os carros continuam no estoque.', 'Apagar', true)) return;
          try { await S.db.collection('combos').doc(cb._id).delete(); if (S.combo.docId === cb._id) S.combo = novoComboState(); toast('Combo apagado'); } catch (e) { toast(dbErro(e)); }
        } }, 'Apagar') : null));
  };
  return h('section', { class: 'card stack' },
    h('h3', null, `Combos salvos (${abertos.length} em aberto)`),
    h('div', { class: 'stack', style: 'gap:6px' }, abertos.map(linha)),
    vendidos.length ? h('details', null, h('summary', { class: 'small' }, `Vendidos (${vendidos.length})`), h('div', { class: 'stack', style: 'gap:6px;margin-top:8px' }, vendidos.map(linha))) : null);
}
async function iaCombo(desc) {
  const { texto, mapa } = mascarar(desc);
  const prompt = `Um revendedor descreveu um COMBO de carros de repasse (vários carros vendidos juntos para lojistas). Separe cada carro.

Descrição:
"""${texto}"""

Responda APENAS com JSON:
{"titulo": string curta para "COMBO ESPECIAL ___" (ex.: "CARROS BARATOS", "SUVs") ou null, "valor": marcador do valor do combo inteiro ou null,
 "carros": [{"marca": string, "modelo": string, "versao": string, "ano": string, "km": número, "cambio": um de ${JSON.stringify(CAMBIOS)}, "combustivel": um de ${JSON.stringify(COMBUST)}, "cor": string, "cidade": string, "estadoGeral": "otimo"|"bom"|"regular"|"ruim", "fipe": marcador ou null, "preco": marcador ou null, "vendeLojaPor": marcador ou null, "pontosFortes": [strings], "problemas": [strings], "resumoCurto": string, "paragrafo": string}]}
${INSTR_MARCADOR}
Use null para o que não foi dito. resumoCurto: 1 frase para o combo, só com fatos ditos, sem valores (ex.: "Carro pronto, sem detalhe para fazer.").
${regrasParagrafo()}`;
  const r = (await S.sample.json(prompt, { cache: false })) || {};
  r.valor = desmascarar(r.valor, mapa);
  if (Array.isArray(r.carros)) for (const x of r.carros) if (x) {
    for (const k of ['fipe', 'preco', 'vendeLojaPor']) x[k] = desmascarar(x[k], mapa);
    RG.corrigirCamposIA(x, ['paragrafo', 'resumoCurto', 'pontosFortes', 'problemas', 'cor']);
  }
  return r;
}
function comboNovoBox() {
  const st = S.combo, N = st.novo || (st.novo = { texto: '', busy: false, msg: null, carros: null });
  const ta = h('textarea', { id: 'combo-desc', rows: 4, value: N.texto, placeholder: 'Ex.: Combo de 3 carros baratos. Fiesta SE 1.0 2014 mecânico, 90 mil km, FIPE 32 mil, vende na loja por 38.900, pronto. Peugeot 408 Allure 2014... Palio Weekend Trekking 2009... Valor do combo 83.500.', oninput: e => { N.texto = e.target.value; } });
  const mic = micButton({ id: 'combo-desc', get: () => N.texto, set: v => { N.texto = v; } }, () => { N.msg = { t: 'warn', m: 'O ditado não está disponível aqui. Use o microfone do teclado do celular.' }; render(); });
  const separar = h('button', { class: 'btn primary', disabled: N.busy || !S.sample ? true : null, onclick: async () => {
    if (!N.texto.trim()) { N.msg = { t: 'warn', m: 'Descreva os carros do combo primeiro.' }; render(); return; }
    N.busy = true; N.msg = { t: 'info', m: 'Separando os carros... pode levar até 1 minuto.' }; render();
    try {
      const r = await iaCombo(N.texto);
      const carros = (r && Array.isArray(r.carros) ? r.carros : []).map(x => {
        const o = {};
        for (const k of ['marca', 'modelo', 'versao', 'ano', 'cambio', 'combustivel', 'cor', 'cidade', 'resumoCurto', 'paragrafo']) o[k] = x && x[k] != null ? String(x[k]) : '';
        for (const k of ['km', 'fipe', 'preco', 'vendeLojaPor']) o[k] = parseNum(x && x[k]) ?? '';
        o.estadoGeral = x && ESTADOS[x.estadoGeral] ? x.estadoGeral : '';
        o.pontosFortes = Array.isArray(x && x.pontosFortes) ? x.pontosFortes.map(String) : [];
        o.problemas = Array.isArray(x && x.problemas) ? x.problemas.map(String) : [];
        return o;
      });
      if (!carros.length) throw { code: 'invalid_json' };
      N.carros = carros;
      if (r.titulo) st.titulo = String(r.titulo);
      if (r.valor) st.valor = fmtN(parseNum(r.valor));
      N.msg = { t: 'good', m: `Encontrei ${carros.length} ${carros.length === 1 ? 'carro' : 'carros'}. Confira e salve.` };
    } catch (e) { N.msg = { t: 'bad', m: iaErro(e) }; }
    N.busy = false; render();
  } }, N.busy ? 'Separando...' : 'Separar carros com IA');

  let revisao = null;
  if (N.carros) {
    const campo = (o, k, label, num) => h('div', { class: 'field' }, h('label', null, label),
      h('input', { type: 'text', inputmode: num ? 'numeric' : null, value: num ? fmtN(o[k]) : o[k], oninput: e => { o[k] = num ? (parseNum(e.target.value) ?? '') : e.target.value; } }));
    revisao = h('div', { class: 'stack' },
      N.carros.map((o, i) => h('div', { class: 'card stack', style: 'padding:12px' },
        h('div', { class: 'spread' }, h('b', null, `${i + 1}) ${[o.marca, o.modelo].filter(Boolean).join(' ') || 'Carro'}`),
          h('button', { class: 'btn ghost', onclick: () => { N.carros.splice(i, 1); render(); } }, 'Remover')),
        h('div', { class: 'grid2' },
          campo(o, 'marca', 'Marca'), campo(o, 'modelo', 'Modelo'), campo(o, 'versao', 'Versão'), campo(o, 'ano', 'Ano'),
          campo(o, 'km', 'KM', true), h('div', { class: 'field' }, h('label', null, 'Câmbio'), h('select', { onchange: e => { o.cambio = e.target.value; } }, h('option', { value: '' }, '—'), CAMBIOS.map(v => h('option', { value: v, selected: o.cambio === v ? 'selected' : null }, v)))),
          campo(o, 'fipe', 'FIPE (R$)', true), campo(o, 'vendeLojaPor', 'Vende na loja por (R$)', true),
          h('div', { class: 'field' }, h('label', null, 'Estado geral'), h('select', { onchange: e => { o.estadoGeral = e.target.value; } }, h('option', { value: '' }, '—'), Object.entries(ESTADOS).map(([v, l]) => h('option', { value: v, selected: o.estadoGeral === v ? 'selected' : null }, l))))),
        campo(o, 'resumoCurto', 'Frase no combo'))),
      h('div', { class: 'actions end' },
        h('button', { class: 'btn', onclick: () => { N.carros = null; N.msg = null; render(); } }, 'Descartar'),
        h('button', { class: 'btn primary', disabled: N.busy ? true : null, onclick: async () => {
          const falta = N.carros.findIndex(o => !o.marca || !o.modelo || !o.ano);
          if (falta >= 0) { N.msg = { t: 'bad', m: `Preencha marca, modelo e ano do carro ${falta + 1}.` }; render(); return; }
          N.busy = true; render();
          const novos = [];
          try {
            for (const o of N.carros) {
              const data = Object.assign(blankCar(), o, { estoque: 'repasse', soCombo: true, status: 'disponivel',
                textos: { paragrafo: o.paragrafo || '', resumoCurto: o.resumoCurto || '' }, descricao: N.texto,
                historicoPreco: o.preco ? [{ de: null, para: o.preco, em: nowISO() }] : [],
                historico: [evt('Cadastrado para combo (só vende junto)')] });
              delete data.paragrafo; delete data.resumoCurto;
              novos.push(await salvarCarro(null, data));
            }
            st.ids = novos.concat(st.ids.filter(id => !novos.includes(id)));
            novos.forEach(id => st.picked.add(id));
            st.novo = { texto: '', busy: false, msg: { t: 'good', m: `${novos.length} carros salvos e marcados no combo. Confira o valor e copie.` }, carros: null };
          } catch (e) { N.busy = false; N.msg = { t: 'bad', m: dbErro(e) + (novos.length ? ` (${novos.length} já foram salvos)` : '') }; }
          render();
        } }, N.busy ? 'Salvando...' : `Salvar ${N.carros.length} ${N.carros.length === 1 ? 'carro' : 'carros'} e montar combo`)));
  }
  return h('section', { class: 'card stack' },
    h('h3', null, 'Combo com carros novos'),
    h('div', { class: 'muted small' }, 'Para quando o cliente só quer vender os carros juntos. Descreva todos de uma vez que a IA separa cada carro, ou cadastre um por um.'),
    h('div', { class: 'field' }, h('label', { for: 'combo-desc', class: 'sr' }, 'Descrição do combo'), ta),
    h('div', { class: 'actions' }, mic, separar,
      h('button', { class: 'btn', onclick: () => novoCarro({ soCombo: true, returnTo: 'combo' }) }, '+ Carro para o combo')),
    !S.sample ? h('div', { class: 'notice info' }, 'IA indisponível aqui: use "+ Carro para o combo".') : null,
    N.msg ? h('div', { class: 'notice ' + N.msg.t, role: 'status' }, N.msg.m) : null,
    revisao);
}

// Registro da tela
TELAS.lista = vLista;
TELAS.combo = vCombo;
