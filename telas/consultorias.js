// CARRU Anúncios · Tela: Consultorias (dentro de Loja / Catálogo).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
// Consultoria: um cliente (pessoa física) pede ajuda para achar um carro; a CARRU acha opções com fornecedores,
// manda ao cliente (texto no molde do repasse + fotos e vídeos), negocia e ganha comissão (do cliente e/ou do fornecedor).
// Os carros ficam só na consultoria: não entram no Repasse nem na Loja.
// Ao fechar, o vendedor escolhe a opção que o cliente comprou; ela vira `carro`/`fornecedor` da consultoria
// e uma movimentação "consultoria" (RG.movimentoConsultoria), que aparece separada nos relatórios.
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
  catch { toast('Atenção: não consegui registrar a consultoria no relatório'); }
}
const chipStatusCons = st => h('span', { class: 'chip' + (st === 'fechada' ? ' good' : st === 'desistiu' ? ' bad' : '') }, RG.STATUS_CONSULTORIA[st || 'procurando'] || st);

// ---------- Lista ----------
function vConsultorias() {
  const f = S.filtroCons || 'abertas';
  const todas = listaCons();
  const lista = todas.filter(x => f === 'todas' ? true : f === 'fechadas' ? x.status === 'fechada' : f === 'desistiu' ? x.status === 'desistiu' : consAberta(x));
  const nConcluidas = todas.filter(x => x.status === 'fechada').length;
  const abertas = todas.filter(consAberta).length;
  return h('div', { class: 'stack' },
    abaLoja('consultorias'),
    h('div', { class: 'pagehead' },
      h('div', null, h('h1', null, 'Consultorias'),
        h('div', { class: 'muted small' }, `${abertas} em andamento · quando alguém pede ajuda para achar um carro`)),
      h('button', { class: 'btn accent', onclick: () => abrirFormCons(null) }, '+ Nova consultoria')),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Filtrar consultorias' },
      ...[['abertas', 'Em andamento'], ['fechadas', 'Concluídas' + (nConcluidas ? ` (${nConcluidas})` : '')], ['desistiu', 'Desistências'], ['todas', 'Todas']].map(([v, l]) =>
        h('button', { type: 'button', 'aria-pressed': String(f === v), onclick: () => { S.filtroCons = v; render(); } }, l))),
    lista.length ? h('div', { class: 'stack', style: 'gap:8px' }, lista.map(x => {
      const cl = clienteDaCons(x), ops = opcoesDaCons(x), esc = opcaoEscolhida(x);
      const umCarro = esc || (ops.length === 1 ? ops[0] : null), c = (umCarro && umCarro.carro) || {};
      const linhaCarro = umCarro ? [nomeCarroCons(c), c.versao, c.ano].filter(Boolean).join(' ') + (parseNum(c.valor) ? ' · ' + fmtR(c.valor) : '')
        : ops.length > 1 ? `${ops.length} opções: ` + ops.map(o => nomeCarroCons(o.carro) || 'carro').join(', ') : 'Procura: ' + (x.procura || 'não informado');
      const fo = umCarro ? fornecedorDaOpcao(umCarro) : null;
      return h('button', { class: 'card stack', style: 'text-align:left;gap:4px;cursor:pointer;width:100%', onclick: () => go('consultoria', { consId: x._id }) },
        h('div', { class: 'spread' }, h('b', null, RG.nomeProprietario(cl) || 'Cliente sem nome'), chipStatusCons(x.status)),
        h('div', { class: 'small' }, linhaCarro),
        h('div', { class: 'small muted' }, [RG.nomeProprietario(fo) ? 'Fornecedor: ' + RG.nomeProprietario(fo) : '',
          RG.comissaoDaConsultoria(x) != null ? 'Comissão ' + fmtR(RG.comissaoDaConsultoria(x)) : ''].filter(Boolean).join(' · ') || null));
    })) : h('div', { class: 'empty' }, h('h2', null, f === 'abertas' ? 'Nenhuma consultoria em andamento' : f === 'fechadas' ? 'Nenhuma consultoria concluída ainda' : f === 'desistiu' ? 'Nenhuma desistência' : 'Nada aqui'),
      h('p', null, 'Quando alguém pedir ajuda para achar um carro, toque em "+ Nova consultoria" e anote o que a pessoa procura.')));
}
// Abas no topo da Loja: carros à venda / consultorias
function abaLoja(atual) {
  const n = listaCons().filter(consAberta).length;
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Loja' },
    h('button', { type: 'button', 'aria-pressed': String(atual === 'carros'), onclick: () => { if (atual !== 'carros') go('estoque', { estoque: 'loja' }); } }, 'Carros à venda'),
    h('button', { type: 'button', 'aria-pressed': String(atual === 'consultorias'), onclick: () => { if (atual !== 'consultorias') go('consultorias'); } }, 'Consultorias' + (n ? ` (${n})` : '')));
}

// ---------- Detalhe ----------
const pessoaCons = (p, vazio) => {
  if (!RG.nomeProprietario(p)) return h('span', { class: 'muted small' }, vazio);
  const w = linkWhats(p.telefone);
  return h('div', null, h('b', null, p.nome), p.tipo === 'PJ' ? ' · Empresa' : '', p.telefone ? h('div', { class: 'small' }, w ? h('a', { href: w, target: '_blank', rel: 'noopener' }, p.telefone) : p.telefone) : null,
    p.responsavel ? h('div', { class: 'small muted' }, 'Responsável: ' + p.responsavel) : null);
};
// Um carro de opção: mensagem para o cliente (molde do repasse), fotos e vídeos, fornecedor e dados internos
function cartaoOpcao(o, i, n, escolhida) {
  const c = o.carro || {}, midia = midiaDoCarro(c), nome = nomeCarroCons(c) || 'Carro sem nome';
  const kv = (k, v) => v == null || v === '' ? null : [h('dt', null, k), h('dd', null, v)];
  return h('section', { class: 'card stack' + (escolhida ? ' destaque' : '') },
    h('div', { class: 'spread' }, h('h3', null, (n > 1 ? `Opção ${i + 1}: ` : '') + [nome, c.ano].filter(Boolean).join(' ')),
      escolhida ? h('span', { class: 'chip good' }, 'Cliente comprou') : null),
    h('pre', { class: 'textbox', style: 'white-space:pre-wrap;margin:0;font-family:inherit;font-size:inherit' }, textoOpcaoCons(c)),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => copyText(textoOpcaoCons(c), 'Texto') }, 'Copiar texto'),
      midia.length ? h('button', { class: 'btn', onclick: () => escolherMidia(c) }, `Baixar fotos e vídeos (${midia.length})`) : null),
    midia.length ? h('div', { class: 'photos' }, midia.map((m, j) => m.tipo === 'video' ? miniVideo(m.id, m.rotulo, () => verMidia(midia, j, nome))
      : h('button', { type: 'button', class: 'photo', 'aria-label': m.rotulo, onclick: () => verMidia(midia, j, nome) }, h('img', { src: m.url, alt: m.rotulo, loading: 'lazy' })))) : null,
    h('div', { class: 'stack', style: 'gap:4px' }, h('b', { class: 'small' }, 'Fornecedor'), pessoaCons(fornecedorDaOpcao(o), 'não informado')),
    c.placa || c.obs ? h('dl', { class: 'kv' }, kv('Placa (interna)', c.placa ? RG.formatarPlaca(c.placa) : null), kv('Observações', c.obs)) : null);
}
function vConsultoria() {
  const x = S.consultorias && S.consultorias.get(S.consId);
  if (!x || x.deletadoEm) return h('div', { class: 'stack' }, h('p', null, 'Consultoria não encontrada.'), h('button', { class: 'btn', onclick: () => go('consultorias') }, 'Voltar'));
  const st = x.status || 'procurando', cl = clienteDaCons(x), fechada = st === 'fechada', ops = opcoesDaCons(x), esc = opcaoEscolhida(x);
  const kv = (k, v) => v == null || v === '' ? null : [h('dt', null, k), h('dd', null, v)];
  const c = x.carro || {};
  const mudarStatus = async novo => { try { await salvarCons(x._id, { status: novo, historico: (x.historico || []).concat({ em: nowISO(), texto: 'Situação: ' + RG.STATUS_CONSULTORIA[novo] }).slice(-100) }); render(); } catch (e) { toast(dbErro(e)); } };
  // fechada: a opção comprada primeiro
  const ordem = fechada && esc ? [esc, ...ops.filter(o => o !== esc)] : ops;
  return h('div', { class: 'stack' },
    h('div', { class: 'pagehead' },
      h('div', null, h('h1', null, RG.nomeProprietario(cl) || 'Consultoria'), h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, chipStatusCons(st),
        x.criadoEm ? h('span', { class: 'small muted' }, 'Aberta em ' + new Date(x.criadoEm).toLocaleDateString('pt-BR')) : null)),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => abrirFormCons(x) }, 'Editar'))),
    fechada ? null : h('section', { class: 'card stack' }, h('h3', null, 'Situação'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Situação da consultoria' },
        ...['procurando', 'encontrado', 'negociando'].map(v => h('button', { type: 'button', 'aria-pressed': String(st === v), onclick: () => mudarStatus(v) }, RG.STATUS_CONSULTORIA[v]))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: () => fecharCons(x) }, 'Fechar consultoria (cliente comprou)'),
        st === 'desistiu' ? null : h('button', { class: 'btn', onclick: async () => { if (await confirmBox('O cliente desistiu?', 'A consultoria sai da lista "em andamento". Dá para reabrir depois.', 'Desistiu')) mudarStatus('desistiu'); } }, 'Cliente desistiu'))),
    fechada ? h('section', { class: 'card stack' }, h('h3', null, 'Fechada'),
      h('dl', { class: 'kv' },
        kv('Fechada em', x.fechadaEm ? new Date(x.fechadaEm).toLocaleDateString('pt-BR') : null),
        kv('Carro comprado', [nomeCarroCons(c), c.versao, c.ano].filter(Boolean).join(' ') || null),
        kv('Valor do carro', parseNum(c.valor) != null ? fmtR(c.valor) : null),
        kv('Comissão do cliente', parseNum(x.comissaoCliente) != null ? fmtR(x.comissaoCliente) : null),
        kv('Comissão do fornecedor', parseNum(x.comissaoFornecedor) != null ? fmtR(x.comissaoFornecedor) : null),
        kv('Gastos', parseNum(x.gastos) != null ? fmtR(x.gastos) : null),
        kv('Lucro', RG.lucroDaVenda({ comissao: RG.comissaoDaConsultoria(x), gastos: x.gastos }) != null ? fmtR(RG.lucroDaVenda({ comissao: RG.comissaoDaConsultoria(x), gastos: x.gastos })) : null),
        kv('Para onde foi', textoDestinosR(x.comissaoDestinos) || null)),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: async () => {
        if (!await confirmBox('Reabrir a consultoria?', 'O fechamento sai dos relatórios (fica registrado como "consultoria reaberta").', 'Reabrir')) return;
        try { await salvarCons(x._id, { status: 'negociando', fechadaEm: null }); await registrarMovCons('consultoria_desfeita', Object.assign({}, x, S.consultorias.get(x._id))); toast('Consultoria reaberta'); render(); } catch (e) { toast(dbErro(e)); }
      } }, 'Reabrir'))) : st === 'desistiu' ? h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => mudarStatus('procurando') }, 'Reabrir consultoria')) : null,
    h('section', { class: 'card stack' }, h('h3', null, 'Cliente'), pessoaCons(cl, 'não informado'),
      x.procura || parseNum(x.valorMax) ? h('div', { class: 'stack', style: 'gap:4px' }, h('b', { class: 'small' }, 'O que procura'),
        x.procura ? h('div', { style: 'white-space:pre-wrap' }, x.procura) : null,
        parseNum(x.valorMax) ? h('div', { class: 'small muted' }, 'Até ' + fmtR(x.valorMax)) : null) : null,
      !fechada && (RG.comissaoDaConsultoria(x) != null) ? h('div', { class: 'small muted' }, `Comissão combinada: ${[parseNum(x.comissaoCliente) != null ? 'cliente ' + fmtR(x.comissaoCliente) : '', parseNum(x.comissaoFornecedor) != null ? 'fornecedor ' + fmtR(x.comissaoFornecedor) : ''].filter(Boolean).join(' + ')}`) : null),
    h('div', { class: 'spread' }, h('h2', { style: 'margin:0' }, ops.length > 1 ? `Carros encontrados (${ops.length})` : 'Carro encontrado'),
      fechada ? null : h('button', { class: 'btn', onclick: () => abrirFormCons(x, { novaOpcao: true }) }, '+ Adicionar carro')),
    ops.length ? h('div', { class: 'stack' }, ordem.map(o => cartaoOpcao(o, ops.indexOf(o), ops.length, fechada && o === esc)))
      : h('div', { class: 'card muted small' }, 'Ainda sem carro. Quando achar, toque em "+ Adicionar carro": cadastre o carro, escreva como ele está e coloque as fotos. Ele fica só na consultoria, fora do Repasse e da Loja. Dá para cadastrar várias opções para o cliente escolher.'),
    x.obsInterna ? h('section', { class: 'card stack' }, h('h3', null, 'Observação interna'), h('div', { style: 'white-space:pre-wrap' }, x.obsInterna)) : null,
    (x.historico || []).length ? h('details', { class: 'card' }, h('summary', null, 'Histórico'),
      h('ul', { class: 'small' }, x.historico.slice().reverse().map(e => h('li', null, new Date(e.em).toLocaleString('pt-BR') + ' · ' + e.texto)))) : null,
    fechada ? null : h('div', { class: 'actions' }, h('button', { class: 'btn danger', onclick: async () => {
      if (!await confirmBox('Apagar consultoria?', 'Apaga esta consultoria (o cadastro do cliente e do fornecedor continua em Clientes).', 'Apagar', true)) return;
      try { await salvarCons(x._id, { deletadoEm: nowISO() }); toast('Consultoria apagada'); go('consultorias', {}, { replace: true }); } catch (e) { toast(dbErro(e)); }
    } }, 'Apagar consultoria')));
}

// ---------- Fechar: qual carro o cliente comprou, valores finais, comissões, divisão entre contas PF e gastos ----------
function fecharCons(x) {
  const ops = opcoesDaCons(x), contas = contasPFConsultoria();
  let op = ops.find(o => o.id === x.escolhida) || ops[0] || null;
  const st = { valor: parseNum(op && op.carro && op.carro.valor), comissaoCliente: parseNum(x.comissaoCliente), comissaoFornecedor: parseNum(x.comissaoFornecedor), gastos: parseNum(x.gastos), dest: {}, mexeu: false, mexeuValor: false };
  const total = () => RG.comissaoDaConsultoria(st);
  const aplicar = ds => { st.dest = {}; for (const d of RG.normalizarDestinos(ds)) st.dest[d.contaId] = d.valor; };
  aplicar(RG.distribuirComissao(total(), contas));
  const destinos = () => contas.map(k => ({ contaId: k.id, nome: k.nome, tipo: 'PF', valor: st.dest[k.id] })).filter(d => parseNum(d.valor) > 0);
  const inputs = {}, status = h('div', { class: 'small', role: 'status' }), resumoEl = h('div', { class: 'small muted', role: 'status' });
  const atualiza = () => {
    const t = total();
    if (!st.mexeu) { aplicar(RG.distribuirComissao(t, contas)); for (const k of contas) if (inputs[k.id]) inputs[k.id].value = st.dest[k.id] ? fmtN(st.dest[k.id]) : ''; }
    const dist = Math.round(RG.somaDestinos(destinos()) * 100) / 100, falta = t == null ? 0 : Math.round((t - dist) * 100) / 100;
    status.className = 'small ' + (t == null ? 'muted' : falta < 0 ? 'notice bad' : falta > 0 ? 'notice warn' : 'notice good');
    status.textContent = t == null ? 'Informe a comissão para dividir entre as contas.' : falta === 0 ? `Comissão toda distribuída (${fmtR(dist)}).` : falta > 0 ? `Distribuído ${fmtR(dist)} de ${fmtR(t)}. Falta ${fmtR(falta)} (fica como "sem conta").` : `A divisão passou da comissão em ${fmtR(-falta)}.`;
    resumoEl.textContent = t == null ? 'O lucro é a comissão (do cliente mais a do fornecedor) menos os gastos.' : `Comissão total: ${fmtR(t)} · Lucro: ${fmtR(RG.lucroDaVenda({ comissao: t, gastos: st.gastos }))}`;
  };
  const campo = (k, label, dica) => h('div', { class: 'field' }, h('label', { for: 'fc-' + k }, label),
    h('input', { id: 'fc-' + k, type: 'text', inputmode: 'numeric', value: st[k] == null ? '' : fmtN(st[k]), oninput: e => { st[k] = parseNum(e.target.value); if (k === 'valor') st.mexeuValor = true; atualiza(); }, onblur: e => { if (st[k] != null) e.target.value = fmtN(st[k]); } }),
    dica ? h('div', { class: 'muted small' }, dica) : null);
  const rotuloOp = (o, i) => `Opção ${i + 1}: ` + ([nomeCarroCons(o.carro), o.carro && o.carro.ano].filter(Boolean).join(' ') || 'carro sem nome') + (parseNum(o.carro && o.carro.valor) ? ' · ' + fmtR(o.carro.valor) : '');
  return new Promise(res => {
    const fechar = v => { ov.remove(); res(v); };
    const ok = async () => {
      const t = total();
      if (!op) { toast('Cadastre o carro que o cliente comprou (Editar → + Adicionar carro)'); return; }
      if (st.valor == null || st.valor <= 0) { toast('Informe o valor do carro'); return; }
      if (t == null) { toast('Informe a comissão (do cliente, do fornecedor ou das duas)'); return; }
      const ds = RG.normalizarDestinos(destinos());
      if (RG.somaDestinos(ds) - t > 0.009) { toast('A divisão entre as contas passou da comissão'); return; }
      const agora = nowISO(), carro = Object.assign({}, op.carro, { valor: st.valor }), fo = fornecedorDaOpcao(op);
      const patch = { status: 'fechada', fechadaEm: agora, escolhida: op.id, carro, fornecedorId: op.fornecedorId || null, fornecedor: RG.nomeProprietario(fo) ? RG.normalizarProprietario(fo) : null,
        opcoes: ops.map(o => o.id === op.id ? Object.assign({}, o, { carro }) : o),
        comissaoCliente: st.comissaoCliente, comissaoFornecedor: st.comissaoFornecedor, gastos: st.gastos, comissaoDestinos: ds.length ? ds : null,
        historico: (x.historico || []).concat({ em: agora, texto: 'Consultoria fechada: ' + (nomeCarroCons(carro) || 'carro') }).slice(-100) };
      try {
        await salvarCons(x._id, patch);
        await registrarMovCons('consultoria', Object.assign({}, x, patch), { valorCarro: st.valor, comissaoCliente: st.comissaoCliente, comissaoFornecedor: st.comissaoFornecedor, gastos: st.gastos, destinos: ds });
        toast('Consultoria fechada'); fechar(true); render();
      } catch (e) { toast(dbErro(e)); }
    };
    const campoValor = campo('valor', 'Valor do carro (R$)', 'Por quanto o cliente comprou. Entra no "faturamento de consultorias", separado das vendas.');
    const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) fechar(null); } },
      h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Fechar consultoria', onsubmit: e => { e.preventDefault(); ok(); } },
        h('h2', null, 'Fechar consultoria'),
        h('p', { class: 'muted small', style: 'margin:0' }, `${RG.nomeProprietario(clienteDaCons(x)) || 'Cliente'}. Esses valores ficam só nos relatórios.`),
        ops.length > 1 ? h('div', { class: 'field' }, h('label', { for: 'fc-opcao' }, 'Qual carro o cliente comprou?'),
          h('select', { id: 'fc-opcao', onchange: e => {
            op = ops.find(o => o.id === e.target.value) || op;
            if (!st.mexeuValor) { st.valor = parseNum(op.carro && op.carro.valor); const i = document.getElementById('fc-valor'); if (i) i.value = st.valor == null ? '' : fmtN(st.valor); atualiza(); }
          } }, ops.map((o, i) => h('option', { value: o.id, selected: op && o.id === op.id ? 'selected' : null }, rotuloOp(o, i)))))
          : !ops.length ? h('div', { class: 'notice warn small' }, 'Esta consultoria ainda não tem carro. Cancele, toque em "+ Adicionar carro" e cadastre o carro que o cliente comprou.') : null,
        campoValor,
        h('div', { class: 'grid2' }, campo('comissaoCliente', 'Comissão paga pelo cliente (R$)'), campo('comissaoFornecedor', 'Comissão paga pelo fornecedor (R$)')),
        h('div', { class: 'card stack', style: 'padding:12px' },
          h('b', null, 'Para onde vai a comissão (só contas PF)'),
          contas.length ? h('div', { class: 'grid2' }, contas.map(k => h('div', { class: 'field' }, h('label', { for: 'fc-dest-' + k.id }, rotuloConta(k)),
            inputs[k.id] = h('input', { id: 'fc-dest-' + k.id, type: 'text', inputmode: 'numeric', placeholder: '0', value: st.dest[k.id] ? fmtN(st.dest[k.id]) : '',
              oninput: e => { st.dest[k.id] = parseNum(e.target.value); st.mexeu = true; atualiza(); }, onblur: e => { if (st.dest[k.id] != null) e.target.value = fmtN(st.dest[k.id]); } }))))
            : h('div', { class: 'notice warn small' }, 'Nenhuma conta PF cadastrada. Cadastre em Configurações → Contas da comissão; até lá a comissão fica como "sem conta".'),
          status),
        campo('gastos', 'Gastos da CARRU (R$, opcional)', 'Vistoria, deslocamento, documentação... O lucro é a comissão menos esses gastos.'),
        resumoEl,
        h('div', { class: 'actions end' }, h('button', { type: 'button', class: 'btn', onclick: () => fechar(null) }, 'Cancelar'), h('button', { type: 'submit', class: 'btn primary' }, 'Fechar consultoria'))));
    document.body.append(ov); atualiza();
    const i = ov.querySelector('select, input'); i.focus(); if (i.select) i.select();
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
      D.estado[o.id] = { msg: { t: 'bad', m: e && e.code === 'quota_or_state' ? 'O espaço de fotos acabou. Libere espaço em Configurações.' : 'Não consegui enviar uma das fotos. Tente de novo.' } };
      redesenha(); return;
    }
  }
  D.estado[o.id] = { msg: files.length > lote.length ? { t: 'warn', m: `Limite de ${MAX_FOTOS} fotos: ${files.length - lote.length} ficaram de fora.` } : { t: 'good', m: 'Fotos enviadas. Lembre de salvar a consultoria.' } };
  redesenha();
}
async function enviarVideosOpcao(D, o, files, redesenha) {
  const c = o.carro; c.videos = c.videos || [];
  const lote = files.filter(f => /^video\//.test(f.type) || /\.(mp4|mov|webm)$/i.test(f.name)).slice(0, MAX_VIDEOS - c.videos.length);
  const ok = lote.filter(f => f.size <= MAX_VIDEO_MB * 1048576), grandes = lote.length - ok.length;
  D.estado[o.id] = { enviando: true };
  for (let i = 0; i < ok.length; i++) {
    D.estado[o.id].msg = { t: 'info', m: `Enviando vídeo ${i + 1} de ${ok.length} (${(ok[i].size / 1048576).toFixed(0)} MB). Não feche esta tela...` }; redesenha();
    try {
      const tipo = ok[i].type || (/\.mov$/i.test(ok[i].name) ? 'video/quicktime' : 'video/mp4');
      const r = await S.assets.uploadVideo(ok[i].type ? ok[i] : new Blob([ok[i]], { type: tipo }));
      c.videos.push(r.id); D.novos.videos.push(r.id);
    } catch (e) {
      D.estado[o.id] = { msg: { t: 'bad', m: e && e.code === 'sem_pasta_videos' ? 'A pasta de vídeos ainda não foi criada no Supabase.' : 'Não consegui enviar o vídeo. Tente de novo.' } };
      redesenha(); return;
    }
  }
  D.estado[o.id] = { msg: grandes ? { t: 'warn', m: `${grandes} vídeo(s) passaram de ${MAX_VIDEO_MB} MB e ficaram de fora.` } : { t: 'good', m: 'Vídeo enviado. Lembre de salvar a consultoria.' } };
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
        onblur: e => { if (o.num && obj[k] != null) e.target.value = fmtN(obj[k]); if (o.tel && obj[k]) { obj[k] = RG.formatarTelefone(obj[k]); e.target.value = obj[k]; } } }),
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
          : h('div', { class: 'muted small' }, 'As fotos e vídeos ficam guardados aqui para mandar ao cliente (a foto original fica guardada para baixar).'),
        est.msg ? h('div', { class: 'notice small ' + est.msg.t }, est.msg.m) : null);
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
        iaMsg.className = 'small'; fill(iaMsg, 'Texto melhorado. Confira antes de mandar. ', h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: () => { c.texto = o.textoAnterior; ta.value = c.texto; delete o.textoAnterior; fill(iaMsg); } }, 'Voltar ao meu texto'));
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
          if (temCarroOpcao(o) && !await confirmBox('Tirar este carro?', 'O carro, o texto e as fotos dele saem da consultoria quando você salvar.', 'Tirar', true)) return;
          D.removidos.fotos.push(...(c.fotos || [])); D.removidos.videos.push(...(c.videos || [])); D.removidos.originais.push(...Object.values(c.fotosOriginais || {}));
          D.opcoes.splice(i, 1); render();
        } }, 'Tirar carro')),
      h('div', { class: 'grid2' }, inp(c, 'marca', 'Marca', { id: p + 'marca', ph: 'Toyota' }), inp(c, 'modelo', 'Modelo', { id: p + 'modelo', ph: 'Corolla' }), inp(c, 'versao', 'Versão', { id: p + 'versao', ph: 'XEi 2.0' }),
        inp(c, 'ano', 'Ano', { id: p + 'ano', ph: '2020 ou 2019/20' }), inp(c, 'km', 'KM', { id: p + 'km', num: true, ph: '60.000' }), inp(c, 'cor', 'Cor', { id: p + 'cor' }),
        inp(c, 'cambio', 'Câmbio', { id: p + 'cambio', select: CAMBIOS }), inp(c, 'combustivel', 'Combustível', { id: p + 'combustivel', select: COMBUST }),
        inp(c, 'valor', 'Valor (R$)', { id: p + 'valor', num: true, ph: '115.000' }), inp(c, 'fipe', 'FIPE (R$)', { id: p + 'fipe', num: true, ph: '118.000' }),
        inp(c, 'placa', 'Placa (interna)', { id: p + 'placa', ph: 'ABC1D23' })),
      h('div', { class: 'field' }, h('label', { for: p + 'texto' }, 'Como o carro está'), ta,
        h('div', { class: 'muted small' }, 'Escreva do seu jeito. O texto para o cliente sai no molde do repasse: modelo, ano e ficha em cima, este texto no meio, FIPE e valor no fim.')),
      h('div', { class: 'actions' }, btIA), iaMsg,
      midiaBox, blocoForn);
  };
  const blocoCarros = h('div', { class: 'stack' },
    h('div', { class: 'spread' }, h('h2', { style: 'margin:0' }, 'Carros para o cliente'),
      h('button', { type: 'button', class: 'btn', onclick: () => { D.opcoes.push({ id: novoIdOpcao(), carro: {}, fornecedorId: null, fornecedor: { tipo: 'PF' }, verFornecedor: false }); D.rolarPara = D.opcoes.length - 1; render(); } }, '+ Adicionar carro')),
    D.opcoes.length ? null : h('div', { class: 'card muted small' }, 'Ainda sem carro. Quando achar, toque em "+ Adicionar carro". Dá para cadastrar várias opções para o cliente escolher; os carros ficam só aqui, fora do Repasse, da Loja e dos anúncios.'),
    ...D.opcoes.map(blocoOpcao));
  const blocoComissao = h('section', { class: 'card stack' }, h('h3', null, 'Comissão combinada'),
    h('div', { class: 'muted small' }, 'Pode ser do cliente, do fornecedor ou das duas. Na hora de fechar dá para ajustar. A comissão de consultoria vai só para contas PF.'),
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
