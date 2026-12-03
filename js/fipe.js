// CARRU Anúncios · FIPE automática (API pública, pela função /api/fipe).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- FIPE automática (API pública da FIPE, pela função /api/fipe) ----------
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS_MARCA = { volks: 'vw', volkswagen: 'vw', vw: 'vw', chevrolet: 'gm', chevy: 'gm', gm: 'gm', mercedes: 'mercedes', 'mercedes benz': 'mercedes', land: 'land rover', caoa: 'caoa' };
// Consulta direto do aparelho (limite gratuito de 500 por dia para cada conexão);
// se falhar, tenta pela função do servidor (/api/fipe), que pode usar um token próprio.
const fipeCache = new Map();
async function fipeGet(path) {
  if (fipeCache.has(path)) return fipeCache.get(path);
  let r = null;
  try { r = await fetch('https://fipe.parallelum.com.br/api/v2/' + path, { headers: { accept: 'application/json' } }); } catch { r = null; }
  if (!r || !r.ok) { try { r = await fetch('/api/fipe/' + path); } catch { r = null; } }
  if (!r) throw new Error('falha');
  if (r.status === 429) throw new Error('limite');
  if (!r.ok) throw new Error('falha');
  const j = await r.json();
  fipeCache.set(path, j);
  return j;
}
const cod = x => String(x.code ?? x.codigo ?? '');
const nome = x => String(x.name ?? x.nome ?? '');
function melhor(lista, alvo) {
  const a = norm(alvo); if (!a) return null;
  const toks = a.split(' ');
  let best = null, bestScore = 0;
  for (const it of lista) {
    const n = norm(nome(it));
    let s = 0; for (const t of toks) if (t && n.split(' ').includes(t)) s += 2; else if (t && n.includes(t)) s += 1;
    if (s > bestScore) { bestScore = s; best = it; }
  }
  return best;
}
// Tabela FIPE certa para o tipo do veículo
const fipeTipo = c => ehMoto(c) ? 'motorcycles' : 'cars';
function buscarFipe(c, aoEscolher) {
  const T = fipeTipo(c);
  const st = { marcas: [], modelos: [], anos: [], marca: '', modelo: '', ano: '', filtro: '', valor: null, msg: 'Carregando marcas...' };
  const box = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Buscar FIPE', style: 'max-width:520px' });
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) ov.remove(); } }, box);
  document.body.append(ov);
  const sel = (id, label, itens, valor, onchange, vazio) => h('div', { class: 'field' }, h('label', { for: id }, label),
    h('select', { id, disabled: itens.length ? null : true, onchange: e => onchange(e.target.value) },
      h('option', { value: '' }, vazio), itens.map(it => h('option', { value: cod(it), selected: cod(it) === valor ? 'selected' : null }, nome(it)))));
  function desenhar() {
    const modelosFiltrados = st.filtro ? st.modelos.filter(m => norm(nome(m)).includes(norm(st.filtro))) : st.modelos;
    fill(box,
      h('h2', null, ehMoto(c) ? 'Buscar FIPE (motos)' : 'Buscar FIPE'),
      sel('fipe-marca', 'Marca', st.marcas, st.marca, v => { st.marca = v; st.modelo = ''; st.ano = ''; st.anos = []; st.valor = null; carregarModelos(); }, 'Escolha a marca'),
      st.modelos.length ? h('div', { class: 'field' }, h('label', { for: 'fipe-filtro' }, 'Filtrar modelos'),
        h('input', { id: 'fipe-filtro', type: 'search', value: st.filtro, placeholder: ehMoto(c) ? 'Ex.: cg 160 titan' : 'Ex.: corolla xei', oninput: e => { st.filtro = e.target.value; const pos = e.target.selectionStart; desenhar(); const el = document.getElementById('fipe-filtro'); el.focus(); el.setSelectionRange(pos, pos); } })) : null,
      sel('fipe-modelo', `Modelo${st.modelos.length ? ` (${modelosFiltrados.length})` : ''}`, modelosFiltrados, st.modelo, v => { st.modelo = v; st.ano = ''; st.valor = null; carregarAnos(); }, 'Escolha o modelo'),
      sel('fipe-ano', 'Ano', st.anos, st.ano, v => { st.ano = v; carregarValor(); }, 'Escolha o ano'),
      st.valor ? h('div', { class: 'notice good' }, h('b', null, st.valor.price || st.valor.Valor || ''), ' · ', (st.valor.model || st.valor.Modelo || ''), ' · referência ', (st.valor.referenceMonth || st.valor.MesReferencia || '')) : null,
      st.msg ? h('div', { class: 'notice info' }, st.msg) : null,
      h('div', { class: 'actions end' },
        h('button', { class: 'btn', onclick: () => ov.remove() }, 'Cancelar'),
        h('button', { class: 'btn primary', disabled: st.valor ? null : true, onclick: () => { const v = parseNum(st.valor.price || st.valor.Valor); if (v) { aoEscolher(v); ov.remove(); toast('FIPE preenchida'); } } }, 'Usar este valor')));
  }
  const falha = e => { st.msg = e && e.message === 'limite' ? 'A consulta FIPE gratuita atingiu o limite de hoje. Use o site oficial.' : 'Não consegui consultar a FIPE agora. Tente de novo ou use o site oficial.'; desenhar(); };
  async function carregarModelos() {
    st.msg = 'Carregando modelos...'; st.modelos = []; desenhar();
    try { const j = await fipeGet(`${T}/brands/${st.marca}/models`); st.modelos = Array.isArray(j) ? j : (j.modelos || []); st.msg = null;
      const m = melhor(st.modelos, [c.modelo, c.versao].filter(Boolean).join(' ')); if (m) { st.modelo = cod(m); desenhar(); return carregarAnos(); }
      desenhar(); } catch (e) { falha(e); }
  }
  async function carregarAnos() {
    st.msg = 'Carregando anos...'; st.anos = []; desenhar();
    try { st.anos = await fipeGet(`${T}/brands/${st.marca}/models/${st.modelo}/years`); st.msg = null;
      const ano4 = String(c.ano || '').match(/\d{4}/g); const alvo = ano4 ? ano4[ano4.length - 1] : '';
      const sufAno = String(c.ano || '').match(/\/(\d{2})$/); const alvo2 = sufAno ? '20' + sufAno[1] : alvo;
      const a = st.anos.find(x => nome(x).startsWith(alvo2)) || st.anos.find(x => nome(x).startsWith(alvo));
      if (a) { st.ano = cod(a); desenhar(); return carregarValor(); }
      desenhar(); } catch (e) { falha(e); }
  }
  async function carregarValor() {
    st.msg = 'Consultando valor...'; st.valor = null; desenhar();
    try { st.valor = await fipeGet(`${T}/brands/${st.marca}/models/${st.modelo}/years/${st.ano}`); st.msg = null; desenhar(); } catch (e) { falha(e); }
  }
  (async () => {
    desenhar();
    try {
      st.marcas = await fipeGet(`${T}/brands`); st.msg = null;
      const alvo = norm(c.marca); const ali = ALIAS_MARCA[alvo] || alvo;
      const m = ali ? (st.marcas.find(x => norm(nome(x)).split(' ').includes(ali)) || melhor(st.marcas, ali)) : null;
      if (m) { st.marca = cod(m); desenhar(); return carregarModelos(); }
      desenhar();
    } catch (e) { falha(e); }
  })();
}

// ---------- FIPE pela placa (função /api/placa: FIPE Placa paga ou FipeAPI grátis com poucas consultas) ----------
// aoAplicar({ placa, fipe, marca, modelo, versao, ano, cor, combustivel }) — o formulário preenche só o que estiver vazio.
const ERROS_PLACA = {
  placa_invalida: 'Placa inválida. Use o formato ABC1234 ou ABC1D23.',
  nao_encontrada: 'Não achei a FIPE desta placa. Confira a placa ou use "Buscar FIPE automática".',
  sem_servico: 'A busca pela placa ainda não está ativada: falta cadastrar a chave do serviço na Cloudflare.',
  limite: 'Acabaram as consultas por placa deste mês. Use "Buscar FIPE automática" (é grátis).'
};
async function consultarPlaca(placa) {
  let r;
  try {
    const token = window.CARRU_TOKEN ? await window.CARRU_TOKEN() : '';
    r = await fetch('/api/placa', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ placa }) });
  } catch { throw new Error('Sem internet agora. Tente de novo.'); }
  let j = null; try { j = await r.json(); } catch {}
  if (r.ok && j && j.ok) return j;
  const code = r.status === 429 ? 'limite' : (j && j.error) || '';
  if (r.status === 401) throw new Error('Sua sessão expirou. Saia e entre de novo.');
  throw new Error(ERROS_PLACA[code] || 'Não consegui consultar a placa agora. Tente de novo ou use "Buscar FIPE automática".');
}
// A placa só identifica o carro (código FIPE + ano). O valor vem da tabela FIPE oficial do mês, pelo código
// (grátis, mesma API da "Buscar FIPE automática"); o valor da consulta por placa pode estar desatualizado.
function escolherAnoFipe(anos, ano, combustivel) {
  const alvo = (String(ano || '').match(/\d{4}/g) || []).pop();
  if (!alvo) return null;
  const doAno = (anos || []).filter(a => nome(a).startsWith(alvo));
  if (!doAno.length) return null;
  const comb = norm(combustivel);
  return doAno.find(a => comb && norm(nome(a)).includes(comb.split(' ')[0])) || doAno[0];
}
async function valorOficialPeloCodigo(o, tipo = 'cars') {
  if (!o.codigoFipe) return o;
  const outro = tipo === 'cars' ? 'motorcycles' : 'cars';
  for (const T of [tipo, outro]) {
    const r = await valorOficialNaTabela(o, T);
    if (r.conferido) return r;
  }
  return Object.assign({}, o, { conferido: false });
}
async function valorOficialNaTabela(o, T) {
  try {
    const anos = await fipeGet(`${T}/${o.codigoFipe}/years`);
    const a = escolherAnoFipe(anos, o.ano, o.combustivel);
    if (!a) return Object.assign({}, o, { conferido: false });
    const v = await fipeGet(`${T}/${o.codigoFipe}/years/${cod(a)}`);
    const valor = parseNum(v.price || v.Valor);
    if (!valor) return Object.assign({}, o, { conferido: false });
    return Object.assign({}, o, { valorPlaca: o.valor, valor, referencia: v.referenceMonth || v.MesReferencia || o.referencia, anoFipe: nome(a), marca: v.brand || '', conferido: true });
  } catch { return Object.assign({}, o, { conferido: false }); }
}
function buscarPelaPlaca(c, aoAplicar) {
  const st = { placa: RG.formatarPlaca(c.placa || ''), busy: false, msg: null, res: null, escolha: 0 };
  const box = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'FIPE pela placa', style: 'max-width:520px' });
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) ov.remove(); } }, box);
  document.body.append(ov);
  const buscar = async () => {
    if (!RG.placaValida(st.placa)) { st.msg = { t: 'bad', m: ERROS_PLACA.placa_invalida }; desenhar(); return; }
    st.busy = true; st.msg = { t: 'info', m: 'Consultando a placa...' }; st.res = null; desenhar();
    try {
      const r = await consultarPlaca(RG.normalizarPlaca(st.placa));
      st.msg = { t: 'info', m: 'Conferindo o valor na tabela FIPE oficial do mês...' }; desenhar();
      r.opcoes = await Promise.all((r.opcoes || []).map(o => valorOficialPeloCodigo(o, fipeTipo(c))));
      if (!r.marca) r.marca = (r.opcoes.find(o => o.marca) || {}).marca || '';
      st.res = r; st.escolha = 0; st.msg = null;
    }
    catch (e) { st.msg = { t: 'bad', m: e.message }; }
    st.busy = false; desenhar();
    const b = box.querySelector('.btn.primary'); if (b && !b.disabled) b.focus();
  };
  function desenhar() {
    const r = st.res, ops = (r && r.opcoes) || [];
    fill(box,
      h('h2', null, 'FIPE pela placa'),
      h('form', { class: 'copyrow', onsubmit: e => { e.preventDefault(); buscar(); } },
        h('div', { class: 'field' }, h('label', { for: 'placa-in' }, 'Placa'),
          h('input', { id: 'placa-in', type: 'text', value: st.placa, placeholder: 'ABC1D23', autocomplete: 'off', autocapitalize: 'characters', maxlength: 8, style: 'text-transform:uppercase;letter-spacing:.08em',
            oninput: e => { st.placa = e.target.value; } })),
        h('button', { class: 'btn', type: 'submit', disabled: st.busy ? true : null }, st.busy ? 'Buscando...' : 'Buscar')),
      r ? h('div', { class: 'stack', style: 'gap:8px' },
        h('div', { class: 'small muted' }, [r.marca, r.modelo, r.ano, r.cor, r.combustivel].filter(Boolean).join(' · ') + ' · fonte: ' + r.fonte + (r.consultasRestantes != null ? ` · ${r.consultasRestantes} consultas por placa restantes no mês` : '')),
        ops.length > 1 ? h('div', { class: 'small' }, 'A placa bate com mais de uma versão na FIPE. Escolha a certa:') : null,
        ...ops.map((o, i) => h('label', { class: 'check' },
          h('input', { type: 'radio', name: 'placa-op', checked: i === st.escolha ? true : null, onchange: () => { st.escolha = i; } }),
          h('span', null, h('b', null, fmtR(o.valor)), ' · ', o.modelo, ' · ', o.anoFipe || o.ano || '',
            h('div', { class: 'muted small' },
              o.conferido ? `Tabela FIPE de ${o.referencia} · código ${o.codigoFipe}` + (o.valorPlaca && Math.abs(o.valorPlaca - o.valor) >= 1 ? ` (a consulta da placa dizia ${fmtR(o.valorPlaca)})` : '')
                : `Não consegui conferir na tabela oficial: valor da consulta da placa${o.codigoFipe ? ' · código ' + o.codigoFipe : ''}. Confira no site oficial.`,
              o.confianca ? ' · confiança ' + o.confianca : ''))))) : null,
      st.msg ? h('div', { class: 'notice ' + st.msg.t, role: 'status' }, st.msg.m) : null,
      h('div', { class: 'muted small' }, 'A placa identifica o carro; o valor vem da tabela FIPE oficial do mês. A placa fica guardada só no app (não vai para anúncios nem para a IA). ',
        h('a', { href: 'https://veiculos.fipe.org.br/', target: '_blank', rel: 'noopener' }, 'Conferir no site oficial ↗')),
      h('div', { class: 'actions end' },
        h('button', { class: 'btn', onclick: () => ov.remove() }, 'Cancelar'),
        h('button', { class: 'btn primary', disabled: ops.length ? null : true, onclick: () => {
          const o = ops[st.escolha] || ops[0]; const mv = RG.separarModeloFipe(o.modelo || r.modelo);
          aoAplicar({ placa: RG.normalizarPlaca(st.placa), fipe: o.valor, marca: o.marca || r.marca, modelo: mv.modelo, versao: mv.versao, ano: o.ano || r.ano, cor: r.cor, combustivel: o.combustivel || r.combustivel });
          ov.remove(); toast('FIPE preenchida pela placa');
        } }, 'Usar este valor')));
  }
  desenhar();
  const inp = box.querySelector('#placa-in'); if (inp) inp.focus();
}
