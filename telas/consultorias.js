// CARRU Anúncios · Tela: Consultorias (dentro de Loja / Catálogo).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
// Consultoria: um cliente (pessoa física) pede ajuda para achar um carro; a CARRU acha opções com fornecedores,
// manda ao cliente (mensagem com modelo, ano, valor, FIPE e o texto + fotos e vídeos), negocia e ganha comissão.
// Os carros ficam só na consultoria: não entram no Repasse nem na Loja.
// Concluir: no carro que o cliente comprou, "Cliente comprou este carro" (vira `escolhida`, `carro` e `fornecedor`;
// fica `conclusaoPendente`). Depois o vendedor informa os dados da conclusão (os mesmos da venda), que viram
// a movimentação "consultoria" (RG.movimentoConsultoria), separada das vendas nos relatórios.
'use strict';

const colCons = () => S.db.collection('consultorias');
const listaCons = () => [...(S.consultorias || new Map()).values()].filter(x => !x.deletadoEm)
  .sort((a, b) => String(b.atualizadoEm || b.criadoEm || '').localeCompare(String(a.atualizadoEm || a.criadoEm || '')));
const consAberta = x => !['fechada', 'desistiu'].includes(x.status || 'procurando');
const clienteDaCons = x => (x && x.clienteId && S.proprietarios.get(x.clienteId)) || (x && x.cliente) || null;
const fornecedorDaOpcao = o => (o && o.fornecedorId && S.proprietarios.get(o.fornecedorId)) || (o && o.fornecedor) || null;
const fornecedorDaCons = x => fornecedorDaOpcao(x);
const nomeCarroCons = c => [c && c.marca, c && c.modelo].filter(Boolean).join(' ').trim();
const carroDaCons = x => nomeCarroCons(x && x.carro);
const temCarroOpcao = o => !!(o && o.carro && (nomeCarroCons(o.carro) || o.carro.ano || String(o.carro.texto || '').trim() || (o.carro.fotos || []).length || (o.carro.videos || []).length));
// Opções de carro (consultorias antigas tinham um carro só, em `carro` + `fornecedor`)
function opcoesDaCons(x) {
  if (!x) return [];
  if (Array.isArray(x.opcoes)) return x.opcoes;
  const o = { id: 'op-1', carro: x.carro || {}, fornecedorId: x.fornecedorId || null, fornecedor: x.fornecedor || null };
  return temCarroOpcao(o) || RG.nomeProprietario(o.fornecedor) ? [o] : [];
}
const opcaoEscolhida = x => { const ops = opcoesDaCons(x); return ops.find(o => o.id === x.escolhida) || (x.status === 'fechada' && ops.length === 1 ? ops[0] : null); };
const nomeCons = x => { const cl = RG.nomeProprietario(clienteDaCons(x)); return (cl || 'Cliente sem nome') + (carroDaCons(x) ? ' · ' + carroDaCons(x) : ''); };
const novoIdOpcao = () => 'op-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
// Contas PF (a comissão de consultoria vai só para pessoa física). Divisão padrão: a % de cada PF, reescalada para somar 100%.
function contasPFConsultoria() {
  const pf = contasComissao().filter(c => c.tipo === 'PF');
  const tot = pf.reduce((a, c) => a + (parseNum(c.pct) || 0), 0);
  return pf.map((c, i) => Object.assign({}, c, { pct: tot > 0 ? (parseNum(c.pct) || 0) * 100 / tot : (i === 0 ? 100 : 0) }));
}
async function salvarCons(id, patch) {
  if (!S.db) throw { code: 'no_db' };
  const dados = Object.assign({}, patch, { atualizadoEm: nowISO() });
  await colCons().doc(id).update(dados);
  S.consultorias.set(id, Object.assign({}, S.consultorias.get(id), dados));
}
async function registrarMovCons(tipo, cs, extra = {}) {
  if (!S.db) return;
  const m = RG.movimentoConsultoria(tipo, cs, Object.assign({ usuario: window.CARRU_EMAIL ? window.CARRU_EMAIL() : '' }, extra));
  try { await S.db.collection('movimentos').doc(tipo + '-' + cs._id + '-' + Date.now().toString(36)).set(m); }
  catch { toast('Não foi possível registrar a consultoria no relatório.'); }
}
const chipStatusCons = st => h('span', { class: 'chip' + (st === 'fechada' ? ' good' : st === 'desistiu' ? ' bad' : '') }, RG.STATUS_CONSULTORIA[st || 'procurando'] || st);

// ---------- Lista: cartões no estilo dos carros, com os dados do cliente ----------
const textoOpcoes = n => `${n} ${n === 1 ? 'carro' : 'carros'} de opção`;
function chipsCons(x) {
  const out = [chipStatusCons(x.status)], n = opcoesDaCons(x).length;
  if (x.status === 'fechada' && x.conclusaoPendente) out.push(h('span', { class: 'chip warn' }, 'Faltam os dados'));
  if (n && x.status !== 'fechada') out.push(h('span', { class: 'chip' }, textoOpcoes(n)));
  return out;
}
function cardCons(x) {
  const cl = clienteDaCons(x), esc = x.status === 'fechada' ? opcaoEscolhida(x) : null, c = esc ? esc.carro || {} : null;
  const wa = cl && linkWhats(cl.telefone);
  return h('div', { class: 'car-card cons-card', 'data-status': x.status || 'procurando' },
    h('button', { class: 'car cons-cli', onclick: () => go('consultoria', { consId: x._id }) },
      h('div', { style: 'min-width:0' },
        h('div', { class: 'name' }, RG.nomeProprietario(cl) || 'Cliente sem nome'),
        h('div', { class: 'sub' }, c ? 'Comprou: ' + ([nomeCarroCons(c), c.ano].filter(Boolean).join(' ') || 'carro') : 'Procura: ' + (x.procura || 'não informado')),
        h('div', { class: 'price' }, c && parseNum(c.valor) ? fmtR(c.valor) : parseNum(x.valorMax) ? 'Até ' + fmtR(x.valorMax) : 'Sem valor máximo'),
        cl && cl.telefone ? h('div', { class: 'sub' }, cl.telefone) : null,
        h('div', { class: 'chips' }, chipsCons(x)))),
    wa ? h('a', { class: 'btn quick', href: wa, target: '_blank', rel: 'noopener' }, 'WhatsApp do cliente') : null);
}
function vConsultorias() {
  const f = S.filtroCons || 'abertas', q = String(S.buscaCons || '').trim().toLowerCase();
  const todas = listaCons();
  let lista = todas.filter(x => f === 'todas' ? true : f === 'fechadas' ? x.status === 'fechada' : f === 'desistiu' ? x.status === 'desistiu' : consAberta(x));
  if (q) lista = lista.filter(x => { const cl = clienteDaCons(x); return (RG.nomeProprietario(cl) && RG.proprietarioCombina(cl, q)) || String(x.procura || '').toLowerCase().includes(q) || opcoesDaCons(x).some(o => nomeCarroCons(o.carro).toLowerCase().includes(q)); });
  const nConcluidas = todas.filter(x => x.status === 'fechada').length;
  const abertas = todas.filter(consAberta).length;
  const busca = h('input', { type: 'search', id: 'busca-cons', placeholder: 'Buscar cliente, telefone, o que procura...', value: S.buscaCons || '', 'aria-label': 'Buscar consultorias',
    oninput: e => { S.buscaCons = e.target.value; const pos = e.target.selectionStart; render(); const el = document.getElementById('busca-cons'); el.focus(); el.setSelectionRange(pos, pos); } });
  return h('div', { class: 'stack' },
    abaLoja('consultorias'),
    h('div', { class: 'pagehead' },
      h('div', null, h('h1', null, 'Consultorias'),
        h('div', { class: 'muted small' }, `${abertas} em andamento`)),
      h('button', { class: 'btn accent', onclick: () => abrirFormCons(null) }, '+ Nova consultoria')),
    h('div', { class: 'field' }, busca),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Filtrar consultorias' },
        ...[['abertas', 'Em andamento'], ['fechadas', 'Concluídas' + (nConcluidas ? ` (${nConcluidas})` : '')], ['desistiu', 'Desistências'], ['todas', 'Todas']].map(([v, l]) =>
          h('button', { type: 'button', 'aria-pressed': String(f === v), onclick: () => { S.filtroCons = v; render(); } }, l))),
    lista.length ? h('div', { class: 'cars' }, lista.map(cardCons))
      : h('div', { class: 'empty' }, h('h2', null, q ? 'Nenhuma consultoria encontrada' : f === 'abertas' ? 'Nenhuma consultoria em andamento' : f === 'fechadas' ? 'Nenhuma consultoria concluída ainda' : f === 'desistiu' ? 'Nenhuma desistência' : 'Nenhuma consultoria'),
        h('p', null, q ? 'Tente outra palavra na busca.' : 'Para registrar o pedido de um cliente, toque em "+ Nova consultoria".')));
}
// Abas no topo da Loja: carros à venda / consultorias
function abaLoja(atual) {
  const n = listaCons().filter(consAberta).length;
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Loja' },
    h('button', { type: 'button', 'aria-pressed': String(atual === 'carros'), onclick: () => { if (atual !== 'carros') go('estoque', { estoque: 'loja' }); } }, 'Carros à venda'),
    h('button', { type: 'button', 'aria-pressed': String(atual === 'consultorias'), onclick: () => { if (atual !== 'consultorias') go('consultorias'); } }, 'Consultorias' + (n ? ` (${n})` : '')));
}

// ---------- Detalhe: no estilo da tela do carro. Esquerda: cliente e situação; direita: os carros de opção em cartões que abrem ao tocar ----------
const pessoaCons = (p, vazio) => {
  if (!RG.nomeProprietario(p)) return h('span', { class: 'muted small' }, vazio);
  const w = linkWhats(p.telefone);
  return h('div', null, h('b', null, p.nome), p.tipo === 'PJ' ? ' · Empresa' : '', p.telefone ? h('div', { class: 'small' }, w ? h('a', { href: w, target: '_blank', rel: 'noopener' }, p.telefone) : p.telefone) : null,
    p.responsavel ? h('div', { class: 'small muted' }, 'Responsável: ' + p.responsavel) : null);
};
const nomeOpcao = (o, i) => [nomeCarroCons(o.carro), o.carro && o.carro.ano].filter(Boolean).join(' ') || `Opção ${i + 1}`;
// Painel de um carro de opção: fotos, mensagem para o cliente, fornecedor e o botão "Cliente comprou este carro"
function painelOpcao(x, o, i, semBotoes) {
  const c = o.carro || {}, midia = midiaDoCarro(c), nome = nomeCarroCons(c) || 'Carro sem nome', fotos = c.fotos || [];
  const fechada = x.status === 'fechada', comprou = fechada && opcaoEscolhida(x) === o;
  const kv = (k, v) => v == null || v === '' ? null : [h('dt', null, k), h('dd', null, v)];
  return h('div', { class: 'stack' },
    comprou ? h('div', { class: 'notice good small' }, 'Carro escolhido pelo cliente.') : null,
    fotos.length ? h('img', { class: 'hero-photo', src: blobUrl(fotos[0]), alt: nome, onclick: () => verMidia(midia, 0, nome) }) : null,
    midia.length > 1 ? h('div', { class: 'photos' }, midia.slice(1).map((m, j) => m.tipo === 'video' ? miniVideo(m.id, m.rotulo, () => verMidia(midia, j + 1, nome))
      : h('button', { type: 'button', class: 'photo', 'aria-label': m.rotulo, onclick: () => verMidia(midia, j + 1, nome) }, h('img', { src: m.url, alt: m.rotulo, loading: 'lazy' })))) : null,
    h('div', { class: 'field' }, h('label', null, 'Mensagem para o cliente'),
      h('pre', { class: 'textbox', style: 'white-space:pre-wrap;margin:0;font-family:inherit;font-size:inherit' }, textoOpcaoCons(c))),
    semBotoes ? null : h('button', { class: 'btn primary block', onclick: () => copyText(textoOpcaoCons(c), 'Texto') }, 'Copiar texto'),
    midia.length ? h('button', { class: 'btn block', onclick: () => escolherMidia(c) }, `Baixar fotos e vídeos (${midia.length})`) : null,
    h('dl', { class: 'kv' }, kv('Valor', parseNum(c.valor) != null ? fmtR(c.valor) : null), kv('FIPE', parseNum(c.fipe) != null ? fmtR(c.fipe) : null),
      kv('Placa', c.placa ? RG.formatarPlaca(c.placa) : null), kv('Observações', c.obs)),
    h('div', { class: 'stack', style: 'gap:4px' }, h('b', { class: 'small' }, 'Fornecedor'), pessoaCons(fornecedorDaOpcao(o), 'não informado')),
    !semBotoes && consAberta(x) ? h('div', { class: 'stack', style: 'gap:6px' },
      h('button', { class: 'btn accent block', onclick: () => concluirCons(x, o) }, 'Cliente comprou este carro'),
      h('div', { class: 'muted small' }, 'Conclui a consultoria com este carro.')) : null);
}
function vConsultoria() {
  const x = S.consultorias && S.consultorias.get(S.consId);
  if (!x || x.deletadoEm) return h('div', { class: 'empty' }, h('h2', null, 'Consultoria não encontrada'), h('button', { class: 'btn', onclick: () => go('consultorias') }, 'Voltar às consultorias'));
  const st = x.status || 'procurando', cl = clienteDaCons(x), fechada = st === 'fechada', aberta = consAberta(x), ops = opcoesDaCons(x), esc = fechada ? opcaoEscolhida(x) : null;
  const pendente = fechada && !!x.conclusaoPendente;
  const kv = (k, v) => v == null || v === '' ? null : [h('dt', null, k), h('dd', null, v)];
  const mudarStatus = async (novo, texto) => { try { await salvarCons(x._id, { status: novo, historico: (x.historico || []).concat({ em: nowISO(), texto: texto || 'Situação: ' + RG.STATUS_CONSULTORIA[novo] }).slice(-100) }); render(); } catch (e) { toast(dbErro(e)); } };
  // aba do carro aberto (fica guardada por consultoria; concluída abre no carro comprado)
  S.abaCons = S.abaCons || {};
  // começa tudo fechado; lembra o carro aberto nesta consultoria
  let atual = ops.find(o => o.id === S.abaCons[x._id]) || null;
  const c = (esc && esc.carro) || x.carro || {};
  const lucro = RG.lucroDaVenda({ comissao: RG.comissaoDaConsultoria(x), gastos: x.gastos });
  const wa = cl && linkWhats(cl.telefone);
  const eventos = (x.historico || []).slice().sort((a, b) => String(b.em).localeCompare(String(a.em)));
  const reabrir = async () => {
    if (!await confirmBox('Reabrir a consultoria?', pendente ? 'A consultoria volta para "em andamento".' : 'A consultoria volta para "em andamento" e sai dos relatórios.', 'Reabrir')) return;
    try {
      const antes = Object.assign({}, x);
      await salvarCons(x._id, { status: 'negociando', fechadaEm: null, escolhida: null, conclusaoPendente: null, historico: (x.historico || []).concat({ em: nowISO(), texto: 'Consultoria reaberta' }).slice(-100) });
      if (!pendente) await registrarMovCons('consultoria_desfeita', antes);
      toast('Consultoria reaberta'); render();
    } catch (e) { toast(dbErro(e)); }
  };
  const botoes = [
    h('button', { class: 'btn', onclick: () => abrirFormCons(x) }, 'Editar'),
    fechada ? h('button', { class: 'btn', onclick: reabrir }, 'Reabrir')
      : st === 'desistiu' ? h('button', { class: 'btn', onclick: () => mudarStatus('procurando', 'Consultoria reaberta') }, 'Reabrir')
      : h('button', { class: 'btn', onclick: async () => { if (await confirmBox('O cliente desistiu?', 'A consultoria sai da lista em andamento. É possível reabrir depois.', 'Desistiu')) mudarStatus('desistiu'); } }, 'Cliente desistiu'),
    fechada ? null : h('button', { class: 'btn danger', onclick: async () => {
      if (!await confirmBox('Apagar consultoria?', 'Os cadastros do cliente e do fornecedor continuam em Clientes.', 'Apagar', true)) return;
      try { await salvarCons(x._id, { deletadoEm: nowISO() }); toast('Consultoria apagada'); go('consultorias', {}, { replace: true }); } catch (e) { toast(dbErro(e)); }
    } }, 'Apagar')].filter(Boolean);

  // Carros de opção: cartões como os do Repasse, com "Copiar texto" e "Cliente comprou" à mão; tocar no cartão abre os detalhes (um de cada vez)
  const lista = h('div', { class: 'stack', style: 'gap:12px' });
  const desenhaLista = () => fill(lista, ops.map((o, i) => {
    const oc = o.carro || {}, aberto = o === atual, comprou = fechada && o === esc;
    return h('div', { class: 'car-card cons-op', 'data-aberta': String(aberto) },
      h('button', { type: 'button', class: 'car', 'aria-expanded': String(aberto), title: aberto ? 'Fechar detalhes' : 'Ver detalhes e fotos', onclick: () => { atual = aberto ? null : o; S.abaCons[x._id] = atual ? o.id : '-'; desenhaLista(); } },
        thumbFor(oc),
        h('div', { style: 'min-width:0' },
          h('div', { class: 'name' }, [nomeOpcao(o, i), oc.versao].filter(Boolean).join(' ')),
          h('div', { class: 'sub' }, [oc.ano, parseNum(oc.km) != null ? fmtN(oc.km) + ' km' : '', oc.cambio, oc.cor].filter(Boolean).join(' · ') || 'sem detalhes'),
          h('div', { class: 'price' }, parseNum(oc.valor) ? fmtR(oc.valor) : 'Sem valor'),
          h('div', { class: 'chips' }, comprou ? h('span', { class: 'chip good' }, 'Cliente comprou') : null,
            h('span', { class: 'chip' }, aberto ? 'Fechar detalhes ▴' : 'Ver detalhes ▾')))),
      aberto ? h('div', { class: 'corpo' }, painelOpcao(x, o, i, true)) : null,
      h('div', { class: 'botoes-op' },
        h('button', { class: 'btn primary quick', onclick: () => copyText(textoOpcaoCons(oc), 'Texto') }, 'Copiar texto'),
        aberta ? h('button', { class: 'btn accent quick', onclick: () => concluirCons(x, o) }, 'Cliente comprou') : null));
  }));
  desenhaLista();

  return h('div', { class: 'stack' },
    h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => go('consultorias') }, '← Consultorias'),
    h('div', { class: 'split' },
      h('div', { class: 'stack' },
        h('div', { class: 'car cons-cli', style: 'cursor:default' },
          h('div', { style: 'min-width:0' },
            h('div', { class: 'muted small' }, 'Consultoria' + (x.criadoEm ? ' · aberta em ' + new Date(x.criadoEm).toLocaleDateString('pt-BR') : '')),
            h('h1', { style: 'margin:0' }, RG.nomeProprietario(cl) || 'Cliente sem nome'),
            cl && cl.telefone ? h('div', { class: 'muted' }, wa ? h('a', { href: wa, target: '_blank', rel: 'noopener' }, cl.telefone) : cl.telefone) : null,
            h('div', { class: 'chips' }, chipsCons(x)))),
        pendente ? h('div', { class: 'notice warn stack', style: 'gap:8px' },
          h('div', null, h('b', null, 'Dados da conclusão pendentes. '), 'Informe o valor, a comissão e os gastos para a consultoria entrar nos relatórios.'),
          h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => dadosConclusaoCons(x) }, 'Informar dados da conclusão'))) : null,
        h('dl', { class: 'kv' },
          kv('O que procura', x.procura || null),
          kv('Até', parseNum(x.valorMax) ? fmtR(x.valorMax) : null),
          kv('Carros de opção', ops.length ? String(ops.length) : 'nenhum ainda'),
          fechada ? [kv('Concluída em', x.fechadaEm ? new Date(x.fechadaEm).toLocaleDateString('pt-BR') : null),
            kv('Carro comprado', [nomeCarroCons(c), c.versao, c.ano].filter(Boolean).join(' ') || null),
            kv('Fornecedor', RG.nomeProprietario(fornecedorDaOpcao(esc || x)) || null)] : null,
          fechada && !pendente ? [kv('Vendido por', parseNum(c.valor) != null ? fmtR(c.valor) : null),
            kv('Comissão do cliente', parseNum(x.comissaoCliente) != null ? fmtR(x.comissaoCliente) : null),
            kv('Comissão do fornecedor', parseNum(x.comissaoFornecedor) != null ? fmtR(x.comissaoFornecedor) : null),
            kv('Gastos da CARRU', parseNum(x.gastos) != null ? fmtR(x.gastos) : null),
            kv('Lucro', lucro != null ? fmtR(lucro) : null),
            kv('Para onde foi', textoDestinosR(x.comissaoDestinos) || null)]
            : RG.comissaoDaConsultoria(x) != null ? kv('Comissão combinada', [parseNum(x.comissaoCliente) != null ? 'cliente ' + fmtR(x.comissaoCliente) : '', parseNum(x.comissaoFornecedor) != null ? 'fornecedor ' + fmtR(x.comissaoFornecedor) : ''].filter(Boolean).join(' + ')) : null),
        aberta ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Situação da consultoria' },
          ...['procurando', 'encontrado', 'negociando'].map(v => h('button', { type: 'button', 'aria-pressed': String(st === v), onclick: () => { if (st !== v) mudarStatus(v); } }, RG.STATUS_CONSULTORIA[v]))) : null,
        h('div', { class: 'actions grid n' + botoes.length }, botoes),
        fechada && !pendente ? h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => dadosConclusaoCons(x, { correcao: true }) }, 'Corrigir dados da conclusão')) : null,
        String(x.obsInterna || '').trim() ? h('div', { class: 'notice warn obs-interna' },
          h('div', { class: 'small', style: 'font-weight:700;margin-bottom:2px' }, 'Observação interna'),
          h('div', { style: 'white-space:pre-wrap' }, x.obsInterna.trim())) : null,
        h('div', { class: 'card stack' },
          h('div', { class: 'spread' }, h('h3', null, 'Histórico'), h('span', { class: 'small muted' }, `${eventos.length} ${eventos.length === 1 ? 'registro' : 'registros'}`)),
          eventos.length ? h('ul', { class: 'timeline' }, eventos.slice(0, 20).map(e => {
            const d = new Date(e.em);
            return h('li', null, h('time', { datetime: e.em }, d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })), h('span', null, e.texto));
          })) : h('div', { class: 'small muted' }, 'Sem registros ainda.'))),
      h('div', { class: 'card stack' },
        h('div', { class: 'spread' }, h('h3', null, ops.length > 1 ? `Carros para o cliente (${ops.length})` : 'Carro para o cliente'),
          fechada ? null : h('button', { class: 'btn', onclick: () => abrirFormCons(x, { novaOpcao: true }) }, '+ Adicionar carro')),
        ops.length ? lista : h('div', { class: 'muted small' }, 'Nenhum carro cadastrado. Toque em "+ Adicionar carro" para incluir uma opção.'))));
}

// ---------- Concluir: o cliente comprou um dos carros de opção ----------
async function concluirCons(x, o) {
  const nome = nomeOpcao(o, opcoesDaCons(x).indexOf(o)), cliente = RG.nomeProprietario(clienteDaCons(x)) || 'O cliente';
  if (!await confirmBox('Concluir a consultoria?', `${cliente} comprou ${nome}. Em seguida, informe os dados da conclusão.`, 'Concluir')) return;
  const agora = nowISO(), fo = fornecedorDaOpcao(o);
  const patch = { status: 'fechada', fechadaEm: agora, escolhida: o.id, carro: Object.assign({}, o.carro), fornecedorId: o.fornecedorId || null,
    fornecedor: RG.nomeProprietario(fo) ? RG.normalizarProprietario(fo) : null, conclusaoPendente: true,
    historico: (x.historico || []).concat({ em: agora, texto: 'Consultoria concluída: cliente comprou ' + nome }).slice(-100) };
  try { await salvarCons(x._id, patch); } catch (e) { toast(dbErro(e)); return; }
  S.abaCons = Object.assign(S.abaCons || {}, { [x._id]: o.id });
  toast('Consultoria concluída'); render();
  await dadosConclusaoCons(S.consultorias.get(x._id));
}

// ---------- Dados da conclusão (os mesmos de uma venda): vendido por, comissão, para onde vai (contas PF), comprador e gastos ----------
// opts.correcao: corrige uma conclusão já registrada (atualiza o registro dos relatórios)
function dadosConclusaoCons(x, opts = {}) {
  const contas = contasPFConsultoria(), op = opcaoEscolhida(x) || null, carroAtual = (op && op.carro) || x.carro || {};
  const st = { valor: parseNum(carroAtual.valor), comissaoCliente: parseNum(x.comissaoCliente), comissaoFornecedor: parseNum(x.comissaoFornecedor), gastos: parseNum(x.gastos), dest: {}, mexeu: !!(opts.correcao && (x.comissaoDestinos || []).length) };
  const total = () => RG.comissaoDaConsultoria(st);
  const aplicar = ds => { st.dest = {}; for (const d of RG.normalizarDestinos(ds)) st.dest[d.contaId] = d.valor; };
  aplicar(st.mexeu ? x.comissaoDestinos : RG.distribuirComissao(total(), contas));
  const destinos = () => contas.map(k => ({ contaId: k.id, nome: k.nome, tipo: 'PF', valor: st.dest[k.id] })).filter(d => parseNum(d.valor) > 0);
  const inputs = {}, status = h('div', { class: 'small', role: 'status' }), resumoEl = h('div', { class: 'small muted', role: 'status' });
  const atualiza = () => {
    const t = total();
    if (!st.mexeu) { aplicar(RG.distribuirComissao(t, contas)); for (const k of contas) if (inputs[k.id]) inputs[k.id].value = st.dest[k.id] ? fmtN(st.dest[k.id]) : ''; }
    const dist = Math.round(RG.somaDestinos(destinos()) * 100) / 100, falta = t == null ? 0 : Math.round((t - dist) * 100) / 100;
    status.className = 'small ' + (t == null ? 'muted' : falta < 0 ? 'notice bad' : falta > 0 ? 'notice warn' : 'notice good');
    status.textContent = t == null ? 'Informe a comissão para dividir entre as contas.' : falta === 0 ? `Comissão distribuída: ${fmtR(dist)}.` : falta > 0 ? `Distribuído ${fmtR(dist)} de ${fmtR(t)}. Restam ${fmtR(falta)} sem conta.` : `A divisão excede a comissão em ${fmtR(-falta)}.`;
    resumoEl.textContent = t == null ? 'Informe a comissão para calcular o lucro.' : `Comissão: ${fmtR(t)}` + (st.valor ? ` (${(t / st.valor * 100).toFixed(1).replace('.', ',')}% do valor)` : '') + ` · Lucro: ${fmtR(RG.lucroDaVenda({ comissao: t, gastos: st.gastos }))}`;
  };
  const campo = (k, label, dica) => h('div', { class: 'field' }, h('label', { for: 'fc-' + k }, label),
    h('input', { id: 'fc-' + k, type: 'text', inputmode: 'numeric', value: st[k] == null ? '' : fmtN(st[k]), oninput: e => { st[k] = parseNum(e.target.value); atualiza(); }, onblur: e => { if (st[k] != null) e.target.value = fmtN(st[k]); } }),
    dica ? h('div', { class: 'muted small' }, dica) : null);
  const cl = clienteDaCons(x), nomeCarro = [nomeCarroCons(carroAtual), carroAtual.ano].filter(Boolean).join(' ') || 'carro';
  return new Promise(res => {
    const fechar = v => { ov.remove(); res(v); };
    const ok = async () => {
      const t = total();
      if (st.valor == null || st.valor <= 0) { toast('Informe por quanto o cliente comprou'); return; }
      if (t == null) { toast('Informe a comissão (do cliente, do fornecedor ou das duas)'); return; }
      const ds = RG.normalizarDestinos(destinos());
      if (RG.somaDestinos(ds) - t > 0.009) { toast('A divisão entre as contas passou da comissão'); return; }
      const atual = S.consultorias.get(x._id) || x, agora = nowISO(), carro = Object.assign({}, carroAtual, { valor: st.valor });
      const patch = { carro, opcoes: op ? opcoesDaCons(atual).map(o => o.id === op.id ? Object.assign({}, o, { carro }) : o) : atual.opcoes || null,
        comissaoCliente: st.comissaoCliente, comissaoFornecedor: st.comissaoFornecedor, gastos: st.gastos, comissaoDestinos: ds.length ? ds : null, conclusaoPendente: null,
        historico: (atual.historico || []).concat({ em: agora, texto: (opts.correcao ? 'Dados da conclusão corrigidos: ' : 'Dados da conclusão: ') + `vendido por ${fmtN(st.valor)}, comissão ${fmtN(t)}` }).slice(-100) };
      if (!patch.opcoes) delete patch.opcoes;
      const extra = { valorCarro: st.valor, comissaoCliente: st.comissaoCliente, comissaoFornecedor: st.comissaoFornecedor, gastos: st.gastos, destinos: ds };
      try {
        await salvarCons(x._id, patch);
        const cs = Object.assign({}, atual, patch, { _id: x._id });
        // correção: troca o registro que já está nos relatórios (como em "Corrigir valores da venda")
        const mov = opts.correcao ? RG.consultoriasEfetivas(S.movs || []).filter(m => m.consultoriaId === x._id).pop() : null;
        if (mov && mov._id && S.db) {
          const novo = RG.movimentoConsultoria('consultoria', cs, Object.assign({ usuario: mov.usuario || '' }, extra), mov.em);
          await S.db.collection('movimentos').doc(mov._id).set(JSON.parse(JSON.stringify(novo)));
        } else await registrarMovCons('consultoria', cs, extra);
        toast(opts.correcao ? 'Dados corrigidos. Relatórios atualizados.' : 'Dados da conclusão salvos.'); fechar(true); render();
      } catch (e) { toast(dbErro(e)); }
    };
    const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) fechar(null); } },
      h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Dados da conclusão', style: 'max-height:calc(100dvh - 32px);overflow:auto', onsubmit: e => { e.preventDefault(); ok(); } },
        h('h2', null, opts.correcao ? 'Corrigir dados da conclusão' : 'Dados da conclusão'),
        h('p', { class: 'muted small', style: 'margin:0' }, `${nomeCarro}. Valores visíveis apenas nos relatórios.` + (opts.correcao ? ' Relatórios e planilha serão recalculados.' : '')),
        campo('valor', 'Vendido por (R$)', 'Valor pago pelo cliente. Conta no faturamento de consultorias, separado das vendas.' + (parseNum(carroAtual.valor) ? ` Valor anunciado: ${fmtR(carroAtual.valor)}.` : '')),
        h('div', { class: 'grid2' }, campo('comissaoCliente', 'Comissão recebida do cliente (R$)'), campo('comissaoFornecedor', 'Comissão recebida do fornecedor (R$)')),
        h('div', { class: 'card stack', style: 'padding:12px' },
          h('div', { class: 'spread' }, h('b', null, 'Para onde vai a comissão'),
            contas.some(k => parseNum(k.pct) > 0) ? h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: () => { st.mexeu = false; atualiza(); } }, 'Usar divisão padrão') : null),
          contas.length ? h('div', { class: 'grid2' }, contas.map(k => h('div', { class: 'field' }, h('label', { for: 'fc-dest-' + k.id }, rotuloConta(k)),
            inputs[k.id] = h('input', { id: 'fc-dest-' + k.id, type: 'text', inputmode: 'numeric', placeholder: '0', value: st.dest[k.id] ? fmtN(st.dest[k.id]) : '',
              oninput: e => { st.dest[k.id] = parseNum(e.target.value); st.mexeu = true; atualiza(); }, onblur: e => { if (st.dest[k.id] != null) e.target.value = fmtN(st.dest[k.id]); } }))))
            : h('div', { class: 'notice warn small' }, 'Nenhuma conta PF cadastrada. Cadastre em Configurações → Contas da comissão.'),
          status,
          h('div', { class: 'muted small' }, 'Consultorias usam apenas contas PF.')),
        h('div', { class: 'card stack', style: 'padding:12px' }, h('div', { class: 'spread' }, h('b', null, 'Comprador'), h('span', { class: 'muted small' }, 'o cliente da consultoria')),
          pessoaCons(cl, 'não informado')),
        campo('gastos', 'Gastos da CARRU (R$, opcional)', 'Vistoria, deslocamento, documentação. Descontados da comissão.'),
        resumoEl,
        h('div', { class: 'actions end' }, h('button', { type: 'button', class: 'btn', onclick: () => fechar(null) }, opts.correcao ? 'Cancelar' : 'Depois'), h('button', { type: 'submit', class: 'btn primary' }, opts.correcao ? 'Salvar correção' : 'Salvar dados'))));
    document.body.append(ov); atualiza();
    const i = ov.querySelector('input'); i.focus(); i.select();
  });
}

// ---------- Fotos e vídeos de uma opção (mesmos depósitos dos carros; a original da foto fica guardada para baixar) ----------
async function enviarFotosOpcao(D, o, files, redesenha) {
  const c = o.carro; c.fotos = c.fotos || [];
  const lote = files.filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)).slice(0, MAX_FOTOS - c.fotos.length);
  D.estado[o.id] = { enviando: true };
  for (let i = 0; i < lote.length; i++) {
    D.estado[o.id].msg = { t: 'info', m: `Enviando foto ${i + 1} de ${lote.length}...` }; redesenha();
    try {
      const r = await S.assets.upload(await comprimir(lote[i]), { type: 'image/jpeg' });
      c.fotos.push(r.id); D.novos.fotos.push(r.id);
      if (S.assets.uploadOriginal) {
        try { const or = await S.assets.uploadOriginal(lote[i]); c.fotosOriginais = Object.assign({}, c.fotosOriginais, { [r.id]: or.id }); D.novos.originais.push(or.id); } catch {}
      }
    } catch (e) {
      D.estado[o.id] = { msg: { t: 'bad', m: e && e.code === 'quota_or_state' ? 'O espaço de fotos acabou. Libere espaço em Configurações.' : 'Falha ao enviar uma das fotos. Tente novamente.' } };
      redesenha(); return;
    }
  }
  D.estado[o.id] = { msg: files.length > lote.length ? { t: 'warn', m: `Limite de ${MAX_FOTOS} fotos: ${files.length - lote.length} ficaram de fora.` } : { t: 'good', m: 'Fotos enviadas. Salve a consultoria para concluir.' } };
  redesenha();
}
async function enviarVideosOpcao(D, o, files, redesenha, prep) {
  const c = o.carro; c.videos = c.videos || [];
  const LIM = MAX_VIDEO_MB * 1048576;
  const lote = prep ? files : files.filter(f => /^video\//.test(f.type) || /\.(mp4|mov|webm)$/i.test(f.name)).slice(0, MAX_VIDEOS - c.videos.length);
  const ok = prep ? lote : lote.filter(f => f.size <= LIM), grandes = prep ? [] : lote.filter(f => f.size > LIM);
  D.estado[o.id] = { enviando: true };
  for (let i = 0; i < ok.length; i++) {
    let arq = ok[i];
    if (arq.size > LIM) {
      try { arq = await reduzirVideo(prep, arq, pct => { D.estado[o.id].msg = { t: 'info', m: `Diminuindo o vídeo ${i + 1} de ${ok.length}: ${pct}%. Deixe a tela aberta...` }; redesenha(); }, LIM); }
      catch (e) {
        encerrarReducaoVideo(prep);
        const resto = e && (e.code === 'longo' || e.code === 'ilegivel') ? ok.slice(i + 1) : e && e.code === 'sem_suporte' ? [] : ok.slice(i);
        D.estado[o.id] = { msg: { t: 'bad', m: msgReducaoVideo(e) }, grandes: resto };
        redesenha(); return;
      }
    }
    D.estado[o.id].msg = { t: 'info', m: `Enviando vídeo ${i + 1} de ${ok.length} (${(arq.size / 1048576).toFixed(0)} MB). Não feche esta tela...` }; redesenha();
    try {
      const tipo = arq.type || (/\.mov$/i.test(arq.name) ? 'video/quicktime' : 'video/mp4');
      const r = await S.assets.uploadVideo(arq.type ? arq : new Blob([arq], { type: tipo }));
      c.videos.push(r.id); D.novos.videos.push(r.id);
    } catch (e) {
      encerrarReducaoVideo(prep);
      D.estado[o.id] = { msg: { t: 'bad', m: e && e.code === 'sem_pasta_videos' ? 'A pasta de vídeos ainda não foi criada no Supabase.' : 'Falha ao enviar o vídeo. Tente novamente.' } };
      redesenha(); return;
    }
  }
  encerrarReducaoVideo(prep);
  D.estado[o.id] = grandes.length
    ? { msg: { t: 'info', m: `${grandes.length === 1 ? 'Um vídeo tem' : grandes.length + ' vídeos têm'} mais de ${MAX_VIDEO_MB} MB. Toque em "Diminuir e enviar": o app diminui o tamanho aqui mesmo, sem cortar o vídeo (deixe a tela aberta).` }, grandes }
    : { msg: { t: 'good', m: 'Vídeo enviado. Salve a consultoria para concluir.' } };
  redesenha();
}

// ---------- Cadastro / edição ----------
function abrirFormCons(x, opts = {}) {
  const d = x ? JSON.parse(JSON.stringify(x)) : { status: 'procurando' };
  const cl = clienteDaCons(x) || {};
  const opcoes = opcoesDaCons(x).map(o => {
    const fo = fornecedorDaOpcao(o);
    return { id: o.id, carro: JSON.parse(JSON.stringify(o.carro || {})), fornecedorId: o.fornecedorId || null,
      fornecedor: fo ? Object.assign({ tipo: 'PF' }, JSON.parse(JSON.stringify(fo))) : { tipo: 'PF' }, verFornecedor: !!RG.nomeProprietario(fo) };
  });
  if (opts.novaOpcao) opcoes.push({ id: novoIdOpcao(), carro: {}, fornecedorId: null, fornecedor: { tipo: 'PF' }, verFornecedor: false });
  S.draftCons = { id: x ? x._id : null, data: d, cliente: { tipo: 'PF', nome: cl.nome || '', telefone: cl.telefone || '' }, clienteId: (x && x.clienteId) || null,
    opcoes, estado: {}, novos: { fotos: [], videos: [], originais: [] }, removidos: { fotos: [], videos: [], originais: [] }, rolarPara: opts.novaOpcao ? opcoes.length - 1 : null };
  go('consultoriaForm');
}
// Apaga do armazenamento os arquivos de uma lista (fotos, vídeos e originais)
function apagarArquivosCons(l) {
  if (!S.assets) return;
  for (const id of l.fotos || []) S.assets.delete(id).catch(() => {});
  if (S.assets.deleteVideo) for (const id of l.videos || []) S.assets.deleteVideo(id).catch(() => {});
  if (S.assets.deleteOriginal) for (const id of l.originais || []) S.assets.deleteOriginal(id).catch(() => {});
}
function cancelarFormCons() { const D = S.draftCons; if (D) apagarArquivosCons(D.novos); S.draftCons = null; history.back(); }
function vConsultoriaForm() {
  const D = S.draftCons;
  if (!D) return h('div', { class: 'stack' }, h('p', null, 'Nada sendo editado.'), h('button', { class: 'btn', onclick: () => go('consultorias') }, 'Voltar'));
  const x = D.data;
  const inp = (obj, k, label, o = {}) => { const id = o.id || 'cf-' + k; return h('div', { class: 'field' }, h('label', { for: id }, label),
    o.area ? h('textarea', { id, value: obj[k] || '', placeholder: o.ph || '', style: 'min-height:' + (o.alto || 90) + 'px', oninput: e => { obj[k] = e.target.value; } })
    : o.select ? h('select', { id, onchange: e => { obj[k] = e.target.value; } }, h('option', { value: '' }, '—'), o.select.map(v => h('option', { value: v, selected: obj[k] === v ? 'selected' : null }, v)))
    : h('input', { id, type: o.tel ? 'tel' : 'text', inputmode: o.num ? 'numeric' : o.tel ? 'tel' : null, autocomplete: 'off', placeholder: o.ph || '', value: obj[k] == null ? '' : (o.num ? fmtN(obj[k]) : obj[k]),
        oninput: e => { obj[k] = o.num ? parseNum(e.target.value) : e.target.value; },
        onblur: e => { if (o.num && obj[k] != null) e.target.value = fmtN(obj[k]); if (o.tel && obj[k]) { obj[k] = RG.formatarTelefone(obj[k]); e.target.value = obj[k]; } if (o.placa && obj[k]) { obj[k] = RG.formatarPlaca(obj[k]); e.target.value = obj[k]; } } }),
    o.dica ? h('div', { class: 'muted small' }, o.dica) : null); };
  // Cliente: só pessoa física (escolher do cadastro ou digitar)
  const pfs = listaDonos().filter(p => p.tipo !== 'PJ');
  const blocoCliente = h('section', { class: 'card stack' }, h('h3', null, 'Cliente (pessoa física)'),
    pfs.length ? h('div', { class: 'field' }, h('label', { for: 'cf-cli-cad' }, 'Escolher do cadastro'),
      h('select', { id: 'cf-cli-cad', onchange: e => { const p = S.proprietarios.get(e.target.value); if (p) { D.clienteId = p._id; D.cliente = { tipo: 'PF', nome: p.nome, telefone: p.telefone || '' }; render(); } } },
        h('option', { value: '' }, `Pessoas já cadastradas (${pfs.length})`), pfs.map(p => h('option', { value: p._id, selected: p._id === D.clienteId ? 'selected' : null }, rotuloDono(p))))) : null,
    h('div', { class: 'grid2' }, inp(D.cliente, 'nome', 'Nome do cliente', { ph: 'Ex.: Maria Souza' }), inp(D.cliente, 'telefone', 'Telefone', { tel: true, ph: '27 99999-9999' })));
  const blocoProcura = h('section', { class: 'card stack' }, h('h3', null, 'O que o cliente procura'),
    inp(x, 'procura', 'Descrição', { area: true, ph: 'Ex.: SUV automático, até 2020, de preferência branco, para a família' }),
    inp(x, 'valorMax', 'Até quanto quer pagar (R$, opcional)', { num: true, ph: '120.000' }));
  // Cada carro de opção: dados, texto de como está (com IA), fotos e vídeos, fornecedor
  const blocoOpcao = (o, i) => {
    const c = o.carro, p = `cf-${i}-`;
    const midiaBox = h('div', { class: 'stack' });
    const desenhaMidia = () => {
      c.fotos = c.fotos || []; c.videos = c.videos || [];
      const est = D.estado[o.id] || {}, ocupado = !!est.enviando;
      fill(midiaBox,
        h('div', { class: 'spread' }, h('b', null, `Fotos e vídeos (${c.fotos.length + c.videos.length})`),
          S.assets ? h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
            h('label', { class: 'btn' + (ocupado || c.fotos.length >= MAX_FOTOS ? ' disabled' : '') }, '+ Fotos',
              h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, disabled: ocupado || c.fotos.length >= MAX_FOTOS ? true : null, onchange: e => enviarFotosOpcao(D, o, [...e.target.files], desenhaMidia) })),
            S.assets.uploadVideo ? h('label', { class: 'btn' + (ocupado || c.videos.length >= MAX_VIDEOS ? ' disabled' : '') }, '+ Vídeo',
              h('input', { type: 'file', accept: 'video/*', multiple: true, hidden: true, disabled: ocupado || c.videos.length >= MAX_VIDEOS ? true : null, onchange: e => enviarVideosOpcao(D, o, [...e.target.files], desenhaMidia) })) : null)
            : h('span', { class: 'muted small' }, 'Envio indisponível agora')),
        c.fotos.length || c.videos.length ? h('div', { class: 'photos' },
          ...c.fotos.map((id, j) => h('div', { class: 'photo' }, h('img', { src: blobUrl(id), alt: `Foto ${j + 1}`, loading: 'lazy' }),
            j === 0 ? h('span', { class: 'cover' }, 'CAPA') : null,
            h('div', { class: 'ops' },
              j > 0 ? h('button', { type: 'button', 'aria-label': 'Usar como capa', onclick: () => { c.fotos.splice(j, 1); c.fotos.unshift(id); desenhaMidia(); } }, 'Capa') : null,
              h('button', { type: 'button', 'aria-label': 'Remover foto', onclick: () => {
                c.fotos.splice(j, 1); D.removidos.fotos.push(id);
                const or = c.fotosOriginais && c.fotosOriginais[id];
                if (or) { D.removidos.originais.push(or); c.fotosOriginais = Object.assign({}, c.fotosOriginais); delete c.fotosOriginais[id]; }
                desenhaMidia(); } }, '✕')))),
          ...c.videos.map((id, j) => { const m = miniVideo(id, `Vídeo ${j + 1}`, () => verVideo(c.videos, j));
            m.append(h('div', { class: 'ops' }, h('button', { type: 'button', 'aria-label': 'Remover vídeo', onclick: () => { c.videos.splice(j, 1); D.removidos.videos.push(id); desenhaMidia(); } }, '✕'))); return m; }))
          : h('div', { class: 'muted small' }, 'Fotos e vídeos para enviar ao cliente.'),
        est.msg ? h('div', { class: 'notice small ' + est.msg.t }, est.msg.m,
          (est.grandes || []).length && !ocupado ? h('div', { style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn primary', onclick: () => {
            const fs = est.grandes; est.grandes = null;
            enviarVideosOpcao(D, o, fs, redesenha, prepararReducaoVideo(fs.find(f => f.size > MAX_VIDEO_MB * 1048576) || fs[0]));
          } }, 'Diminuir e enviar')) : null) : null);
    };
    desenhaMidia();
    // texto de como o carro está + botão da IA
    const ta = h('textarea', { id: p + 'texto', value: c.texto || '', style: 'min-height:120px', placeholder: 'Ex.: carro muito conservado, único dono, pneus novos. Tem um risco no para-choque traseiro. Revisões em dia na concessionária.',
      oninput: e => { c.texto = e.target.value; } });
    const iaMsg = h('div', { class: 'small', role: 'status' });
    const btIA = h('button', { type: 'button', class: 'btn', onclick: async () => {
      if (!String(c.texto || '').trim()) { toast('Escreva primeiro como o carro está; a IA melhora o seu texto'); ta.focus(); return; }
      btIA.disabled = true; iaMsg.className = 'small muted'; iaMsg.textContent = 'Melhorando o texto...';
      try {
        const novo = await iaTextoConsultoria(c, c.texto);
        if (!novo) throw { code: 'empty_completion' };
        o.textoAnterior = c.texto; c.texto = novo; ta.value = novo; if (typeof crescerTextarea === "function") crescerTextarea(ta);
        iaMsg.className = 'small'; fill(iaMsg, 'Texto revisado. Confira antes de enviar. ', h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: () => { c.texto = o.textoAnterior; ta.value = c.texto; delete o.textoAnterior; fill(iaMsg); } }, 'Voltar ao meu texto'));
      } catch (e) { iaMsg.className = 'small notice bad'; iaMsg.textContent = iaErro(e); }
      btIA.disabled = false;
    } }, 'Melhorar com IA');
    const blocoForn = h('div', { class: 'stack' });
    const desenhaForn = () => {
      if (!o.verFornecedor) { fill(blocoForn, h('div', { class: 'spread' }, h('b', null, 'Fornecedor do carro'), h('button', { type: 'button', class: 'btn', onclick: () => { o.verFornecedor = true; desenhaForn(); } }, '+ Informar fornecedor'))); return; }
      fill(blocoForn, h('div', { class: 'spread' }, h('b', null, 'Fornecedor do carro'),
          h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: () => { o.verFornecedor = false; o.fornecedor = { tipo: 'PF' }; o.fornecedorId = null; desenhaForn(); } }, 'Sem fornecedor')),
        escolherDono(o.fornecedorId, pp => { o.fornecedorId = pp._id; o.fornecedor = { tipo: pp.tipo, nome: pp.nome, telefone: pp.telefone || '', responsavel: pp.responsavel || '' }; desenhaForn(); }, p + 'forn-cad'),
        camposDono(o.fornecedor, desenhaForn, p + 'forn'));
    };
    desenhaForn();
    return h('section', { class: 'card stack', 'data-opcao': i },
      h('div', { class: 'spread' }, h('h3', null, D.opcoes.length > 1 ? `Carro ${i + 1}` : 'Carro'),
        h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: async () => {
          if (temCarroOpcao(o) && !await confirmBox('Tirar este carro?', 'O carro e as fotos serão removidos ao salvar.', 'Tirar', true)) return;
          D.removidos.fotos.push(...(c.fotos || [])); D.removidos.videos.push(...(c.videos || [])); D.removidos.originais.push(...Object.values(c.fotosOriginais || {}));
          D.opcoes.splice(i, 1); render();
        } }, 'Tirar carro')),
      h('div', { class: 'grid2' }, inp(c, 'marca', 'Marca', { id: p + 'marca', ph: 'Toyota' }), inp(c, 'modelo', 'Modelo', { id: p + 'modelo', ph: 'Corolla' }), inp(c, 'versao', 'Versão', { id: p + 'versao', ph: 'XEi 2.0' }),
        inp(c, 'ano', 'Ano', { id: p + 'ano', ph: '2020 ou 2019/20' }), inp(c, 'km', 'KM', { id: p + 'km', num: true, ph: '60.000' }), inp(c, 'cor', 'Cor', { id: p + 'cor' }),
        inp(c, 'cambio', 'Câmbio', { id: p + 'cambio', select: CAMBIOS }), inp(c, 'combustivel', 'Combustível', { id: p + 'combustivel', select: COMBUST }),
        inp(c, 'valor', 'Valor (R$)', { id: p + 'valor', num: true, ph: '115.000' }), inp(c, 'fipe', 'FIPE (R$)', { id: p + 'fipe', num: true, ph: '118.000' }),
        inp(c, 'placa', 'Placa', { id: p + 'placa', ph: 'ABC1D23', placa: true, dica: 'Só para controle. Não vai na mensagem ao cliente.' })),
      h('div', { class: 'field' }, h('label', { for: p + 'texto' }, 'Como o carro está'), ta,
        h('div', { class: 'muted small' }, 'Descreva o estado do carro. A mensagem ao cliente segue o modelo do repasse, com FIPE e valor no final.')),
      h('div', { class: 'actions' }, btIA), iaMsg,
      midiaBox, blocoForn);
  };
  const blocoCarros = h('div', { class: 'stack' },
    h('div', { class: 'spread' }, h('h2', { style: 'margin:0' }, 'Carros para o cliente'),
      h('button', { type: 'button', class: 'btn', onclick: () => { D.opcoes.push({ id: novoIdOpcao(), carro: {}, fornecedorId: null, fornecedor: { tipo: 'PF' }, verFornecedor: false }); D.rolarPara = D.opcoes.length - 1; render(); } }, '+ Adicionar carro')),
    D.opcoes.length ? null : h('div', { class: 'card muted small' }, 'Nenhum carro cadastrado. Toque em "+ Adicionar carro" para incluir opções. Esses carros não aparecem no Repasse, na Loja nem nos anúncios.'),
    ...D.opcoes.map(blocoOpcao));
  const blocoComissao = h('section', { class: 'card stack' }, h('h3', null, 'Comissão combinada'),
    h('div', { class: 'muted small' }, 'Do cliente, do fornecedor ou de ambos. Pode ser ajustada na conclusão.'),
    h('div', { class: 'grid2' }, inp(x, 'comissaoCliente', 'Paga pelo cliente (R$)', { num: true }), inp(x, 'comissaoFornecedor', 'Paga pelo fornecedor (R$)', { num: true })),
    inp(x, 'obsInterna', 'Observação interna', { area: true }));
  const salvar = async e => {
    const bt = e.currentTarget;
    if (!RG.nomeProprietario(D.cliente)) { toast('Informe o nome do cliente'); document.getElementById('cf-nome')?.focus(); return; }
    if (Object.values(D.estado).some(s => s && s.enviando)) { toast('Espere terminar o envio das fotos e vídeos'); return; }
    for (const [i, o] of D.opcoes.entries()) if (o.verFornecedor && RG.temProprietario(o.fornecedor)) {
      const er = RG.validarProprietario(o.fornecedor); if (er.length) { toast(er[0] + ' do fornecedor' + (D.opcoes.length > 1 ? ` do carro ${i + 1}` : '')); return; }
    }
    bt.disabled = true;
    try {
      if (D.clienteId && RG.chaveProprietario(S.proprietarios.get(D.clienteId)) !== RG.chaveProprietario(Object.assign({}, D.cliente, { tipo: 'PF' }))) D.clienteId = null;
      const clienteId = await salvarProprietario(Object.assign({}, D.cliente, { tipo: 'PF' }), D.clienteId);
      const opcoes = [];
      for (const o of D.opcoes) {
        let fornecedorId = null;
        if (o.verFornecedor && RG.temProprietario(o.fornecedor)) {
          if (o.fornecedorId && RG.chaveProprietario(S.proprietarios.get(o.fornecedorId)) !== RG.chaveProprietario(o.fornecedor)) o.fornecedorId = null;
          fornecedorId = await salvarProprietario(o.fornecedor, o.fornecedorId);
        }
        const carro = Object.assign({}, o.carro);
        if (carro.placa) carro.placa = RG.normalizarPlaca(carro.placa);
        const op = { id: o.id, carro, fornecedorId, fornecedor: fornecedorId ? RG.normalizarProprietario(S.proprietarios.get(fornecedorId)) : null };
        if (temCarroOpcao(op) || fornecedorId) opcoes.push(op);
      }
      const agora = nowISO();
      // `carro`/`fornecedor` da consultoria = a opção comprada (ou a primeira), para a lista e os relatórios
      const pri = opcoes.find(o => o.id === x.escolhida) || opcoes[0] || null;
      const dados = Object.assign({}, x, { clienteId, cliente: RG.normalizarProprietario(S.proprietarios.get(clienteId) || D.cliente), opcoes,
        escolhida: pri && x.escolhida === pri.id ? pri.id : null, carro: pri ? pri.carro : {}, fornecedorId: pri ? pri.fornecedorId : null, fornecedor: pri ? pri.fornecedor : null, atualizadoEm: agora });
      delete dados._id;
      // achou carro: a situação avança sozinha de "procurando" para "carro encontrado"
      if ((dados.status || 'procurando') === 'procurando' && opcoes.some(temCarroOpcao)) dados.status = 'encontrado';
      let id = D.id;
      if (id) { dados.historico = (x.historico || []).concat({ em: agora, texto: 'Consultoria editada' }).slice(-100); await colCons().doc(id).set(dados); }
      else { id = 'cons-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); Object.assign(dados, { criadoEm: agora, historico: [{ em: agora, texto: 'Consultoria aberta' }] }); await colCons().doc(id).set(dados); }
      S.consultorias.set(id, Object.assign({ _id: id }, dados));
      apagarArquivosCons(D.removidos);
      S.draftCons = null; toast('Consultoria salva');
      if (D.id) history.back(); else go('consultoria', { consId: id }, { replace: true });
    } catch (er) { bt.disabled = false; toast(dbErro(er)); }
  };
  const tela = h('div', { class: 'stack' },
    h('h1', null, D.id ? 'Editar consultoria' : 'Nova consultoria'),
    blocoCliente, blocoProcura, blocoCarros, blocoComissao,
    h('div', { class: 'actions end' }, h('button', { class: 'btn', onclick: cancelarFormCons }, 'Cancelar'),
      h('button', { class: 'btn primary', onclick: salvar }, 'Salvar consultoria')));
  if (D.rolarPara != null) { const alvo = D.rolarPara; D.rolarPara = null; setTimeout(() => { const el = tela.querySelector(`[data-opcao="${alvo}"]`); if (el) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); const m = el.querySelector('input'); if (m) m.focus({ preventScroll: true }); } }, 50); }
  return tela;
}

TELAS.consultorias = vConsultorias;
TELAS.consultoria = vConsultoria;
TELAS.consultoriaForm = vConsultoriaForm;
