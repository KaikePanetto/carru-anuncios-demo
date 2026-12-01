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
function buscarFipe(c, aoEscolher) {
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
      h('h2', null, 'Buscar FIPE'),
      sel('fipe-marca', 'Marca', st.marcas, st.marca, v => { st.marca = v; st.modelo = ''; st.ano = ''; st.anos = []; st.valor = null; carregarModelos(); }, 'Escolha a marca'),
      st.modelos.length ? h('div', { class: 'field' }, h('label', { for: 'fipe-filtro' }, 'Filtrar modelos'),
        h('input', { id: 'fipe-filtro', type: 'search', value: st.filtro, placeholder: 'Ex.: corolla xei', oninput: e => { st.filtro = e.target.value; const pos = e.target.selectionStart; desenhar(); const el = document.getElementById('fipe-filtro'); el.focus(); el.setSelectionRange(pos, pos); } })) : null,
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
    try { const j = await fipeGet(`cars/brands/${st.marca}/models`); st.modelos = Array.isArray(j) ? j : (j.modelos || []); st.msg = null;
      const m = melhor(st.modelos, [c.modelo, c.versao].filter(Boolean).join(' ')); if (m) { st.modelo = cod(m); desenhar(); return carregarAnos(); }
      desenhar(); } catch (e) { falha(e); }
  }
  async function carregarAnos() {
    st.msg = 'Carregando anos...'; st.anos = []; desenhar();
    try { st.anos = await fipeGet(`cars/brands/${st.marca}/models/${st.modelo}/years`); st.msg = null;
      const ano4 = String(c.ano || '').match(/\d{4}/g); const alvo = ano4 ? ano4[ano4.length - 1] : '';
      const sufAno = String(c.ano || '').match(/\/(\d{2})$/); const alvo2 = sufAno ? '20' + sufAno[1] : alvo;
      const a = st.anos.find(x => nome(x).startsWith(alvo2)) || st.anos.find(x => nome(x).startsWith(alvo));
      if (a) { st.ano = cod(a); desenhar(); return carregarValor(); }
      desenhar(); } catch (e) { falha(e); }
  }
  async function carregarValor() {
    st.msg = 'Consultando valor...'; st.valor = null; desenhar();
    try { st.valor = await fipeGet(`cars/brands/${st.marca}/models/${st.modelo}/years/${st.ano}`); st.msg = null; desenhar(); } catch (e) { falha(e); }
  }
  (async () => {
    desenhar();
    try {
      st.marcas = await fipeGet('cars/brands'); st.msg = null;
      const alvo = norm(c.marca); const ali = ALIAS_MARCA[alvo] || alvo;
      const m = ali ? (st.marcas.find(x => norm(nome(x)).split(' ').includes(ali)) || melhor(st.marcas, ali)) : null;
      if (m) { st.marca = cod(m); desenhar(); return carregarModelos(); }
      desenhar();
    } catch (e) { falha(e); }
  })();
}
