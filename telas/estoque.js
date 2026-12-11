// CARRU Anúncios · Tela: Estoque (Repasse e Loja).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Tela: Estoque ----------
function thumbFor(c, cls) {
  const id = (c.fotos || [])[0];
  if (id) return h('img', { class: cls || 'thumb', src: blobUrl(id), alt: '', loading: 'lazy', onerror: e => { e.target.replaceWith(h('div', { class: cls || 'thumb' }, 'sem foto')); } });
  return h('div', { class: cls || 'thumb', 'aria-hidden': 'true' }, (c.marca || '?').slice(0, 2).toUpperCase());
}
function chipsFor(c) {
  const out = [];
  if (ehMoto(c)) out.push(h('span', { class: 'chip moto' }, 'Moto'));
  const st = c.status || 'disponivel';
  if (st === 'vendido') out.push(h('span', { class: 'chip bad' }, c.vendidoPorFora ? 'Vendido por fora' : 'Vendido'));
  else if (st === 'reservado') out.push(h('span', { class: 'chip warn' }, 'Reservado'));
  if (mostraMargem(c)) out.push(h('span', { class: 'chip margin' }, 'Margem R$ ' + fmtN(margem(c).valor)));
  if (c.soCombo) out.push(h('span', { class: 'chip warn' }, 'Só em combo'));
  if ((c.reduzirRestante || 0) > 0) out.push(h('span', { class: 'chip good' }, 'Reduziu'));
  if (c.estoque === 'loja' && (c.promoDe || c.promoObs)) out.push(h('span', { class: 'chip good' }, 'Promoção'));
  for (const t of (c.tags || []).slice(0, 2)) out.push(h('span', { class: 'chip' }, t));
  return out;
}
function textoPrincipal(c) {
  if (c.estoque === 'loja') { const d = c.textos && c.textos.catalogoDesc; return d ? { txt: comPreco(d, c), label: 'Descrição do catálogo' } : null; }
  return { txt: textoGrupo(c), label: 'Anúncio' };
}
function cardCarro(c) {
  const tp = textoPrincipal(c);
  return h('div', { class: 'car-card' },
    h('button', { class: 'car', onclick: () => go('carro', { carId: c._id, tab: null }) },
      thumbFor(c),
      h('div', { style: 'min-width:0' },
        h('div', { class: 'name' }, titulo(c)),
        h('div', { class: 'sub' }, [c.versao, c.ano, c.km != null && c.km !== '' ? fmtN(c.km) + ' km' : ''].filter(Boolean).join(' · ')),
        h('div', { class: 'price' }, c.preco ? fmtR(c.preco) : 'Sem preço'),
        RG.nomeProprietario(donoDoCarro(c)) ? h('div', { class: 'sub' }, 'Proprietário: ' + RG.nomeProprietario(donoDoCarro(c))) : null,
        h('div', { class: 'chips' }, chipsFor(c)))),
    c.soCombo ? h('button', { class: 'btn quick', onclick: () => go('combo') }, 'Ver combos') :
    tp ? h('button', { class: 'btn primary quick', onclick: () => { copyText(tp.txt, tp.label); registrarCopia(c); } }, c.estoque === 'loja' ? 'Copiar catálogo' : 'Copiar anúncio')
       : h('button', { class: 'btn quick', onclick: () => go('carro', { carId: c._id, tab: null, autoCatalogo: true }) }, 'Escrever catálogo com IA'));
}
function vEstoque() {
  const q = S.busca.trim().toLowerCase();
  // Carros "só vende junto" ficam só na aba Combos
  const doEstoque = c => ativo(c) && (c.estoque || 'repasse') === S.estoque && !c.soCombo;
  let list = [...S.cars.values()].filter(doEstoque);
  const tipoF = S.filtroTipo || 'todos';
  const temMotos = tipoF !== 'todos' || [...S.cars.values()].some(c => doEstoque(c) && ehMoto(c));
  if (tipoF !== 'todos') list = list.filter(c => nomeTipo(c) === tipoF);
  if (S.filtroStatus === 'ativos') list = list.filter(c => (c.status || 'disponivel') !== 'vendido');
  else if (S.filtroStatus !== 'todos') list = list.filter(c => (c.status || 'disponivel') === S.filtroStatus);
  if (q) list = list.filter(c => [c.marca, c.modelo, c.versao, c.ano, c.cor, c.cidade].join(' ').toLowerCase().includes(q) || (c.placa && RG.normalizarPlaca(q).length >= 3 && c.placa.includes(RG.normalizarPlaca(q))) || (RG.nomeProprietario(donoDoCarro(c)) && RG.proprietarioCombina(donoDoCarro(c), q)) || (RG.nomeProprietario(compradorDoCarro(c)) && RG.proprietarioCombina(compradorDoCarro(c), q)));
  list.sort((a, b) => String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || '')));
  const disp = [...S.cars.values()].filter(c => doEstoque(c) && disponivel(c));
  const nMotos = disp.filter(ehMoto).length, nCarros = disp.length - nMotos;
  const resumoQtd = [nCarros ? `${nCarros} ${nCarros === 1 ? 'carro' : 'carros'}` : '', nMotos ? `${nMotos} ${nMotos === 1 ? 'moto' : 'motos'}` : ''].filter(Boolean).join(' e ') || 'nenhum veículo';

  const busca = h('input', { type: 'search', id: 'busca', placeholder: 'Buscar modelo, marca, cor, placa, proprietário...', value: S.busca, 'aria-label': 'Buscar no estoque',
    oninput: e => { S.busca = e.target.value; const pos = e.target.selectionStart; render(); const el = document.getElementById('busca'); el.focus(); el.setSelectionRange(pos, pos); } });
  return h('div', { class: 'stack' },
    S.estoque === 'loja' && typeof abaLoja === 'function' ? abaLoja('carros') : null,
    h('div', { class: 'pagehead' },
      h('div', null,
        h('h1', null, S.estoque === 'loja' ? 'Loja / Catálogo' : 'Repasse'),
        h('div', { class: 'muted small' }, (disp.length ? `${resumoQtd} ${disp.length === 1 ? 'disponível' : 'disponíveis'}` : 'Nenhum veículo disponível') + ' · ' + (S.estoque === 'loja' ? 'textos para catálogo do WhatsApp e Instagram' : 'textos para os grupos de lojistas'))),
      // um botão só: carro ou moto se escolhe no topo do cadastro
      h('button', { class: 'btn accent', onclick: () => { S.novoTipo = 'carro'; novoCarro(); } }, '+ Cadastrar')),
    h('div', { class: 'toolbar' + (temMotos ? ' com-tipo' : '') },
      h('div', { class: 'field' }, busca),
      // Carros / Motos: só aparece quando há moto neste estoque (ou o filtro já está ligado)
      temMotos ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Filtrar por tipo de veículo' },
        ...[['todos', 'Todos'], ['carro', 'Carros'], ['moto', 'Motos']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(tipoF === v), onclick: () => { S.filtroTipo = v; render(); } }, l))) : null,
      h('div', { class: 'field' }, h('select', { id: 'filtro', 'aria-label': 'Filtrar por situação', onchange: e => { S.filtroStatus = e.target.value; render(); } },
        ...[['ativos', 'Disponíveis e reservados'], ['disponivel', 'Só disponíveis'], ['reservado', 'Só reservados'], ['vendido', 'Vendidos'], ['todos', 'Todos']].map(([v, l]) => h('option', { value: v, selected: S.filtroStatus === v ? 'selected' : null }, l))))),
    list.length ? h('div', { class: 'cars' }, list.map(cardCarro)) :
      h('div', { class: 'empty' },
        h('h2', null, q || tipoF !== 'todos' ? `Nenhum${tipoF === 'moto' ? 'a moto encontrada' : tipoF === 'carro' ? ' carro encontrado' : ' veículo encontrado'}` : 'Nenhum veículo aqui ainda'),
        h('p', null, q ? 'Tente outra palavra na busca.' : S.estoque === 'loja'
          ? 'Cadastre um carro da loja: dite a descrição, a IA preenche os campos e escreve o texto do catálogo e do Instagram.'
          : 'Cadastre um carro de repasse: dite a descrição, a IA preenche os campos e monta o anúncio do grupo.'),
        q ? null : h('button', { class: 'btn accent', onclick: () => { S.novoTipo = 'carro'; novoCarro(); } }, '+ Cadastrar o primeiro veículo')));
}

function micButton(target, onFail) {
  if (!S.dictation) return null;
  const d = S.dictation;
  const on = d.active && d.active() && S.dictTarget && S.dictTarget.id === target.id;
  return h('button', { class: 'btn mic' + (on ? ' on' : ''), type: 'button', onclick: () => {
    if (d.active()) { d.stop().catch(() => {}); return; }
    S.dictTarget = target;
    d.start().catch(err => { if (err && err.code !== 'stopped' && err.code !== 'dismissed') onFail(); });
  } }, on ? '■ Parar ditado' : '● Ditar');
}

// Registro da tela
TELAS.estoque = vEstoque;
