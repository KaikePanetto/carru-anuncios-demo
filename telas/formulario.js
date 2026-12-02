// CARRU Anúncios · Tela: Novo / Editar carro.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Tela: Novo / Editar ----------
function blankCar() {
  return { estoque: S.estoque, status: 'disponivel', marca: '', modelo: '', versao: '', ano: '', km: '', combustivel: '', cambio: '', cor: '', cidade: '',
    estadoGeral: '', pontosFortes: [], problemas: [], descricao: '', fipe: '', preco: '', vendeLojaPor: '', margemModo: 'auto', tags: [],
    promoDe: '', promoObs: '', obsInterna: '', fichaConferida: false, fotos: [], textos: {}, historicoPreco: [], reduzirRestante: 0, soCombo: false, proprietario: null, proprietarioId: null };
}
function novoCarro(opts = {}) {
  const data = blankCar();
  if (opts.soCombo) { data.estoque = 'repasse'; data.soCombo = true; }
  S.draft = { id: null, data, aiFields: new Set(), novasFotos: [], busy: false, msg: null, returnTo: opts.returnTo || null };
  go('novo');
}
function editarCarro(id) {
  const c = S.cars.get(id); if (!c) return;
  const data = JSON.parse(JSON.stringify(c)); delete data._id;
  S.draft = { id, data: Object.assign(blankCar(), data), aiFields: new Set(), novasFotos: [], busy: false, msg: null, precoOriginal: c.preco, original: JSON.parse(JSON.stringify(data)) };
  go('editar');
}
let dictUnsub = [];
function vForm() {
  const D = S.draft; if (!D) { go('estoque'); return h('div'); }
  const c = D.data;
  const isLoja = c.estoque === 'loja';
  const set = (k, v) => { c[k] = v; D.aiFields.delete(k); };
  const fld = (k, label, opts = {}) => {
    const cls = 'field' + (D.aiFields.has(k) ? ' ai' : '') + (opts.req && D.tentouSalvar && !String(c[k] ?? '').trim() ? ' missing' : '');
    let input;
    if (opts.select) input = h('select', { id: 'f-' + k, onchange: e => { set(k, e.target.value); refreshMargem(); } },
      h('option', { value: '' }, '—'), ...opts.select.map(o => Array.isArray(o) ? h('option', { value: o[0], selected: c[k] === o[0] ? 'selected' : null }, o[1]) : h('option', { value: o, selected: c[k] === o ? 'selected' : null }, o)));
    else if (opts.area) input = h('textarea', { id: 'f-' + k, rows: opts.rows || 3, value: Array.isArray(c[k]) ? c[k].join('\n') : (c[k] ?? ''), placeholder: opts.ph || '',
      oninput: e => set(k, opts.list ? e.target.value.split('\n').map(s => s.trim()).filter(Boolean) : e.target.value) });
    else input = h('input', { id: 'f-' + k, type: 'text', inputmode: opts.num ? 'numeric' : null, value: opts.num ? (c[k] === '' || c[k] == null ? '' : fmtN(c[k])) : (Array.isArray(c[k]) ? c[k].join(', ') : (c[k] ?? '')), placeholder: opts.ph || '',
      oninput: e => { set(k, opts.list ? e.target.value.split(',').map(s => s.trim()).filter(Boolean) : opts.num ? (parseNum(e.target.value) ?? '') : e.target.value); if (opts.num) refreshMargem(); },
      onblur: e => { if (opts.num && c[k] !== '') e.target.value = fmtN(c[k]); } });
    return h('div', { class: cls }, h('label', { for: 'f-' + k }, label + (opts.req ? ' *' : '')), input, opts.hint ? h('div', { class: 'muted small' }, opts.hint) : null);
  };

  // descrição + IA + ditado
  const desc = h('textarea', { id: 'f-descricao', rows: 5, value: c.descricao, placeholder: isLoja ? 'Ex.: Nivus Comfortline 200 TSI 2021, 44.500 km, único dono, revisões na concessionária, 4 pneus novos, 91.990' : 'Ex.: Corolla XEI 2019, 80 mil km, automático, prata, em Vila Velha. Estrutura boa, banco de couro gasto, pneus bons. FIPE 105 mil, quero 95 mil.',
    oninput: e => { c.descricao = e.target.value; } });
  const aiBtn = h('button', { class: 'btn primary', disabled: D.busy || !S.sample ? true : null, onclick: async () => {
    if (!c.descricao.trim()) { D.msg = { t: 'warn', m: 'Escreva ou dite a descrição do carro primeiro.' }; render(); return; }
    D.busy = true; D.msg = { t: 'info', m: 'Preenchendo... a IA está lendo a descrição.' }; render();
    try {
      const r = await iaPreencher(c.descricao, c.estoque);
      const keys = ['marca', 'modelo', 'versao', 'ano', 'km', 'combustivel', 'cambio', 'cor', 'cidade', 'estadoGeral', 'pontosFortes', 'problemas', 'fipe', 'preco', 'vendeLojaPor', 'tags'];
      for (const k of keys) {
        let v = r && r[k];
        if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
        if (['km', 'fipe', 'preco', 'vendeLojaPor'].includes(k)) { v = parseNum(v); if (v == null) continue; }
        if (Array.isArray(v)) v = v.map(String); else if (typeof v !== 'number') v = String(v);
        if (k === 'estadoGeral' && !ESTADOS[v]) continue;
        c[k] = v; D.aiFields.add(k);
      }
      c.textos = c.textos || {};
      if (r && r.paragrafo) { c.textos.paragrafo = String(r.paragrafo); D.aiFields.add('paragrafo'); }
      if (r && r.resumoCurto) { c.textos.resumoCurto = String(r.resumoCurto); D.aiFields.add('resumoCurto'); }
      D.msg = { t: 'good', m: 'Pronto. Confira os campos destacados em amarelo antes de salvar.' };
    } catch (e) { D.msg = { t: 'bad', m: iaErro(e) }; }
    D.busy = false; render();
  } }, D.busy ? 'Preenchendo...' : 'Preencher com IA');

  const mic = micButton({ id: 'f-descricao', get: () => c.descricao, set: v => { c.descricao = v; } }, () => { D.msg = { t: 'warn', m: 'O ditado não está disponível aqui. Use o microfone do teclado do celular.' }; render(); });

  // fotos
  const fotosBox = h('div', { class: 'stack' });
  const renderFotos = () => {
    fill(fotosBox,
      h('div', { class: 'spread' }, h('h3', null, `Fotos (${c.fotos.length}/${MAX_FOTOS})`),
        S.assets ? h('label', { class: 'btn' + (c.fotos.length >= MAX_FOTOS ? ' disabled' : '') }, '+ Adicionar fotos',
          h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, disabled: c.fotos.length >= MAX_FOTOS ? true : null, onchange: e => enviarFotos([...e.target.files]) })) : null),
      !S.assets ? h('div', { class: 'notice info' }, 'Envio de fotos indisponível agora. Verifique a internet.') : null,
      c.fotos.length ? h('div', { class: 'photos' }, c.fotos.map((id, i) => h('div', { class: 'photo' },
        h('img', { src: blobUrl(id), alt: `Foto ${i + 1}`, loading: 'lazy' }),
        i === 0 ? h('span', { class: 'cover' }, 'CAPA') : null,
        h('div', { class: 'ops' },
          i > 0 ? h('button', { type: 'button', title: 'Usar como capa', 'aria-label': 'Usar como capa', onclick: () => { c.fotos.splice(i, 1); c.fotos.unshift(id); renderFotos(); } }, 'Capa') : null,
          i > 0 ? h('button', { type: 'button', 'aria-label': 'Mover para a esquerda', onclick: () => { [c.fotos[i - 1], c.fotos[i]] = [c.fotos[i], c.fotos[i - 1]]; renderFotos(); } }, '←') : null,
          h('button', { type: 'button', 'aria-label': 'Remover foto', onclick: () => { c.fotos.splice(i, 1); D.removidas = (D.removidas || []).concat(id); renderFotos(); } }, '✕'))))) :
        h('div', { class: 'muted small' }, 'A primeira foto vira a capa do carro no estoque, na lista e no combo.'),
      D.fotoMsg ? h('div', { class: 'notice ' + D.fotoMsg.t }, D.fotoMsg.m) : null);
  };
  async function enviarFotos(files) {
    const livres = MAX_FOTOS - c.fotos.length;
    const lote = files.filter(f => f.type.startsWith('image/')).slice(0, livres);
    for (let i = 0; i < lote.length; i++) {
      D.fotoMsg = { t: 'info', m: `Enviando foto ${i + 1} de ${lote.length}...` }; renderFotos();
      try {
        const blob = await comprimir(lote[i]);
        const r = await S.assets.upload(blob, { type: 'image/jpeg' });
        c.fotos.push(r.id); D.novasFotos.push(r.id);
      } catch (e) {
        const code = e && e.code;
        D.fotoMsg = { t: 'bad', m: code === 'quota_or_state' ? 'O espaço de fotos acabou. Apague carros antigos da lixeira.' : code === 'rate_limited' ? 'Muitos envios seguidos. Espere um pouco e tente de novo.' : 'Não consegui enviar uma das fotos. Tente de novo.' };
        renderFotos(); return;
      }
    }
    D.fotoMsg = files.length > livres ? { t: 'warn', m: `Limite de ${MAX_FOTOS} fotos: ${files.length - livres} ficaram de fora.` } : { t: 'good', m: 'Fotos enviadas. Lembre de salvar o carro.' };
    renderFotos();
  }
  renderFotos();

  // margem
  const margemBox = h('div', { class: 'stack' });
  function refreshMargem() {
    if (isLoja) { margemBox.replaceChildren(); return; }
    const m = margem(c);
    fill(margemBox,
      h('h3', null, 'Margem'),
      h('div', { class: 'notice ' + (mostraMargem(c) ? 'good' : 'info') },
        m ? `${fmtR(m.valor)} · ${motivoMargem(c)}` : motivoMargem(c)),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Mostrar margem no anúncio' },
        ...[['auto', 'Automático'], ['sim', 'Mostrar'], ['nao', 'Não mostrar']].map(([v, l]) =>
          h('button', { type: 'button', 'aria-pressed': String((c.margemModo || 'auto') === v), onclick: () => { c.margemModo = v; refreshMargem(); } }, l))),
      h('div', { class: 'muted small' }, mostraMargem(c) ? 'A margem vai aparecer no anúncio e na lista.' : 'A margem não vai aparecer no anúncio.'));
  }
  refreshMargem();

  const salvar = async () => {
    D.tentouSalvar = true;
    const falta = ['marca', 'modelo', 'ano', 'preco'].filter(k => !String(c[k] ?? '').trim());
    if (c.km === '' || c.km == null) falta.push('km');
    if (!isLoja && !c.estadoGeral) falta.push('estadoGeral');
    if (!isLoja && !c.fipe) falta.push('fipe');
    if (falta.length) {
      const nomes = { marca: 'Marca', modelo: 'Modelo', ano: 'Ano', km: 'KM', preco: 'Preço', estadoGeral: 'Estado geral', fipe: 'FIPE' };
      D.msg = { t: 'bad', m: 'Preencha antes de salvar: ' + falta.map(k => nomes[k]).join(', ') + '.' }; render(); return;
    }
    // Proprietário (opcional): precisa do nome; grava no cadastro de proprietários e guarda uma cópia no carro
    const errosProp = RG.validarProprietario(c.proprietario);
    if (errosProp.length) { D.msg = { t: 'bad', m: errosProp.join('. ') + '.' }; toast(errosProp[0]); render(); return; }
    c.proprietario = RG.normalizarProprietario(c.proprietario);
    try {
      c.proprietarioId = c.proprietario ? await salvarProprietario(c.proprietario, c.proprietarioId) : null;
      if (c.proprietarioId) c.proprietario = RG.normalizarProprietario(S.proprietarios.get(c.proprietarioId));
    } catch (e) { toast(dbErro(e)); return; }
    // Mudou a situação para "Vendido" no formulário: pergunta o valor real da venda (vai para os relatórios)
    const stAntes = D.id ? ((D.original || {}).status || 'disponivel') : null, stDepois = c.status || 'disponivel';
    const vendeuAgora = stDepois === 'vendido' && stAntes !== 'vendido', desfezVenda = stAntes === 'vendido' && stDepois !== 'vendido';
    if (vendeuAgora) {
      const v = await vendaBox(c); if (!v) return;
      c.valorVenda = v.valorVenda; c.comissaoRecebida = v.comissao; Object.assign(c, destinosNoCarro(v)); if (v.custo != null) c.custo = v.custo; c.vendidoEm = nowISO();
    }
    if (desfezVenda) { c.vendidoEm = null; c.valorVenda = null; c.comissaoRecebida = null; Object.assign(c, destinosNoCarro(null)); }
    D.busy = true; render();
    try {
      const novoPreco = parseNum(c.preco), antigo = parseNum(D.precoOriginal);
      if (D.id && antigo && novoPreco && novoPreco !== antigo) {
        c.historicoPreco = (c.historicoPreco || []).concat({ de: antigo, para: novoPreco, em: nowISO() });
        if (novoPreco < antigo) c.reduzirRestante = 2; else c.reduzirRestante = 0;
      }
      // Carro novo da Loja com anúncio completo na descrição: vira o texto do catálogo do jeito que veio (sem IA)
      const textoPronto = !D.id && c.estoque === 'loja' && !(c.textos && c.textos.catalogoDesc) && RG.pareceTextoPronto(c.descricao);
      if (textoPronto) {
        const desc = RG.marcarValores(c.descricao.trim(), parseNum(c.preco), parseNum(c.fipe), parseNum(c.promoDe));
        c.textos = Object.assign({}, c.textos, { catalogoDesc: desc, instagram: desc, catalogoNome: [titulo(c), c.versao, c.ano].filter(Boolean).join(' ').slice(0, 60) });
      }
      if (!D.id) {
        c.historicoPreco = [{ de: null, para: novoPreco, em: nowISO() }];
        c.historico = [evt(`Cadastrado em ${c.estoque === 'loja' ? 'Loja' : 'Repasse'} por ${fmtR(novoPreco)}` + (c.fotos.length ? ` com ${c.fotos.length} ${c.fotos.length === 1 ? 'foto' : 'fotos'}` : ''))];
        if (textoPronto) c.historico.push(evt('Catálogo e Instagram: usado o texto enviado na descrição'));
      } else {
        const mud = diffHistorico(D.original || {}, c);
        if (mud.length) c.historico = comHistorico(c, ...mud);
      }
      if (c.status === 'vendido' && !c.vendidoEm) c.vendidoEm = nowISO();
      const id = await salvarCarro(D.id, c);
      const salvo = Object.assign(JSON.parse(JSON.stringify(c)), { _id: id, criadoEm: c.criadoEm || (D.id ? (S.cars.get(id) || {}).criadoEm : nowISO()) });
      if (!D.id) registrarMov('entrada', salvo);
      if (vendeuAgora) registrarMov('venda', salvo, { valorVenda: c.valorVenda, comissao: c.comissaoRecebida, custo: c.custo, destinos: c.comissaoDestinos || [] });
      if (desfezVenda) registrarMov('venda_desfeita', salvo);
      // Carro já vendido que ganhou ou trocou de proprietário: a venda passa a contar para ele nos relatórios
      if (D.id && !vendeuAgora && stDepois === 'vendido' && (c.proprietarioId || null) !== ((D.original || {}).proprietarioId || null)) donoNaVenda(id, c.proprietarioId);
      if (D.removidas && S.assets) for (const fid of D.removidas) S.assets.delete(fid).catch(() => {});
      const auto = c.estoque === 'loja' && !(c.textos && c.textos.catalogoDesc) && !!S.sample;
      const back = D.returnTo;
      S.draft = null; toast(textoPronto ? 'Carro salvo com o texto do catálogo que você mandou' : auto ? 'Carro salvo. Escrevendo o texto do catálogo...' : 'Carro salvo');
      // Volta para a tela de onde o formulário foi aberto, sem deixar o formulário no histórico.
      if (back === 'combo' && c.estoque === 'repasse') { S.combo.picked.add(id); history.back(); }
      else if (D.id) { S.tab = null; history.back(); }
      else go('carro', { carId: id, tab: null, autoCatalogo: auto }, { replace: true });
    } catch (e) { D.busy = false; D.msg = { t: 'bad', m: dbErro(e) }; render(); }
  };
  const cancelar = async () => {
    if (D.novasFotos.length && S.assets) for (const fid of D.novasFotos) S.assets.delete(fid).catch(() => {});
    S.draft = null;
    history.back();   // volta para a tela de onde o formulário foi aberto
  };

  const par = c.textos || (c.textos = {});
  return h('div', { class: 'stack' },
    h('h1', null, D.id ? 'Editar carro' : (isLoja ? 'Novo carro da loja' : 'Novo carro de repasse')),
    h('section', { class: 'stack' },
      h('h3', null, 'Este carro é para:'),
      h('div', { class: 'pick-type', role: 'group', 'aria-label': 'Estoque do carro' },
        h('button', { type: 'button', 'aria-pressed': String(!isLoja), onclick: () => { c.estoque = 'repasse'; go(S.view); } },
          h('b', null, 'Repasse'), h('span', { class: 'small muted' }, 'Venda para lojistas. Gera o anúncio do grupo, entra na lista e no combo.')),
        h('button', { type: 'button', 'aria-pressed': String(isLoja), onclick: () => { c.estoque = 'loja'; go(S.view); } },
          h('b', null, 'Loja / Catálogo'), h('span', { class: 'small muted' }, 'Venda ao cliente final. A IA escreve o texto do catálogo do WhatsApp e do Instagram.')))),
    h('section', { class: 'card stack' },
      h('h3', null, '1. Descreva o carro'),
      h('div', { class: 'muted small' }, 'Fale ou escreva do seu jeito: modelo, ano, km, o que tem de bom e de problema, FIPE e preço.'),
      h('div', { class: 'field' }, h('label', { for: 'f-descricao', class: 'sr' }, 'Descrição do carro'), desc),
      h('div', { class: 'actions' }, mic, aiBtn),
      !S.sample ? h('div', { class: 'notice info' }, 'IA indisponível nesta visualização: preencha os campos abaixo à mão.') : null,
      D.msg ? h('div', { class: 'notice ' + D.msg.t, role: 'status' }, D.msg.m) : null),
    h('section', { class: 'card stack' }, fotosBox),
    h('section', { class: 'card stack' },
      h('h3', null, '2. Confira os dados'),
      h('div', { class: 'grid2' },
        fld('marca', 'Marca', { req: true, ph: 'Toyota' }), fld('modelo', 'Modelo', { req: true, ph: 'Corolla' }), fld('versao', 'Versão', { ph: 'XEI 2.0 aut.' }),
        fld('ano', 'Ano', { req: true, ph: '2019 ou 2010/11' }), fld('km', 'KM', { req: true, num: true, ph: '80.000' }), fld('cor', 'Cor'),
        fld('cambio', 'Câmbio', { select: CAMBIOS }), fld('combustivel', 'Combustível', { select: COMBUST }), fld('cidade', 'Cidade', { ph: 'Vila Velha' }),
        fld('fipe', 'FIPE (R$)', { num: true, req: !isLoja, ph: '105.000' }), fld('preco', isLoja ? 'Preço (R$)' : 'Preço pedido (R$)', { req: true, num: true, ph: '95.000' }),
        isLoja ? null : fld('estadoGeral', 'Estado geral', { req: true, select: Object.entries(ESTADOS) }),
        isLoja ? null : fld('vendeLojaPor', 'Vende na loja por (R$)', { num: true }),
        fld('comissao', 'Comissão combinada (R$)', { num: true, ph: '2.500', hint: 'Quanto a CARRU recebe ao vender este carro. Vem preenchida na venda e pode ser ajustada. Só aparece nos relatórios.' }),
        fld('custo', 'Custo do carro (R$, opcional)', { num: true, ph: '80.000', hint: 'Só se a CARRU pagou ou investiu no carro. Só aparece nos relatórios; nunca vai para anúncios nem para a IA.' })),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => buscarFipe(c, v => { c.fipe = v; D.aiFields.delete('fipe'); render(); }) }, 'Buscar FIPE automática'),
        h('a', { class: 'btn ghost', href: 'https://veiculos.fipe.org.br/', target: '_blank', rel: 'noopener' }, 'Site oficial da FIPE ↗')),
      h('div', { class: 'grid2' },
        fld('pontosFortes', isLoja ? 'Pontos fortes e procedência (um por linha)' : 'Pontos fortes (um por linha)', { area: true, list: true }),
        fld('problemas', isLoja ? 'Observações (um por linha)' : 'Problemas (um por linha)', { area: true, list: true })),
      fld('tags', 'Etiquetas na lista (separe por vírgula)', { list: true, ph: 'Pequena monta, Showroom' })),
    // Situação e anotações da equipe juntas: reserva, só em combo e observação interna
    h('section', { class: 'card stack' },
      h('h3', null, 'Situação e anotações'),
      isLoja ? null : h('div', { class: 'grid2' },
        fld('status', 'Situação', { select: [['disponivel', 'Disponível'], ['reservado', 'Reservado'], ['vendido', 'Vendido']] })),
      isLoja ? null : h('label', { class: 'row', style: 'cursor:pointer' },
        h('input', { type: 'checkbox', id: 'f-socombo', checked: !!c.soCombo, style: 'width:22px;height:22px', onchange: e => { c.soCombo = e.target.checked; } }),
        h('span', null, h('b', null, 'Só vende junto (combo)'), h('br'), h('span', { class: 'small muted' }, 'O cliente quer vender este carro só em combo. Ele não entra na lista de disponíveis.'))),
      // anotação só para a equipe: nunca entra em anúncios, listas, combos, Instagram, planilha nem na IA
      fld('obsInterna', 'Observação interna (opcional)', { area: true, rows: 3, ph: 'Ex.: reservado para o cliente João até sexta; chave reserva na gaveta; trocar pneu antes de entregar',
        hint: 'Só aparece aqui no sistema, na página do carro. Não vai para nenhum texto de anúncio nem para a IA.' })),
    secaoProprietario(c, D),
    isLoja ? h('section', { class: 'card stack' },
      h('h3', null, 'Promoção (opcional)'),
      h('div', { class: 'grid2' }, fld('promoDe', 'Preço "de" (R$)', { num: true, ph: '94.990' }), fld('promoObs', 'Observações da promoção', { ph: 'Condição especial de Black Friday' })),
      h('div', { class: 'muted small' }, 'Em branco, nada de promoção aparece no texto.')) :
    h('section', { class: 'card stack' }, margemBox,
      h('div', { class: 'field' + (D.aiFields.has('paragrafo') ? ' ai' : '') }, h('label', { for: 'f-paragrafo' }, 'Texto do estado do carro (vai no anúncio do grupo)'),
        h('textarea', { id: 'f-paragrafo', rows: 4, value: par.paragrafo || '', oninput: e => { par.paragrafo = e.target.value; D.aiFields.delete('paragrafo'); } })),
      h('div', { class: 'field' + (D.aiFields.has('resumoCurto') ? ' ai' : '') }, h('label', { for: 'f-resumo' }, 'Frase curta (vai no combo)'),
        h('input', { id: 'f-resumo', type: 'text', value: par.resumoCurto || '', oninput: e => { par.resumoCurto = e.target.value; D.aiFields.delete('resumoCurto'); } }))),
    h('div', { class: 'actions end' },
      h('button', { class: 'btn', onclick: cancelar }, 'Cancelar'),
      h('button', { class: 'btn primary', disabled: D.busy ? true : null, onclick: salvar }, D.busy ? 'Salvando...' : 'Salvar carro')));
}

// ---------- Proprietário do carro (PF ou PJ) ----------
// Nome da pessoa ou da empresa, telefone e, se for empresa, o responsável. Fica no cadastro de proprietários (telas/proprietarios.js).
function secaoProprietario(c, D) {
  const p = c.proprietario || (c.proprietario = { tipo: 'PF' });
  return h('section', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, 'Proprietário do carro'), h('span', { class: 'muted small' }, 'opcional')),
    escolherDono(c.proprietarioId, x => { c.proprietarioId = x._id; c.proprietario = RG.normalizarProprietario(x); toast('Proprietário preenchido'); render(); }),
    camposDono(p, render),
    h('div', { class: 'muted small' }, 'Fica salvo no cadastro de proprietários (menu Mais) para usar em outros carros. Não vai para anúncios, IA nem para a planilha ao vivo.'));
}

// Registro da tela
TELAS.novo = vForm;
TELAS.editar = vForm;
