// CARRU Anúncios · IA da DEMONSTRAÇÃO (substitui js/ia.js na demo pública).
// A demo não tem IA, e os prompts e o estilo de texto da empresa são privados: aqui ficam só os nomes que o resto do app usa.
'use strict';

const ESTILO_GRUPO = '';
const REGRA_PORTUGUES = '';
function regrasParagrafo() { return ''; }
const INSTR_MARCADOR = '';
// Privacidade: valores em dinheiro viram marcadores [Vn] antes de qualquer envio
const RE_VALOR = /((?:fipe|pre[çc]o|valor|r\$))([^\d\n]{0,20}?)(\d[\d.,]*)/gi;
function mascarar(texto) {
  const mapa = {}; let n = 0;
  const out = String(texto || '').replace(RE_VALOR, (m, chave, meio, num) => { const v = parseNum(num); if (v == null || v < 1000) return m; n++; mapa[n] = v; return chave + meio + '[V' + n + ']'; });
  return { texto: out, mapa };
}
function desmascarar(v, mapa) {
  if (v == null || v === '') return null;
  const m = String(v).match(/\[V(\d+)\]/);
  return m ? (mapa[m[1]] ?? null) : parseNum(v);
}
const semValores = t => mascarar(t).texto.replace(/\s*\[V\d+\]/g, '');
function precoTexto(c) { return c.promoDe ? `de ${fmtN(c.promoDe)} por apenas ${fmtN(c.preco)}` : fmtN(c.preco); }
function comPreco(t, c) {
  t = String(t || '');
  if (!t) return t;
  return t.split('{{PRECO}}').join(precoTexto(c)).split('{{FIPE}}').join(c.fipe ? fmtN(c.fipe) : '');
}
const LIMITE_INSTAGRAM = 2200;
const semIA = () => Promise.reject(Object.assign(new Error('IA indisponível na demonstração'), { code: 'sampling_disabled' }));
const iaPreencher = semIA, iaParagrafo = semIA, iaCatalogo = semIA, iaTextoConsultoria = semIA;
function iaErro(e) {
  return 'A IA funciona só na versão da empresa. Na demonstração, preencha os campos à mão.';
}
