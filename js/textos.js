// CARRU Anúncios · Modelos de texto dos anúncios (grupo, lista, combo).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Modelos de texto ----------
// normTxt e semRepetir ficam em regras.js (testados em testes.html)
const { normTxt, semRepetir } = RG;
// Anúncio do grupo: o texto editado à mão (textos.grupoManual), se houver; senão o montado automaticamente
function textoGrupo(c) { const m = c && c.textos && c.textos.grupoManual; return m && String(m).trim() ? String(m) : textoGrupoAuto(c); }
// Anúncio montado automaticamente com os dados do carro e o texto do estado
function textoGrupoAuto(c) {
  const L = [];
  const reduziu = (c.reduzirRestante || 0) > 0;
  if (reduziu) L.push('*REDUZIU*', '');   // chamada no topo quando o preço baixou
  L.push(`*${up(titulo(c))}*`);
  if (c.versao) L.push(c.versao);
  L.push('');
  if (c.ano) L.push(`*ANO:* ${c.ano}`);
  if (c.combustivel) L.push(`*COMBUSTÍVEL:* ${c.combustivel}`);
  if (c.cor) L.push(`*COR:* ${c.cor}`);
  if (c.cambio) L.push(`*CÂMBIO:* ${c.cambio}`);
  if (c.km != null && c.km !== '') L.push(`*KM:* ${fmtN(c.km)}`);
  L.push('');
  const par = (c.textos && c.textos.paragrafo) || '';
  const desc = par.trim() ? par.trim().split('\n') : [];
  const cidade = String(c.cidade || '').trim();
  if (cidade && !normTxt(desc.join(' ')).includes(normTxt(cidade))) desc.push(`Veículo em ${cidade}.`);
  L.push(...semRepetir(desc));
  L.push('');
  if (c.fipe) L.push(`*FIPE*: ${fmtR(c.fipe)}`);
  if (c.preco) L.push(`*PREÇO:* ${fmtR(c.preco)}` + (reduziu ? ' *(REDUZIU)*' : ''));
  if (mostraMargem(c)) L.push(`*MARGEM:* ${fmtR(margem(c).valor)}`);
  L.push('');
  L.push(`_${S.cfg.aviso}_`);
  return L.join('\n').replace(/\n{3,}/g, '\n\n');
}
function blocoLista(c) {
  const L = [`*${titulo(c)}*`];
  if (c.versao) L.push(c.versao);
  // Separador com hífen que não quebra (U+2011): parece o mesmo "-", mas o WhatsApp não junta "2025 - 48.000" num número de telefone (link)
  L.push([c.ano, c.km != null && c.km !== '' ? fmtN(c.km) + 'km' : ''].filter(Boolean).join(' \u2011 '));
  for (const t of (c.tags || [])) L.push(t);
  if (c.fipe) L.push(`Fipe: ${fmtN(c.fipe)}`);
  if (c.preco) L.push(`Preço: ${fmtN(c.preco)}` + ((c.reduzirRestante || 0) > 0 ? ' *(REDUZIU)*' : ''));
  if (mostraMargem(c)) { const mil = Math.floor(margem(c).valor / 1000); if (mil >= 1) L.push(`*Mais de ${mil} mil de margem!*`); }
  return L.join('\n');
}
function textoLista(cars) {
  const p = [`*${S.cfg.listaAbertura}*`, '', `*Lista atualizada de carros disponíveis: ${hoje()}*`, '', `*${S.cfg.listaChamada}*`, ''];
  cars.forEach(c => { p.push(blocoLista(c)); p.push(''); });
  p.push(`*${S.cfg.listaFecho}*`);
  return p.join('\n');
}
// Bloco de um carro dentro do combo: o mesmo modelo do anúncio do repasse (ou o anúncio editado à mão),
// sem o aviso final e sem a etiqueta (REDUZIU), numerado ("*1) FIAT ARGO*")
function blocoCombo(c, n) {
  const aviso = `_${S.cfg.aviso}_`.trim();
  const ls = textoGrupo(c).split('\n').filter(l => l.trim() !== aviso);
  while (ls.length && (!ls[0].trim() || /^\*?REDUZIU\*?$/i.test(ls[0].trim()))) ls.shift();
  while (ls.length && !ls[ls.length - 1].trim()) ls.pop();
  if (ls.length && ls[0].startsWith('*')) ls[0] = `*${n}) ` + ls[0].slice(1); else ls.unshift(`*${n})*`);
  return ls.join('\n').replace(/ \*\(REDUZIU\)\*/g, '');
}
function textoCombo(cars, tituloCombo, valor) {
  const p = [`*COMBO ESPECIAL ${up(tituloCombo || '').trim()}. OPORTUNIDADE!*`.replace(' .', '.'), ''];
  cars.forEach((c, i) => { p.push(blocoCombo(c, i + 1)); p.push(''); });
  if (S.cfg.comboFecho) { p.push(S.cfg.comboFecho); p.push(''); }
  const v = parseNum(valor);
  if (v) { p.push(`*VALOR DO COMBO:* ${fmtR(v)}`); p.push(''); }
  p.push(`_${S.cfg.aviso}_`);
  return p.join('\n').replace(/\n{3,}/g, '\n\n');
}
