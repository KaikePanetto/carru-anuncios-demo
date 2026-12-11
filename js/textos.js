// CARRU Anúncios · Modelos de texto dos anúncios (grupo, lista, combo).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Modelos de texto ----------
// normTxt e semRepetir ficam em regras.js (testados em testes.html)
const { normTxt, semRepetir } = RG;
// Quilometragem nos textos: o número ou, sem km informada, "A confirmar" (os outros dados que faltam simplesmente não aparecem)
const temKm = c => c && c.km != null && String(c.km).trim() !== '';
const KM_A_CONFIRMAR = 'A confirmar';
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
  L.push(`*KM:* ${temKm(c) ? fmtN(c.km) : KM_A_CONFIRMAR}`);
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
// Consultoria: mensagem de um carro de opção para o cliente. Só o que interessa, sem as marcas do anúncio de grupo:
// modelo, ano, valor e FIPE em cima, e o texto de como o carro está (escrito pelo vendedor, melhorado pela IA).
function textoOpcaoCons(c) {
  const L = [[titulo(c), c.versao].filter(Boolean).join(' ')];
  if (c.ano) L.push(`Ano: ${c.ano}`);
  if (parseNum(c.valor)) L.push(`Valor: ${fmtR(c.valor)}`);
  if (parseNum(c.fipe)) L.push(`FIPE: ${fmtR(c.fipe)}`);
  const t = String(c.texto || '').trim();
  if (t) L.push('', t);
  return L.join('\n').trim();
}
function blocoLista(c) {
  const L = [`*${titulo(c)}*`];
  if (c.versao) L.push(c.versao);
  // Separador com hífen que não quebra (U+2011): parece o mesmo "-", mas o WhatsApp não junta "2025 - 48.000" num número de telefone (link)
  L.push([c.ano, temKm(c) ? fmtN(c.km) + 'km' : 'km a confirmar'].filter(Boolean).join(' \u2011 '));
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
// Bloco de um carro dentro do combo: curto, sem a descrição grande do anúncio.
// Nome e versão, ano e câmbio, km, FIPE, preço e a "frase curta" do carro (textos.resumoCurto)
function blocoCombo(c, n) {
  const L = [`*${n}) ${up([titulo(c), c.versao].filter(Boolean).join(' '))}*`];
  const linha = [c.ano, c.cambio ? String(c.cambio).toLowerCase() : ''].filter(Boolean).join(', ');
  if (linha) L.push(linha);
  L.push(temKm(c) ? fmtN(c.km) + 'km' : 'KM: ' + KM_A_CONFIRMAR);
  if (c.fipe) L.push(`Fipe: ${fmtN(c.fipe)}`);
  if (c.preco) L.push(`Preço: ${fmtN(c.preco)}`);
  const r = String((c.textos && c.textos.resumoCurto) || '').trim();
  if (r) L.push(r);
  return L.join('\n');
}
function textoCombo(cars, tituloCombo, valor) {
  const p = [`*COMBO ESPECIAL ${up(tituloCombo || '').trim()}. OPORTUNIDADE!*`.replace(' .', '.'), ''];
  cars.forEach((c, i) => { p.push(blocoCombo(c, i + 1)); p.push(''); });
  if (S.cfg.comboFecho) { p.push(S.cfg.comboFecho); p.push(''); }
  // Sem valor informado, o combo vale a soma dos preços; com valor menor (promocional), "de soma por apenas valor"
  const soma = cars.reduce((a, c) => a + (parseNum(c.preco) || 0), 0), v = parseNum(valor) || soma;
  if (v) { p.push(`*VALOR DO COMBO:* ` + (soma && v < soma ? `de ${fmtR(soma)} por apenas ${fmtR(v)}` : fmtR(v))); p.push(''); }
  p.push(`_${S.cfg.aviso}_`);
  return p.join('\n').replace(/\n{3,}/g, '\n\n');
}
