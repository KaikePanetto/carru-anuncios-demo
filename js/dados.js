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
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  if (bmp.close) bmp.close();
  // Re-codificar no canvas remove os metadados (inclusive GPS)
  return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('falha')), 'image/jpeg', 0.82));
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
// Janela da venda: pergunta o valor real e o custo (os dois ficam só nos relatórios, nunca no anúncio nem na IA)
function vendaBox(c, opts = {}) {
  return new Promise(res => {
    const st = { valor: opts.valor != null ? opts.valor : parseNum(c && c.preco), custo: opts.combo ? null : parseNum(c && c.custo) };
    const lucroEl = h('div', { class: 'small muted', role: 'status' });
    const atualiza = () => {
      const l = st.valor != null && st.custo != null ? st.valor - st.custo : null;
      lucroEl.textContent = l == null ? (opts.combo ? 'O valor será dividido entre os carros na proporção do preço de cada um. O custo de cada carro vem do cadastro.' : 'Informe o custo para o relatório calcular o lucro.') : `Lucro desta venda: ${fmtR(l)}`;
    };
    const campo = (k, label, hint) => h('div', { class: 'field' }, h('label', { for: 'v-' + k }, label),
      h('input', { id: 'v-' + k, type: 'text', inputmode: 'numeric', value: st[k] == null ? '' : fmtN(st[k]), oninput: e => { st[k] = parseNum(e.target.value); atualiza(); }, onblur: e => { if (st[k] != null) e.target.value = fmtN(st[k]); } }),
      hint ? h('div', { class: 'muted small' }, hint) : null);
    const close = v => { ov.remove(); res(v); };
    const ok = () => { if (st.valor == null || st.valor <= 0) { toast('Informe o valor da venda'); return; } close({ valorVenda: st.valor, custo: st.custo }); };
    const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) close(null); } },
      h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Registrar venda', onsubmit: e => { e.preventDefault(); ok(); } },
        h('h2', null, opts.combo ? `Combo "${opts.combo}" vendido` : `${titulo(c)} vendido`),
        h('p', { class: 'muted small', style: 'margin:0' }, 'Esses valores vão para os relatórios e a planilha. Não aparecem em anúncios.'),
        campo('valor', opts.combo ? 'Valor total do combo (R$)' : 'Vendido por (R$)', !opts.combo && c && c.preco ? `Preço pedido: ${fmtR(c.preco)}` : null),
        opts.combo ? null : campo('custo', 'Custo do carro (R$, opcional)', 'Quanto vocês pagaram ou investiram. Em branco, o lucro não é calculado.'),
        lucroEl,
        h('div', { class: 'actions end' },
          h('button', { type: 'button', class: 'btn', onclick: () => close(null) }, 'Cancelar'),
          h('button', { type: 'submit', class: 'btn primary' }, 'Confirmar venda'))));
    atualiza();
    document.body.append(ov);
    const i = ov.querySelector('input'); i.focus(); i.select();
  });
}
// Carrega uma biblioteca externa só quando precisa (Excel e PDF)
const libs = {};
function carregarLib(src) {
  return libs[src] || (libs[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete libs[src]; erro(new Error('lib')); }; document.head.append(s); }));
}
const LIB_XLSX = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
const LIB_PDF = ['https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'];
function baixarArquivo(blob, nome) {
  const url = URL.createObjectURL(blob), a = h('a', { href: url, download: nome });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const nomeArquivo = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

function diffHistorico(antes, depois) {
  const out = [];
  const num = (k, nome) => { const a = parseNum(antes[k]), b = parseNum(depois[k]); if (a !== b && (a || b)) out.push(`${nome}: ${a ? fmtN(a) : '—'} → ${b ? fmtN(b) : '—'}` + (k === 'preco' && a && b ? (b < a ? ' (reduziu)' : ' (aumentou)') : '')); };
  const txt = (k, nome, map) => { const a = antes[k] || '', b = depois[k] || ''; if (a !== b) out.push(`${nome}: ${(map ? map[a] : a) || '—'} → ${(map ? map[b] : b) || '—'}`); };
  num('preco', 'Preço'); num('fipe', 'FIPE'); num('km', 'KM'); num('vendeLojaPor', 'Vende na loja por'); num('promoDe', 'Promoção "de"'); num('custo', 'Custo');
  txt('status', 'Situação', { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido' });
  txt('estadoGeral', 'Estado', ESTADOS); txt('versao', 'Versão'); txt('ano', 'Ano'); txt('cor', 'Cor'); txt('cidade', 'Cidade'); txt('promoObs', 'Promoção');
  if (!!antes.soCombo !== !!depois.soCombo) out.push(depois.soCombo ? 'Marcado como "só vende em combo"' : 'Liberado para venda individual');
  if (antes.estoque !== depois.estoque) out.push(`Movido para ${depois.estoque === 'loja' ? 'Loja' : 'Repasse'}`);
  const fa = (antes.fotos || []).length, fb = (depois.fotos || []).length;
  if (fa !== fb) out.push(`Fotos: ${fa} → ${fb}`); else if ((antes.fotos || [])[0] !== (depois.fotos || [])[0]) out.push('Foto de capa trocada');
  if (((antes.textos || {}).paragrafo || '') !== ((depois.textos || {}).paragrafo || '')) out.push('Texto do estado do carro alterado');
  if ((antes.margemModo || 'auto') !== (depois.margemModo || 'auto')) out.push(`Margem no anúncio: ${{ auto: 'automática', sim: 'mostrar', nao: 'não mostrar' }[depois.margemModo || 'auto']}`);
  return out;
}
function dbErro(e) {
  if (e && e.code === 'quota_exceeded') return 'O banco atingiu o limite. Apague carros antigos da lixeira e tente de novo.';
  if (e && e.code === 'invalid_argument') return 'Não consegui salvar. Sua sessão pode ter expirado: saia e entre de novo.';
  if (e && e.code === 'no_db') return 'Sem conexão com o banco de dados. Verifique a internet e tente de novo.';
  return 'Não consegui salvar agora. Verifique a internet e tente de novo.';
}
