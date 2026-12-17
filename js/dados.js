// CARRU Anúncios · Fotos, banco (carros), movimentações para os relatórios, janela de venda e downloads.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Fotos ----------
async function comprimir(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await createImageBitmap(file); }
  const max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';   // redução nítida (o padrão de alguns navegadores serrilha)
  g.drawImage(bmp, 0, 0, cv.width, cv.height);
  if (bmp.close) bmp.close();
  // Re-codificar no canvas remove os metadados (inclusive GPS)
  return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('falha')), 'image/jpeg', 0.86));
}

// ---------- Banco ----------
const colCarros = () => S.db.collection('carros');
async function salvarCarro(id, data) {
  if (!S.db) throw { code: 'no_db' };
  const clean = JSON.parse(JSON.stringify(data));
  clean.atualizadoEm = nowISO();
  if (id) { await colCarros().doc(id).set(clean); return id; }
  clean.criadoEm = clean.atualizadoEm;
  const ref = colCarros().doc(); await ref.set(clean); return ref.id;
}
async function atualizar(id, patch) {
  patch.atualizadoEm = nowISO();
  await colCarros().doc(id).update(JSON.parse(JSON.stringify(patch)));
}
const evt = texto => ({ em: nowISO(), texto });
const comHistorico = (c, ...textos) => (c.historico || []).concat(textos.filter(Boolean).map(evt)).slice(-100);
async function registrar(c, texto) { try { await atualizar(c._id, { historico: comHistorico(c, texto) }); } catch {} }
async function registrarCopia(c) {
  const hojeISO = new Date().toISOString().slice(0, 10);
  if ((c.historico || []).some(e => e.texto.startsWith('Texto copiado') && e.em.slice(0, 10) === hojeISO)) return;
  registrar(c, c.estoque === 'loja' ? 'Texto copiado para o catálogo' : 'Texto copiado para divulgar no grupo');
}
// ---------- Movimentações (alimentam os relatórios e a planilha) ----------
// Cada entrada, venda, venda desfeita, remoção ou restauração vira um registro com os números do momento.
async function registrarMov(tipo, c, extra = {}) {
  if (!S.db) return;
  const m = RG.movimento(tipo, c, Object.assign({ usuario: window.CARRU_EMAIL ? window.CARRU_EMAIL() : '' }, extra));
  const id = tipo + '-' + (c._id || 'x') + '-' + Date.now().toString(36);
  try { await S.db.collection('movimentos').doc(id).set(m); }
  catch (e) { toast('Atenção: não consegui registrar esta movimentação no relatório'); }
}
// ---------- Contas da comissão (PF / PJ) ----------
// Cada conta: { id, nome, tipo: 'PF'|'PJ', pct } — pct é a divisão padrão (% da comissão que vai para ela)
const contasComissao = () => (Array.isArray(S.cfg.contas) && S.cfg.contas.length ? S.cfg.contas : DEFAULT_CFG.contas).filter(x => x && x.id);
const contaPorId = id => contasComissao().find(x => x.id === id) || null;
const rotuloConta = x => x ? `${x.nome}${x.tipo ? ' (' + x.tipo + ')' : ''}` : '';
const textoDestinosR = ds => RG.textoDestinos(ds, fmtR);
// Destinos guardados no carro (para mostrar na tela do carro vendido)
const destinosNoCarro = v => ({ comissaoDestinos: v && v.destinos && v.destinos.length ? v.destinos : null });

// Janela da venda: pergunta o valor real, a comissão, para quais contas ela vai e os gastos da CARRU com o carro
// (ficam só nos relatórios, nunca no anúncio nem na IA)
// opts: { combo: 'nome', valor, comissao, gastos, destinos (valores iniciais), correcao: true (corrigir venda já feita) }
function vendaBox(c, opts = {}) {
  return new Promise(res => {
    const ini = (k, carro) => opts[k] !== undefined ? parseNum(opts[k]) : carro;
    const contas = contasComissao();
    const st = {
      valor: ini('valor', parseNum(c && c.preco)),
      comissao: ini('comissao', opts.combo ? null : parseNum(c && c.comissao)),
      gastos: ini('gastos', opts.combo ? null : parseNum(c && c.gastos)),
      dest: {},              // contaId -> valor
      // Comprador (opcional): mesmo cadastro de pessoas e empresas dos proprietários
      comprador: Object.assign({ tipo: 'PF' }, opts.comprador ? JSON.parse(JSON.stringify(opts.comprador)) : {}),
      compradorId: opts.compradorId || null,
      verComprador: !!(opts.comprador && RG.temProprietario(opts.comprador)),
      porFora: false,        // o dono vendeu por fora: a CARRU não recebe nada
      mexeu: !!(opts.destinos && opts.destinos.length)   // o usuário (ou a venda corrigida) já definiu a divisão
    };
    const aplicarDestinos = ds => { st.dest = {}; for (const d of RG.normalizarDestinos(ds)) st.dest[d.contaId] = d.valor; };
    aplicarDestinos(opts.destinos && opts.destinos.length ? opts.destinos : RG.distribuirComissao(st.comissao, contas));
    const destinos = () => contas.map(x => ({ contaId: x.id, nome: x.nome, tipo: x.tipo, valor: st.dest[x.id] })).filter(d => parseNum(d.valor) > 0);

    // ---- bloco "Para onde vai a comissão" ----
    const blocoDest = h('div', { class: 'card stack', style: 'padding:12px' });
    const statusDest = h('div', { class: 'small', role: 'status' });
    const inputsDest = {};
    function atualizaDest() {
      const tot = Math.round(destinos().reduce((a, d) => a + parseNum(d.valor), 0) * 100) / 100;
      if (st.comissao == null) { statusDest.className = 'small muted'; statusDest.textContent = 'Informe a comissão acima para dividir entre as contas.'; return; }
      const falta = Math.round((st.comissao - tot) * 100) / 100;
      statusDest.className = 'small ' + (falta < 0 ? 'notice bad' : falta > 0 ? 'notice warn' : 'notice good');
      statusDest.textContent = falta === 0 ? `Comissão toda distribuída (${fmtR(tot)}).`
        : falta > 0 ? `Distribuído ${fmtR(tot)} de ${fmtR(st.comissao)}. Falta ${fmtR(falta)} (fica como "sem conta" no relatório).`
        : `A divisão passou da comissão em ${fmtR(-falta)}. Ajuste os valores.`;
    }
    function redistribuir() {
      aplicarDestinos(RG.distribuirComissao(st.comissao, contas));
      for (const x of contas) if (inputsDest[x.id]) inputsDest[x.id].value = st.dest[x.id] ? fmtN(st.dest[x.id]) : '';
      atualizaDest();
    }
    const temPadrao = contas.some(x => parseNum(x.pct) > 0);
    fill(blocoDest,
      h('div', { class: 'spread' }, h('b', null, 'Para onde vai a comissão'),
        temPadrao ? h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: () => { st.mexeu = false; redistribuir(); } }, 'Usar divisão padrão') : null),
      h('div', { class: 'grid2' }, contas.map(x => h('div', { class: 'field' },
        h('label', { for: 'v-dest-' + x.id }, rotuloConta(x) + (parseNum(x.pct) > 0 ? ` · padrão ${fmtN(x.pct)}%` : '')),
        inputsDest[x.id] = h('input', { id: 'v-dest-' + x.id, type: 'text', inputmode: 'numeric', placeholder: '0', value: st.dest[x.id] ? fmtN(st.dest[x.id]) : '',
          oninput: e => { st.dest[x.id] = parseNum(e.target.value); st.mexeu = true; atualizaDest(); },
          onblur: e => { if (st.dest[x.id] != null) e.target.value = fmtN(st.dest[x.id]); } })))),
      statusDest,
      h('div', { class: 'muted small' }, 'As contas (PF ou PJ) e a divisão padrão ficam em Configurações → Contas da comissão.'));

    // ---- bloco "Comprador" ----
    const blocoComprador = h('div', { class: 'card stack', style: 'padding:12px' });
    function desenhaComprador() {
      if (!st.verComprador) {
        fill(blocoComprador, h('div', { class: 'spread' }, h('b', null, 'Comprador'), h('span', { class: 'muted small' }, 'opcional')),
          h('button', { type: 'button', class: 'btn', onclick: () => { st.verComprador = true; desenhaComprador(); const i = blocoComprador.querySelector('input'); if (i) i.focus(); } }, '+ Informar comprador'));
        return;
      }
      fill(blocoComprador,
        h('div', { class: 'spread' }, h('b', null, 'Comprador'),
          h('button', { type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:0 8px', onclick: () => { st.verComprador = false; st.comprador = { tipo: 'PF' }; st.compradorId = null; desenhaComprador(); } }, 'Sem comprador')),
        escolherDono(st.compradorId, x => { st.compradorId = x._id; Object.assign(st.comprador, { tipo: x.tipo, nome: x.nome, telefone: x.telefone || '', responsavel: x.responsavel || '' }); desenhaComprador(); }, 'vc-cadastro'),
        camposDono(st.comprador, desenhaComprador, 'vc'),
        h('div', { class: 'muted small' }, 'Quem já é proprietário (vendeu carro para a CARRU) pode ser escolhido aqui também: é o mesmo cadastro.'));
    }
    desenhaComprador();

    const lucroEl = h('div', { class: 'small muted', role: 'status' });
    const atualiza = () => {
      const partes = [];
      if (st.comissao != null) partes.push(`Comissão: ${fmtR(st.comissao)}` + (st.valor ? ` (${(st.comissao / st.valor * 100).toFixed(1).replace('.', ',')}% do valor vendido)` : ''));
      if (st.gastos != null) partes.push(`Lucro: ${fmtR(RG.lucroDaVenda({ comissao: st.comissao, gastos: st.gastos }))} (comissão menos os gastos)`);
      lucroEl.textContent = opts.combo
        ? 'O valor e a comissão (com a mesma divisão entre as contas) serão divididos entre os carros na proporção do preço de cada um.'
        : partes.length ? partes.join(' · ') : 'Informe a comissão: o lucro da CARRU é a comissão menos os gastos com o carro.';
    };
    const campo = (k, label, hint) => h('div', { class: 'field' }, h('label', { for: 'v-' + k }, label),
      h('input', { id: 'v-' + k, type: 'text', inputmode: 'numeric', value: st[k] == null ? '' : fmtN(st[k]),
        oninput: e => { st[k] = parseNum(e.target.value); if (k === 'comissao' && !st.mexeu) redistribuir(); else if (k === 'comissao') atualizaDest(); atualiza(); },
        onblur: e => { if (st[k] != null) e.target.value = fmtN(st[k]); } }),
      hint ? h('div', { class: 'muted small' }, hint) : null);
    const close = v => { ov.remove(); res(v); };
    // "Quem vendeu?": a CARRU (pede valor e comissão) ou o dono, por fora (a CARRU não recebe nada). Só para um carro, não para combo nem correção.
    const podeFora = !opts.combo && !opts.correcao;
    let btOk = null;
    const avisoFora = h('div', { class: 'notice warn small', style: 'display:none' }, 'O carro sai do estoque como vendido, mas não entra nas vendas, no faturamento nem nas comissões dos relatórios. Fica registrado como "vendido por fora".');
    const opcaoQuem = (fora, rotulo) => h('button', { type: 'button', class: 'btn' + (st.porFora === fora ? ' primary' : ''), 'aria-pressed': String(st.porFora === fora), onclick: () => { st.porFora = fora; mostrarQuem(); } }, rotulo);
    const quemSeg = h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' });
    function mostrarQuem() {
      fill(quemSeg, opcaoQuem(false, 'A CARRU'), opcaoQuem(true, 'O dono, por fora'));
      avisoFora.style.display = st.porFora ? '' : 'none';
      const parte = ov && ov.querySelector('[data-parte="venda-carru"]'); if (parte) parte.style.display = st.porFora ? 'none' : '';
      if (btOk) btOk.textContent = st.porFora ? 'Confirmar venda por fora' : 'Confirmar venda';
    }
    const ok = () => {
      if (st.porFora) { close({ porFora: true }); return; }
      if (st.valor == null || st.valor <= 0) { toast('Informe o valor da venda'); return; }
      if (st.comissao != null && st.comissao > st.valor) { toast('A comissão não pode ser maior que o valor da venda'); return; }
      const ds = st.comissao == null ? [] : RG.normalizarDestinos(destinos());
      if (RG.somaDestinos(ds) - (st.comissao || 0) > 0.009) { toast('A divisão entre as contas passou do valor da comissão'); return; }
      const temComprador = st.verComprador && RG.temProprietario(st.comprador);
      if (temComprador) { const erros = RG.validarProprietario(st.comprador); if (erros.length) { toast(erros[0] + ' do comprador'); return; } }
      const fim = (compradorId, comprador) => close({ valorVenda: st.valor, comissao: st.comissao, gastos: st.gastos, destinos: ds, compradorId, comprador });
      if (!temComprador) { fim(null, null); return; }
      // grava (ou acha) o comprador no cadastro de pessoas e empresas
      if (st.compradorId && RG.chaveProprietario(S.proprietarios.get(st.compradorId)) !== RG.chaveProprietario(st.comprador)) st.compradorId = null;
      salvarProprietario(st.comprador, st.compradorId)
        .then(id => fim(id, id ? RG.normalizarProprietario(S.proprietarios.get(id)) : RG.normalizarProprietario(st.comprador)))
        .catch(e => toast(dbErro(e)));
    };
    const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) close(null); } },
      h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.correcao ? 'Corrigir valores da venda' : 'Registrar venda', style: 'max-height:calc(100dvh - 32px);overflow:auto', onsubmit: e => { e.preventDefault(); ok(); } },
        h('h2', null, opts.correcao ? 'Corrigir valores da venda' : opts.combo ? `Combo "${opts.combo}" vendido` : `${titulo(c)} vendido`),
        podeFora ? h('div', { class: 'field' }, h('label', null, 'Quem vendeu?'), quemSeg) : null,
        avisoFora,
        h('div', { class: 'stack', style: 'gap:inherit', 'data-parte': 'venda-carru' },
        h('p', { class: 'muted small', style: 'margin:0' }, (opts.correcao ? `${titulo(c)}. Os relatórios e a planilha são recalculados com os valores novos. ` : '') + 'Esses valores não aparecem em anúncios.'),
        campo('valor', opts.combo ? 'Valor total do combo (R$)' : 'Vendido por (R$)', !opts.combo && c && c.preco ? `Preço pedido: ${fmtR(c.preco)}` : null),
        campo('comissao', opts.combo ? 'Comissão total do combo (R$)' : 'Comissão recebida (R$)', 'O que a CARRU ganhou nesta venda.' + (!opts.combo && !opts.correcao && parseNum(c && c.comissao) != null ? ' Já veio preenchida com a comissão combinada do carro.' : '')),
        blocoDest,
        blocoComprador,
        opts.combo ? null : campo('gastos', 'Gastos da CARRU com o carro (R$, opcional)', 'Conserto, lavagem, documentação, frete... O lucro é a comissão menos esses gastos. Em branco, o lucro é a comissão. Não é o valor do dono.'),
        lucroEl),
        h('div', { class: 'actions end' },
          h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Cancelar'),
          btOk = h('button', { type: 'submit', class: 'btn primary' }, opts.correcao ? 'Salvar correção' : 'Confirmar venda'))));
    atualiza(); atualizaDest(); if (podeFora) mostrarQuem();
    document.body.append(ov);
    const i = ov.querySelector('input'); i.focus(); i.select();
  });
}
// Anúncio do grupo editado à mão: quando um dado muda no cadastro, troca o valor antigo pelo novo dentro do texto.
// Devolve os textos atualizados (ou null se não havia texto manual). O preço guardado só avança se o preço foi achado
// no texto; senão o aviso "o preço mudou" continua aparecendo na tela do carro.
// Pares [valor antigo, valor novo] do que mudou no cadastro (usados no anúncio e no texto do combo editados à mão)
function paresValoresCarro(antes, depois) {
  const pares = [];
  const dinheiro = (a, b) => { a = parseNum(a); b = parseNum(b); if (a == null || b == null) return; pares.push([fmtR(a), fmtR(b)], [fmtN(a), fmtN(b)]); };
  dinheiro(antes.preco, depois.preco); dinheiro(antes.fipe, depois.fipe);
  const mA = margem(antes), mB = margem(depois); if (mA && mB) dinheiro(mA.valor, mB.valor);
  if (parseNum(antes.km) != null && parseNum(depois.km) != null) pares.push([fmtN(parseNum(antes.km)), fmtN(parseNum(depois.km))]);
  for (const k of ['ano', 'versao', 'cor', 'cambio', 'combustivel', 'cidade']) {
    const a = String(antes[k] || '').trim(), b = String(depois[k] || '').trim();
    if (a && b && a !== b) pares.push([a, b], [up(a), up(b)]);
  }
  return pares;
}
function atualizarAnuncioManual(antes, depois) {
  const T = depois.textos || {};
  if (!String(T.grupoManual || '').trim()) return null;
  const r = RG.trocarValores(T.grupoManual, paresValoresCarro(antes, depois));
  if (!r.trocados.length) return null;
  const precoAchado = parseNum(antes.preco) != null && r.trocados.some(x => x === fmtR(parseNum(antes.preco)) || x === fmtN(parseNum(antes.preco)));
  return Object.assign({}, T, { grupoManual: r.texto }, precoAchado ? { grupoManualPreco: parseNum(depois.preco) } : {});
}
// Campos que a venda grava no carro. Venda por fora (o dono vendeu sem a CARRU): sem valor, comissão nem comprador.
function camposDaVenda(v) {
  if (v.porFora) return Object.assign({ vendidoPorFora: true, valorVenda: null, comissaoRecebida: null }, destinosNoCarro(null), compradorNoCarro(null));
  return Object.assign({ vendidoPorFora: false, valorVenda: v.valorVenda, comissaoRecebida: v.comissao }, destinosNoCarro(v), compradorNoCarro(v), v.gastos != null ? { gastos: v.gastos } : {});
}
const camposSemVenda = () => Object.assign({ vendidoPorFora: false, valorVenda: null, comissaoRecebida: null }, destinosNoCarro(null), compradorNoCarro(null));
// Registra nos relatórios: venda normal, ou "vendido por fora" (sai do estoque, mas não conta venda, faturamento nem comissão)
function registrarVenda(c, v) {
  if (v.porFora) return registrarMov('venda_fora', c);
  return registrarMov('venda', c, Object.assign({ valorVenda: v.valorVenda, comissao: v.comissao, destinos: v.destinos || [] }, v.gastos !== undefined ? { gastos: v.gastos } : {}));
}
const registrarVendaDesfeita = (c, eraFora) => registrarMov(eraFora ? 'venda_fora_desfeita' : 'venda_desfeita', c);
// Corrige valor de venda, comissão e gastos de um carro já vendido.
// Atualiza a venda registrada (relatórios, planilha e Excel recalculam sozinhos), o carro e o histórico.
async function corrigirVenda(c) {
  const mov = RG.vendaAtualDoCarro(S.movs || [], c._id);
  const antes = mov ? { valorVenda: mov.valorVenda, comissao: mov.comissao, gastos: mov.gastos, destinos: mov.destinos || [] }
                    : { valorVenda: c.valorVenda, comissao: c.comissaoRecebida, gastos: c.gastos, destinos: c.comissaoDestinos || [] };
  const compAntes = compradorDoCarro(c);
  const v = await vendaBox(c, { correcao: true, valor: antes.valorVenda, comissao: antes.comissao == null ? null : antes.comissao, gastos: antes.gastos == null ? null : antes.gastos, destinos: antes.destinos, comprador: compAntes, compradorId: c.compradorId || null });
  if (!v) return;
  const mud = [];
  const cmp = (nome, a, b) => { a = parseNum(a); b = parseNum(b); if (a !== b) mud.push(`${nome}: ${a == null ? '—' : fmtN(a)} → ${b == null ? '—' : fmtN(b)}`); };
  cmp('vendido por', antes.valorVenda, v.valorVenda); cmp('comissão', antes.comissao, v.comissao); cmp('gastos', antes.gastos, v.gastos);
  const dA = RG.textoDestinos(antes.destinos, fmtN), dB = RG.textoDestinos(v.destinos, fmtN);
  if (dA !== dB) mud.push(`divisão da comissão: ${dA || '—'} → ${dB || '—'}`);
  const nA = RG.nomeProprietario(compAntes), nB = RG.nomeProprietario(v.comprador);
  if (nA !== nB || (c.compradorId || null) !== (v.compradorId || null)) mud.push(`comprador: ${nA || '—'} → ${nB || '—'}`);
  if (!mud.length) { toast('Nenhum valor mudou'); return; }
  const conta = { destinos: v.destinos || [] };
  try {
    if (mov && mov._id) {
      const novo = Object.assign(RG.ajustarVenda(mov, Object.assign({ valorVenda: v.valorVenda, comissao: v.comissao, gastos: v.gastos }, conta)), compradorNaVenda(v));
      delete novo._id;
      await S.db.collection('movimentos').doc(mov._id).set(JSON.parse(JSON.stringify(novo)));
    } else {
      // Carro vendido sem venda registrada nos relatórios: registra agora com os valores corrigidos
      await registrarMov('venda', Object.assign({}, c, { valorVenda: v.valorVenda }, compradorNoCarro(v)), Object.assign({ valorVenda: v.valorVenda, comissao: v.comissao, gastos: v.gastos, obs: 'Venda registrada ao corrigir os valores' }, conta));
    }
    await atualizar(c._id, Object.assign({ valorVenda: v.valorVenda, comissaoRecebida: v.comissao, gastos: v.gastos, historico: comHistorico(c, 'Venda corrigida: ' + mud.join('; ')) }, destinosNoCarro(v), compradorNoCarro(v)));
    toast('Venda corrigida. Relatórios atualizados.');
  } catch (e) { toast(dbErro(e)); }
}
// Carrega uma biblioteca externa só quando precisa (Excel e PDF)
const libs = {};
function carregarLib(src) {
  return libs[src] || (libs[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete libs[src]; erro(new Error('lib')); }; document.head.append(s); }));
}
const LIB_XLSX = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
const LIB_PDF = ['https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'];
// ---------- Vídeo para a IA: 1 imagem por segundo + transcrição da fala ----------
// As IAs não recebem o arquivo de vídeo. O app tira 1 quadro por segundo e junta 4 numa "folha" (2x2, com o tempo
// marcado no canto), que fica guardada como foto comum; e tira o som (WAV 16 kHz mono) para o Gemini transcrever.
// Tudo fica no carro em midiaIA[idDoVideo] = { quadros: [ids das folhas], transcricao, em }.
const blobBase64 = blob => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = erro; r.readAsDataURL(blob); });
async function base64DaUrl(url) { try { const r = await fetch(url); return r.ok ? await blobBase64(await r.blob()) : null; } catch { return null; } }
async function folhasDoVideo(fonte, aoProgresso) {
  const remoto = typeof fonte === 'string';
  const url = remoto ? fonte : URL.createObjectURL(fonte);
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; if (remoto) v.crossOrigin = 'anonymous';
  v.src = url;
  try {
    await new Promise((ok, erro) => { v.onloadedmetadata = ok; v.onerror = () => erro(new Error('video')); setTimeout(() => erro(new Error('tempo')), 30000); });
    // Alguns vídeos (WebM gravado no navegador) não dizem a duração no começo: pula para o fim para descobrir
    if (!isFinite(v.duration)) await new Promise(ok => { const f = () => { if (isFinite(v.duration)) { v.removeEventListener('durationchange', f); ok(); } }; v.addEventListener('durationchange', f); v.currentTime = 1e7; setTimeout(ok, 8000); });
    const dur = Math.min(isFinite(v.duration) ? Number(v.duration) : 0, MAX_SEG_VIDEO_IA);
    if (!dur || !isFinite(dur) || !v.videoWidth) return [];
    const k = 640 / Math.max(v.videoWidth, v.videoHeight), fw = Math.round(v.videoWidth * k), fh = Math.round(v.videoHeight * k);
    const n = Math.max(1, Math.floor(dur)), folhas = [];
    let cv = null, g = null, pos = 0;
    const nova = () => { cv = document.createElement('canvas'); cv.width = fw * 2; cv.height = fh * 2; g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); pos = 0; };
    const fechar = async () => { folhas.push(await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.62))); cv = null; };
    for (let i = 0; i < n; i++) {
      if (!cv) nova();
      const t = Math.min(i + 0.5, dur - 0.05);
      await new Promise(ok => { let feito = false; const f = () => { if (feito) return; feito = true; v.removeEventListener('seeked', f); ok(); }; v.addEventListener('seeked', f); v.currentTime = t; setTimeout(f, 5000); });
      const x = (pos % 2) * fw, y = Math.floor(pos / 2) * fh;
      g.drawImage(v, x, y, fw, fh);
      const rot = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      g.font = 'bold 20px sans-serif'; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + 6, y + 6, 64, 28); g.fillStyle = '#fff'; g.fillText(rot, x + 12, y + 27);
      pos++;
      if (aoProgresso) aoProgresso(i + 1, n);
      if (pos === 4) await fechar();
    }
    if (cv && pos) await fechar();
    return folhas;
  } finally { v.removeAttribute('src'); v.load(); if (!remoto) URL.revokeObjectURL(url); }
}
// Som do vídeo em WAV 16 kHz mono (o que a transcrição precisa). Sem som, ou se o aparelho não conseguir ler, devolve null.
function wavDe(amostras, taxa) {
  const buf = new ArrayBuffer(44 + amostras.length * 2), dv = new DataView(buf);
  const txt = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); dv.setUint32(4, 36 + amostras.length * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true); dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  txt(36, 'data'); dv.setUint32(40, amostras.length * 2, true);
  for (let i = 0; i < amostras.length; i++) { const s = Math.max(-1, Math.min(1, amostras[i])); dv.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([buf], { type: 'audio/wav' });
}
async function audioDoVideo(fonte) {
  try {
    const blob = typeof fonte === 'string' ? await (await fetch(fonte)).blob() : fonte;
    const bytes = await blob.arrayBuffer();
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx || !window.OfflineAudioContext) return null;
    const ctx = new Ctx();
    let audio;
    try { audio = await new Promise((ok, erro) => { const p = ctx.decodeAudioData(bytes, ok, erro); if (p && p.then) p.then(ok, erro); }); }
    finally { try { ctx.close(); } catch {} }
    const taxa = 16000, seg = Math.min(audio.duration, MAX_SEG_VIDEO_IA);
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(seg * taxa)), taxa);
    const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start(0);
    const amostras = (await off.startRendering()).getChannelData(0);
    let pico = 0; for (let i = 0; i < amostras.length; i += 50) pico = Math.max(pico, Math.abs(amostras[i]));
    return pico < 0.02 ? null : wavDe(amostras, taxa);   // praticamente mudo: nada para transcrever
  } catch { return null; }
}
async function transcreverAudio(wav) {
  const dados = await blobBase64(wav);
  const r = await S.sample('Transcreva em português do Brasil tudo o que é falado neste áudio (vídeo de um veículo à venda). Escreva só a transcrição, sem comentários nem marcação de tempo. Se não houver fala, responda exatamente: (sem fala)', { audio: { mime: 'audio/wav', dados } });
  const txt = String((r && r.text) || '').trim();
  return /^\(?sem fala\)?\.?$/i.test(txt) ? '' : txt.slice(0, 6000);
}
// Prepara um vídeo para a IA (folhas guardadas como fotos + transcrição). Na demonstração não faz nada.
async function prepararVideoParaIA(fonte, aoProgresso) {
  if (window.CARRU_DEMO_RESET || !S.assets) return null;
  const avisa = m => { if (aoProgresso) aoProgresso(m); };
  const folhas = await folhasDoVideo(fonte, (i, n) => avisa(`Preparando o vídeo para a IA: imagem ${i} de ${n}...`));
  let prontas = 0;
  avisa(`Guardando as imagens do vídeo para a IA (0 de ${folhas.length})...`);
  const quadros = await emParalelo(folhas, 4, async b => { const id = (await S.assets.upload(b, { type: 'image/jpeg' })).id; avisa(`Guardando as imagens do vídeo para a IA (${++prontas} de ${folhas.length})...`); return id; });
  let transcricao = '';
  if (S.sample) { avisa('Transcrevendo a fala do vídeo...'); const wav = await audioDoVideo(fonte); if (wav) { try { transcricao = await transcreverAudio(wav); } catch {} } }
  return { quadros, transcricao, em: nowISO() };
}
const quadrosDaMidiaIA = (c, vid) => ((c.midiaIA || {})[vid] || {}).quadros || [];

// ---------- Envio de vídeo em segundo plano ----------
// O vídeo entra no carro na hora (com o nome já escolhido) e toca do próprio aparelho (videosLocais); o arquivo sobe
// numa fila, um vídeo por vez, e dá para salvar o carro e sair da tela. Um aviso fixo mostra o andamento.
// Se o envio falhar depois de salvo, o vídeo sai do carro sozinho (com aviso). Fechar o app no meio perde o envio.
const enviosVideo = new Map();          // id -> { tamanho, enviados, cancelado, pronto: Promise<boolean> }
const videosDescartados = new Set();    // removidos/cancelados antes de terminar: o que chegar depois é apagado
const carroDoVideo = {};                // id do vídeo -> id do carro salvo (para corrigir o carro depois de salvo)
const preparosIA = {};                  // id do vídeo -> preparo para a IA em andamento (js/ia.js reaproveita)
let filaPreparoIA = Promise.resolve(), inicioLoteVideo = 0, bytesLoteFeitos = 0;
const videoEnviando = id => enviosVideo.has(id);
function avisoEnvioVideo() {
  let el = document.getElementById('envio-fundo');
  if (!enviosVideo.size) { if (el) el.remove(); return; }
  if (!el) { el = h('div', { id: 'envio-fundo', class: 'envio-fundo', role: 'status' }); document.body.append(el); }
  // Todos os vídeos sobem juntos: soma do lote, velocidade média e tempo que falta
  const lista = [...enviosVideo.values()], n = lista.length;
  const total = lista.reduce((s, e) => s + e.tamanho, 0), feitos = lista.reduce((s, e) => s + e.enviados, 0);
  const seg = (Date.now() - inicioLoteVideo) / 1000, vel = (bytesLoteFeitos + feitos) / Math.max(seg, 0.001);
  const mb = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', ',');
  const falta = feitos > 0 && vel > 0 ? Math.ceil((total - feitos) / vel) : null;
  el.textContent = `Enviando ${n === 1 ? '1 vídeo' : n + ' vídeos'}: ${mb(feitos)} de ${mb(total)} MB`
    + (falta != null ? ` · ${mb(vel)} MB/s · falta ${falta < 60 ? falta + ' s' : Math.ceil(falta / 60) + ' min'}` : '')
    + '. Pode continuar usando o app, só não feche.';
}
window.addEventListener('beforeunload', ev => { if (enviosVideo.size) { ev.preventDefault(); ev.returnValue = ''; } });
// Aplica uma mudança no carro que tem o vídeo: no formulário aberto (se o vídeo está nele) ou no carro já salvo.
async function mudarCarroDoVideo(vid, fazPatch, novasFotos = []) {
  const D = S.draft;
  if (D && D.data && (D.data.videos || []).includes(vid)) {
    Object.assign(D.data, fazPatch(D.data)); D.novasFotos.push(...novasFotos);
    if (D.redesenharVideos) D.redesenharVideos();
    return true;
  }
  const cid = carroDoVideo[vid], atual = cid && S.cars.get(cid);
  if (!atual || !(atual.videos || []).includes(vid)) return false;
  try { await atualizar(cid, fazPatch(atual)); return true; } catch { return false; }
}
// Começa o envio e devolve o id do vídeo na hora. aoFalhar(id, erro) é chamado se não subir.
// Fila para trabalhos que abrem um <video> (miniatura, resolução): um de cada vez.
// Vários vídeos grandes abertos ao mesmo tempo travam o celular.
let filaVideoEl = Promise.resolve();
function umVideoPorVez(tarefa) {
  const p = filaVideoEl.then(() => tarefa());
  filaVideoEl = p.catch(() => null);
  return p;
}
function enviarVideoAoFundo(arquivo, { aoFalhar } = {}) {
  const tipo = arquivo.type || (/\.mov$/i.test(arquivo.name || '') ? 'video/quicktime' : 'video/mp4');
  const blob = arquivo.type ? arquivo : new Blob([arquivo], { type: tipo });
  const id = S.assets.novoIdVideo(blob);
  videosLocais[id] = URL.createObjectURL(blob);
  if (!enviosVideo.size) { inicioLoteVideo = Date.now(); bytesLoteFeitos = 0; }
  const e = { tamanho: blob.size, enviados: 0, cancelado: false };
  enviosVideo.set(id, e); avisoEnvioVideo();
  // Sem fila entre vídeos: todos começam juntos; backend.js limita quantos pedaços sobem ao mesmo tempo
  e.pronto = (async () => {
    await null;
    let ok = false;
    if (!e.cancelado) {
      try {
        await S.assets.uploadVideo(blob, (p, n, bytes) => { if (bytes != null) e.enviados = bytes; avisoEnvioVideo(); }, id);
        ok = true;
        if (e.cancelado) S.assets.deleteVideo(id).catch(() => {});
      } catch (er) {
        videosDescartados.add(id);
        if (!e.cancelado) {
          if (aoFalhar) aoFalhar(id, er);
          const motivo = er && er.code === 'quota_or_state' ? 'o espaço para fotos e vídeos acabou' : er && er.code === 'sem_pasta_videos' ? 'falta criar a pasta de vídeos no Supabase' : 'falhou a internet';
          toast(`Um vídeo não foi enviado (${motivo}). Ele saiu do carro; adicione de novo.`);
          // atualizar() mescla os campos: a entrada da IA vira null (e as imagens dela são apagadas)
          mudarCarroDoVideo(id, car => { quadrosDaMidiaIA(car, id).forEach(q => S.assets.delete(q).catch(() => {})); return { videos: (car.videos || []).filter(x => x !== id), midiaIA: Object.assign({}, car.midiaIA, { [id]: null }) }; });
        }
      }
    }
    bytesLoteFeitos += e.enviados; enviosVideo.delete(id); avisoEnvioVideo();
    const D = S.draft; if (D && D.redesenharVideos) D.redesenharVideos();
    return ok && !e.cancelado;
  })();
  avisoEnvioVideo();
  return id;
}
// Tira um vídeo: se ainda está subindo, cancela (e apaga o que chegar); se já subiu, apaga do armazenamento.
function apagarVideo(id) {
  videosDescartados.add(id);
  const e = enviosVideo.get(id);
  if (e) { e.cancelado = true; return; }
  if (S.assets && S.assets.deleteVideo) S.assets.deleteVideo(id).catch(() => {});
}
// Espera os envios destes vídeos; devolve os que falharam
async function esperarEnviosVideo(ids) {
  const r = await Promise.all(ids.map(async id => { const e = enviosVideo.get(id); return e ? [id, await e.pronto] : [id, true]; }));
  return r.filter(([, ok]) => !ok).map(([id]) => id);
}
// Prepara o vídeo para a IA (imagens e fala) também em segundo plano, numa fila própria, e guarda no carro quando terminar
function prepararVideoAoFundo(vid, arquivo) {
  const p = filaPreparoIA = filaPreparoIA.then(() => videosDescartados.has(vid) ? null : prepararVideoParaIA(arquivo)).catch(() => null);
  preparosIA[vid] = p;
  p.then(async m => {
    delete preparosIA[vid];
    if (!m) return;
    const ok = !videosDescartados.has(vid) && await mudarCarroDoVideo(vid, car => ({ midiaIA: Object.assign({}, car.midiaIA, { [vid]: m }) }), m.quadros);
    if (!ok) m.quadros.forEach(q => S.assets.delete(q).catch(() => {}));
  });
  return p;
}

// ---------- Baixar fotos e vídeos do carro ----------
function midiaDoCarro(c) {
  const n = i => String(i + 1).padStart(2, '0');
  const orig = c.fotosOriginais || {};
  return [...(c.fotos || []).map((id, i) => ({ tipo: 'foto', id, url: blobUrl(id), original: orig[id] || null, nome: `foto ${n(i)}.jpg`, rotulo: `Foto ${i + 1}` })),
    ...(c.videos || []).map((id, i) => ({ tipo: 'video', id, url: videoUrl(id), nome: `video ${n(i)}${(String(id).match(/\.\w+$/) || ['.mp4'])[0]}`, rotulo: `Vídeo ${i + 1}` }))];
}
// Primeiro busca os arquivos; depois oferece "Salvar no celular" (menu de compartilhar: no iPhone, "Salvar imagens/vídeo"
// vai para o app Fotos) e "Baixar arquivos" (computador: um arquivo de cada vez na pasta Downloads).
// O compartilhar precisa de um toque logo antes, por isso é um segundo botão depois que tudo foi baixado.
function baixarMidia(lista, nomeBase) {
  const base = String(nomeBase || 'carro').replace(/[\\/:*?"<>|]/g, '').trim() || 'carro';
  const st = { prontos: [], erros: 0, fim: false };
  const corpo = h('div', { class: 'stack' });
  const fechar = () => ov.remove();
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov && st.fim) fechar(); } },
    h('div', { class: 'dialog stack', style: 'max-width:440px' }, h('h3', null, lista.length === 1 ? 'Baixar arquivo' : `Baixar ${lista.length} arquivos`), corpo));
  const arquivos = () => st.prontos.map(x => new File([x.blob], `${base} - ${x.nome}`, { type: x.blob.type || (/\.mov$/.test(x.nome) ? 'video/quicktime' : /\.(mp4|webm)$/.test(x.nome) ? 'video/mp4' : 'image/jpeg') }));
  const podeCompartilhar = () => { try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: arquivos() })); } catch { return false; } };
  const salvarCelular = async () => {
    try { await navigator.share({ files: arquivos() }); fechar(); }
    catch (e) { if (e && e.name !== 'AbortError') toast('Não deu para abrir o compartilhar. Use "Baixar arquivos".'); }
  };
  const baixarTodos = async (btn) => {
    btn.disabled = true;
    for (const [i, f] of arquivos().entries()) { btn.textContent = `Baixando ${i + 1} de ${st.prontos.length}...`; baixarArquivo(f, f.name); await new Promise(r => setTimeout(r, 500)); }
    btn.disabled = false; btn.textContent = 'Baixar de novo';
    toast('Arquivos baixados');
  };
  const desenhar = (msg) => {
    if (!st.fim) { fill(corpo, h('div', { class: 'notice info' }, msg), h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { st.cancelado = true; fechar(); } }, 'Cancelar'))); return; }
    const cel = podeCompartilhar();
    fill(corpo,
      st.prontos.length ? h('div', { class: 'notice good' }, `${st.prontos.length} ${st.prontos.length === 1 ? 'arquivo pronto' : 'arquivos prontos'}.` + (st.erros ? ` ${st.erros} não ${st.erros === 1 ? 'baixou' : 'baixaram'}.` : ''))
        : h('div', { class: 'notice bad' }, 'Não consegui baixar os arquivos. Confira a internet e tente de novo.'),
      cel ? h('div', { class: 'small muted' }, 'No celular, toque em "Salvar no celular" e escolha "Salvar imagens" (ou "Salvar vídeo") para ir para a galeria.') : null,
      h('div', { class: 'actions' },
        cel ? h('button', { class: 'btn primary', onclick: salvarCelular }, 'Salvar no celular') : null,
        st.prontos.length ? h('button', { class: 'btn' + (cel ? '' : ' primary'), onclick: e => baixarTodos(e.currentTarget) }, 'Baixar arquivos') : null,
        h('button', { class: 'btn', onclick: fechar }, 'Fechar')));
  };
  document.body.append(ov);
  (async () => {
    for (const [i, x] of lista.entries()) {
      if (st.cancelado) return;
      desenhar(`Preparando ${i + 1} de ${lista.length}...` + (/^video/.test(x.nome) ? ' (vídeos demoram mais)' : ''));
      // Foto com original guardado: baixa a original (qualidade do celular); se falhar, a reduzida
      if (x.original && S.assets && S.assets.baixarOriginal) {
        try { const b = await S.assets.baixarOriginal(x.original); st.prontos.push({ nome: x.nome.replace(/\.jpg$/, (String(x.original).match(/\.\w+$/) || ['.jpg'])[0]), blob: b }); st.originais = (st.originais || 0) + 1; continue; } catch {}
      }
      try { const r = await fetch(x.url); if (!r.ok) throw new Error(r.status); st.prontos.push({ nome: x.nome, blob: await r.blob() }); }
      catch { st.erros++; }
    }
    st.fim = true; desenhar();
  })();
}

function baixarArquivo(blob, nome) {
  const url = URL.createObjectURL(blob), a = h('a', { href: url, download: nome });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const nomeArquivo = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

function diffHistorico(antes, depois) {
  const out = [];
  const num = (k, nome) => { const a = parseNum(antes[k]), b = parseNum(depois[k]); if (a !== b && (a || b)) out.push(`${nome}: ${a ? fmtN(a) : '—'} → ${b ? fmtN(b) : '—'}` + (k === 'preco' && a && b ? (b < a ? ' (reduziu)' : ' (aumentou)') : '')); };
  const txt = (k, nome, map) => { const a = antes[k] || '', b = depois[k] || ''; if (a !== b) out.push(`${nome}: ${(map ? map[a] : a) || '—'} → ${(map ? map[b] : b) || '—'}`); };
  num('preco', 'Preço'); num('fipe', 'FIPE'); num('km', 'KM'); num('vendeLojaPor', 'Vende na loja por'); num('promoDe', 'Promoção "de"'); num('gastos', 'Gastos'); num('comissao', 'Comissão combinada');
  txt('status', 'Situação', { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido' });
  if ((antes.placa || '') !== (depois.placa || '')) out.push(`Placa: ${antes.placa ? RG.formatarPlaca(antes.placa) : '—'} → ${depois.placa ? RG.formatarPlaca(depois.placa) : '—'}`);
  txt('estadoGeral', 'Estado', ESTADOS); txt('versao', 'Versão'); txt('ano', 'Ano'); txt('cor', 'Cor'); txt('cidade', 'Cidade'); txt('promoObs', 'Promoção');
  if ((antes.obsInterna || '') !== (depois.obsInterna || '')) out.push('Observação interna atualizada');   // o texto em si não vai para o histórico
  const da = RG.nomeProprietario(antes.proprietario), dd = RG.nomeProprietario(depois.proprietario);
  if (da !== dd) out.push(`Proprietário: ${da || '—'} → ${dd || '—'}`);
  if (!!antes.soCombo !== !!depois.soCombo) out.push(depois.soCombo ? 'Marcado como "só vende em combo"' : 'Liberado para venda individual');
  if (antes.estoque !== depois.estoque) out.push(`Movido para ${depois.estoque === 'loja' ? 'Loja' : 'Repasse'}`);
  const fa = (antes.fotos || []).length, fb = (depois.fotos || []).length;
  if (fa !== fb) out.push(`Fotos: ${fa} → ${fb}`); else if ((antes.fotos || [])[0] !== (depois.fotos || [])[0]) out.push('Foto de capa trocada');
  const va = (antes.videos || []).length, vb = (depois.videos || []).length;
  if (va !== vb) out.push(`Vídeos: ${va} → ${vb}`);
  if (((antes.textos || {}).paragrafo || '') !== ((depois.textos || {}).paragrafo || '')) out.push('Texto do estado do carro alterado');
  if ((antes.margemModo || 'auto') !== (depois.margemModo || 'auto')) out.push(`Margem no anúncio: ${{ auto: 'automática', sim: 'mostrar', nao: 'não mostrar' }[depois.margemModo || 'auto']}`);
  return out;
}
function dbErro(e) {
  if (e && e.code === 'telefone_repetido') return `Esse telefone já é de ${e.nome}. Use esse cadastro ou corrija o telefone.`;
  if (e && e.code === 'quota_exceeded') return 'O banco atingiu o limite. Apague carros antigos da lixeira e tente de novo.';
  if (e && e.code === 'invalid_argument') return 'Não consegui salvar. Sua sessão pode ter expirado: saia e entre de novo.';
  if (e && e.code === 'no_db') return 'Sem conexão com o banco de dados. Verifique a internet e tente de novo.';
  return 'Não consegui salvar agora. Verifique a internet e tente de novo.';
}

// ---------- Proprietários (pessoas e empresas donas dos carros) ----------
// Cadastro na coleção 'proprietarios' (S.proprietarios). O carro guarda proprietarioId + uma cópia (proprietario).
// Ficam só no app (com login): nunca vão para a IA, anúncios ou planilha ao vivo.
const colDonos = () => S.db.collection('proprietarios');
const listaDonos = () => [...S.proprietarios.values()].sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
const rotuloDono = p => `${p.nome || 'Sem nome'} · ${p.tipo === 'PJ' ? 'Empresa' : 'Pessoa física'}` + (p.tipo === 'PJ' && p.responsavel ? ' · resp. ' + p.responsavel : '') + (p.telefone ? ' · ' + p.telefone : '');
// Dados atuais do dono do carro: o cadastro (se existir) ou a cópia guardada no carro
const donoDoCarro = c => (c && c.proprietarioId && S.proprietarios.get(c.proprietarioId)) || (c && c.proprietario) || null;
const carrosDoDono = id => [...S.cars.values()].filter(c => !c.deletadoEm && c.proprietarioId === id);
// Comprador: a mesma pessoa/empresa pode ser proprietária de um carro e compradora de outro (um papel não anula o outro)
const compradorDoCarro = c => (c && c.compradorId && S.proprietarios.get(c.compradorId)) || (c && c.comprador) || null;
const carrosCompradosPor = id => [...S.cars.values()].filter(c => !c.deletadoEm && c.compradorId === id);
const compradorNoCarro = v => ({ compradorId: (v && v.compradorId) || null, comprador: (v && v.comprador) || null });
const compradorNaVenda = v => { const p = v && v.comprador; return { compradorId: (v && v.compradorId) || '', comprador: RG.nomeProprietario(p), compradorTipo: RG.nomeProprietario(p) ? RG.tipoProprietario(p) : '' }; };
const linkWhats = tel => { const d = RG.soDigitos(tel); return d.length >= 10 ? 'https://wa.me/' + (d.length <= 11 ? '55' + d : d) : null; };

// Campos do proprietário (formulário do carro e janela). Altera p direto; aoMudar redesenha quando troca PF/PJ.
function camposDono(p, aoMudar, prefixo = 'p') {
  const pj = p.tipo === 'PJ';
  const campo = (k, label, ph, tel) => h('div', { class: 'field' }, h('label', { for: prefixo + '-' + k }, label),
    h('input', { id: prefixo + '-' + k, type: tel ? 'tel' : 'text', inputmode: tel ? 'tel' : null, autocomplete: 'off', value: p[k] || '', placeholder: ph,
      oninput: e => { p[k] = e.target.value; },
      onblur: e => { if (tel && p[k]) { p[k] = RG.formatarTelefone(p[k]); e.target.value = p[k]; } } }));
  return h('div', { class: 'stack' },
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Pessoa física ou empresa' },
      ...[['PF', 'Pessoa física'], ['PJ', 'Empresa (PJ)']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String((p.tipo || 'PF') === v),
        onclick: () => { p.tipo = v; aoMudar(); } }, l))),
    h('div', { class: 'grid2' },
      campo('nome', pj ? 'Nome da empresa' : 'Nome da pessoa', pj ? 'Ex.: Auto Center Silva' : 'Ex.: João da Silva'),
      campo('telefone', 'Telefone', '27 99999-9999', true),
      pj ? campo('responsavel', 'Nome do responsável', 'Quem responde pela empresa') : null));
}
// Escolher alguém já cadastrado: campo onde se digita e a lista vai filtrando (nome da pessoa ou da empresa,
// responsável da empresa ou telefone). filtro (opcional) limita quem aparece, ex.: só pessoa física.
function escolherDono(idAtual, aoEscolher, id = 'p-cadastro', filtro) {
  const lista = listaDonos().filter(x => !filtro || filtro(x));
  if (!lista.length) return null;
  const atual = idAtual && S.proprietarios.get(idAtual);
  const caixa = h('div', { class: 'sugestoes', role: 'listbox', id: id + '-lista', hidden: true });
  let achados = [], marcado = -1;
  const escolher = x => { inp.value = x.nome; fechar(); aoEscolher(x); };
  const fechar = () => { caixa.hidden = true; inp.setAttribute('aria-expanded', 'false'); };
  const desenhar = () => {
    achados = RG.buscarProprietarios(lista, inp.value).slice(0, 8);
    marcado = Math.min(marcado, achados.length - 1);
    caixa.replaceChildren(...(achados.length ? achados.map((x, i) => h('div', {
      class: 'sugestao', role: 'option', 'aria-selected': String(i === marcado),
      onmousedown: e => { e.preventDefault(); escolher(x); }
    }, h('b', null, x.nome || 'Sem nome'), h('span', { class: 'muted' }, ' · ' + [x.tipo === 'PJ' ? 'Empresa' : 'Pessoa', x.tipo === 'PJ' && x.responsavel ? 'resp. ' + x.responsavel : '', x.telefone].filter(Boolean).join(' · '))))
      : [h('div', { class: 'sugestao muted' }, 'Ninguém encontrado. Preencha os campos abaixo para cadastrar.')]));
    caixa.hidden = false; inp.setAttribute('aria-expanded', 'true');
  };
  const inp = h('input', {
    id, type: 'search', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': id + '-lista',
    placeholder: `Digite nome, empresa, responsável ou telefone (${lista.length} no cadastro)`, value: atual ? atual.nome : '',
    oninput: () => { marcado = -1; desenhar(); },
    onfocus: e => { e.target.select(); marcado = -1; desenhar(); },
    onblur: fechar,
    onkeydown: e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (caixa.hidden) desenhar(); marcado = Math.max(0, Math.min(achados.length - 1, marcado + (e.key === 'ArrowDown' ? 1 : -1))); desenhar(); }
      else if (e.key === 'Enter') { e.preventDefault(); const x = achados[marcado >= 0 ? marcado : 0]; if (!caixa.hidden && x) escolher(x); }
      else if (e.key === 'Escape') fechar();
    }
  });
  return h('div', { class: 'field busca-dono' }, h('label', { for: id }, 'Escolher do cadastro'), inp, caixa);
}

// Grava no cadastro e devolve o id. Mesmo tipo + mesmo nome = mesma pessoa/empresa (atualiza o telefone/responsável).
async function salvarProprietario(dados, idAtual) {
  if (!S.db) throw { code: 'no_db' };
  const p = RG.normalizarProprietario(dados); if (!p) return null;
  let alvo = idAtual && S.proprietarios.get(idAtual);
  if (alvo && RG.chaveProprietario(alvo) !== RG.chaveProprietario(p)) alvo = null;   // trocou o nome ou o tipo: é outro dono
  if (!alvo) alvo = RG.acharProprietario(listaDonos(), p);
  // O mesmo telefone não pode ficar em dois cadastros (só barra quando o telefone muda, para não travar repetidos antigos)
  const dono = alvo && !RG.mesmoTelefone(p.telefone, alvo.telefone) && RG.donoComTelefone(listaDonos(), p.telefone, alvo._id);
  if (dono) throw { code: 'telefone_repetido', nome: dono.nome };
  // Nome parecido com alguém do cadastro: pergunta antes de criar outro (dois nomes da mesma pessoa atrapalham os relatórios)
  if (!alvo) {
    const parecidos = RG.proprietariosParecidos(listaDonos(), p);
    const usar = parecidos.length ? await perguntarParecido(p, parecidos) : null;
    if (usar === 'corrigir') throw { code: 'telefone_repetido', nome: RG.donoComTelefone(parecidos, p.telefone).nome };
    if (usar && S.proprietarios.get(usar)) {
      const x = S.proprietarios.get(usar);
      // quem chamou guarda "dados": passa a ter o nome do cadastro escolhido (o telefone de lá vale, se tiver)
      Object.assign(dados, { tipo: x.tipo, nome: x.nome, telefone: x.telefone || p.telefone || '', responsavel: x.responsavel || p.responsavel || '' });
      return salvarProprietario(dados, usar);
    }
  }
  const agora = nowISO();
  if (alvo) {
    const mud = {};
    if (p.nome !== alvo.nome) mud.nome = p.nome;
    if (p.telefone && p.telefone !== (alvo.telefone || '')) mud.telefone = p.telefone;
    if (p.tipo === 'PJ' && p.responsavel && p.responsavel !== (alvo.responsavel || '')) mud.responsavel = p.responsavel;
    if (Object.keys(mud).length) {
      mud.atualizadoEm = agora;
      await colDonos().doc(alvo._id).update(mud);
      S.proprietarios.set(alvo._id, Object.assign({}, alvo, mud));
      await propagarDono(alvo._id);
    }
    return alvo._id;
  }
  const id = 'dono-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const novo = Object.assign({}, p, { criadoEm: agora, atualizadoEm: agora });
  await colDonos().doc(id).set(novo);
  S.proprietarios.set(id, Object.assign({ _id: id }, novo));
  return id;
}
// Janela: "Já tem alguém parecido no cadastro". Devolve o id escolhido ou null (é outra pessoa).
function perguntarParecido(p, parecidos) {
  const doTel = RG.donoComTelefone(parecidos, p.telefone);   // telefone repetido: não deixa criar outro com o mesmo número
  return new Promise(res => {
    const fechar = v => { ov.remove(); res(v); };
    const ov = h('div', { class: 'overlay' },
      h('div', { class: 'dialog stack', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Nome parecido no cadastro' },
        h('h2', null, 'Já tem alguém parecido'),
        doTel ? h('p', { class: 'notice bad', style: 'margin:0' }, `O telefone ${p.telefone} já é de ${doTel.nome}. O mesmo número não pode ficar em dois cadastros.`) : null,
        h('p', { class: 'muted', style: 'margin:0' }, `"${RG.nomeProprietario(p)}" parece com ${parecidos.length === 1 ? 'este cadastro' : 'estes cadastros'}. Se for a mesma pessoa ou empresa, use o cadastro que já existe para não repetir o nome nos relatórios.`),
        ...parecidos.map(x => h('button', { type: 'button', class: 'btn', style: 'justify-content:flex-start;text-align:left', onclick: () => fechar(x._id) },
          'Usar ', h('b', null, x.nome), ` · ${x.tipo === 'PJ' ? 'empresa' : 'pessoa'}${x.telefone ? ' · ' + x.telefone : ''}`)),
        h('div', { class: 'actions end' }, doTel
          ? h('button', { type: 'button', class: 'btn ghost', onclick: () => fechar('corrigir') }, 'Voltar e corrigir o telefone')
          : h('button', { type: 'button', class: 'btn primary', onclick: () => fechar(null) }, 'É outra pessoa, criar novo'))));
    document.body.append(ov);
    const b = ov.querySelector('button'); if (b) b.focus();
  });
}
// Corrige o cadastro (pode trocar nome e tipo) e atualiza a cópia em todos os carros dessa pessoa/empresa
async function editarCadastroDono(id, dados) {
  const p = RG.normalizarProprietario(dados), antigo = S.proprietarios.get(id);
  if (!p || !antigo) return false;
  const outro = RG.acharProprietario(listaDonos().filter(x => x._id !== id), p);
  if (outro) { toast(`Já existe "${outro.nome}" no cadastro`); return false; }
  const doTel = RG.donoComTelefone(listaDonos(), p.telefone, id);
  if (doTel) { toast(`O telefone ${p.telefone} já é de "${doTel.nome}"`); return false; }
  const novo = { tipo: p.tipo, nome: p.nome, telefone: p.telefone, responsavel: p.tipo === 'PJ' ? p.responsavel : '', atualizadoEm: nowISO() };
  await colDonos().doc(id).update(novo);
  S.proprietarios.set(id, Object.assign({}, antigo, novo));
  await propagarDono(id);
  return true;
}
// Atualiza a cópia guardada nos carros (e o nome nas vendas, para os relatórios) sem mexer na data do carro
async function propagarDono(id) {
  const d = S.proprietarios.get(id); if (!d) return;
  const snap = RG.normalizarProprietario(d);
  for (const c of carrosDoDono(id)) {
    if (JSON.stringify(c.proprietario || null) === JSON.stringify(snap)) continue;
    try { await colCarros().doc(c._id).update({ proprietario: snap }); } catch {}
  }
  for (const m of S.movs.filter(m => m.proprietarioId === id && (m.proprietario !== snap.nome || m.proprietarioTipo !== snap.tipo))) {
    try { await S.db.collection('movimentos').doc(m._id).update({ proprietario: snap.nome, proprietarioTipo: snap.tipo }); m.proprietario = snap.nome; m.proprietarioTipo = snap.tipo; } catch {}
  }
  // A mesma pessoa como compradora
  for (const c of carrosCompradosPor(id)) {
    if (JSON.stringify(c.comprador || null) === JSON.stringify(snap)) continue;
    try { await colCarros().doc(c._id).update({ comprador: snap }); } catch {}
  }
  for (const m of S.movs.filter(m => m.compradorId === id && (m.comprador !== snap.nome || m.compradorTipo !== snap.tipo))) {
    try { await S.db.collection('movimentos').doc(m._id).update({ comprador: snap.nome, compradorTipo: snap.tipo }); m.comprador = snap.nome; m.compradorTipo = snap.tipo; } catch {}
  }
}
// Carro já vendido que ganhou (ou trocou de) dono: a venda passa a contar para ele nos relatórios
async function donoNaVenda(carId, id) {
  const mv = RG.vendaAtualDoCarro(S.movs, carId); if (!mv) return;
  const snap = id ? RG.normalizarProprietario(S.proprietarios.get(id)) : null;
  const patch = { proprietarioId: id || '', proprietario: snap ? snap.nome : '', proprietarioTipo: snap ? snap.tipo : '' };
  if (mv.proprietarioId === patch.proprietarioId && mv.proprietario === patch.proprietario) return;
  try { await S.db.collection('movimentos').doc(mv._id).update(patch); Object.assign(mv, patch); } catch {}
}
// Define (ou tira, com dados = null) o dono de um carro já cadastrado
async function definirDono(c, dados, idEscolhido) {
  const antes = RG.nomeProprietario(donoDoCarro(c));
  const id = idEscolhido || (dados ? await salvarProprietario(dados, c.proprietarioId) : null);
  const snap = id ? RG.normalizarProprietario(S.proprietarios.get(id)) : null;
  const depois = RG.nomeProprietario(snap);
  const patch = { proprietarioId: id || null, proprietario: snap };
  if (antes !== depois) patch.historico = comHistorico(c, `Proprietário: ${antes || '—'} → ${depois || '—'}`);
  await atualizar(c._id, patch);
  if ((c.status || 'disponivel') === 'vendido') await donoNaVenda(c._id, id);
}
// Janela: escolher do cadastro ou digitar. Devolve { dados, id } , { remover: true } ou null (cancelou).
function donoBox(titulo, inicial, opts = {}) {
  return new Promise(res => {
    const p = Object.assign({ tipo: 'PF' }, inicial ? JSON.parse(JSON.stringify(inicial)) : {});
    let id = opts.id || null;
    const fechar = v => { ov.remove(); res(v); };
    const corpo = h('div', { class: 'stack' });
    const desenhar = () => corpo.replaceChildren(
      opts.semEscolher ? null : escolherDono(id, x => { id = x._id; Object.assign(p, { tipo: x.tipo, nome: x.nome, telefone: x.telefone || '', responsavel: x.responsavel || '' }); desenhar(); }, 'pb-cadastro'),
      camposDono(p, desenhar, 'pb'));
    desenhar();
    const salvar = () => {
      const erros = RG.validarProprietario(p);
      if (!RG.temProprietario(p)) { toast(p.tipo === 'PJ' ? 'Informe o nome da empresa' : 'Informe o nome da pessoa'); return; }
      if (erros.length) { toast(erros[0]); return; }
      // escolheu do cadastro e depois mudou o nome: vira outro cadastro
      if (id && RG.chaveProprietario(S.proprietarios.get(id)) !== RG.chaveProprietario(p) && !opts.semEscolher) id = null;
      fechar({ dados: p, id });
    };
    const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) fechar(null); } },
      h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo, style: 'max-height:calc(100dvh - 32px);overflow:auto', onsubmit: e => { e.preventDefault(); salvar(); } },
        h('h2', null, titulo),
        opts.dica ? h('p', { class: 'muted small', style: 'margin:0' }, opts.dica) : null,
        corpo,
        h('div', { class: 'actions end' },
          opts.remover ? h('button', { class: 'btn danger', type: 'button', onclick: () => fechar({ remover: true }) }, opts.textoRemover || 'Tirar proprietário') : null,
          h('button', { class: 'btn', type: 'button', onclick: () => fechar(null) }, 'Cancelar'),
          h('button', { class: 'btn primary', type: 'submit' }, 'Salvar'))));
    document.body.append(ov);
    const primeiro = ov.querySelector('input'); if (primeiro) primeiro.focus();
  });
}
// Botão da tela do carro vendido: adicionar, trocar ou tirar o comprador (atualiza também a venda nos relatórios)
async function editarCompradorDoCarro(c) {
  const atual = compradorDoCarro(c);
  const r = await donoBox(atual ? 'Comprador do carro' : 'Adicionar comprador', atual, { id: c.compradorId, remover: !!atual, textoRemover: 'Tirar comprador',
    dica: 'Pode ser alguém que já está no cadastro como proprietário: é a mesma pessoa ou empresa.' });
  if (!r) return;
  try {
    const id = r.remover ? null : await salvarProprietario(r.dados, r.id);
    const snap = id ? RG.normalizarProprietario(S.proprietarios.get(id)) : null;
    const antes = RG.nomeProprietario(atual), depois = RG.nomeProprietario(snap);
    await atualizar(c._id, { compradorId: id, comprador: snap, historico: comHistorico(c, `Comprador: ${antes || '—'} → ${depois || '—'}`) });
    const mv = RG.vendaAtualDoCarro(S.movs, c._id);
    if (mv && mv._id) { const patch = compradorNaVenda({ compradorId: id, comprador: snap }); await S.db.collection('movimentos').doc(mv._id).update(patch); Object.assign(mv, patch); }
    toast(r.remover ? 'Comprador retirado' : 'Comprador salvo');
  } catch (e) { toast(dbErro(e)); }
}
// Botão da tela do carro: adicionar ou trocar o dono de um carro já cadastrado
async function editarDonoDoCarro(c) {
  const atual = donoDoCarro(c);
  const r = await donoBox(atual ? 'Proprietário do carro' : 'Adicionar proprietário', atual, { id: c.proprietarioId, remover: !!atual });
  if (!r) return;
  try {
    if (r.remover) { await definirDono(c, null); toast('Proprietário retirado do carro'); return; }
    await definirDono(c, r.dados, await salvarProprietario(r.dados, r.id));
    toast('Proprietário salvo');
  } catch (e) { toast(dbErro(e)); }
}
