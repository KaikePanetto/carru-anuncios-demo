// CARRU Anúncios · Tela: Consultorias (dentro de Loja / Catálogo).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
// Consultoria: um cliente (pessoa física) pede ajuda para achar um carro; a CARRU acha com um fornecedor, negocia
// e ganha comissão (do cliente e/ou do fornecedor). O carro fica só na consultoria: não entra no Repasse nem na Loja.
// Ao fechar, vira uma movimentação "consultoria" (RG.movimentoConsultoria) e aparece separada nos relatórios.
'use strict';

const colCons = () => S.db.collection('consultorias');
const listaCons = () => [...(S.consultorias || new Map()).values()].filter(x => !x.deletadoEm)
  .sort((a, b) => String(b.atualizadoEm || b.criadoEm || '').localeCompare(String(a.atualizadoEm || a.criadoEm || '')));
const consAberta = x => !['fechada', 'desistiu'].includes(x.status || 'procurando');
const clienteDaCons = x => (x && x.clienteId && S.proprietarios.get(x.clienteId)) || (x && x.cliente) || null;
const fornecedorDaCons = x => (x && x.fornecedorId && S.proprietarios.get(x.fornecedorId)) || (x && x.fornecedor) || null;
const carroDaCons = x => [x && x.carro && x.carro.marca, x && x.carro && x.carro.modelo].filter(Boolean).join(' ').trim();
const nomeCons = x => { const cl = RG.nomeProprietario(clienteDaCons(x)); return (cl || 'Cliente sem nome') + (carroDaCons(x) ? ' · ' + carroDaCons(x) : ''); };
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
      const cl = clienteDaCons(x), c = x.carro || {};
      return h('button', { class: 'card stack', style: 'text-align:left;gap:4px;cursor:pointer;width:100%', onclick: () => go('consultoria', { consId: x._id }) },
        h('div', { class: 'spread' }, h('b', null, RG.nomeProprietario(cl) || 'Cliente sem nome'), chipStatusCons(x.status)),
        h('div', { class: 'small' }, carroDaCons(x) ? [carroDaCons(x), c.versao, c.ano].filter(Boolean).join(' ') + (parseNum(c.valor) ? ' · ' + fmtR(c.valor) : '') : 'Procura: ' + (x.procura || 'não informado')),
        h('div', { class: 'small muted' }, [RG.nomeProprietario(fornecedorDaCons(x)) ? 'Fornecedor: ' + RG.nomeProprietario(fornecedorDaCons(x)) : '',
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
function vConsultoria() {
  const x = S.consultorias && S.consultorias.get(S.consId);
  if (!x || x.deletadoEm) return h('div', { class: 'stack' }, h('p', null, 'Consultoria não encontrada.'), h('button', { class: 'btn', onclick: () => go('consultorias') }, 'Voltar'));
  const st = x.status || 'procurando', c = x.carro || {}, cl = clienteDaCons(x), fo = fornecedorDaCons(x), fechada = st === 'fechada';
  const kv = (k, v) => v == null || v === '' ? null : [h('dt', null, k), h('dd', null, v)];
  const pessoa = (p, vazio) => {
    if (!RG.nomeProprietario(p)) return h('span', { class: 'muted small' }, vazio);
    const w = linkWhats(p.telefone);
    return h('div', null, h('b', null, p.nome), p.tipo === 'PJ' ? ' · Empresa' : '', p.telefone ? h('div', { class: 'small' }, w ? h('a', { href: w, target: '_blank', rel: 'noopener' }, p.telefone) : p.telefone) : null,
      p.responsavel ? h('div', { class: 'small muted' }, 'Responsável: ' + p.responsavel) : null);
  };
  const mudarStatus = async novo => { try { await salvarCons(x._id, { status: novo, historico: (x.historico || []).concat({ em: nowISO(), texto: 'Situação: ' + RG.STATUS_CONSULTORIA[novo] }).slice(-100) }); render(); } catch (e) { toast(dbErro(e)); } };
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
    h('div', { class: 'grid2', style: 'align-items:start' },
      h('section', { class: 'card stack' }, h('h3', null, 'Cliente'), pessoa(cl, 'não informado'),
        x.procura || parseNum(x.valorMax) ? h('div', { class: 'stack', style: 'gap:4px' }, h('b', { class: 'small' }, 'O que procura'),
          x.procura ? h('div', { style: 'white-space:pre-wrap' }, x.procura) : null,
          parseNum(x.valorMax) ? h('div', { class: 'small muted' }, 'Até ' + fmtR(x.valorMax)) : null) : null),
      h('section', { class: 'card stack' }, h('h3', null, 'Fornecedor do carro'), pessoa(fo, 'ainda não informado'))),
    h('section', { class: 'card stack' }, h('h3', null, 'Carro da consultoria'),
      carroDaCons(x) || c.ano ? h('dl', { class: 'kv' },
        kv('Carro', [carroDaCons(x), c.versao].filter(Boolean).join(' ')), kv('Ano', c.ano), kv('KM', parseNum(c.km) != null ? fmtN(c.km) + ' km' : null),
        kv('Cor', c.cor), kv('Câmbio', c.cambio), kv('Combustível', c.combustivel), kv('Placa', c.placa ? RG.formatarPlaca(c.placa) : null),
        kv('Valor', parseNum(c.valor) != null ? fmtR(c.valor) : null), kv('Observações', c.obs)) : h('div', { class: 'muted small' }, 'Ainda sem carro. Quando achar, toque em Editar e cadastre o carro aqui: ele fica só na consultoria, fora do Repasse e da Loja.'),
      !fechada && (RG.comissaoDaConsultoria(x) != null) ? h('div', { class: 'small muted' }, `Comissão combinada: ${[parseNum(x.comissaoCliente) != null ? 'cliente ' + fmtR(x.comissaoCliente) : '', parseNum(x.comissaoFornecedor) != null ? 'fornecedor ' + fmtR(x.comissaoFornecedor) : ''].filter(Boolean).join(' + ')}`) : null),
    x.obsInterna ? h('section', { class: 'card stack' }, h('h3', null, 'Observação interna'), h('div', { style: 'white-space:pre-wrap' }, x.obsInterna)) : null,
    (x.historico || []).length ? h('details', { class: 'card' }, h('summary', null, 'Histórico'),
      h('ul', { class: 'small' }, x.historico.slice().reverse().map(e => h('li', null, new Date(e.em).toLocaleString('pt-BR') + ' · ' + e.texto)))) : null,
    fechada ? null : h('div', { class: 'actions' }, h('button', { class: 'btn danger', onclick: async () => {
      if (!await confirmBox('Apagar consultoria?', 'Apaga esta consultoria (o cadastro do cliente e do fornecedor continua em Clientes).', 'Apagar', true)) return;
      try { await salvarCons(x._id, { deletadoEm: nowISO() }); toast('Consultoria apagada'); go('consultorias', {}, { replace: true }); } catch (e) { toast(dbErro(e)); }
    } }, 'Apagar consultoria')));
}

// ---------- Fechar: valores finais, comissões (cliente e fornecedor), divisão entre contas PF e gastos ----------
function fecharCons(x) {
  const c = x.carro || {}, contas = contasPFConsultoria();
  const st = { valor: parseNum(c.valor), comissaoCliente: parseNum(x.comissaoCliente), comissaoFornecedor: parseNum(x.comissaoFornecedor), gastos: parseNum(x.gastos), dest: {}, mexeu: false };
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
    h('input', { id: 'fc-' + k, type: 'text', inputmode: 'numeric', value: st[k] == null ? '' : fmtN(st[k]), oninput: e => { st[k] = parseNum(e.target.value); atualiza(); }, onblur: e => { if (st[k] != null) e.target.value = fmtN(st[k]); } }),
    dica ? h('div', { class: 'muted small' }, dica) : null);
  return new Promise(res => {
    const fechar = v => { ov.remove(); res(v); };
    const ok = async () => {
      const t = total();
      if (st.valor == null || st.valor <= 0) { toast('Informe o valor do carro'); return; }
      if (t == null) { toast('Informe a comissão (do cliente, do fornecedor ou das duas)'); return; }
      const ds = RG.normalizarDestinos(destinos());
      if (RG.somaDestinos(ds) - t > 0.009) { toast('A divisão entre as contas passou da comissão'); return; }
      const agora = nowISO();
      const patch = { status: 'fechada', fechadaEm: agora, carro: Object.assign({}, c, { valor: st.valor }), comissaoCliente: st.comissaoCliente, comissaoFornecedor: st.comissaoFornecedor, gastos: st.gastos, comissaoDestinos: ds.length ? ds : null,
        historico: (x.historico || []).concat({ em: agora, texto: 'Consultoria fechada' }).slice(-100) };
      try {
        await salvarCons(x._id, patch);
        await registrarMovCons('consultoria', Object.assign({}, x, patch), { valorCarro: st.valor, comissaoCliente: st.comissaoCliente, comissaoFornecedor: st.comissaoFornecedor, gastos: st.gastos, destinos: ds });
        toast('Consultoria fechada'); fechar(true); render();
      } catch (e) { toast(dbErro(e)); }
    };
    const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) fechar(null); } },
      h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Fechar consultoria', onsubmit: e => { e.preventDefault(); ok(); } },
        h('h2', null, 'Fechar consultoria'),
        h('p', { class: 'muted small', style: 'margin:0' }, `${nomeCons(x)}. Esses valores ficam só nos relatórios.`),
        campo('valor', 'Valor do carro (R$)', 'Por quanto o cliente comprou. Entra no "faturamento de consultorias", separado das vendas.'),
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
    const i = ov.querySelector('input'); i.focus(); i.select();
  });
}

// ---------- Cadastro / edição ----------
function abrirFormCons(x) {
  const d = x ? JSON.parse(JSON.stringify(x)) : { status: 'procurando', carro: {} };
  const cl = clienteDaCons(x) || {}, fo = fornecedorDaCons(x);
  d.carro = d.carro || {};
  S.draftCons = { id: x ? x._id : null, data: d, cliente: { tipo: 'PF', nome: cl.nome || '', telefone: cl.telefone || '' }, clienteId: (x && x.clienteId) || null,
    fornecedor: fo ? Object.assign({ tipo: 'PF' }, JSON.parse(JSON.stringify(fo))) : { tipo: 'PF' }, fornecedorId: (x && x.fornecedorId) || null, verFornecedor: !!RG.nomeProprietario(fo) };
  go('consultoriaForm');
}
function vConsultoriaForm() {
  const D = S.draftCons;
  if (!D) return h('div', { class: 'stack' }, h('p', null, 'Nada sendo editado.'), h('button', { class: 'btn', onclick: () => go('consultorias') }, 'Voltar'));
  const x = D.data, c = x.carro;
  const inp = (obj, k, label, o = {}) => h('div', { class: 'field' }, h('label', { for: 'cf-' + k }, label),
    o.area ? h('textarea', { id: 'cf-' + k, value: obj[k] || '', placeholder: o.ph || '', style: 'min-height:90px', oninput: e => { obj[k] = e.target.value; } })
    : o.select ? h('select', { id: 'cf-' + k, onchange: e => { obj[k] = e.target.value; } }, h('option', { value: '' }, '—'), o.select.map(v => h('option', { value: v, selected: obj[k] === v ? 'selected' : null }, v)))
    : h('input', { id: 'cf-' + k, type: o.tel ? 'tel' : 'text', inputmode: o.num ? 'numeric' : o.tel ? 'tel' : null, autocomplete: 'off', placeholder: o.ph || '', value: obj[k] == null ? '' : (o.num ? fmtN(obj[k]) : obj[k]),
        oninput: e => { obj[k] = o.num ? parseNum(e.target.value) : e.target.value; },
        onblur: e => { if (o.num && obj[k] != null) e.target.value = fmtN(obj[k]); if (o.tel && obj[k]) { obj[k] = RG.formatarTelefone(obj[k]); e.target.value = obj[k]; } } }),
    o.dica ? h('div', { class: 'muted small' }, o.dica) : null);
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
  const blocoCarro = h('section', { class: 'card stack' }, h('h3', null, 'Carro da consultoria'),
    h('div', { class: 'muted small' }, 'Fica só aqui na consultoria: não entra no Repasse, na Loja, nos anúncios nem na IA. Preencha quando achar o carro.'),
    h('div', { class: 'grid2' }, inp(c, 'marca', 'Marca', { ph: 'Toyota' }), inp(c, 'modelo', 'Modelo', { ph: 'Corolla' }), inp(c, 'versao', 'Versão', { ph: 'XEi 2.0' }),
      inp(c, 'ano', 'Ano', { ph: '2020 ou 2019/20' }), inp(c, 'km', 'KM', { num: true, ph: '60.000' }), inp(c, 'cor', 'Cor'),
      inp(c, 'cambio', 'Câmbio', { select: CAMBIOS }), inp(c, 'combustivel', 'Combustível', { select: COMBUST }),
      inp(c, 'placa', 'Placa (interna)', { ph: 'ABC1D23' }), inp(c, 'valor', 'Valor do carro (R$)', { num: true, ph: '115.000' })),
    inp(c, 'obs', 'Observações do carro', { area: true }));
  const blocoFornecedor = h('section', { class: 'card stack' });
  const desenhaFornecedor = () => {
    if (!D.verFornecedor) { fill(blocoFornecedor, h('div', { class: 'spread' }, h('h3', null, 'Fornecedor do carro'), h('span', { class: 'muted small' }, 'opcional')),
      h('div', { class: 'muted small' }, 'Quem vende o carro (particular ou loja).'), h('button', { type: 'button', class: 'btn', onclick: () => { D.verFornecedor = true; desenhaFornecedor(); } }, '+ Informar fornecedor')); return; }
    fill(blocoFornecedor, h('div', { class: 'spread' }, h('h3', null, 'Fornecedor do carro'),
        h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: () => { D.verFornecedor = false; D.fornecedor = { tipo: 'PF' }; D.fornecedorId = null; desenhaFornecedor(); } }, 'Sem fornecedor')),
      escolherDono(D.fornecedorId, p => { D.fornecedorId = p._id; D.fornecedor = { tipo: p.tipo, nome: p.nome, telefone: p.telefone || '', responsavel: p.responsavel || '' }; desenhaFornecedor(); }, 'cf-forn-cad'),
      camposDono(D.fornecedor, desenhaFornecedor, 'cf-forn'));
  };
  desenhaFornecedor();
  const blocoComissao = h('section', { class: 'card stack' }, h('h3', null, 'Comissão combinada'),
    h('div', { class: 'muted small' }, 'Pode ser do cliente, do fornecedor ou das duas. Na hora de fechar dá para ajustar. A comissão de consultoria vai só para contas PF.'),
    h('div', { class: 'grid2' }, inp(x, 'comissaoCliente', 'Paga pelo cliente (R$)', { num: true }), inp(x, 'comissaoFornecedor', 'Paga pelo fornecedor (R$)', { num: true })),
    inp(x, 'obsInterna', 'Observação interna', { area: true }));
  const salvar = async e => {
    const bt = e.currentTarget;
    if (!RG.nomeProprietario(D.cliente)) { toast('Informe o nome do cliente'); document.getElementById('cf-nome')?.focus(); return; }
    if (D.verFornecedor && RG.temProprietario(D.fornecedor)) { const er = RG.validarProprietario(D.fornecedor); if (er.length) { toast(er[0] + ' do fornecedor'); return; } }
    bt.disabled = true;
    try {
      if (D.clienteId && RG.chaveProprietario(S.proprietarios.get(D.clienteId)) !== RG.chaveProprietario(Object.assign({}, D.cliente, { tipo: 'PF' }))) D.clienteId = null;
      const clienteId = await salvarProprietario(Object.assign({}, D.cliente, { tipo: 'PF' }), D.clienteId);
      let fornecedorId = null;
      if (D.verFornecedor && RG.temProprietario(D.fornecedor)) {
        if (D.fornecedorId && RG.chaveProprietario(S.proprietarios.get(D.fornecedorId)) !== RG.chaveProprietario(D.fornecedor)) D.fornecedorId = null;
        fornecedorId = await salvarProprietario(D.fornecedor, D.fornecedorId);
      }
      if (c.placa) c.placa = RG.normalizarPlaca(c.placa);
      const agora = nowISO();
      const dados = Object.assign({}, x, { clienteId, cliente: RG.normalizarProprietario(S.proprietarios.get(clienteId) || D.cliente),
        fornecedorId, fornecedor: fornecedorId ? RG.normalizarProprietario(S.proprietarios.get(fornecedorId)) : null, atualizadoEm: agora });
      delete dados._id;
      // achou o carro: a situação avança sozinha de "procurando" para "carro encontrado"
      if ((dados.status || 'procurando') === 'procurando' && carroDaCons(dados)) dados.status = 'encontrado';
      let id = D.id;
      if (id) { dados.historico = (x.historico || []).concat({ em: agora, texto: 'Consultoria editada' }).slice(-100); await colCons().doc(id).set(dados); }
      else { id = 'cons-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); Object.assign(dados, { criadoEm: agora, historico: [{ em: agora, texto: 'Consultoria aberta' }] }); await colCons().doc(id).set(dados); }
      S.consultorias.set(id, Object.assign({ _id: id }, dados));
      S.draftCons = null; toast('Consultoria salva');
      if (D.id) history.back(); else go('consultoria', { consId: id }, { replace: true });
    } catch (er) { bt.disabled = false; toast(dbErro(er)); }
  };
  return h('div', { class: 'stack' },
    h('h1', null, D.id ? 'Editar consultoria' : 'Nova consultoria'),
    blocoCliente, blocoProcura, blocoCarro, blocoFornecedor, blocoComissao,
    h('div', { class: 'actions end' }, h('button', { class: 'btn', onclick: () => { S.draftCons = null; history.back(); } }, 'Cancelar'),
      h('button', { class: 'btn primary', onclick: salvar }, 'Salvar consultoria')));
}

TELAS.consultorias = vConsultorias;
TELAS.consultoria = vConsultoria;
TELAS.consultoriaForm = vConsultoriaForm;
