// CARRU Anúncios · Núcleo: padrões, estado (S), registro de telas, utilitários e regras de margem. Carregado primeiro.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Padrões (podem ser alterados em Configurações) ----------
const DEFAULT_CFG = {
  margemMin: 10,
  espacoGB: 1,                                 // limite de fotos e vídeos do plano do Supabase em GB (1 = grátis, 100 = Pro)
  margemAlta: 30,                              // acima disso a margem aparece mesmo com o carro em estado regular ou ruim
  aviso: 'Texto de aviso de exemplo (na versão da empresa, cada loja escreve o seu).',
  listaAbertura: 'LISTA DE EXEMPLO',
  listaChamada: 'CARROS DE EXEMPLO',
  listaFecho: 'Texto de fechamento de exemplo.',
  comboFecho: 'Texto de fechamento do combo de exemplo.',
  vendedor: 'Vendedor',
  telefone: '27 90000-0000',
  lojaRodape: 'Rodapé de exemplo da loja.',
  assinatura: 'CARRU - Soluções automotivas.',
  modelosLoja: MODELOS_LOJA_PADRAO,  // exemplos reais de texto da loja para a IA (js/modelos-texto.js; editável em Configurações)
  // Contas que recebem a comissão (editáveis em Configurações). O id não muda ao renomear, então os totais não se dividem.
  // pct = divisão padrão (% da comissão que já vem marcada para a conta na venda; 0 = preencher na hora)
  contas: [{ id: 'pf', nome: 'Pessoa Física', tipo: 'PF', pct: 0 }, { id: 'pj', nome: 'Pessoa Jurídica', tipo: 'PJ', pct: 0 }]
};
const ESTADOS = { otimo: 'Ótimo', bom: 'Bom', regular: 'Regular', ruim: 'Ruim' };
const CAMBIOS = ['Automático', 'Mecânico', 'CVT', 'Automatizado'];
const CAMBIOS_MOTO = ['Mecânico', 'Automático (CVT)', 'Semiautomático'];
const COMBUST = ['Flex', 'Gasolina', 'Diesel', 'Híbrido', 'Elétrico', 'Etanol'];
const MAX_FOTOS = 20;
const MAX_VIDEOS = 5, MAX_VIDEO_MB = 50;
const MAX_SEG_VIDEO_IA = 180, MAX_FOLHAS_IA = 70;   // vídeo para a IA: 1 imagem por segundo (até 3 min por vídeo), 4 imagens por folha   // vídeos: pasta "videos" do Supabase (limite de 50 MB por arquivo no plano grátis)
const TRASH_DAYS = 30;

// ---------- Estado ----------
const S = {
  db: null, assets: null, sample: null, dictation: null,
  admin: true, canWrite: true,
  cars: new Map(), loaded: false, stale: false,
  cfg: { ...DEFAULT_CFG },
  view: 'estoque', estoque: 'repasse', busca: '', filtroStatus: 'ativos', filtroTipo: 'todos', novoTipo: 'carro',
  carId: null, tab: null,
  draft: null,
  lista: { ids: [], picked: new Set() },
  combo: { ids: [], picked: new Set(), titulo: 'CARROS BARATOS', valor: '', docId: null, novo: null },
  combos: new Map(),
  consultorias: new Map(), consId: null, draftCons: null, filtroCons: 'abertas',   // consultorias (telas/consultorias.js)
  proprietarios: new Map(),                    // pessoas e empresas donas dos carros (telas/proprietarios.js)
  donoId: null, donoBusca: '', donoTipo: 'todos',
  movs: [], movsLoaded: false,                 // movimentações (entradas, vendas, remoções) para os relatórios
  relatorios: new Map(),                       // relatórios salvos (ficam até alguém apagar)
  planilha: null, planilhaStatus: null,        // link secreto da planilha ao vivo e se ele já responde
  rel: { periodo: 'mes', aba: 'painel', grafico: 'faturamento', tipo: '', busca: '', abertoId: null }
};
const app = document.getElementById('app');
const RG = window.CARRU_REGRAS;                // regras puras: regras.js
// Registro de telas: cada arquivo em telas/ se registra aqui (TELAS.nome = função que devolve o conteúdo da tela).
// Para abrir uma tela: go('nome'). Veja docs/ARQUITETURA.md.
const TELAS = {};

// ---------- Utilitários ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
const clean = k => k.flat(9).filter(x => x != null && x !== false);
const fill = (el, ...k) => el.replaceChildren(...clean(k));
const add = (el, ...k) => el.append(...clean(k));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function parseNum(v) {
  if (v == null) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).toLowerCase().replace(/r\$|\s/g, '');
  if (!s) return null;
  const mil = /mil|k$/.test(s);
  s = s.replace(/mil|k$/, '');
  const m = s.match(/^(\d[\d.]*)(?:,(\d+))?/);
  if (!m) return null;
  let n;
  if (mil && m[2] != null) n = parseFloat(m[1].replace(/\./g, '') + '.' + m[2]);
  else if (mil && /^\d+\.\d{1,2}$/.test(m[1])) n = parseFloat(m[1]);
  else n = parseInt(m[1].replace(/\./g, ''), 10);
  if (!isFinite(n)) return null;
  return Math.round(mil ? n * 1000 : n);
}
const fmtN = n => (n == null || n === '') ? '' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const fmtR = n => (n == null || n === '') ? '' : 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hoje = () => new Date().toLocaleDateString('pt-BR');
const nowISO = () => new Date().toISOString();
const up = s => String(s || '').toLocaleUpperCase('pt-BR');
// Tipo do veículo: 'carro' (padrão, inclusive nos cadastros antigos) ou 'moto'. Tudo o mais (repasse, loja, lista, combo, relatórios) é igual.
const ehMoto = c => !!c && c.tipo === 'moto';
const nomeTipo = c => ehMoto(c) ? 'moto' : 'carro';
const titulo = c => [c.marca, c.modelo].filter(Boolean).join(' ').trim() || (ehMoto(c) ? 'Moto sem nome' : 'Carro sem nome');
// Roda fn em cada item com até `limite` ao mesmo tempo; devolve os resultados na ordem dos itens
async function emParalelo(itens, limite, fn) {
  const res = new Array(itens.length); let prox = 0;
  const trab = async () => { while (prox < itens.length) { const i = prox++; res[i] = await fn(itens[i], i); } };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trab));
  return res;
}
// Vídeo enviado deste aparelho: enquanto a página está aberta, mostra o arquivo local (já toca antes de terminar de subir)
const videosLocais = {};
const videoUrl = id => videosLocais[id] || (window.CARRU_VIDEO_URL ? window.CARRU_VIDEO_URL(id) : '');
// Caixa de texto que cresce com o texto. Para medir, a caixa encolhe por um instante; segurar a altura
// do bloco em volta nesse instante evita que a página (ou a janela) pule a cada letra digitada.
function crescerTextarea(ta) {
  const p = ta.parentNode, y = window.scrollY;
  if (p && p.style) p.style.minHeight = p.offsetHeight + 'px';
  ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px';
  if (p && p.style) p.style.minHeight = '';
  if (Math.abs(window.scrollY - y) > 1) window.scrollTo(window.scrollX, y);
}
const blobUrl = id => (window.CARRU_FOTO_URL ? window.CARRU_FOTO_URL(id) : '/_blob/' + id);
function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), Math.max(2200, String(msg).length * 70));   // mensagens longas ficam mais tempo
}
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast((label || 'Texto') + ' copiado'); }
  catch {
    const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' }); ta.value = text;
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    toast(ok ? (label || 'Texto') + ' copiado' : 'Não consegui copiar. Toque e segure no texto para copiar.');
  }
}
function confirmBox(title, body, okLabel, danger) {
  return new Promise(res => {
    const close = v => { ov.remove(); res(v); };
    const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) close(false); } },
      h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true' },
        h('h2', null, title), h('p', { class: 'muted', style: 'margin:0' }, body),
        h('div', { class: 'actions end' },
          h('button', { class: 'btn', onclick: () => close(false) }, 'Cancelar'),
          h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => close(true) }, okLabel))));
    document.body.append(ov);
    ov.querySelector('.btn:last-child').focus();
  });
}
function waText(t) { // pré-visualização com *negrito* e _itálico_ do WhatsApp
  return esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,!?)]|$)/g, '$1<i>$2</i>');
}
function bubble(text, label, after) {
  const d = h('div', { class: 'bubble' + (label ? ' tap' : '') });
  d.innerHTML = waText(text);
  if (label) { d.title = 'Toque para copiar'; d.setAttribute('role', 'button'); d.tabIndex = 0;
    const doCopy = () => { copyText(text, label); if (after) after(); };
    d.addEventListener('click', doCopy); d.addEventListener('keydown', e => { if (e.key === 'Enter') doCopy(); }); }
  return d;
}
// Texto pronto com edição: mostra o texto uma vez só (toque para copiar) e um botão "Editar texto".
// Editando, vira uma caixa que cresce com o texto (sem rolagem por dentro), com Salvar e Cancelar.
// O rascunho fica em S.editRascunho, então uma atualização da tela no meio da edição não apaga o que foi digitado.
// Uso: caixaTexto({ id, texto, mostrar: t => textoFinal, label: 'Descrição', aoCopiar, aoSalvar: async v => {...}, dica })
function caixaTexto({ id, texto, mostrar = t => t, label, aoCopiar, aoSalvar, dica }) {
  if (S.editando !== id) return h('div', { class: 'stack', style: 'gap:8px' },
    bubble(mostrar(texto || ''), label, aoCopiar),
    h('div', { class: 'spread' }, h('span', { class: 'muted small' }, 'Toque no texto para copiar.'),
      h('button', { class: 'btn', type: 'button', onclick: () => { S.editando = id; S.editRascunho = texto || ''; render(); } }, 'Editar texto')));
  const ta = h('textarea', { class: 'autogrow', value: S.editRascunho ?? texto ?? '', 'aria-label': 'Editar ' + (label || 'texto') });
  const ajusta = () => crescerTextarea(ta);
  ta.addEventListener('input', () => { S.editRascunho = ta.value; ajusta(); });
  requestAnimationFrame(ajusta); setTimeout(ajusta, 0); setTimeout(ajusta, 300);   // depois de entrar na tela (e de as fontes carregarem)
  const sair = () => { S.editando = null; S.editRascunho = null; render(); };
  return h('div', { class: 'stack', style: 'gap:8px' },
    dica ? h('div', { class: 'muted small' }, dica) : null,
    h('div', { class: 'field' }, ta),
    h('div', { class: 'actions end' },
      h('button', { class: 'btn', type: 'button', onclick: sair }, 'Cancelar'),
      h('button', { class: 'btn primary', type: 'button', onclick: async () => { await aoSalvar(ta.value); sair(); } }, 'Salvar texto')));
}

// ---------- Regras de negócio ----------
function margem(c) {
  const f = parseNum(c.fipe), p = parseNum(c.preco);
  if (!f || !p) return null;
  return { valor: f - p, pct: (f - p) / f * 100 };
}
const bomEstado = c => c.estadoGeral === 'otimo' || c.estadoGeral === 'bom';
const margemAlta = () => { const v = Number(S.cfg.margemAlta); return Number.isFinite(v) && v > 0 ? v : 30; };
// Automático: margem acima do mínimo com carro em bom estado, ou margem alta em qualquer estado
function sugereMargem(c) {
  const m = margem(c);
  if (!m || m.valor <= 0) return false;
  if (m.pct > margemAlta()) return true;
  return m.pct >= Number(S.cfg.margemMin) && bomEstado(c);
}
function mostraMargem(c) {
  if (c.estoque !== 'repasse') return false;
  const m = margem(c);
  if (!m || m.valor <= 0) return false;
  if (c.margemModo === 'sim') return true;
  if (c.margemModo === 'nao') return false;
  return sugereMargem(c);
}
function motivoMargem(c) {
  const m = margem(c);
  if (!m) return 'Preencha FIPE e preço para calcular a margem.';
  const pct = m.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (m.valor <= 0) return `Preço acima da FIPE (${pct}%). Margem não aparece.`;
  if (m.pct > margemAlta() && !bomEstado(c)) return `Margem de ${pct}%: acima de ${margemAlta()}%, aparece mesmo com o carro fora do melhor estado.`;
  if (m.pct < Number(S.cfg.margemMin)) return `Margem de ${pct}%, abaixo do mínimo de ${S.cfg.margemMin}%.`;
  if (!bomEstado(c)) return `Margem de ${pct}%, mas o estado não é ótimo ou bom (só aparece acima de ${margemAlta()}%).`;
  return `Margem de ${pct}%: acima do mínimo e carro em bom estado.`;
}
const ativo = c => !c.deletadoEm;
const disponivel = c => ativo(c) && (c.status || 'disponivel') === 'disponivel';
