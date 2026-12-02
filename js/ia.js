// CARRU Anúncios · IA: prompts, privacidade (valores viram marcadores) e chamadas ao Gemini.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- IA ----------
const ESTILO_GRUPO = `Exemplos reais do tom (não copie, só o estilo):
"Pensa num carro novo: é esse. Sem detalhes. Extremamente bem conservado, com revisões em dia."
"Estrutura muito boa, bem conservada. Alguns pequenos detalhes externos do uso cotidiano. Bancos de couro com desgastes. Pneus em bom estado. Uma das lanternas com desgaste. Carro aparentemente muito bom."`;

// Português impecável em tudo o que a IA escreve (e o app ainda passa RG.corrigirPortugues() na resposta)
const REGRA_PORTUGUES = `PORTUGUÊS (obrigatório): escreva em português do Brasil impecável, com TODOS os acentos, cedilhas e a ortografia corretos (ex.: não, também, único, ótimo, revisões, câmbio, automático, elétrico, veículo, família, procedência, condição, possível).
Mesmo que a descrição do vendedor venha sem acento, abreviada ou com erros de digitação, o texto que você devolve deve sair corrigido. Nomes de marca e modelo ficam como são (ex.: "T-Cross", "HB20").
Antes de responder, releia cada frase e corrija qualquer palavra sem acento ou escrita errada.`;
function regrasParagrafo() {
  return `Regras do parágrafo de estado (campo "paragrafo"):
- Português do Brasil, tom direto de quem vende carro para lojistas no WhatsApp. 2 a 6 frases curtas.
- Use SOMENTE os fatos informados. Não invente qualidades, não esconda problemas, não mude números.
- Junte pontos fortes e problemas de forma natural. Varie o vocabulário e a ordem das frases; evite frases feitas repetidas.
- Não cite cidade, preço, FIPE, ano ou km (o modelo do anúncio já mostra). Sem emojis, sem asteriscos.
${ESTILO_GRUPO}
${REGRA_PORTUGUES}`;
}
/* Privacidade: FIPE, preço, valor de loja e do combo nunca vão para a IA.
   Antes de enviar, o app troca cada valor em dinheiro por um marcador [V1], [V2]...
   A IA só devolve o marcador no campo certo, e o app troca de volta pelo número. */
const RE_VALOR = /((?:tabela\s+)?fipe|tabela|quero|pedindo|pe[çc]o|pre[çc]o|valor(?:\s+do\s+combo)?|vendo\s+por|sai\s+por|por\s+apenas|repasse\s+por|custa|loja\s+por|vende\s+na\s+loja\s+por|vende\s+por|combo\s+por|margem(?:\s+de)?|r\$)([^\d\n]{0,20}?)(\d[\d.,]*(?:\s*(?:mil|k)\b)?)(?!\s*(?:mil\s*)?(?:km|quil|kms))/gi;
function mascarar(texto) {
  const mapa = {}; let n = 0;
  const out = String(texto || '').replace(RE_VALOR, (m, chave, meio, num) => {
    let v = parseNum(num);
    if (v == null) return m;
    if (v >= 10 && v < 1000 && !/r\$/i.test(chave)) v *= 1000;   // "quero 95" = 95 mil
    if (v < 1000) return m;
    n++; mapa[n] = v;
    return chave + meio + '[V' + n + ']';
  });
  return { texto: out, mapa };
}
function desmascarar(v, mapa) {
  if (v == null || v === '') return null;
  const m = String(v).match(/\[V(\d+)\]/);
  if (m) return mapa[m[1]] ?? null;
  return parseNum(v);
}
const semValores = t => mascarar(t).texto.replace(/\s*\[V\d+\]/g, '');
// O texto do catálogo fica guardado com {{PRECO}} e {{FIPE}}; os valores entram na hora de mostrar ou copiar,
// no formato dos modelos da loja: "92.990" ou "de 94.990 por apenas 91.990"
function precoTexto(c) { return c.promoDe ? `de ${fmtN(c.promoDe)} por apenas ${fmtN(c.preco)}` : fmtN(c.preco); }
function comPreco(t, c) {
  t = String(t || '');
  if (!t) return t;
  return t.split('{{PRECO}}').join(precoTexto(c)).split('{{FIPE}}').join(c.fipe ? fmtN(c.fipe) : '');
}
const INSTR_MARCADOR = 'Na descrição, cada valor em dinheiro foi trocado por um marcador no formato [Vn], em que n é um número. Para "fipe", "preco", "vendeLojaPor" e "valor", copie EXATAMENTE o marcador que aparece logo depois da palavra correspondente na descrição (FIPE, quero/preço, loja por, valor do combo), ou use null se não houver. Nunca invente números de dinheiro.';

async function iaPreencher(descricao, estoque, imagens = []) {
  const { texto, mapa } = mascarar(descricao);
  const comImagens = imagens.length > 0;
  const prompt = `Você extrai dados de um carro a partir da descrição que um revendedor ditou ou digitou, para a revenda CARRU.
Estoque: ${estoque === 'loja' ? 'LOJA (venda ao cliente final)' : 'REPASSE (venda a lojistas)'}.
${comImagens ? `
O vendedor também mandou ${imagens.length === 1 ? '1 imagem' : imagens.length + ' imagens'} (prints de anúncio, conversa, ficha, painel, documento...). Leia com atenção todo o texto e o que dá para ver nelas e use como descrição do carro, junto com o texto abaixo (se houver).
- Valores em dinheiro que aparecerem nas imagens (preço, FIPE, parcelas): NÃO use. Deixe "fipe", "preco" e "vendeLojaPor" como null, a não ser que o marcador [Vn] esteja no texto digitado.
- Não copie nomes de pessoas, telefones, placas nem endereços que aparecerem nas imagens.
- "descricaoLida": escreva, em português, um texto corrido com TODOS os fatos do carro que você leu nas imagens (modelo, versão, ano, km, cor, câmbio, opcionais, estado, procedência, revisões, detalhes e problemas), sem valores em dinheiro, sem nomes, telefones ou placas. Esse texto vira a descrição do carro no app.
` : ''}
Descrição digitada:
"""${texto || '(vazia: use só as imagens)'}"""

Responda APENAS com um objeto JSON com estas chaves (use null quando a descrição não disser):
{${comImagens ? '"descricaoLida": string, ' : ''}"marca": string, "modelo": string, "versao": string (ex.: "XEI 2.0 aut."), "ano": string (ex.: "2019" ou "2010/11"), "km": número inteiro em km, "combustivel": um de ${JSON.stringify(COMBUST)}, "cambio": um de ${JSON.stringify(CAMBIOS)}, "cor": string, "cidade": string, "estadoGeral": "otimo"|"bom"|"regular"|"ruim", "pontosFortes": [strings curtas], "problemas": [strings curtas], "fipe": marcador ou null, "preco": marcador ou null, "vendeLojaPor": marcador ou null, "tags": [strings, só se ditas, ex.: "Pequena monta", "Showroom"], "paragrafo": string, "resumoCurto": string}

${INSTR_MARCADOR}
Quilometragem: "80 mil km" = 80000; "oitenta mil quilômetros" = 80000. Marca com inicial maiúscula (ex.: "Toyota", "Volks" se ele falar assim).
estadoGeral: deduza da descrição; se não houver base, null.
resumoCurto: 1 frase curta para combo (ex.: "Carro pronto, sem detalhe para fazer."), só com fatos ditos, sem valores.
${regrasParagrafo()}`;
  const r = RG.corrigirCamposIA((await S.sample.json(prompt, { cache: false, imagens })) || {}, ['descricaoLida', 'paragrafo', 'resumoCurto', 'pontosFortes', 'problemas', 'tags', 'cor']);
  // Dinheiro só vale se veio do texto digitado (marcador [Vn]); número lido na imagem é ignorado
  for (const k of ['fipe', 'preco', 'vendeLojaPor']) r[k] = comImagens ? (/\[V\d+\]/.test(String(r[k] || '')) ? desmascarar(r[k], mapa) : null) : desmascarar(r[k], mapa);
  return r;
}
async function iaParagrafo(c) {
  const prompt = `Reescreva o parágrafo de estado de um anúncio de repasse com outras palavras.
Carro: ${titulo(c)} ${c.versao || ''}
Estado geral: ${ESTADOS[c.estadoGeral] || 'não informado'}
Pontos fortes: ${(c.pontosFortes || []).join('; ') || 'nenhum informado'}
Problemas: ${(c.problemas || []).join('; ') || 'nenhum informado'}
Descrição original do vendedor: """${semValores(c.descricao)}"""
Parágrafo atual (escreva diferente dele): """${(c.textos && c.textos.paragrafo) || ''}"""

${regrasParagrafo()}

Responda APENAS com JSON: {"paragrafo": string, "resumoCurto": string}`;
  return RG.corrigirCamposIA((await S.sample.json(prompt, { cache: false })) || {}, ['paragrafo', 'resumoCurto']);
}
// Texto de venda para o cliente final (catálogo do WhatsApp; o Instagram usa o mesmo texto).
// O estilo vem dos modelos reais da loja (Configurações → Modelos de texto da loja; padrão em js/modelos-texto.js).
const LIMITE_INSTAGRAM = 2200;
async function iaCatalogo(c, ajuste = '') {
  const promo = c.promoDe ? 'O carro está em promoção: na linha de preço escreva {{PRECO}} (o app já escreve "de X por apenas Y").' : '';
  const abaixoFipe = parseNum(c.preco) && parseNum(c.fipe) && parseNum(c.preco) < parseNum(c.fipe);
  const T = c.textos || {};
  const prompt = `Você escreve os anúncios da CARRU, loja de seminovos no Shopping Mestre Álvaro (Serra, ES), para o catálogo do WhatsApp Business. Quem lê é o cliente final.

ESCREVA EXATAMENTE NO ESTILO DOS MODELOS REAIS DA LOJA ABAIXO: mesmo tom, mesma estrutura, mesmo tipo de frase e de fechamento.
Eles são a referência principal. Não copie frases que não se apliquem a este carro; adapte ao carro, à versão e aos fatos informados.

=== MODELOS REAIS DA LOJA ===
${S.cfg.modelosLoja || MODELOS_LOJA_PADRAO}
=== FIM DOS MODELOS ===

O QUE OBSERVAR NOS MODELOS
- Sem emojis. Negrito do WhatsApp (*assim*) só no nome do carro ou em um título de seção, com moderação.
- Tom de vendedor experiente e caloroso: valoriza o carro ("qualidade ímpar", "procedência comprovada", "possivelmente o mais novo anunciado no Espírito Santo", "você e sua família merecem"), mas com fatos deste carro.
- Estrutura típica do MODELO LOJA: abertura destacando o carro; procedência em tópicos com "- " (único dono, revisões, garantia, manual e chave reserva, pneus novos... só o que for verdade); "Especificações:" em lista simples; parágrafos sobre tecnologia, conforto e segurança desta versão; para quem ele é ideal (família, viagens, dia a dia); credibilidade da marca; convite para test drive no Shopping Mestre Álvaro; vídeos completos disponíveis; contato; assinatura.
- Use o MODELO OPORTUNIDADE (ATENÇÃO / Fipe / Repasse) só se o vendedor pedir ou se a descrição disser que o carro é vendido na condição de repasse ou com preço especial.

FATOS E HONESTIDADE
- Use só os fatos informados. Não invente procedência, garantia, revisões, opcionais ou estado.
- Ficha técnica e itens de série: só o que você conhece com segurança para esta versão e ano; se não tiver certeza, omita.
- Se houver observações (detalhes, desgastes, problemas claros), mencione as relevantes uma vez, com leveza e já com o lado positivo (ex.: "apenas pequenos sinais de uso no para-choque, nada que comprometa"). Nunca esconda um problema claro; também não o destaque nem use palavras alarmantes.
- Valores em dinheiro: NUNCA escreva números de preço ou Fipe. Use exatamente {{PRECO}} onde vai o preço${c.fipe ? ' e {{FIPE}} onde vai a Fipe' : ''}. ${promo}${abaixoFipe ? ' O preço está abaixo da Fipe (pode dizer "abaixo da Fipe").' : ''}
- Contato sempre: ${S.cfg.telefone} (${S.cfg.vendedor}). Loja: ${S.cfg.lojaRodape} Assinatura: "${S.cfg.assinatura}".
- Nunca mencione margem.
${REGRA_PORTUGUES}

DADOS DESTE CARRO
- ${titulo(c)} ${c.versao || ''}, ano ${c.ano || '?'}, ${c.km ? fmtN(c.km) + ' km' : 'km não informado'}
- Câmbio: ${c.cambio || '?'}; combustível: ${c.combustivel || '?'}; cor: ${c.cor || '?'}
- Pontos fortes / procedência: ${(c.pontosFortes || []).join('; ') || 'não informado'}
- Observações: ${(c.problemas || []).join('; ') || 'nenhuma'}
- Descrição do vendedor: """${semValores(c.descricao)}"""
${c.promoObs ? `- Sobre a promoção: ${semValores(c.promoObs)}\n` : ''}${T.catalogoDesc ? `\nTexto anterior (faça uma versão nova, com outra abertura e outras frases, no mesmo estilo):\n"""${semValores(T.catalogoDesc)}"""\n` : ''}${ajuste.trim() ? `\nPEDIDO DO VENDEDOR PARA ESTA VERSÃO (siga com prioridade): ${semValores(ajuste.trim())}\n` : ''}
SAÍDA
- "descricao": o anúncio completo do catálogo.
- "instagram": deixe "" (vazio) se a descrição tiver até ${LIMITE_INSTAGRAM - 150} caracteres, porque o Instagram usa o mesmo texto. Só se passar disso, escreva aqui uma versão reduzida do mesmo texto, mesmo estilo, com até ${LIMITE_INSTAGRAM - 150} caracteres, mantendo preço, contato e assinatura.
- "nome": nome do produto com até 60 caracteres, ex.: "VW Nivus Comfortline 200 TSI 2021".

Responda APENAS com JSON: {"nome": string, "descricao": string, "instagram": string}`;
  const r = RG.corrigirCamposIA((await S.sample.json(prompt, { cache: false })) || {}, ['descricao', 'instagram', 'nome']);
  // Instagram = mesmo texto do catálogo; versão reduzida só quando o catálogo passa do limite do Instagram
  const desc = String(r.descricao || '');
  const cabe = comPreco(desc, c).length <= LIMITE_INSTAGRAM;
  r.instagram = cabe || !String(r.instagram || '').trim() ? desc : String(r.instagram);
  r.instagramIgual = r.instagram === desc;
  return r;
}
function iaErro(e) {
  const code = e && e.code;
  if (code === 'not_granted' || code === 'sampling_disabled') return 'A IA não está configurada no servidor (chave do Gemini). Preencha os campos à mão; os textos fixos continuam funcionando.';
  if (code === 'rate_limited') return 'A IA atingiu o limite gratuito por agora. Espere alguns minutos (ou até amanhã) e tente de novo; enquanto isso, preencha à mão.';
  if (code === 'invalid_json') return 'A IA respondeu num formato inesperado. Tente de novo.';
  if (code === 'busy') return 'A IA está sobrecarregada agora (muita gente usando ao mesmo tempo). O app já tentou o Claude, os modelos de reserva do Gemini e tentou de novo sozinho. Espere 1 ou 2 minutos e toque de novo; enquanto isso, dá para preencher à mão.';
  if (code === 'too_large') return 'As imagens ficaram grandes demais para a IA. Mande menos prints ou prints menores.';
  if (code === 'cancelled') return 'Cancelado.';
  if (code === 'session_expired') return 'Sua sessão expirou. Vá em Configurações → Sair da conta e entre de novo.';
  if (code === 'empty_completion') return 'A IA respondeu em branco. Tente de novo.';
  return 'A IA não respondeu agora. Tente de novo ou preencha à mão.' + (e && e.detalhe ? ` (Motivo: ${e.detalhe})` : '');
}
