// CARRU Anúncios · Telas: Combos (lista de combos, página do combo e cadastro do combo).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Dados do combo ----------
// Combo no banco (coleção "combos"): { titulo, valor, ids: [carros, na ordem do texto], status: 'aberto'|'vendido',
//   textoManual (texto do combo editado à mão), textoManualValor, criadoEm, atualizadoEm, ...dados da venda }
const carrosDoCombo = cb => ((cb && cb.ids) || []).map(id => S.cars.get(id)).filter(Boolean);
// Carros que entram no texto: os que estão no estoque (num combo já vendido, todos)
const carrosNoTexto = cb => carrosDoCombo(cb).filter(c => ativo(c) && (cb.status === 'vendido' || (c.status || 'disponivel') !== 'vendido'));
const temTextoManual = cb => !!String((cb && cb.textoManual) || '').trim();
const textoDoCombo = cb => temTextoManual(cb) ? String(cb.textoManual) : textoCombo(carrosNoTexto(cb), cb.titulo, cb.valor);
const combosDoCarro = id => [...S.combos.values()].filter(cb => cb.status !== 'vendido' && (cb.ids || []).includes(id));
// Valor do combo: o promocional informado (cb.valor) ou, em branco, a soma dos preços dos carros
const somaDoCombo = cb => carrosNoTexto(cb).reduce((a, c) => a + (parseNum(c.preco) || 0), 0);
const valorDoCombo = cb => parseNum(cb && cb.valor) || somaDoCombo(cb);
const nomeCombo = cb => 'Combo ' + (String((cb && cb.titulo) || '').trim() || 'sem título');
async function salvarComboDoc(id, patch) {
  const data = JSON.parse(JSON.stringify(Object.assign({}, patch, { atualizadoEm: nowISO() })));
  if (id) { await S.db.collection('combos').doc(id).update(data); Object.assign(S.combos.get(id) || {}, data); return id; }
  data.criadoEm = data.atualizadoEm;
  const ref = S.db.collection('combos').doc(); await ref.set(data);
  if (!S.combos.has(ref.id)) S.combos.set(ref.id, Object.assign({ _id: ref.id }, data));
  return ref.id;
}
// Põe um carro no combo (no fim da lista) e registra no histórico do carro
async function adicionarAoCombo(comboId, carId) {
  const cb = S.combos.get(comboId); if (!cb) return;
  if ((cb.ids || []).includes(carId)) return;
  await salvarComboDoc(comboId, { ids: (cb.ids || []).concat(carId) });
  const c = S.cars.get(carId);
  if (c) { try { await atualizar(carId, { historico: comHistorico(c, `Incluído no ${nomeCombo(cb)}`) }); } catch {} }
}
// Carro mudou no cadastro: os combos com texto editado à mão que têm este carro levam junto os valores novos
async function atualizarCombosManuais(carId, pares, precoAntes, precoDepois) {
  for (const cb of combosDoCarro(carId)) {
    if (!temTextoManual(cb)) continue;
    const todos = pares.slice(), patch = {};
    // a soma dos preços (valor do combo sem promoção, ou o "de" da promoção) também muda
    const pa = parseNum(precoAntes) || 0, pd = parseNum(precoDepois) || 0;
    if (pa !== pd) {
      const somaNova = carrosNoTexto(cb).reduce((a, c) => a + (c._id === carId ? pd : (parseNum(c.preco) || 0)), 0), somaAntiga = somaNova - pd + pa;
      if (somaAntiga && somaNova) todos.push([fmtR(somaAntiga), fmtR(somaNova)], [fmtN(somaAntiga), fmtN(somaNova)]);
      if (!parseNum(cb.valor)) patch.textoManualValor = somaNova;
    }
    const r = RG.trocarValores(cb.textoManual, todos);
    if (r.trocados.length) { try { await salvarComboDoc(cb._id, Object.assign(patch, { textoManual: r.texto })); } catch {} }
  }
}

// ---------- Tela: lista de combos ----------
function cardCombo(cb) {
  const cars = carrosNoTexto(cb), vendido = cb.status === 'vendido';
  const capa = cars.find(c => (c.fotos || []).length) || cars[0] || { marca: 'Combo' };
  return h('div', { class: 'car-card' },
    h('button', { class: 'car', onclick: () => go('comboDet', { comboId: cb._id }) },
      thumbFor(capa),
      h('div', { style: 'min-width:0' },
        h('div', { class: 'name' }, nomeCombo(cb)),
        h('div', { class: 'sub' }, cars.length ? cars.map(titulo).join(' · ') : 'Nenhum carro ainda'),
        h('div', { class: 'price' }, valorDoCombo(cb) ? fmtR(valorDoCombo(cb)) : 'Sem valor'),
        h('div', { class: 'chips' },
          h('span', { class: 'chip' }, `${cars.length} ${cars.length === 1 ? 'carro' : 'carros'}`),
          vendido ? h('span', { class: 'chip bad' }, 'Vendido') : null,
          parseNum(cb.valor) && parseNum(cb.valor) < somaDoCombo(cb) ? h('span', { class: 'chip good' }, 'Promoção') : null,
          temTextoManual(cb) ? h('span', { class: 'chip' }, 'Texto editado') : null))),
    cars.length
      ? h('button', { class: 'btn primary quick', onclick: () => copyText(textoDoCombo(cb), 'Combo') }, 'Copiar combo')
      : h('button', { class: 'btn quick', onclick: () => go('comboDet', { comboId: cb._id }) }, '+ Adicionar carros'));
}
function vCombos() {
  const filtro = S.filtroCombo || 'abertos';
  const todos = [...S.combos.values()];
  let list = filtro === 'abertos' ? todos.filter(x => x.status !== 'vendido') : filtro === 'vendidos' ? todos.filter(x => x.status === 'vendido') : todos;
  list.sort((a, b) => String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || '')));
  const abertos = todos.filter(x => x.status !== 'vendido').length;
  // Carros "só vende junto" (não aparecem no Repasse): todos os que estão no estoque, com o combo em que estão
  const soCombo = [...S.cars.values()].filter(c => c.soCombo && noEstoqueCombo(c))
    .sort((a, b) => (combosDoCarro(a._id).length - combosDoCarro(b._id).length) || String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')));
  const soltos = soCombo.filter(c => !combosDoCarro(c._id).length);
  const marcados = S.soltosMarcados = new Set([...(S.soltosMarcados || [])].filter(id => soltos.some(c => c._id === id)));
  return h('div', { class: 'stack' },
    h('div', { class: 'pagehead' },
      h('div', null, h('h1', null, 'Combos'),
        h('div', { class: 'muted small' }, (abertos ? `${abertos} ${abertos === 1 ? 'combo' : 'combos'} em aberto` : 'Nenhum combo em aberto') + ' · textos para os grupos de lojistas')),
      h('button', { class: 'btn accent', onclick: () => abrirFormCombo(null) }, '+ Cadastrar combo')),
    h('div', { class: 'toolbar' },
      h('div', { class: 'field' }, h('select', { 'aria-label': 'Filtrar combos', onchange: e => { S.filtroCombo = e.target.value; render(); } },
        ...[['abertos', 'Em aberto'], ['vendidos', 'Vendidos'], ['todos', 'Todos']].map(([v, l]) => h('option', { value: v, selected: filtro === v ? 'selected' : null }, l))))),
    list.length ? h('div', { class: 'cars' }, list.map(cardCombo)) :
      h('div', { class: 'empty' },
        h('h2', null, filtro === 'vendidos' ? 'Nenhum combo vendido' : 'Nenhum combo aqui ainda'),
        h('p', null, 'Cadastre o combo com o título e o valor, depois os carros, um por um, com o mesmo cadastro do repasse.'),
        filtro === 'vendidos' ? null : h('button', { class: 'btn accent', onclick: () => abrirFormCombo(null) }, '+ Cadastrar o primeiro combo')),
    soCombo.length ? secaoSoCombo(soCombo, soltos, marcados) : null);
}
// Estoque de um combo: no estoque e ainda não vendido (reservado também entra)
const noEstoqueCombo = c => ativo(c) && (c.status || 'disponivel') !== 'vendido';
// Seção com os carros "só para combo": marque os que estão fora de um combo e junte num combo novo ou num que já existe
function secaoSoCombo(soCombo, soltos, marcados) {
  const n = marcados.size;
  const abertos = [...S.combos.values()].filter(cb => cb.status !== 'vendido');
  const ids = () => soltos.filter(c => marcados.has(c._id)).map(c => c._id);
  return h('section', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, `Carros só para combo (${soCombo.length})`),
      soltos.length > 1 ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => { S.soltosMarcados = n === soltos.length ? new Set() : new Set(soltos.map(c => c._id)); render(); } }, n === soltos.length ? 'Desmarcar todos' : 'Marcar todos') : null),
    h('div', { class: 'muted small' }, soltos.length ? 'Estes carros não aparecem no Repasse. Marque os que estão fora de um combo e junte num combo.' : 'Todos já estão em algum combo. Toque no carro para abrir.'),
    h('div', { class: 'stack', style: 'gap:6px' }, soCombo.map(c => {
      const em = combosDoCarro(c._id), info = h('div', { style: 'min-width:0' },
        h('div', { style: 'font-weight:600' }, titulo(c)),
        h('div', { class: 'small muted' }, [c.versao, c.ano, c.preco ? fmtR(c.preco) : 'sem preço'].filter(Boolean).join(' · ')),
        h('div', { class: 'chips' }, em.length ? em.map(cb => h('span', { class: 'chip' }, 'No ' + nomeCombo(cb))) : h('span', { class: 'chip warn' }, 'Fora de combo'),
          (c.status || 'disponivel') === 'reservado' ? h('span', { class: 'chip' }, 'Reservado') : null));
      if (em.length) return h('button', { class: 'pick sem-marcar', type: 'button', style: 'cursor:pointer;text-align:left;width:100%', onclick: () => go('comboDet', { comboId: em[0]._id }) }, thumbFor(c), info, h('span', { class: 'small muted' }, 'Ver combo ›'));
      const cx = h('input', { type: 'checkbox', checked: marcados.has(c._id) ? true : null, 'aria-label': 'Marcar ' + titulo(c), onchange: e => { e.target.checked ? marcados.add(c._id) : marcados.delete(c._id); render(); } });
      return h('label', { class: 'pick' + (marcados.has(c._id) ? ' on' : ''), style: 'cursor:pointer' }, cx, thumbFor(c), info,
        h('button', { class: 'btn small', type: 'button', onclick: e => { e.preventDefault(); editarCarro(c._id); } }, 'Editar'));
    })),
    soltos.length ? h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', disabled: n ? null : true, onclick: () => abrirFormCombo(null, ids()) }, n ? `Juntar ${n} em um combo novo` : 'Marque os carros para juntar'),
      abertos.length ? h('button', { class: 'btn', type: 'button', disabled: n ? null : true, onclick: () => porEmComboExistente(ids(), abertos) }, 'Pôr num combo que já existe') : null) : null);
}
// Janela: escolher o combo aberto que recebe os carros marcados
function porEmComboExistente(ids, abertos) {
  const close = () => ov.remove();
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) close(); } },
    h('div', { class: 'dialog stack', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escolher o combo', style: 'max-height:calc(100dvh - 32px);overflow:auto' },
      h('h2', null, ids.length === 1 ? 'Pôr o carro em qual combo?' : `Pôr os ${ids.length} carros em qual combo?`),
      h('div', { class: 'stack', style: 'gap:6px' }, abertos.map(cb => h('button', { class: 'btn', type: 'button', style: 'justify-content:space-between;text-align:left', onclick: async e => {
        e.currentTarget.disabled = true;
        try { for (const id of ids) await adicionarAoCombo(cb._id, id); S.soltosMarcados = new Set(); close(); toast(ids.length === 1 ? 'Carro colocado no combo' : 'Carros colocados no combo'); go('comboDet', { comboId: cb._id }); }
        catch (er) { toast(dbErro(er)); e.currentTarget.disabled = false; }
      } }, h('span', null, nomeCombo(cb)), h('span', { class: 'small muted' }, (n => `${n} ${n === 1 ? 'carro' : 'carros'}`)(carrosNoTexto(cb).length) + (valorDoCombo(cb) ? ' · ' + fmtR(valorDoCombo(cb)) : ''))))),
      h('div', { class: 'actions end' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar'))));
  document.body.append(ov);
}

// ---------- Tela: página do combo ----------
function vComboDet() {
  const cb = S.combos.get(S.comboId);
  if (!cb) return h('div', { class: 'empty' }, h('h2', null, 'Combo não encontrado'), h('button', { class: 'btn', onclick: () => go('combo') }, 'Voltar aos combos'));
  const vendido = cb.status === 'vendido';
  const todos = carrosDoCombo(cb), noTexto = carrosNoTexto(cb);
  const txt = textoDoCombo(cb), manual = temTextoManual(cb);
  const soma = noTexto.reduce((a, c) => a + (parseNum(c.preco) || 0), 0), somaF = noTexto.reduce((a, c) => a + (parseNum(c.fipe) || 0), 0);
  const valorAtual = valorDoCombo(cb), promo = parseNum(cb.valor) && soma && parseNum(cb.valor) < soma;
  const valorMudou = manual && parseNum(cb.textoManualValor) != null && parseNum(cb.textoManualValor) !== valorAtual;
  const ids = (cb.ids || []).slice();
  const mover = async (i, d) => { const j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; try { await salvarComboDoc(cb._id, { ids }); render(); } catch (e) { toast(dbErro(e)); } };
  const tirar = async c => {
    if (!await confirmBox('Tirar do combo?', `${titulo(c)} sai deste combo.` + (c.soCombo ? ' Como ele só vende junto, fica na lista "fora de um combo" até entrar em outro.' : ' Ele continua no estoque.'), 'Tirar do combo')) return;
    try { await salvarComboDoc(cb._id, { ids: ids.filter(x => x !== c._id) }); try { await atualizar(c._id, { historico: comHistorico(c, `Retirado do ${nomeCombo(cb)}`) }); } catch {} toast('Carro retirado do combo'); render(); } catch (e) { toast(dbErro(e)); }
  };

  // ---- carros do combo ----
  const listaCarros = h('section', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, `Carros do combo (${todos.length})`)),
    todos.length ? h('div', { class: 'stack', style: 'gap:6px' }, todos.map(c => {
      const i = ids.indexOf(c._id), fora = !noTexto.includes(c);
      return h('div', { class: 'pick sem-marcar', style: 'cursor:pointer', onclick: e => { if (e.target.closest('button')) return; go('carro', { carId: c._id, tab: null }); } },
        thumbFor(c),
        h('div', { style: 'min-width:0' },
          h('div', { style: 'font-weight:600' }, `${i + 1}) ${titulo(c)}`),
          h('div', { class: 'small muted' }, [c.versao, c.ano, c.km != null && c.km !== '' ? fmtN(c.km) + ' km' : '', c.preco ? fmtR(c.preco) : 'sem preço'].filter(Boolean).join(' · ')),
          h('div', { class: 'chips' }, chipsFor(c), fora ? h('span', { class: 'chip warn' }, 'Fora do texto') : null),
          String((c.textos && c.textos.resumoCurto) || '').trim() ? h('div', { class: 'small' }, '“' + String(c.textos.resumoCurto).trim() + '”') : h('div', { class: 'small muted' }, 'Sem frase curta (toque em Editar para escrever)'),
          vendido ? null : h('button', { class: 'btn small', type: 'button', style: 'margin-top:6px', onclick: () => editarCarro(c._id) }, 'Editar')),
        vendido ? null : h('div', { class: 'mv' },
          h('button', { 'aria-label': 'Subir', disabled: i <= 0 ? true : null, onclick: () => mover(i, -1) }, '▲'),
          h('button', { 'aria-label': 'Descer', disabled: i >= ids.length - 1 ? true : null, onclick: () => mover(i, 1) }, '▼'),
          h('button', { 'aria-label': 'Tirar do combo', title: 'Tirar do combo', onclick: () => tirar(c) }, '✕')));
    })) : h('div', { class: 'muted' }, 'Nenhum carro ainda. Toque em "+ Adicionar mais um carro".'),
    vendido ? null : h('div', { class: 'actions' },
      h('button', { class: 'btn primary', onclick: () => { S.novoTipo = 'carro'; novoCarro({ soCombo: true, returnTo: { combo: cb._id } }); } }, todos.length ? '+ Adicionar mais um carro' : '+ Cadastrar o 1º carro'),
      h('button', { class: 'btn', onclick: () => escolherDoEstoque(cb) }, 'Escolher do estoque')),
    vendido ? null : h('div', { class: 'muted small' }, 'Cada carro tem o mesmo cadastro do repasse. "Editar" muda preço, FIPE, km, versão e a frase curta que vai no combo. A ordem aqui é a ordem no texto.'));

  // ---- texto do combo ----
  const b = h('button', { class: 'btn' }, 'Gerar outra versão');
  b.onclick = () => regenCombo(cb, b);
  if (S.writing === 'combo' + cb._id) { b.disabled = true; b.textContent = S.comboProgresso || 'Escrevendo...'; }
  const podeCopiar = noTexto.length;
  const textoBox = h('div', { class: 'card stack', style: 'position:sticky;top:80px' },
    h('h3', null, 'Texto do combo'),
    h('button', { class: 'btn primary block', disabled: podeCopiar ? null : true, onclick: () => copyText(txt, 'Combo') }, 'Copiar combo'),
    !noTexto.length ? h('div', { class: 'notice warn' }, 'Adicione os carros do combo.') : null,
    manual ? h('div', { class: 'notice ' + (valorMudou ? 'warn' : 'good') + ' small' },
      h('div', null, valorMudou ? `Texto editado à mão. O valor do combo mudou para ${fmtR(valorAtual)}, mas não achei o valor antigo (${fmtR(cb.textoManualValor)}) no texto: confira.` : 'Texto editado à mão. Quando você muda o valor do combo ou preço, km e outros dados dos carros, o app troca esses valores no texto; carros novos no combo só entram ao voltar ao automático.'),
      h('div', { class: 'actions', style: 'margin-top:8px' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
        if (!await confirmBox('Voltar ao texto automático?', 'O texto editado à mão é descartado e o combo volta a ser montado com os carros e o valor.', 'Voltar ao automático')) return;
        try { await salvarComboDoc(cb._id, { textoManual: null, textoManualValor: null }); toast('Texto automático de volta'); render(); } catch (er) { toast(dbErro(er)); }
      } }, 'Voltar ao automático'))) : null,
    noTexto.length ? caixaTexto({ id: 'combo-' + cb._id, texto: txt, label: 'Combo',
      dica: 'Pode mudar tudo. Os números do valor e dos carros se atualizam sozinhos quando estão escritos como o app escreve (ex.: 83.500).',
      aoSalvar: async v => {
        v = String(v || '').replace(/\s+$/, '');
        if (v.trim() === txt.trim()) return;
        const auto = !v.trim() || v.trim() === textoCombo(noTexto, cb.titulo, cb.valor).trim();
        try { await salvarComboDoc(cb._id, auto ? { textoManual: null, textoManualValor: null } : { textoManual: v, textoManualValor: valorAtual }); toast('Texto do combo salvo'); render(); } catch (er) { toast(dbErro(er)); }
      } }) : null,
    vendido || !noTexto.length ? null : h('div', { class: 'field' }, h('label', { for: 't-ajuste-combo' }, 'Pedir ajuste à IA (opcional)'),
      h('input', { id: 't-ajuste-combo', type: 'text', value: S.ajusteIA || '', placeholder: 'Ex.: mais animado, destacar que estão prontos', oninput: e => { S.ajusteIA = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); b.click(); } } })),
    vendido || !noTexto.length ? null : h('div', { class: 'actions' }, b),
    vendido || !noTexto.length ? null : h('div', { class: 'muted small' }, 'A IA reescreve a frase curta de cada carro do combo (e o texto do anúncio dele), seguindo o seu pedido e só com as informações dos carros.' + (manual ? ' A versão nova substitui o texto editado à mão.' : '')),
    S.falhaTexto && S.falhaTexto.chave === 'combo' + cb._id && S.writing !== 'combo' + cb._id ? h('div', { class: 'notice bad', role: 'status' }, h('b', null, 'Não consegui escrever o texto agora. '), S.falhaTexto.m) : null);

  return h('div', { class: 'stack' },
    h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => go('combo') }, '← Combos'),
    h('div', { class: 'split' },
      h('div', { class: 'stack' },
        h('div', null,
          h('div', { class: 'muted small' }, `Combo · ${noTexto.length} ${noTexto.length === 1 ? 'carro' : 'carros'}`),
          h('h1', null, nomeCombo(cb)),
          h('div', { class: 'chips' }, vendido ? h('span', { class: 'chip bad' }, 'Vendido') : null)),
        h('dl', { class: 'kv' },
          h('dt', null, 'Valor do combo'), h('dd', null, valorAtual ? fmtR(valorAtual) + (promo ? ` · promoção, ${fmtR(soma - valorAtual)} abaixo da soma` : parseNum(cb.valor) ? (parseNum(cb.valor) > soma && soma ? ` · ${fmtR(cb.valor - soma)} acima da soma` : '') : ' · soma dos preços') : 'sem preço nos carros'),
          noTexto.length && parseNum(cb.valor) ? [h('dt', null, 'Soma dos preços'), h('dd', null, fmtR(soma))] : null,
          somaF ? [h('dt', null, 'Soma das FIPEs'), h('dd', null, fmtR(somaF))] : null,
          vendido && parseNum(cb.valorVendido) != null ? [h('dt', null, 'Vendido por'), h('dd', null, fmtR(cb.valorVendido))] : null,
          vendido && parseNum(cb.comissaoRecebida) != null ? [h('dt', null, 'Comissão recebida'), h('dd', null, fmtR(cb.comissaoRecebida))] : null),
        vendido ? null : h('div', { class: 'actions grid n' + (S.admin ? 3 : 2) },
          h('button', { class: 'btn', onclick: () => abrirFormCombo(cb) }, 'Editar título e valor'),
          h('button', { class: 'btn', onclick: () => venderCombo(cb) }, 'Vendido'),
          S.admin ? h('button', { class: 'btn danger', onclick: async () => {
            if (!await confirmBox('Apagar o combo?', 'Só o combo some. Os carros continuam cadastrados' + (todos.some(c => c.soCombo) ? ' (os que só vendem junto ficam na lista "fora de um combo").' : '.'), 'Apagar combo', true)) return;
            try { await S.db.collection('combos').doc(cb._id).delete(); S.combos.delete(cb._id); toast('Combo apagado'); go('combo'); } catch (e) { toast(dbErro(e)); }
          } }, 'Apagar') : null),
        listaCarros),
      textoBox));
}
// "Gerar outra versão": a IA reescreve o texto de cada carro do combo (fica salvo no carro também)
async function regenCombo(cb, btn) {
  if (!S.sample) { toast('IA indisponível aqui'); return; }
  if (S.writing) return;
  const cars = carrosNoTexto(cb); if (!cars.length) return;
  S.falhaTexto = null; S.writing = 'combo' + cb._id;
  const ajuste = S.ajusteIA || '';
  let feitos = 0;
  try {
    for (const c of cars) {
      S.comboProgresso = `Escrevendo ${feitos + 1} de ${cars.length}...`; btn.disabled = true; btn.textContent = S.comboProgresso;
      const r = await iaParagrafo(c, ajuste);
      if (!String(r.paragrafo || '').trim()) throw Object.assign(new Error('vazio'), { code: 'empty_completion' });
      const T = c.textos || {};
      await atualizar(c._id, { historico: comHistorico(c, `Nova versão do texto gerada pela IA no ${nomeCombo(cb)}`), textos: Object.assign({}, T, { paragrafo: String(r.paragrafo), resumoCurto: String(r.resumoCurto || T.resumoCurto || ''), grupoManual: null, grupoManualPreco: null }) });
      feitos++;
    }
    if (temTextoManual(cb)) await salvarComboDoc(cb._id, { textoManual: null, textoManualValor: null });
    S.ajusteIA = '';
    toast('Texto novo pronto');
  } catch (e) {
    const msg = e && e.code && !['invalid_argument', 'quota_exceeded'].includes(e.code) ? iaErro(e) : dbErro(e);
    S.falhaTexto = { chave: 'combo' + cb._id, m: msg + (feitos ? ` (${feitos} de ${cars.length} carros já foram reescritos)` : '') };
    toast(msg);
  }
  S.writing = null; S.comboProgresso = null;
  if (S.view === 'comboDet') render();
}
// Janela para escolher carros do estoque de repasse (inclusive os "só vende junto" que estão fora de combo)
function escolherDoEstoque(cb) {
  const pool = [...S.cars.values()].filter(c => noEstoqueCombo(c) && (c.estoque || 'repasse') === 'repasse' && !(cb.ids || []).includes(c._id) && !(c.soCombo && combosDoCarro(c._id).length))
    .sort((a, b) => String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || '')));
  const marcados = new Set();
  const close = () => ov.remove();
  const ok = h('button', { type: 'button', class: 'btn primary', disabled: true }, 'Adicionar');
  const atualizaOk = () => { ok.disabled = !marcados.size; ok.textContent = marcados.size ? `Adicionar ${marcados.size}` : 'Adicionar'; };
  ok.onclick = async () => {
    ok.disabled = true;
    try { for (const id of marcados) await adicionarAoCombo(cb._id, id); toast(marcados.size === 1 ? 'Carro adicionado ao combo' : 'Carros adicionados ao combo'); close(); render(); }
    catch (e) { toast(dbErro(e)); ok.disabled = false; }
  };
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) close(); } },
    h('div', { class: 'dialog stack', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escolher carros do estoque', style: 'max-height:calc(100dvh - 32px);overflow:auto' },
      h('h2', null, 'Escolher do estoque'),
      pool.length ? h('div', { class: 'stack', style: 'gap:6px' }, pool.map(c => {
        const cx = h('input', { type: 'checkbox', 'aria-label': 'Incluir ' + titulo(c), onchange: e => { e.target.checked ? marcados.add(c._id) : marcados.delete(c._id); linha.classList.toggle('on', e.target.checked); atualizaOk(); } });
        const linha = h('label', { class: 'pick', style: 'cursor:pointer' }, cx, thumbFor(c),
          h('div', { style: 'min-width:0' }, h('div', { style: 'font-weight:600' }, titulo(c)), h('div', { class: 'small muted' }, [c.versao, c.ano, c.preco ? fmtR(c.preco) : ''].filter(Boolean).join(' · ')), h('div', { class: 'chips' }, chipsFor(c))));
        return linha;
      })) : h('div', { class: 'muted' }, 'Nenhum carro de repasse disponível fora deste combo.'),
      h('div', { class: 'actions end' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar'), ok)));
  document.body.append(ov);
}
// Venda do combo: valor e comissão divididos entre os carros na proporção do preço pedido de cada um
async function venderCombo(cb) {
  const cars = carrosNoTexto(cb).filter(noEstoqueCombo);
  if (!cars.length) { toast('Os carros deste combo não estão mais disponíveis'); return; }
  const comCombinada = cars.filter(c => parseNum(c.comissao) != null);
  const venda = await vendaBox(null, { combo: nomeCombo(cb), valor: valorDoCombo(cb) || null, comissao: comCombinada.length ? comCombinada.reduce((a, c) => a + parseNum(c.comissao), 0) : null });
  if (!venda) return;
  try {
    const totalPedido = cars.reduce((a, c) => a + (parseNum(c.preco) || 0), 0);
    const peso = c => totalPedido ? (parseNum(c.preco) || 0) / totalPedido : 1 / cars.length;
    let resto = venda.valorVenda, restoCom = venda.comissao;
    for (const [i, c] of cars.entries()) {
      const ultimo = i === cars.length - 1;
      const parte = ultimo ? resto : Math.round(venda.valorVenda * peso(c));
      const parteCom = venda.comissao == null ? null : ultimo ? restoCom : Math.round(venda.comissao * peso(c));
      resto -= parte; if (parteCom != null) restoCom -= parteCom;
      const destCarro = parteCom == null ? [] : RG.escalarDestinos(venda.destinos, parteCom);   // mesma divisão entre contas, na parte deste carro
      const patch = Object.assign({ status: 'vendido', vendidoEm: nowISO(), vendidoPorFora: false, valorVenda: parte, comissaoRecebida: parteCom, compradorId: venda.compradorId || null, comprador: venda.comprador || null,
        historico: comHistorico(c, `Vendido no ${nomeCombo(cb)} (combo por ${fmtN(venda.valorVenda)}, parte deste carro ${fmtN(parte)}` + (parteCom != null ? `, comissão ${fmtN(parteCom)}` : '') + ')') }, destinosNoCarro({ destinos: destCarro }));
      await atualizar(c._id, patch);
      registrarMov('venda', Object.assign({}, c, patch), { valorVenda: parte, comissao: parteCom, combo: cb.titulo || 'Combo', destinos: destCarro });
    }
    await salvarComboDoc(cb._id, { status: 'vendido', vendidoEm: nowISO(), ids: cars.map(c => c._id), valorVendido: venda.valorVenda, comissaoRecebida: venda.comissao, comissaoDestinos: venda.destinos || [], compradorId: venda.compradorId || null, comprador: venda.comprador ? venda.comprador.nome : '' });
    toast('Combo marcado como vendido');
    render();
  } catch (e) { toast(dbErro(e)); }
}

// ---------- Tela: cadastro do combo (título e valor) ----------
function abrirFormCombo(cb, ids) {
  S.comboDraft = { id: cb ? cb._id : null, titulo: cb ? (cb.titulo || '') : '', valor: cb && parseNum(cb.valor) ? fmtN(cb.valor) : '', ids: cb ? null : (ids || []), busy: false };
  go('comboForm');
}
function vComboForm() {
  const F = S.comboDraft;
  if (!F) return h('div', { class: 'empty' }, h('h2', null, 'Nada para editar'), h('button', { class: 'btn', onclick: () => go('combo') }, 'Voltar aos combos'));
  const salvar = async () => {
    const valor = parseNum(F.valor);
    if (!String(F.titulo).trim()) { toast('Informe o título do combo'); return; }
    F.busy = true; render();
    try {
      if (F.id) {
        const cb = S.combos.get(F.id) || {};
        const patch = { titulo: String(F.titulo).trim(), valor };
        // texto editado à mão: leva junto o valor novo
        const antes = valorDoCombo(cb), depois = valor || somaDoCombo(cb);
        if (temTextoManual(cb) && antes && depois && antes !== depois) {
          const r = RG.trocarValores(cb.textoManual, [[fmtR(antes), fmtR(depois)], [fmtN(antes), fmtN(depois)]]);
          if (r.trocados.length) { patch.textoManual = r.texto; patch.textoManualValor = depois; }
        }
        await salvarComboDoc(F.id, patch);
        S.comboDraft = null; toast('Combo salvo'); history.back();
      } else {
        const juntos = (F.ids || []).filter(x => S.cars.has(x));
        const id = await salvarComboDoc(null, { titulo: String(F.titulo).trim(), valor, ids: [], status: 'aberto' });
        for (const x of juntos) await adicionarAoCombo(id, x);
        S.comboDraft = null; S.soltosMarcados = new Set();
        go('comboDet', { comboId: id }, { replace: true });
        if (juntos.length) toast('Combo criado com os carros escolhidos');
        else { toast('Combo criado. Agora cadastre o 1º carro.'); S.novoTipo = 'carro'; novoCarro({ soCombo: true, returnTo: { combo: id } }); }
      }
    } catch (e) { F.busy = false; toast(dbErro(e)); render(); }
  };
  return h('div', { class: 'stack' },
    h('div', null, h('h1', null, F.id ? 'Editar combo' : 'Cadastrar combo'),
      h('div', { class: 'muted small' }, F.id ? 'Título e valor do combo. Os carros se editam na página do combo.' : (F.ids || []).length ? 'Título e valor do combo. Os carros marcados já entram nele; depois dá para pôr mais na página do combo.' : 'Primeiro o título e o valor. Depois você cadastra os carros, um por um, com o mesmo cadastro do repasse, e usa "+ Adicionar mais um carro" para os próximos.')),
    h('form', { class: 'card stack', onsubmit: e => { e.preventDefault(); salvar(); } },
      h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('label', { for: 'cf-titulo' }, 'Título do combo'),
          h('input', { id: 'cf-titulo', type: 'text', value: F.titulo, placeholder: 'Ex.: CARROS BARATOS', oninput: e => { F.titulo = e.target.value; } }),
          h('div', { class: 'muted small' }, 'Aparece como "COMBO ESPECIAL ' + (up(F.titulo).trim() || 'CARROS BARATOS') + '. OPORTUNIDADE!"')),
        h('div', { class: 'field' }, h('label', { for: 'cf-valor' }, 'Valor promocional (R$, opcional)'),
          h('input', { id: 'cf-valor', type: 'text', inputmode: 'numeric', value: F.valor, placeholder: 'Em branco: soma dos preços', oninput: e => { F.valor = e.target.value; }, onblur: e => { const v = parseNum(e.target.value); if (v != null) { F.valor = fmtN(v); e.target.value = F.valor; } } }),
          h('div', { class: 'muted small' }, 'Em branco, o combo vale a soma dos preços dos carros (e acompanha quando um preço muda). Informe um valor menor para fazer promoção: o texto mostra "de soma por apenas valor".'))),
      (F.ids || []).length ? h('div', { class: 'stack', style: 'gap:6px' }, h('div', { class: 'small muted' }, `Carros que entram no combo (${F.ids.length}):`),
        F.ids.map(x => S.cars.get(x)).filter(Boolean).map(c => h('div', { class: 'pick sem-marcar' }, thumbFor(c), h('div', { style: 'min-width:0' }, h('div', { style: 'font-weight:600' }, titulo(c)), h('div', { class: 'small muted' }, [c.versao, c.ano, c.preco ? fmtR(c.preco) : 'sem preço'].filter(Boolean).join(' · '))), h('span')))) : null,
      h('div', { class: 'actions end' },
        h('button', { type: 'button', class: 'btn', onclick: () => { S.comboDraft = null; history.back(); } }, 'Cancelar'),
        h('button', { type: 'submit', class: 'btn primary', disabled: F.busy ? true : null }, F.busy ? 'Salvando...' : F.id ? 'Salvar combo' : (F.ids || []).length ? 'Criar o combo' : 'Salvar e cadastrar o 1º carro'))));
}

// Registro das telas
TELAS.combo = vCombos;
TELAS.comboDet = vComboDet;
TELAS.comboForm = vComboForm;
