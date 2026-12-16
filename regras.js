/*
  CARRU Anúncios: regras puras (sem tela), usadas pelo app e pelos testes (testes.html).
  - Textos: comparação e remoção de frases repetidas
  - Movimentações: cada carro que entra, é vendido, sai ou volta vira um registro com os números do momento
  - Relatórios: resumos por período, por mês, rankings e estoque atual
  - Planilha: monta o Excel formatado (usa a biblioteca xlsx-js-style, carregada só quando precisa)
*/
(function (g) {
  'use strict';

  // ---------- Textos ----------
  // Compara textos ignorando maiúsculas, acentos, pontuação e espaços extras.
  const normTxt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // Remove linhas e frases repetidas (mantém a primeira vez que aparecem).
  // Troca valores antigos pelos novos dentro de um texto editado à mão (ex.: o preço mudou no cadastro).
  // pares: [[antigo, novo], ...]. Uma passada só (não troca em cadeia), o mais longo primeiro, e números não
  // são trocados no meio de outro número ("60.000" não mexe em "160.000"). Se o mesmo valor antigo teria dois
  // destinos diferentes, ele é ignorado (ambíguo). Devolve { texto, trocados: [antigos achados], faltaram: [antigos não achados] }.
  function trocarValores(texto, pares) {
    texto = String(texto || '');
    const mapa = new Map(), ambiguos = new Set();
    for (const [a0, b0] of pares || []) {
      const a = String(a0 == null ? '' : a0).trim(), b = String(b0 == null ? '' : b0).trim();
      if (!a || a === b) continue;
      if (mapa.has(a) && mapa.get(a) !== b) ambiguos.add(a); else mapa.set(a, b);
    }
    for (const a of ambiguos) mapa.delete(a);
    if (!mapa.size) return { texto, trocados: [], faltaram: [] };
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const antigos = [...mapa.keys()].sort((x, y) => y.length - x.length);
    const re = new RegExp('(?<![\\d.,])(?:' + antigos.map(esc).join('|') + ')(?![\\d]|[.,]\\d)', 'g');
    const achados = new Set();
    const novo = texto.replace(re, m => { achados.add(m); return mapa.get(m); });
    return { texto: novo, trocados: antigos.filter(a => achados.has(a)), faltaram: antigos.filter(a => !achados.has(a)) };
  }
  function semRepetir(linhas) {
    const vistas = new Set(), out = [];
    for (const linha of linhas) {
      const frases = String(linha).split(/(?<=[.!?])\s+/);   // só quebra em ponto seguido de espaço (não em "9.000")
      const novas = frases.filter(f => { const k = normTxt(f); if (!k) return true; if (vistas.has(k)) return false; vistas.add(k); return true; });
      const txt = novas.join(' ').trim();
      if (txt || !String(linha).trim()) out.push(txt);
    }
    return out;
  }

  // ---------- Números e datas ----------
  const num = v => { if (v === '' || v == null) return null; const n = Number(v); return isFinite(n) ? n : null; };
  const soma = (arr, f) => arr.reduce((a, x) => a + (num(f(x)) || 0), 0);
  const media = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  const dias = (a, b) => { if (!a || !b) return null; const d = (Date.parse(b) - Date.parse(a)) / 864e5; return isFinite(d) ? Math.max(0, Math.round(d)) : null; };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const chaveMes = iso => { const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const rotuloMes = (chave, longo) => { const [a, m] = chave.split('-').map(Number); return longo ? `${MESES_LONGO[m - 1]} de ${a}` : `${MESES[m - 1]}/${String(a).slice(2)}`; };
  function mesAnterior(chave) { const [a, m] = chave.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; }
  function limitesMes(chave) { const [a, m] = chave.split('-').map(Number); return { ini: new Date(a, m - 1, 1).toISOString(), fim: new Date(a, m, 1).toISOString() }; }
  // Períodos prontos para os filtros da tela
  function periodo(tipo, agora = new Date()) {
    const a = agora.getFullYear(), m = agora.getMonth();
    const fim = new Date(agora.getTime() + 1000).toISOString();
    if (tipo === 'mes') return { ini: new Date(a, m, 1).toISOString(), fim, rotulo: 'Este mês' };
    if (tipo === 'mesPassado') return { ini: new Date(a, m - 1, 1).toISOString(), fim: new Date(a, m, 1).toISOString(), rotulo: 'Mês passado' };
    if (tipo === '90d') return { ini: new Date(agora.getTime() - 90 * 864e5).toISOString(), fim, rotulo: 'Últimos 90 dias' };
    if (tipo === 'ano') return { ini: new Date(a, 0, 1).toISOString(), fim, rotulo: 'Este ano' };
    return { ini: '0000', fim: '9999', rotulo: 'Tudo' };
  }
  const noPeriodo = (iso, p) => !!iso && iso >= p.ini && iso < p.fim;

  // ---------- Movimentações ----------
  const TIPOS = { entrada: 'Entrada no estoque', venda: 'Venda', venda_desfeita: 'Venda desfeita', venda_fora: 'Vendido por fora (sem ganho)', venda_fora_desfeita: 'Venda por fora desfeita', remocao: 'Removido (lixeira)', restauracao: 'Restaurado da lixeira', consultoria: 'Consultoria fechada', consultoria_desfeita: 'Consultoria reaberta' };
  const STATUS_CONSULTORIA = { procurando: 'Procurando', encontrado: 'Carro encontrado', negociando: 'Negociando', fechada: 'Concluída', desistiu: 'Desistiu' };
  const ESTOQUES = { repasse: 'Repasse', loja: 'Loja' };
  const TIPOS_CONTA = { PF: 'Pessoa Física', PJ: 'Pessoa Jurídica' };

  // ---------- Proprietário do carro (PF ou PJ) ----------
  // Cadastro na coleção 'proprietarios': { tipo: 'PF'|'PJ', nome (pessoa ou empresa), telefone, responsavel (só PJ) }.
  // O carro guarda proprietarioId e uma cópia dos dados. Fica só no app (com login): nunca vai para a IA, anúncios ou planilha ao vivo.
  const soDigitos = v => String(v == null ? '' : v).replace(/\D/g, '');
  // ---------- Placa ----------
  // Antiga (ABC1234) ou Mercosul (ABC1D23). Guardada sem traço e em maiúsculas; mostrada como ABC-1234 ou ABC1D23.
  const normalizarPlaca = v => String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const placaValida = v => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizarPlaca(v));
  const formatarPlaca = v => { const p = normalizarPlaca(v); return /^[A-Z]{3}[0-9]{4}$/.test(p) ? p.slice(0, 3) + '-' + p.slice(3) : p; };
  // Modelo da FIPE ("Corolla XEi 2.0 Flex 16V Aut.") em modelo + versão para o cadastro
  function separarModeloFipe(t) {
    const s = String(t || '').trim().replace(/\s+/g, ' ');
    if (!s) return { modelo: '', versao: '' };
    const i = s.indexOf(' ');
    return i < 0 ? { modelo: s, versao: '' } : { modelo: s.slice(0, i), versao: s.slice(i + 1) };
  }
  function formatarTelefone(v) {
    const d = soDigitos(v);
    if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '$1 $2-$3');
    if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '$1 $2-$3');
    return String(v == null ? '' : v).trim();
  }
  const temProprietario = p => !!(p && ['nome', 'telefone', 'responsavel'].some(k => String(p[k] || '').trim()));
  const nomeProprietario = p => !p ? '' : String(p.nome || '').trim();
  const tipoProprietario = p => p && p.tipo === 'PJ' ? 'PJ' : 'PF';
  // Lista de problemas (vazia = tudo certo). É opcional; se tiver algo preenchido, precisa do nome.
  function validarProprietario(p) {
    if (!temProprietario(p) || nomeProprietario(p)) return [];
    return [tipoProprietario(p) === 'PJ' ? 'Informe o nome da empresa' : 'Informe o nome da pessoa'];
  }
  // Limpa e formata antes de salvar (null = sem proprietário)
  function normalizarProprietario(p) {
    if (!temProprietario(p)) return null;
    const tipo = tipoProprietario(p), o = { tipo, nome: nomeProprietario(p), telefone: formatarTelefone(p.telefone) };
    if (tipo === 'PJ') o.responsavel = String(p.responsavel || '').trim();
    return o;
  }
  // Mesmo tipo e mesmo nome (sem diferenciar acentos e maiúsculas) = mesmo proprietário
  const chaveProprietario = p => nomeProprietario(p) ? tipoProprietario(p) + ':' + normTxt(nomeProprietario(p)) : '';
  const acharProprietario = (lista, p) => { const k = chaveProprietario(p); return k ? (lista || []).find(x => chaveProprietario(x) === k) || null : null; };
  // Cadastros PARECIDOS com p (não iguais): mesmo telefone, mesmo nome com PF/PJ trocado, nome com ou sem "da/de/dos",
  // um nome contido no outro (pelo menos 2 palavras) ou erro de digitação pequeno. Para perguntar antes de criar um repetido.
  const PALAVRAS_LIGA = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  const palavrasNome = n => normTxt(n).split(' ').filter(w => w && !PALAVRAS_LIGA.has(w));
  function distancia(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const at = [i];
      for (let j = 1; j <= b.length; j++) at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      ant = at;
    }
    return ant[b.length];
  }
  const telefoneChave = t => { const d = soDigitos(t).replace(/^55(?=\d{10,11}$)/, ''); return d.length >= 10 ? d : ''; };
  // Busca no cadastro enquanto digita: cada palavra precisa aparecer no nome (pessoa ou empresa) ou no responsável;
  // número com 3+ dígitos também procura no telefone. Quem começa com o termo vem primeiro.
  function buscarProprietarios(lista, termo) {
    const t = normTxt(termo), dig = soDigitos(termo);
    if (!t) return (lista || []).slice();
    const palavras = t.split(' ');
    const achados = (lista || []).filter(x => {
      if (!x) return false;
      const alvo = normTxt([x.nome, x.responsavel].filter(Boolean).join(' '));
      if (palavras.every(w => alvo.includes(w))) return true;
      return dig.length >= 3 && soDigitos(x.telefone).includes(dig);
    });
    const comeca = x => normTxt(x.nome).startsWith(t) || normTxt(x.responsavel).startsWith(t) ? 0 : 1;
    return achados.map((x, i) => [x, i]).sort((a, b) => comeca(a[0]) - comeca(b[0]) || a[1] - b[1]).map(a => a[0]);
  }
  // Telefone já usado por OUTRO cadastro (o mesmo número não pode ficar em duas pessoas/empresas)
  const mesmoTelefone = (a, b) => { const t = telefoneChave(a); return !!t && t === telefoneChave(b); };
  const donoComTelefone = (lista, tel, ignorarId) => (lista || []).find(x => x && x._id !== ignorarId && mesmoTelefone(x.telefone, tel)) || null;
  function proprietariosParecidos(lista, p) {
    if (!nomeProprietario(p)) return [];
    const k = chaveProprietario(p), tel = telefoneChave(p.telefone), a = palavrasNome(p.nome), aj = a.join(' ');
    return (lista || []).filter(x => {
      if (!x || !nomeProprietario(x) || chaveProprietario(x) === k) return false;   // igual é tratado à parte (vira o mesmo cadastro)
      if (tel && telefoneChave(x.telefone) === tel) return true;
      const b = palavrasNome(x.nome), bj = b.join(' ');
      if (aj && aj === bj) return true;                                    // "João da Silva" = "Joao Silva", ou PF/PJ trocado
      const [menor, maior] = a.length <= b.length ? [a, b] : [b, a];
      if (menor.length >= 2 && menor.every(w => maior.includes(w))) return true;   // "João Silva" dentro de "João Pedro Silva"
      return aj.length >= 6 && distancia(aj, bj) <= (aj.length >= 12 ? 2 : 1);     // erro de digitação
    }).slice(0, 3);
  }
  // Busca por nome, responsável ou telefone
  function proprietarioCombina(p, termo) {
    const t = normTxt(termo); if (!t) return true; if (!p) return false;
    const dig = soDigitos(termo);
    return normTxt([p.nome, p.responsavel].join(' ')).includes(t) || (dig.length >= 4 && soDigitos(p.telefone).includes(dig));
  }
  // Vendas agrupadas por pessoa/empresa (pelo id do cadastro; o nome mostrado é o da venda mais recente).
  // campo: 'proprietario' (quem vendeu o carro para a CARRU anunciar) ou 'comprador' (quem comprou). O cadastro é o mesmo.
  function vendasPorPessoa(vendas, campo = 'proprietario') {
    const mapa = new Map(), zero = () => ({ vendas: 0, faturamento: 0, comissoes: 0 });
    const tot = { PF: zero(), PJ: zero(), sem: zero() };
    const somar = (r, m) => { r.vendas++; r.faturamento += num(m.valorVenda) || 0; r.comissoes += num(m.comissao) || 0; };
    for (const m of ordenar(vendas || [])) {
      if (!m[campo]) { somar(tot.sem, m); continue; }
      const k = m[campo + 'Id'] || ((m[campo + 'Tipo'] || 'PF') + ':' + normTxt(m[campo]));
      const r = mapa.get(k) || Object.assign({ id: m[campo + 'Id'] || '', nome: '', tipo: 'PF' }, zero());
      r.nome = m[campo]; r.tipo = m[campo + 'Tipo'] === 'PJ' ? 'PJ' : 'PF';
      somar(r, m); somar(tot[r.tipo], m); mapa.set(k, r);
    }
    const lista = [...mapa.values()].sort((a, b) => b.vendas - a.vendas || b.faturamento - a.faturamento);
    return { lista, PF: tot.PF, PJ: tot.PJ, sem: tot.sem };
  }
  const vendasPorProprietario = vendas => vendasPorPessoa(vendas, 'proprietario');
  const vendasPorComprador = vendas => vendasPorPessoa(vendas, 'comprador');
  // Limpa a lista de destinos da comissão: só contas com id e valor maior que zero
  function normalizarDestinos(ds) {
    return (Array.isArray(ds) ? ds : []).map(d => ({ contaId: String((d && d.contaId) || ''), nome: String((d && d.nome) || ''), tipo: d && TIPOS_CONTA[d.tipo] ? d.tipo : null, valor: num(d && d.valor) }))
      .filter(d => d.contaId && d.valor != null && d.valor > 0);
  }
  const somaDestinos = ds => (ds || []).reduce((a, d) => a + (num(d.valor) || 0), 0);
  // Divide um valor entre contas pela % padrão de cada uma (centavos arredondados; a diferença vai para a última com %)
  function distribuirComissao(valor, contas) {
    const v = num(valor), cs = (contas || []).filter(c => c && c.id && num(c.pct) > 0);
    if (v == null || v <= 0 || !cs.length) return [];
    const totPct = cs.reduce((a, c) => a + num(c.pct), 0);
    const base = totPct > 100 ? totPct : 100;
    let resto = Math.round(v * Math.min(totPct, 100) / 100 * 100) / 100;
    return cs.map((c, i) => {
      const parte = i === cs.length - 1 ? resto : Math.round(v * num(c.pct) / base * 100) / 100;
      resto = Math.round((resto - parte) * 100) / 100;
      return { contaId: c.id, nome: c.nome || '', tipo: TIPOS_CONTA[c.tipo] ? c.tipo : null, valor: parte };
    }).filter(d => d.valor > 0);
  }
  // Mesma divisão, em outra escala (ex.: parte de um combo): mantém as proporções e fecha a soma no valor novo
  function escalarDestinos(ds, valorNovo) {
    const lista = normalizarDestinos(ds), tot = somaDestinos(lista), v = num(valorNovo);
    if (!lista.length || !tot || v == null) return [];
    let resto = Math.round(v * 100) / 100;
    return lista.map((d, i) => {
      const parte = i === lista.length - 1 ? resto : Math.round(v * d.valor / tot * 100) / 100;
      resto = Math.round((resto - parte) * 100) / 100;
      return Object.assign({}, d, { valor: parte });
    }).filter(d => d.valor > 0);
  }
  const fmtInt = v => Math.round(Number(v) || 0).toLocaleString('pt-BR');

  // ---------- Português: acentos que a IA às vezes esquece ----------
  // Rede de segurança depois da IA: corrige só palavras SEM ambiguidade (ex.: "nao" -> "não", "revisoes" -> "revisões").
  // Palavras que existem com e sem acento ("esta", "e", "pais", "pratica") ficam de fora. Mantém maiúsculas.
  const ACENTOS = Object.fromEntries((
    'nao:não sao:são entao:então tambem:também voce:você voces:vocês ja:já so:só ate:até apos:após porem:porém alem:além atraves:através ' +
    'unico:único unica:única unicos:únicos unicas:únicas otimo:ótimo otima:ótima otimos:ótimos otimas:ótimas ' +
    'automatico:automático automatica:automática automaticos:automáticos automaticas:automáticas manual:manual ' +
    'eletrico:elétrico eletrica:elétrica eletricos:elétricos eletricas:elétricas eletronico:eletrônico eletronica:eletrônica eletronicos:eletrônicos eletronicas:eletrônicas ' +
    'mecanico:mecânico mecanica:mecânica mecanicos:mecânicos mecanicas:mecânicas hidraulico:hidráulico hidraulica:hidráulica ' +
    'veiculo:veículo veiculos:veículos cambio:câmbio cambios:câmbios preco:preço precos:preços concessionaria:concessionária concessionarias:concessionárias ' +
    'seguranca:segurança multimidia:multimídia camera:câmera cameras:câmeras farois:faróis combustivel:combustível combustiveis:combustíveis alcool:álcool ' +
    'economico:econômico economica:econômica economicos:econômicos economicas:econômicas agil:ágil facil:fácil dificil:difícil util:útil ' +
    'familia:família familias:famílias rapido:rápido rapida:rápida rapidos:rápidos rapidas:rápidas numero:número numeros:números ' +
    'proximo:próximo proxima:próxima ultimo:último ultima:última ultimos:últimos ultimas:últimas video:vídeo videos:vídeos ' +
    'historico:histórico historicos:históricos codigo:código pneumatico:pneumático tecnico:técnico tecnica:técnica tecnicos:técnicos ' +
    'ceramica:cerâmica estetica:estética classico:clássico classica:clássica basico:básico basica:básica dinamico:dinâmico dinamica:dinâmica ' +
    'caracteristica:característica caracteristicas:características especifico:específico especifica:específica ' +
    'quilometro:quilômetro quilometros:quilômetros media:média medias:médias pais:pais ' +
    'excelente:excelente extremamente:extremamente garagem:garagem impecavel:impecável ' +
    'lancamento:lançamento lancamentos:lançamentos acessorio:acessório acessorios:acessórios ' +
    'servico:serviço servicos:serviços espaco:espaço espacos:espaços forca:força comeco:começo crianca:criança criancas:crianças confianca:confiança cobranca:cobrança mudanca:mudança licenca:licença pecas:peças traco:traço tracos:traços esforco:esforço ' +
    'saude:saúde conteudo:conteúdo periodo:período unidade:unidade possivel:possível possiveis:possíveis'
  ).split(' ').map(x => x.split(':')).filter(([a, b]) => a !== b.toLowerCase()));
  // Terminações que em português sempre levam acento ou cedilha
  const TERMINACOES = [[/(\p{L}{2,})cao$/u, '$1ção'], [/(\p{L}{2,})coes$/u, '$1ções'], [/(\p{L}{2,})soes$/u, '$1sões'], [/(\p{L}{2,})sao$/u, '$1são'],
    [/(\p{L}{2,})avel$/u, '$1ável'], [/(\p{L}{2,})aveis$/u, '$1áveis'], [/(\p{L}{2,})ivel$/u, '$1ível'], [/(\p{L}{2,})iveis$/u, '$1íveis'],
    [/(\p{L}{2,})encia$/u, '$1ência'], [/(\p{L}{2,})encias$/u, '$1ências'], [/(\p{L}{2,})ancia$/u, '$1ância'], [/(\p{L}{2,})ancias$/u, '$1âncias']];
  const comCaixa = (orig, novo) => orig.length > 1 && orig === orig.toUpperCase() ? novo.toUpperCase()
    : orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase() ? novo[0].toUpperCase() + novo.slice(1) : novo;
  function corrigirPalavra(w) {
    const low = w.toLowerCase();
    if (!/^[a-z]+$/.test(low)) return w;                      // já tem acento, número ou símbolo: não mexe
    if (ACENTOS[low]) return comCaixa(w, ACENTOS[low]);
    for (const [re, sub] of TERMINACOES) if (re.test(low)) return comCaixa(w, low.replace(re, sub));
    return w;
  }
  function corrigirPortugues(t) {
    if (t == null) return t;
    // não mexe em marcadores ({{PRECO}}, [V1]), links, e-mails e hashtags
    return String(t).split(/(\{\{[A-Z]+\}\}|\[V\d+\]|https?:\/\/\S+|\S+@\S+|#[\p{L}\d_]+)/u)
      .map((parte, i) => i % 2 ? parte : parte.replace(/[\p{L}]+/gu, corrigirPalavra)).join('');
  }
  // Aplica nos campos de texto que a IA devolveu (strings e listas de strings)
  // ---------- Frases com cara de IA ----------
  // Vendedor de carro não escreve "nenhum problema foi informado na descrição". Frases que falam da descrição,
  // do que foi ou não informado, ou que soam como relatório saem do texto (o resto fica como está).
  const FRASES_IA = [
    /\b(nenhum|nenhuma|sem)\b[^.!?\n]{0,40}\b(informad|mencionad|relatad|citad|apontad|declarad)/i,
    /\bn[ãa]o\s+(foi|foram|h[áa]|houve)\b[^.!?\n]{0,30}\b(informad|mencionad|relatad|citad|apontad)/i,
    /\b(problemas?|detalhes?|defeitos?|avarias?)\s+(foi\s+|foram\s+)?(informad|mencionad|relatad|apontad)/i,
    /\b(segundo|conforme|de acordo com)\s+(a|o)\s+(descri[çc][ãa]o|vendedor|anunciante|informa[çc][õo]es?)/i,
    /\b(na|da)\s+descri[çc][ãa]o\b/i,
    /\bcomo\s+(informado|mencionado|descrito)\b/i,
    /\b(n[ãa]o\s+h[áa]|sem)\s+(informa[çc][õo]es|dados)\b/i
  ];
  // Chavões de propaganda que vendedor de carro não escreve no grupo de lojistas (só no texto do repasse;
  // o catálogo da loja segue os modelos de texto configurados, que podem ter esse tipo de frase)
  const CHAVOES_REPASSE = [
    /\bn[ãa]o\s+perca\b/i, /\bimperd[íi]vel\b/i, /\bgaranta\s+(j[áa]|o\s+seu|a\s+sua)\b/i,
    /\b(excelente|[óo]tima)\s+(op[çc][ãa]o|escolha|oportunidade)\b/i, /\bideal\s+para\s+quem\s+(busca|procura|deseja)\b/i,
    /\boferece\s+uma\s+experi[êe]ncia\b/i, /\bvale\s+(muito\s+)?a\s+pena\s+conferir\b/i,
    // opinião sobre venda/mercado que a IA inventa
    /\bvende(r|m)?\s+(muito\s+)?(f[áa]cil|r[áa]pido)\b/i, /\bf[áa]cil\s+(de\s+)?(vender|revender|venda|revenda|sa[íi]da)\b/i,
    /\bsai\s+(muito\s+)?r[áa]pido\b/i, /\b(boa|[óo]tima|alta)\s+(revenda|liquidez|sa[íi]da)\b/i, /\bmuito\s+procurad[oa]\b/i,
    /\b[ée]\s+pegar\s+e\s+vender\b/i, /\bn[ãa]o\s+fica\s+parad[oa]\b/i, /\bcarro\s+de\s+giro\b/i
  ];
  function limparFrasesIA(t, opts = {}) {
    if (!t) return t;
    const regras = opts.chavoes ? FRASES_IA.concat(CHAVOES_REPASSE) : FRASES_IA;
    return String(t).split('\n').map(linha => {
      const frases = linha.match(/[^.!?]+[.!?]*\s*/g) || [linha];
      return frases.filter(f => !regras.some(re => re.test(f))).join('').trim();
    }).filter((l, i, arr) => l || (i > 0 && arr[i - 1])).join('\n').trim();
  }
  function corrigirCamposIA(r, campos) {
    if (!r || typeof r !== 'object') return r;
    for (const k of campos) {
      if (typeof r[k] === 'string') r[k] = limparFrasesIA(corrigirPortugues(r[k]), { chavoes: k === 'paragrafo' || k === 'resumoCurto' });
      else if (Array.isArray(r[k])) r[k] = r[k].map(x => typeof x === 'string' ? corrigirPortugues(x) : x);
    }
    return r;
  }

  // ---------- Texto do catálogo já pronto na descrição ----------
  // Carro novo da Loja: se a descrição enviada já é um anúncio completo (várias linhas, tópicos, contato, convite...),
  // ela vira o texto do catálogo do jeito que veio; senão a IA escreve. Ditado ou anotação curta não passa daqui.
  function pareceTextoPronto(t) {
    const s = String(t || '').trim();
    if (s.length < 280) return false;
    const linhas = s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (linhas.length < 5) return false;
    const sinais = [
      linhas.filter(l => /^([-•*▪➡✅✔]|\d+[.)])\s*/.test(l)).length >= 2,                          // tópicos
      /\*[^*\n]{2,}\*/.test(s),                                                                  // negrito do WhatsApp
      /\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/.test(s),                                             // telefone
      /test\s*drive|agende|venha (conferir|conhecer|ver)|entre em contato|chame|whats|financi|aceit(o|amos) troca|garantia|proced[eê]ncia|especifica[çc][õo]es|itens de s[ée]rie/i.test(s)
    ];
    return sinais.filter(Boolean).length >= 2;
  }
  // Troca no texto pronto o preço e a FIPE escritos (ex.: "92.990") por {{PRECO}} / {{FIPE}}:
  // o texto aparece igual, mas acompanha se o preço mudar depois. Com promoção, não mexe (o texto já diz "de X por Y").
  function marcarValores(t, preco, fipe, promoDe) {
    let s = String(t || '');
    if (num(promoDe)) return s;
    const troca = (v, marca) => {
      if (!num(v) || num(v) < 1000) return;
      const alvo = fmtInt(v).replace(/\./g, '\\.');
      s = s.replace(new RegExp('(^|[^\\d.,])' + alvo + '(?![\\d]|[.,]\\d)', 'g'), (m, antes) => antes + marca);
    };
    troca(preco, '{{PRECO}}'); troca(fipe, '{{FIPE}}');
    return s;
  }
  const somaTipo = (m, tipo) => { const ds = normalizarDestinos(m && m.destinos).filter(d => d.tipo === tipo); return ds.length ? somaDestinos(ds) : null; };
  const textoDestinos = (ds, fmt) => normalizarDestinos(ds).map(d => `${d.nome}${d.tipo ? ' (' + d.tipo + ')' : ''}: ${fmt ? fmt(d.valor) : d.valor}`).join(' + ');
  function inicioDoCarro(c) {
    return c.criadoEm || (c.historico && c.historico[0] && c.historico[0].em) || (c.historicoPreco && c.historicoPreco[0] && c.historicoPreco[0].em) || c.atualizadoEm || null;
  }
  // Lucro da CARRU numa venda: a comissão recebida menos os gastos da CARRU com o carro (conserto, lavagem, documentação...).
  // O valor da venda é do dono do carro. Sem comissão e sem gastos, null.
  // O campo antigo "custo" (que às vezes guardava o valor do dono) não entra na conta.
  function lucroDaVenda(m) {
    const com = num(m && m.comissao), g = num(m && m.gastos);
    if (com == null && g == null) return null;
    return (com || 0) - (g || 0);
  }
  // Foto dos números do carro no momento do evento (para a contabilidade não mudar se o carro for editado depois)
  function movimento(tipo, c, extra = {}, em = new Date().toISOString()) {
    const fipe = num(c.fipe), preco = num(c.preco), custo = num(extra.custo !== undefined ? extra.custo : c.custo), gastos = num(extra.gastos !== undefined ? extra.gastos : c.gastos);
    const m = {
      tipo, em, carroId: c._id || extra.carroId || null,
      carro: [c.marca, c.modelo].filter(Boolean).join(' ').trim() || 'Carro sem nome',
      marca: c.marca || '', modelo: c.modelo || '', versao: c.versao || '', ano: String(c.ano || ''), km: num(c.km),
      cor: c.cor || '', cambio: c.cambio || '', combustivel: c.combustivel || '', cidade: c.cidade || '',
      estoque: c.estoque === 'loja' ? 'loja' : 'repasse', estadoGeral: c.estadoGeral || '', tipoVeiculo: c.tipo === 'moto' ? 'moto' : 'carro',
      proprietarioId: c.proprietarioId || '', proprietario: nomeProprietario(c.proprietario), proprietarioTipo: nomeProprietario(c.proprietario) ? tipoProprietario(c.proprietario) : '',
      fipe, preco, custo, gastos, vendeLojaPor: num(c.vendeLojaPor), entradaEm: inicioDoCarro(c)
    };
    if (tipo === 'venda') {
      // Quem comprou (mesmo cadastro de pessoas e empresas dos proprietários). Só o nome e o tipo: telefone fica no cadastro.
      m.compradorId = c.compradorId || ''; m.comprador = nomeProprietario(c.comprador); m.compradorTipo = m.comprador ? tipoProprietario(c.comprador) : '';
      m.valorVenda = num(extra.valorVenda) != null ? num(extra.valorVenda) : preco;
      m.descontoPedido = preco != null && m.valorVenda != null ? preco - m.valorVenda : null;
      m.abaixoFipe = fipe != null && m.valorVenda != null ? fipe - m.valorVenda : null;
      // Comissão recebida pela CARRU nesta venda (o que realmente entra; o valor de venda é do dono do carro)
      m.comissao = num(extra.comissao !== undefined ? extra.comissao : c.comissao);
      // Para onde foi a comissão: [{ contaId, nome, tipo: 'PF'|'PJ', valor }] (foto do nome e do tipo no momento)
      const ds = normalizarDestinos(extra.destinos);
      if (ds.length) m.destinos = ds;
      m.lucro = lucroDaVenda(m);
    }
    if (tipo === 'venda' || tipo === 'venda_fora' || tipo === 'remocao') m.diasEmEstoque = dias(m.entradaEm, em);
    if (tipo === 'remocao') m.jaVendido = (c.status || 'disponivel') === 'vendido';
    for (const k of ['combo', 'usuario', 'obs', 'origem']) if (extra[k]) m[k] = extra[k];
    return m;
  }
  // ---------- Consultoria ----------
  // Alguém pede ajuda para achar um carro; a CARRU acha (com um fornecedor), negocia e ganha comissão.
  // O carro não é da CARRU: o valor dele vira o "faturamento de consultorias", separado do faturamento das vendas.
  // A comissão pode vir do cliente e/ou do fornecedor; o lucro é a comissão total menos os gastos.
  function comissaoDaConsultoria(x) {
    const cl = num(x && x.comissaoCliente), fo = num(x && x.comissaoFornecedor);
    return cl == null && fo == null ? null : (cl || 0) + (fo || 0);
  }
  function movimentoConsultoria(tipo, cs, extra = {}, em = new Date().toISOString()) {
    const carro = (cs && cs.carro) || {};
    const m = {
      tipo, em, carroId: cs._id || extra.consultoriaId || null, consultoriaId: cs._id || extra.consultoriaId || null,
      carro: [carro.marca, carro.modelo].filter(Boolean).join(' ').trim() || 'Carro da consultoria',
      marca: carro.marca || '', modelo: carro.modelo || '', versao: carro.versao || '', ano: String(carro.ano || ''), km: num(carro.km),
      cor: carro.cor || '', cambio: carro.cambio || '', combustivel: carro.combustivel || '', estoque: 'consultoria', tipoVeiculo: carro.tipo === 'moto' ? 'moto' : 'carro',
      clienteId: cs.clienteId || '', cliente: nomeProprietario(cs.cliente),
      fornecedorId: cs.fornecedorId || '', fornecedor: nomeProprietario(cs.fornecedor), fornecedorTipo: nomeProprietario(cs.fornecedor) ? tipoProprietario(cs.fornecedor) : '',
      entradaEm: cs.criadoEm || null
    };
    if (tipo === 'consultoria') {
      m.valorVenda = num(extra.valorCarro !== undefined ? extra.valorCarro : carro.valor);
      m.comissaoCliente = num(extra.comissaoCliente !== undefined ? extra.comissaoCliente : cs.comissaoCliente);
      m.comissaoFornecedor = num(extra.comissaoFornecedor !== undefined ? extra.comissaoFornecedor : cs.comissaoFornecedor);
      m.comissao = comissaoDaConsultoria(m);
      m.gastos = num(extra.gastos !== undefined ? extra.gastos : cs.gastos);
      const ds = normalizarDestinos(extra.destinos);
      if (ds.length) m.destinos = ds;
      m.lucro = lucroDaVenda(m);
      m.diasAteFechar = dias(m.entradaEm, em);
    }
    for (const k of ['usuario', 'obs', 'origem']) if (extra[k]) m[k] = extra[k];
    return m;
  }
  // Consultorias fechadas que valem (uma "reaberta" cancela o último fechamento daquela consultoria)
  const consultoriasEfetivas = movs => vendasEfetivas(movs, 'consultoria');
  function resumoConsultorias(movs, p) {
    const cs = consultoriasEfetivas(movs).filter(m => noPeriodo(m.em, p));
    const cc = cs.filter(m => num(m.comissao) != null), cl = cs.filter(m => num(m.lucro) != null);
    const ct = comissoesPorConta(cc);
    return {
      fechadas: cs.length,
      faturamento: soma(cs, m => m.valorVenda),
      comissoes: cc.length ? soma(cc, m => m.comissao) : null,
      comissoesCliente: soma(cs, m => m.comissaoCliente), comissoesFornecedor: soma(cs, m => m.comissaoFornecedor),
      lucro: cl.length ? soma(cl, m => m.lucro) : null,
      comissaoMedia: cc.length ? soma(cc, m => m.comissao) / cc.length : null,
      diasMedio: media(cs.map(m => num(m.diasAteFechar)).filter(v => v != null)),
      porConta: ct.lista, comissoesPF: ct.PF, comissoesSemConta: ct.semConta,
      lista: cs
    };
  }
  const somaOuNulo = (...vs) => vs.every(v => v == null) ? null : vs.reduce((a, v) => a + (v || 0), 0);
  // Corrige os valores de uma venda já registrada (valor de venda, comissão, gastos) e recalcula o resto.
  // Devolve um novo registro; o original não é alterado.
  function ajustarVenda(m, novos = {}, em = new Date().toISOString()) {
    const r = Object.assign({}, m);
    for (const k of ['valorVenda', 'custo', 'gastos', 'comissao']) if (novos[k] !== undefined) r[k] = num(novos[k]);
    if (novos.destinos !== undefined) { const ds = normalizarDestinos(novos.destinos); if (ds.length) r.destinos = ds; else delete r.destinos; }
    r.lucro = lucroDaVenda(r);
    r.descontoPedido = num(r.preco) != null && r.valorVenda != null ? r.preco - r.valorVenda : null;
    r.abaixoFipe = num(r.fipe) != null && r.valorVenda != null ? r.fipe - r.valorVenda : null;
    r.ajustadoEm = em;
    return r;
  }
  // A venda que vale hoje para um carro (a última que não foi desfeita), ou null
  function vendaAtualDoCarro(movs, carroId) {
    if (!carroId) return null;
    const vs = vendasEfetivas(movs).filter(m => m.carroId === carroId);
    return vs.length ? vs[vs.length - 1] : null;
  }
  // Primeira vez: cria o histórico a partir dos carros que já existem (ids fixos, então rodar de novo não duplica)
  function movimentosIniciais(cars, jaRegistrados = new Set()) {
    const out = [];
    for (const c of cars) {
      if (!c || !c._id || jaRegistrados.has(c._id)) continue;
      const ini = inicioDoCarro(c) || new Date().toISOString();
      out.push({ id: 'mig-entrada-' + c._id, data: movimento('entrada', c, { origem: 'importado' }, ini) });
      if ((c.status || 'disponivel') === 'vendido' && c.vendidoPorFora) out.push({ id: 'mig-venda-' + c._id, data: movimento('venda_fora', c, { origem: 'importado' }, c.vendidoEm || c.atualizadoEm || ini) });
      else if ((c.status || 'disponivel') === 'vendido') out.push({ id: 'mig-venda-' + c._id, data: movimento('venda', c, { origem: 'importado', valorVenda: c.valorVenda }, c.vendidoEm || c.atualizadoEm || ini) });
      if (c.deletadoEm) out.push({ id: 'mig-remocao-' + c._id, data: movimento('remocao', c, { origem: 'importado' }, c.deletadoEm) });
    }
    return out;
  }
  const ordenar = movs => movs.slice().sort((a, b) => String(a.em).localeCompare(String(b.em)));
  // Vendas que valem: uma "venda desfeita" cancela a última venda daquele carro.
  // Com tipo 'venda_fora': carros que o dono vendeu por fora (sem ganho para a CARRU), cancelados por 'venda_fora_desfeita'.
  function vendasEfetivas(movs, tipo = 'venda') {
    const pilhas = new Map(), soltas = [];
    for (const m of ordenar(movs)) {
      const k = m.carroId || null;
      if (m.tipo === tipo) { if (!k) { soltas.push(m); continue; } if (!pilhas.has(k)) pilhas.set(k, []); pilhas.get(k).push(m); }
      else if (m.tipo === tipo + '_desfeita' && k && pilhas.has(k)) pilhas.get(k).pop();
    }
    const lista = ordenar(soltas.concat(...pilhas.values()));
    // vendas antigas guardaram o lucro como venda menos custo: recalcula com a regra atual (comissão menos gastos)
    return tipo === 'venda' ? lista.map(m => { const l = lucroDaVenda(m); return l === m.lucro ? m : Object.assign({}, m, { lucro: l }); }) : lista;
  }

  // ---------- Relatórios ----------
  function resumo(movs, p) {
    const vendas = vendasEfetivas(movs).filter(m => noPeriodo(m.em, p));
    const comLucro = vendas.filter(m => num(m.lucro) != null);
    const comComissao = vendas.filter(m => num(m.comissao) != null);
    const totComissao = soma(comComissao, m => m.comissao);
    const contas = comissoesPorConta(comComissao), donos = vendasPorProprietario(vendas), compradores = vendasPorComprador(vendas);
    const comDias = vendas.map(m => num(m.diasEmEstoque)).filter(v => v != null);
    const fat = soma(vendas, m => m.valorVenda);
    const porEstoque = {};
    for (const e of Object.keys(ESTOQUES)) {
      const vs = vendas.filter(m => m.estoque === e);
      porEstoque[e] = { vendas: vs.length, faturamento: soma(vs, m => m.valorVenda), lucro: soma(vs.filter(m => num(m.lucro) != null), m => m.lucro), comissoes: soma(vs.filter(m => num(m.comissao) != null), m => m.comissao) };
    }
    return {
      vendas: vendas.length,
      faturamento: fat,
      ticketMedio: vendas.length ? fat / vendas.length : null,
      lucro: comLucro.length ? soma(comLucro, m => m.lucro) : null,
      vendasComCusto: comLucro.length,
      comissoes: comComissao.length ? totComissao : null,
      vendasComComissao: comComissao.length,
      comissaoMedia: comComissao.length ? totComissao / comComissao.length : null,
      comissaoPct: comComissao.length && soma(comComissao, m => m.valorVenda) ? totComissao / soma(comComissao, m => m.valorVenda) * 100 : null,
      porConta: contas.lista, comissoesPF: contas.PF, comissoesPJ: contas.PJ, comissoesSemConta: contas.semConta,
      porProprietario: donos.lista, proprietariosPF: donos.PF, proprietariosPJ: donos.PJ, semProprietario: donos.sem,
      porComprador: compradores.lista, compradoresPF: compradores.PF, compradoresPJ: compradores.PJ, semComprador: compradores.sem,
      margemLucro: comLucro.length && soma(comLucro, m => m.valorVenda) ? soma(comLucro, m => m.lucro) / soma(comLucro, m => m.valorVenda) * 100 : null,
      diasMedio: media(comDias),
      descontoMedio: media(vendas.map(m => num(m.descontoPedido)).filter(v => v != null)),
      entradas: movs.filter(m => m.tipo === 'entrada' && noPeriodo(m.em, p)).length,
      removidos: movs.filter(m => m.tipo === 'remocao' && !m.jaVendido && noPeriodo(m.em, p)).length,
      // vendidos por fora: saíram do estoque, mas não contam como venda (nem faturamento, nem comissão)
      vendidosFora: vendasEfetivas(movs, 'venda_fora').filter(m => noPeriodo(m.em, p)).length,
      porEstoque, lista: vendas,
      // Consultorias: separadas das vendas; os totais juntam as duas coisas
      consultorias: (() => { const x = resumoConsultorias(movs, p); return x; })(),
      get lucroTotal() { return somaOuNulo(this.lucro, this.consultorias.lucro); },
      get comissoesTotal() { return somaOuNulo(this.comissoes, this.consultorias.comissoes); },
      get comissoesPFTotal() { return somaOuNulo(this.comissoesPF, this.consultorias.comissoesPF); }
    };
  }
  // Agrupa comissões pela conta (id); o nome mostrado é o da venda mais recente daquela conta
  function comissoesPorConta(vendasComComissao) {
    const mapa = new Map(); let PF = null, PJ = null, semConta = null;
    const add = (a, v) => (a == null ? 0 : a) + v;
    let vendasSemConta = 0;
    for (const m of ordenar(vendasComComissao)) {
      const v = num(m.comissao); if (v == null) continue;
      const ds = normalizarDestinos(m.destinos);
      for (const d of ds) {
        const r = mapa.get(d.contaId) || { id: d.contaId, nome: '', tipo: null, vendas: 0, comissoes: 0 };
        r.nome = d.nome || r.nome; r.tipo = d.tipo || r.tipo; r.vendas++; r.comissoes += d.valor;
        mapa.set(d.contaId, r);
        if (d.tipo === 'PF') PF = add(PF, d.valor); else if (d.tipo === 'PJ') PJ = add(PJ, d.valor);
      }
      const falta = Math.round((v - somaDestinos(ds)) * 100) / 100;     // parte da comissão sem conta definida
      if (falta > 0) { semConta = add(semConta, falta); vendasSemConta++; }
    }
    const lista = [...mapa.values()].sort((a, b) => b.comissoes - a.comissoes);
    if (semConta != null) lista.push({ id: '', nome: 'Sem conta informada', tipo: null, vendas: vendasSemConta, comissoes: semConta });
    return { lista, PF, PJ, semConta };
  }
  function porMes(movs, meses = 12, agora = new Date()) {
    const out = [];
    let chave = chaveMes(agora.toISOString());
    for (let i = 0; i < meses; i++) { out.unshift(chave); chave = mesAnterior(chave); }
    const vendas = vendasEfetivas(movs);
    return out.map(k => {
      const vs = vendas.filter(m => chaveMes(m.em) === k), cl = vs.filter(m => num(m.lucro) != null), cc = vs.filter(m => num(m.comissao) != null);
      const ct = comissoesPorConta(cc);
      const cs = consultoriasEfetivas(movs).filter(m => chaveMes(m.em) === k), csc = cs.filter(m => num(m.comissao) != null), csl = cs.filter(m => num(m.lucro) != null);
      return { chave: k, rotulo: rotuloMes(k), vendas: vs.length,
        consultorias: cs.length, faturamentoConsultorias: soma(cs, m => m.valorVenda), comissoesConsultorias: csc.length ? soma(csc, m => m.comissao) : null, lucroConsultorias: csl.length ? soma(csl, m => m.lucro) : null, faturamento: soma(vs, m => m.valorVenda), comissoes: cc.length ? soma(cc, m => m.comissao) : null, comissoesPF: ct.PF, comissoesPJ: ct.PJ, lucro: cl.length ? soma(cl, m => m.lucro) : null, entradas: movs.filter(m => m.tipo === 'entrada' && chaveMes(m.em) === k).length };
    });
  }
  function ranking(vendas, campo, max = 5) {
    const mapa = new Map();
    for (const m of vendas) { const k = (campo === 'carro' ? m.carro : m[campo]) || '—'; const r = mapa.get(k) || { nome: k, vendas: 0, faturamento: 0 }; r.vendas++; r.faturamento += num(m.valorVenda) || 0; mapa.set(k, r); }
    return [...mapa.values()].sort((a, b) => b.vendas - a.vendas || b.faturamento - a.faturamento).slice(0, max);
  }
  function estoqueAtual(cars, agora = new Date().toISOString()) {
    const ativos = cars.filter(c => !c.deletadoEm && (c.status || 'disponivel') !== 'vendido').map(c => Object.assign({}, c, { _dias: dias(inicioDoCarro(c), agora) }));
    return {
      qtd: ativos.length,
      valorPedido: soma(ativos, c => c.preco), valorFipe: soma(ativos, c => c.fipe),
      gastos: soma(ativos, c => c.gastos), comGastos: ativos.filter(c => num(c.gastos) != null).length,
      porEstoque: Object.fromEntries(Object.keys(ESTOQUES).map(e => [e, ativos.filter(c => (c.estoque === 'loja' ? 'loja' : 'repasse') === e).length])),
      reservados: ativos.filter(c => c.status === 'reservado').length,
      parados: ativos.filter(c => (c._dias || 0) >= 60).sort((a, b) => b._dias - a._dias),
      lista: ativos.sort((a, b) => (b._dias || 0) - (a._dias || 0))
    };
  }
  // Variação percentual entre dois números (null quando não dá para comparar)
  const variacao = (atual, antes) => (num(atual) == null || !num(antes)) ? null : (atual - antes) / Math.abs(antes) * 100;
  // ---------- Semanas (segunda a domingo) ----------
  const ddmm = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  function limitesSemana(ref = new Date()) {
    const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    const ini = new Date(d); ini.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const fim = new Date(ini); fim.setDate(ini.getDate() + 7);
    const ult = new Date(fim); ult.setDate(fim.getDate() - 1);
    return { ini: ini.toISOString(), fim: fim.toISOString(), rotulo: `Semana de ${ddmm(ini)} a ${ddmm(ult)}/${ult.getFullYear()}`, chave: 'S-' + ini.getFullYear() + '-' + ddmm(ini).split('/').reverse().join('-') };
  }

  // Texto do fechamento, montado aqui (os valores nunca vão para a IA)
  // nome: "Em novembro de 2026" / "Na semana de 17/11 a 23/11/2026"; nomeAnt: "mês anterior" / "semana anterior"
  function textoFechamento(atual, anterior, nome, estoque, fmtR, nomeAnt = 'período anterior') {
    const L = [];
    if (!atual.vendas) L.push(`${nome} não houve vendas registradas.`);
    else {
      const v = variacao(atual.faturamento, anterior.faturamento);
      L.push(`${nome} ${atual.vendas === 1 ? 'foi 1 venda' : `foram ${atual.vendas} vendas`}, somando ${fmtR(atual.faturamento)}` +
        (v == null ? '.' : `, ${v >= 0 ? 'alta' : 'queda'} de ${Math.abs(v).toFixed(0)}% no faturamento em relação ao ${nomeAnt} (${fmtR(anterior.faturamento)}).`));
      if (atual.comissoes != null) L.push(`As comissões recebidas somaram ${fmtR(atual.comissoes)}` +
        (atual.vendasComComissao < atual.vendas ? ` (${atual.vendasComComissao} de ${atual.vendas} vendas com comissão informada)` : '') +
        (atual.comissaoMedia != null ? `, média de ${fmtR(atual.comissaoMedia)} por carro.` : '.'));
      if (atual.comissoesPF != null || atual.comissoesPJ != null) L.push(`Por destino: PF ${fmtR(atual.comissoesPF || 0)} e PJ ${fmtR(atual.comissoesPJ || 0)}` + (atual.comissoesSemConta ? ` (${fmtR(atual.comissoesSemConta)} sem conta informada).` : '.'));
      if (atual.lucro != null) L.push(`O lucro das ${atual.vendasComCusto} vendas com comissão informada foi ${fmtR(atual.lucro)}` + (atual.margemLucro != null ? ` (${atual.margemLucro.toFixed(1).replace('.', ',')}% sobre o valor vendido).` : '.'));
      if (atual.diasMedio != null) L.push(`Os carros vendidos ficaram em média ${Math.round(atual.diasMedio)} dias no estoque.`);
      const r = atual.porEstoque;
      if (r.repasse.vendas && r.loja.vendas) L.push(`Repasse: ${r.repasse.vendas} (${fmtR(r.repasse.faturamento)}). Loja: ${r.loja.vendas} (${fmtR(r.loja.faturamento)}).`);
    }
    L.push(`Entraram ${atual.entradas} ${atual.entradas === 1 ? 'carro' : 'carros'} no estoque` + (atual.removidos ? ` e ${atual.removidos} ${atual.removidos === 1 ? 'foi removido' : 'foram removidos'} sem venda.` : '.'));
    if (atual.vendidosFora) L.push(`${atual.vendidosFora} ${atual.vendidosFora === 1 ? 'carro foi vendido' : 'carros foram vendidos'} por fora pelo dono, sem ganho para a CARRU.`);
    if (estoque && estoque.parados.length) L.push(`Atenção: ${estoque.parados.length} ${estoque.parados.length === 1 ? 'carro está' : 'carros estão'} há 60 dias ou mais no estoque.`);
    return L.join(' ');
  }

  // ---------- Planilha (Excel) ----------
  const ROXO = '472258', LILAS = 'F0E6F6', CINZA = 'F6F4F8', BORDA = 'D9CFE3';
  const FMT = { moeda: '"R$" #,##0.00', int: '#,##0', pct: '0.0"%"', data: 'dd/mm/yyyy hh:mm', dia: 'dd/mm/yyyy' };
  const borda = { top: { style: 'thin', color: { rgb: BORDA } }, bottom: { style: 'thin', color: { rgb: BORDA } }, left: { style: 'thin', color: { rgb: BORDA } }, right: { style: 'thin', color: { rgb: BORDA } } };
  const estCab = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 }, fill: { fgColor: { rgb: ROXO } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: borda };
  const estTitulo = { font: { bold: true, sz: 16, color: { rgb: ROXO } } };
  const estSub = { font: { italic: true, sz: 10, color: { rgb: '6B5A7A' } } };
  const dataExcel = iso => iso ? new Date(iso) : null;

  // Monta uma aba: título, subtítulo, tabela com cabeçalho roxo, linhas zebradas, formatos e filtro
  function aba(XLSX, titulo, sub, colunas, linhas, extraTopo) {
    const aoa = [[titulo], [sub], []];
    if (extraTopo) for (const r of extraTopo) aoa.push(r.map(c => (c && typeof c === 'object' && 'v' in c) ? c.v : c));
    if (extraTopo) aoa.push([]);
    const linhaCab = aoa.length;
    aoa.push(colunas.map(c => c.nome));
    for (const l of linhas) aoa.push(colunas.map(c => { const v = c.v(l); return v == null || v === '' ? null : v; }));
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
    const put = (r, c, s) => { const ref = XLSX.utils.encode_cell({ r, c }); if (!ws[ref]) ws[ref] = { t: 's', v: '' }; ws[ref].s = Object.assign({}, ws[ref].s || {}, s); };
    put(0, 0, estTitulo); put(1, 0, estSub);
    if (extraTopo) extraTopo.forEach((r, i) => r.forEach((c, j) => { if (c && typeof c === 'object' && c.s) put(3 + i, j, c.s); }));
    colunas.forEach((c, j) => put(linhaCab, j, estCab));
    linhas.forEach((_, i) => colunas.forEach((c, j) => {
      const s = { border: borda, alignment: { vertical: 'center', horizontal: c.alinhar || (c.fmt ? 'right' : 'left') } };
      if (i % 2) s.fill = { fgColor: { rgb: CINZA } };
      if (c.fmt) s.numFmt = FMT[c.fmt];
      if (c.destaque) s.font = { bold: true };
      put(linhaCab + 1 + i, j, s);
      const ref = XLSX.utils.encode_cell({ r: linhaCab + 1 + i, c: j });
      if (ws[ref] && c.fmt && ws[ref].t === 'n') ws[ref].z = FMT[c.fmt];
      if (ws[ref] && ws[ref].v instanceof Date) { ws[ref].t = 'd'; ws[ref].z = FMT[c.fmt || 'data']; }
    }));
    ws['!cols'] = colunas.map(c => ({ wch: c.largura || Math.max(10, c.nome.length + 2) }));
    ws['!rows'] = [{ hpt: 24 }];
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(3, colunas.length - 1) } }, { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(3, colunas.length - 1) } }];
    if (linhas.length) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: linhaCab, c: 0 }, e: { r: linhaCab + linhas.length, c: colunas.length - 1 } }) };
    return ws;
  }
  // Indicadores do relatório (mesma lista no app, no PDF e no Excel)
  function indicadores(rel) {
    const a = rel.atual, b = rel.anterior;
    const k = (nome, f, fmt) => ({ nome, atual: f(a), antes: f(b), var: variacao(f(a), f(b)), fmt });
    return [
      k('Vendas', r => r.vendas, 'int'), k('Faturamento (valor vendido)', r => r.faturamento, 'moeda'), k('Ticket médio', r => r.ticketMedio, 'moeda'),
      k('Comissões recebidas', r => r.comissoes, 'moeda'), k('Comissão média por carro', r => r.comissaoMedia, 'moeda'), k('Comissão sobre o valor vendido (%)', r => r.comissaoPct, 'pct'),
      k('Comissões em conta PF', r => r.comissoesPF, 'moeda'), k('Comissões em conta PJ', r => r.comissoesPJ, 'moeda'),
      k('Lucro (comissões)', r => r.lucro, 'moeda'), k('Margem de lucro (%)', r => r.margemLucro, 'pct'),
      k('Dias médios em estoque', r => r.diasMedio, 'int'), k('Desconto médio sobre o pedido', r => r.descontoMedio, 'moeda'),
      k('Entradas no estoque', r => r.entradas, 'int'), k('Removidos sem venda', r => r.removidos, 'int'), k('Vendidos por fora (sem ganho)', r => r.vendidosFora || 0, 'int'),
      k('Vendas no Repasse', r => r.porEstoque.repasse.vendas, 'int'), k('Faturamento no Repasse', r => r.porEstoque.repasse.faturamento, 'moeda'), k('Comissões no Repasse', r => r.porEstoque.repasse.comissoes, 'moeda'),
      k('Vendas na Loja', r => r.porEstoque.loja.vendas, 'int'), k('Faturamento na Loja', r => r.porEstoque.loja.faturamento, 'moeda'), k('Comissões na Loja', r => r.porEstoque.loja.comissoes, 'moeda'),
      k('Consultorias fechadas', r => (r.consultorias || {}).fechadas || 0, 'int'), k('Faturamento de consultorias (valor dos carros)', r => (r.consultorias || {}).faturamento || 0, 'moeda'),
      k('Comissões de consultorias', r => (r.consultorias || {}).comissoes, 'moeda'), k('Lucro de consultorias', r => (r.consultorias || {}).lucro, 'moeda'),
      k('Lucro total (vendas + consultorias)', r => r.lucroTotal !== undefined ? r.lucroTotal : r.lucro, 'moeda')
    ];
  }

  /* Relatório "congelado": guarda os números do período no dia em que foi gerado.
     opts: { tipo: 'mensal' | 'semanal' | 'personalizado', chave, ini, fim, rotulo } */
  function criarRelatorio(movs, cars, opts, agora = new Date()) {
    let p, pAnt, nome, nomeAnt, rotulo = opts.rotulo, chave = opts.chave;
    if (opts.tipo === 'mensal') {
      chave = chave || chaveMes(agora.toISOString());
      p = limitesMes(chave); pAnt = limitesMes(mesAnterior(chave));
      rotulo = 'Relatório de ' + rotuloMes(chave, true); nome = 'Em ' + rotuloMes(chave, true); nomeAnt = 'mês anterior';
    } else if (opts.tipo === 'semanal') {
      const s = limitesSemana(opts.ini ? new Date(opts.ini) : agora);
      p = s; chave = s.chave; rotulo = 'Relatório da ' + s.rotulo.charAt(0).toLowerCase() + s.rotulo.slice(1);
      const ant = limitesSemana(new Date(Date.parse(s.ini) - 3 * 864e5)); pAnt = ant;
      nome = 'Na ' + s.rotulo.charAt(0).toLowerCase() + s.rotulo.slice(1); nomeAnt = 'semana anterior';
    } else {
      p = { ini: opts.ini, fim: opts.fim }; const dur = Date.parse(opts.fim) - Date.parse(opts.ini);
      pAnt = { ini: new Date(Date.parse(opts.ini) - dur).toISOString(), fim: opts.ini };
      const f = iso => new Date(iso).toLocaleDateString('pt-BR'), ult = new Date(Date.parse(opts.fim) - 1);
      rotulo = rotulo || `Relatório de ${f(opts.ini)} a ${f(ult.toISOString())}`; nome = `De ${f(opts.ini)} a ${f(ult.toISOString())}`; nomeAnt = 'período anterior de mesmo tamanho';
      chave = chave || 'P-' + opts.ini.slice(0, 10) + '-' + opts.fim.slice(0, 10);
    }
    const ate = p.fim < agora.toISOString() ? p.fim : agora.toISOString();
    const r = resumo(movs, p), ra = resumo(movs, pAnt), est = estoqueAtual(cars, agora.toISOString());
    const semLista = x => { const o = Object.assign({}, x, { lucroTotal: x.lucroTotal, comissoesTotal: x.comissoesTotal, comissoesPFTotal: x.comissoesPFTotal }); delete o.lista; if (o.consultorias) { o.consultorias = Object.assign({}, o.consultorias); delete o.consultorias.lista; } return o; };
    const compacto = m => ({ em: m.em, carro: m.carro, versao: m.versao, ano: m.ano, km: m.km, estoque: m.estoque, cidade: m.cidade, tipoVeiculo: m.tipoVeiculo || 'carro', proprietario: m.proprietario || '', proprietarioTipo: m.proprietarioTipo || '', comprador: m.comprador || '', compradorTipo: m.compradorTipo || '', fipe: m.fipe, preco: m.preco, valorVenda: m.valorVenda, comissao: m.comissao, destinos: m.destinos || [], gastos: m.gastos, lucro: m.lucro, descontoPedido: m.descontoPedido, diasEmEstoque: m.diasEmEstoque, combo: m.combo || '' });
    const fmtR = opts.fmtR || (v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    return {
      tipo: opts.tipo, chave, rotulo, ini: p.ini, fim: p.fim, ate, geradoEm: agora.toISOString(), automatico: !!opts.automatico,
      atual: semLista(r), anterior: semLista(ra), nomeAnterior: nomeAnt,
      vendas: r.lista.map(compacto),
      consultorias: r.consultorias.lista.map(m => ({ em: m.em, carro: m.carro, versao: m.versao, ano: m.ano, cliente: m.cliente || '', fornecedor: m.fornecedor || '', valorVenda: m.valorVenda, comissaoCliente: m.comissaoCliente, comissaoFornecedor: m.comissaoFornecedor, comissao: m.comissao, destinos: m.destinos || [], gastos: m.gastos, lucro: m.lucro, diasAteFechar: m.diasAteFechar })),
      topCarros: ranking(r.lista, 'carro'), topMarcas: ranking(r.lista, 'marca'),
      meses: porMes(movs, 12, new Date(Date.parse(ate) - 1)),
      estoque: { qtd: est.qtd, valorPedido: est.valorPedido, valorFipe: est.valorFipe, reservados: est.reservados, porEstoque: est.porEstoque,
        parados: est.parados.slice(0, 20).map(c => ({ carro: [c.marca, c.modelo].filter(Boolean).join(' '), versao: c.versao || '', ano: String(c.ano || ''), estoque: c.estoque === 'loja' ? 'loja' : 'repasse', preco: num(c.preco), dias: c._dias })) },
      texto: textoFechamento(r, ra, nome, est, fmtR, nomeAnt)
    };
  }

  /* dados: { movs, cars, rel (relatório congelado), agora, fmtR } */
  function gerarPlanilha(XLSX, dados) {
    const { movs, cars, fmtR } = dados, agora = dados.agora || new Date();
    const rel = dados.rel || criarRelatorio(movs, cars, { tipo: 'mensal', fmtR }, agora);
    const rTudo = resumo(movs, periodo('tudo')), est = estoqueAtual(cars, agora.toISOString());
    const wb = XLSX.utils.book_new();
    const geradoEm = 'Gerado em ' + agora.toLocaleString('pt-BR') + ' pelo app CARRU Anúncios';
    const nomeCol = rel.tipo === 'mensal' ? [rotuloMes(rel.chave), rotuloMes(mesAnterior(rel.chave))] : ['Período', 'Anterior'];

    // 1) Resumo do relatório
    const kpis = indicadores(rel);
    const wsR = aba(XLSX, rel.rotulo, 'Números de ' + new Date(rel.geradoEm).toLocaleString('pt-BR') + ' · ' + geradoEm,
      [{ nome: 'Indicador', v: k => k.nome, largura: 34, destaque: true }, { nome: nomeCol[0], v: k => k.atual, largura: 18 }, { nome: nomeCol[1], v: k => k.antes, largura: 18 }, { nome: 'Variação', v: k => k.var, fmt: 'pct', largura: 12 }],
      kpis);
    // formato de cada linha conforme o indicador
    kpis.forEach((k, i) => [1, 2].forEach(c => { const ref = XLSX.utils.encode_cell({ r: 4 + i, c }); if (wsR[ref]) { wsR[ref].z = FMT[k.fmt]; wsR[ref].s = Object.assign({}, wsR[ref].s, { numFmt: FMT[k.fmt], alignment: { horizontal: 'right' } }); } }));
    const linhaTxt = 4 + kpis.length + 1;
    XLSX.utils.sheet_add_aoa(wsR, [['Resumo'], [rel.texto]], { origin: { r: linhaTxt, c: 0 } });
    wsR[XLSX.utils.encode_cell({ r: linhaTxt, c: 0 })].s = { font: { bold: true, sz: 12, color: { rgb: ROXO } } };
    wsR[XLSX.utils.encode_cell({ r: linhaTxt + 1, c: 0 })].s = { alignment: { wrapText: true, vertical: 'top' } };
    wsR['!merges'].push({ s: { r: linhaTxt + 1, c: 0 }, e: { r: linhaTxt + 1, c: 3 } });
    wsR['!rows'][linhaTxt + 1] = { hpt: 110 };
    XLSX.utils.book_append_sheet(wb, wsR, 'Resumo');

    // 1b) Vendas do período do relatório
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Vendas do período', rel.rotulo, [
      { nome: 'Data', v: m => dataExcel(m.em), fmt: 'data', largura: 17 }, { nome: 'Carro', v: m => m.carro, largura: 22, destaque: true }, { nome: 'Tipo', v: m => m.tipoVeiculo === 'moto' ? 'Moto' : 'Carro', alinhar: 'center' }, { nome: 'Versão', v: m => m.versao, largura: 20 },
      { nome: 'Ano', v: m => m.ano, largura: 9, alinhar: 'center' }, { nome: 'Estoque', v: m => ESTOQUES[m.estoque] },
      { nome: 'Proprietário', v: m => m.proprietario || '', largura: 24 }, { nome: 'PF/PJ', v: m => m.proprietarioTipo || '', alinhar: 'center' }, { nome: 'Comprador', v: m => m.comprador || '', largura: 24 }, { nome: 'PF/PJ comprador', v: m => m.compradorTipo || '', alinhar: 'center' },
      { nome: 'Preço pedido', v: m => m.preco, fmt: 'moeda', largura: 15 }, { nome: 'Vendido por', v: m => m.valorVenda, fmt: 'moeda', largura: 15 },
      { nome: 'Comissão', v: m => m.comissao, fmt: 'moeda', largura: 15, destaque: true },
      { nome: 'Destino da comissão', v: m => textoDestinos(m.destinos, fmtInt), largura: 34 }, { nome: 'Comissão PF', v: m => somaTipo(m, 'PF'), fmt: 'moeda', largura: 14 }, { nome: 'Comissão PJ', v: m => somaTipo(m, 'PJ'), fmt: 'moeda', largura: 14 },
      { nome: 'Gastos', v: m => m.gastos, fmt: 'moeda', largura: 15 }, { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 15 },
      { nome: 'Dias em estoque', v: m => m.diasEmEstoque, fmt: 'int' }, { nome: 'Combo', v: m => m.combo, largura: 18 }
    ], rel.vendas), 'Vendas do período');

    // 2) Mês a mês (12 meses)
    const meses = porMes(movs, 12, agora);
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Desempenho mês a mês', 'Últimos 12 meses · ' + geradoEm, [
      { nome: 'Mês', v: m => rotuloMes(m.chave, true), largura: 20, destaque: true }, { nome: 'Vendas', v: m => m.vendas, fmt: 'int' },
      { nome: 'Faturamento', v: m => m.faturamento, fmt: 'moeda', largura: 18 }, { nome: 'Ticket médio', v: m => m.vendas ? m.faturamento / m.vendas : null, fmt: 'moeda', largura: 16 },
      { nome: 'Comissões', v: m => m.comissoes, fmt: 'moeda', largura: 16, destaque: true },
      { nome: 'Comissões PF', v: m => m.comissoesPF, fmt: 'moeda', largura: 16 }, { nome: 'Comissões PJ', v: m => m.comissoesPJ, fmt: 'moeda', largura: 16 },
      { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 16 }, { nome: 'Entradas', v: m => m.entradas, fmt: 'int' }
    ], meses), 'Mês a mês');

    // 2b) Comissões por conta (todas as vendas) e o mesmo do período do relatório
    const linhaConta = (r, tot) => ({ nome: r.nome, tipo: r.tipo ? r.tipo + ' · ' + TIPOS_CONTA[r.tipo] : '—', vendas: r.vendas, comissoes: r.comissoes, pct: tot ? r.comissoes / tot * 100 : null });
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Comissões por conta', `Todas as vendas · PF ${fmtR(rTudo.comissoesPF || 0)} · PJ ${fmtR(rTudo.comissoesPJ || 0)} · ${geradoEm}`, [
      { nome: 'Conta', v: x => x.nome, largura: 28, destaque: true }, { nome: 'Tipo', v: x => x.tipo, largura: 22 },
      { nome: 'Vendas', v: x => x.vendas, fmt: 'int' }, { nome: 'Comissões', v: x => x.comissoes, fmt: 'moeda', largura: 16, destaque: true }, { nome: '% do total', v: x => x.pct, fmt: 'pct' }
    ], (rTudo.porConta || []).map(r => linhaConta(r, rTudo.comissoes))), 'Comissões por conta');

    // 2c) Por proprietário (pessoas e empresas donas dos carros): todas as vendas + carros em estoque agora
    const cadastro = dados.proprietarios || [];
    const ativosCars = cars.filter(c => !c.deletadoEm && (c.status || 'disponivel') !== 'vendido' && nomeProprietario(c.proprietario));
    const chaveCarro = c => c.proprietarioId || chaveProprietario(c.proprietario);
    const chaveLinha = r => r.id || chaveProprietario(r);
    const linhasDono = (rTudo.porProprietario || []).map(r => {
      const cad = cadastro.find(x => x._id === r.id) || acharProprietario(cadastro, r) || {};
      return Object.assign({}, r, { telefone: cad.telefone || '', responsavel: cad.responsavel || '', estoque: ativosCars.filter(c => chaveCarro(c) === chaveLinha(r)).length });
    });
    for (const c of ativosCars) {   // donos com carro em estoque e nenhuma venda ainda
      const k = chaveCarro(c);
      if (linhasDono.some(r => chaveLinha(r) === k)) continue;
      const cad = cadastro.find(x => x._id === c.proprietarioId) || c.proprietario;
      linhasDono.push({ id: c.proprietarioId || '', nome: nomeProprietario(cad), tipo: tipoProprietario(cad), telefone: cad.telefone || '', responsavel: cad.responsavel || '', vendas: 0, faturamento: 0, comissoes: 0, estoque: ativosCars.filter(x => chaveCarro(x) === k).length });
    }
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Vendas por proprietário', `Todas as vendas · PF ${fmtInt(rTudo.proprietariosPF.vendas)} · PJ ${fmtInt(rTudo.proprietariosPJ.vendas)} · ${geradoEm}`, [
      { nome: 'Proprietário', v: x => x.nome, largura: 28, destaque: true }, { nome: 'Tipo', v: x => x.tipo === 'PJ' ? 'PJ · Empresa' : 'PF · Pessoa física', largura: 20 },
      { nome: 'Responsável', v: x => x.responsavel, largura: 22 }, { nome: 'Telefone', v: x => x.telefone, largura: 16 },
      { nome: 'Carros em estoque', v: x => x.estoque, fmt: 'int' }, { nome: 'Vendas', v: x => x.vendas, fmt: 'int' },
      { nome: 'Valor vendido', v: x => x.faturamento, fmt: 'moeda', largura: 18 }, { nome: 'Comissões', v: x => x.comissoes, fmt: 'moeda', largura: 16, destaque: true }
    ], linhasDono), 'Por proprietário');

    // 2b) Vendas por comprador (mesmo cadastro de pessoas e empresas)
    const linhasComprador = (rTudo.porComprador || []).map(r => {
      const cad = cadastro.find(x => x._id === r.id) || acharProprietario(cadastro, r) || {};
      return Object.assign({}, r, { telefone: cad.telefone || '', responsavel: cad.responsavel || '' });
    });
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Vendas por comprador', `Todas as vendas · PF ${fmtInt((rTudo.compradoresPF || {}).vendas || 0)} · PJ ${fmtInt((rTudo.compradoresPJ || {}).vendas || 0)} · sem comprador ${fmtInt((rTudo.semComprador || {}).vendas || 0)} · ${geradoEm}`, [
      { nome: 'Comprador', v: x => x.nome, largura: 28, destaque: true }, { nome: 'Tipo', v: x => x.tipo === 'PJ' ? 'PJ · Empresa' : 'PF · Pessoa física', largura: 20 },
      { nome: 'Responsável', v: x => x.responsavel, largura: 22 }, { nome: 'Telefone', v: x => x.telefone, largura: 16 },
      { nome: 'Compras', v: x => x.vendas, fmt: 'int' }, { nome: 'Valor comprado', v: x => x.faturamento, fmt: 'moeda', largura: 18 },
      { nome: 'Comissões', v: x => x.comissoes, fmt: 'moeda', largura: 16, destaque: true }
    ], linhasComprador), 'Por comprador');

    // 3) Vendas (todas)
    const vendas = vendasEfetivas(movs).slice().reverse();
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Vendas', `${vendas.length} vendas · faturamento total ${fmtR(rTudo.faturamento)} · ${geradoEm}`, [
      { nome: 'Data', v: m => dataExcel(m.em), fmt: 'data', largura: 17 }, { nome: 'Carro', v: m => m.carro, largura: 22, destaque: true }, { nome: 'Tipo', v: m => m.tipoVeiculo === 'moto' ? 'Moto' : 'Carro', alinhar: 'center' }, { nome: 'Versão', v: m => m.versao, largura: 20 },
      { nome: 'Ano', v: m => m.ano, largura: 9, alinhar: 'center' }, { nome: 'KM', v: m => m.km, fmt: 'int' }, { nome: 'Cor', v: m => m.cor }, { nome: 'Câmbio', v: m => m.cambio },
      { nome: 'Estoque', v: m => ESTOQUES[m.estoque] }, { nome: 'Cidade', v: m => m.cidade, largura: 14 },
      { nome: 'Proprietário', v: m => m.proprietario || '', largura: 24 }, { nome: 'PF/PJ', v: m => m.proprietarioTipo || '', alinhar: 'center' }, { nome: 'Comprador', v: m => m.comprador || '', largura: 24 }, { nome: 'PF/PJ comprador', v: m => m.compradorTipo || '', alinhar: 'center' },
      { nome: 'FIPE', v: m => m.fipe, fmt: 'moeda', largura: 15 }, { nome: 'Preço pedido', v: m => m.preco, fmt: 'moeda', largura: 15 },
      { nome: 'Vendido por', v: m => m.valorVenda, fmt: 'moeda', largura: 15, destaque: true }, { nome: 'Comissão', v: m => m.comissao, fmt: 'moeda', largura: 15, destaque: true },
      { nome: 'Comissão (%)', v: m => num(m.comissao) != null && m.valorVenda ? m.comissao / m.valorVenda * 100 : null, fmt: 'pct' },
      { nome: 'Destino da comissão', v: m => textoDestinos(m.destinos, fmtInt), largura: 34 }, { nome: 'Comissão PF', v: m => somaTipo(m, 'PF'), fmt: 'moeda', largura: 14 }, { nome: 'Comissão PJ', v: m => somaTipo(m, 'PJ'), fmt: 'moeda', largura: 14 },
      { nome: 'Desconto s/ pedido', v: m => m.descontoPedido, fmt: 'moeda', largura: 15 },
      { nome: 'Abaixo da FIPE', v: m => m.abaixoFipe, fmt: 'moeda', largura: 15 }, { nome: 'Gastos', v: m => m.gastos, fmt: 'moeda', largura: 15 },
      { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 15, destaque: true }, { nome: 'Margem (%)', v: m => num(m.lucro) != null && m.valorVenda ? m.lucro / m.valorVenda * 100 : null, fmt: 'pct' },
      { nome: 'Dias em estoque', v: m => m.diasEmEstoque, fmt: 'int' }, { nome: 'Combo', v: m => m.combo, largura: 18 }, { nome: 'Registrado por', v: m => m.usuario, largura: 24 }
    ], vendas), 'Vendas');

    // 3b) Consultorias fechadas (o carro não é da CARRU: o valor dele é o faturamento de consultorias)
    const cons = consultoriasEfetivas(movs).reverse(), rc = rTudo.consultorias;
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Consultorias', `${cons.length} consultorias fechadas · faturamento ${fmtR(rc.faturamento)} · comissões ${fmtR(rc.comissoes || 0)} · ${geradoEm}`, [
      { nome: 'Data', v: m => dataExcel(m.em), fmt: 'data', largura: 17 }, { nome: 'Carro', v: m => m.carro, largura: 22, destaque: true }, { nome: 'Versão', v: m => m.versao, largura: 16 },
      { nome: 'Ano', v: m => m.ano, largura: 9, alinhar: 'center' }, { nome: 'KM', v: m => m.km, fmt: 'int' },
      { nome: 'Cliente', v: m => m.cliente || '', largura: 24 }, { nome: 'Fornecedor', v: m => m.fornecedor || '', largura: 24 }, { nome: 'PF/PJ fornecedor', v: m => m.fornecedorTipo || '', alinhar: 'center' },
      { nome: 'Valor do carro', v: m => m.valorVenda, fmt: 'moeda', largura: 15, destaque: true },
      { nome: 'Comissão do cliente', v: m => m.comissaoCliente, fmt: 'moeda', largura: 15 }, { nome: 'Comissão do fornecedor', v: m => m.comissaoFornecedor, fmt: 'moeda', largura: 15 },
      { nome: 'Comissão total', v: m => m.comissao, fmt: 'moeda', largura: 15, destaque: true }, { nome: 'Destino da comissão', v: m => textoDestinos(m.destinos, fmtInt), largura: 34 },
      { nome: 'Gastos', v: m => m.gastos, fmt: 'moeda', largura: 15 }, { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 15, destaque: true },
      { nome: 'Dias até fechar', v: m => m.diasAteFechar, fmt: 'int' }, { nome: 'Registrado por', v: m => m.usuario, largura: 24 }
    ], cons), 'Consultorias');

    // 4) Estoque atual
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Estoque atual', `${est.qtd} carros · ${fmtR(est.valorPedido)} em preço pedido · ${geradoEm}`, [
      { nome: 'Carro', v: c => [c.marca, c.modelo].filter(Boolean).join(' '), largura: 22, destaque: true }, { nome: 'Versão', v: c => c.versao, largura: 20 },
      { nome: 'Ano', v: c => String(c.ano || ''), largura: 9, alinhar: 'center' }, { nome: 'KM', v: c => num(c.km), fmt: 'int' }, { nome: 'Estoque', v: c => ESTOQUES[c.estoque === 'loja' ? 'loja' : 'repasse'] },
      { nome: 'Situação', v: c => c.status === 'reservado' ? 'Reservado' : 'Disponível' }, { nome: 'Cidade', v: c => c.cidade, largura: 14 },
      { nome: 'Proprietário', v: c => nomeProprietario(c.proprietario), largura: 24 }, { nome: 'PF/PJ', v: c => nomeProprietario(c.proprietario) ? tipoProprietario(c.proprietario) : '', alinhar: 'center' },
      { nome: 'Responsável', v: c => (c.proprietario && c.proprietario.responsavel) || '', largura: 20 }, { nome: 'Telefone do proprietário', v: c => (c.proprietario && c.proprietario.telefone) || '', largura: 18 },
      { nome: 'FIPE', v: c => num(c.fipe), fmt: 'moeda', largura: 15 }, { nome: 'Preço pedido', v: c => num(c.preco), fmt: 'moeda', largura: 15 },
      { nome: 'Comissão combinada', v: c => num(c.comissao), fmt: 'moeda', largura: 16 },
      { nome: 'Gastos', v: c => num(c.gastos), fmt: 'moeda', largura: 15 }, { nome: 'Entrada', v: c => dataExcel(inicioDoCarro(c)), fmt: 'dia', largura: 12 },
      { nome: 'Dias em estoque', v: c => c._dias, fmt: 'int', destaque: true }
    ], est.lista), 'Estoque atual');

    // 5) Todas as movimentações
    const todas = ordenar(movs).reverse();
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Movimentações', `${todas.length} registros · ${geradoEm}`, [
      { nome: 'Data', v: m => dataExcel(m.em), fmt: 'data', largura: 17 }, { nome: 'Tipo', v: m => TIPOS[m.tipo] || m.tipo, largura: 20, destaque: true },
      { nome: 'Carro', v: m => m.carro, largura: 22 }, { nome: 'Versão', v: m => m.versao, largura: 20 }, { nome: 'Ano', v: m => m.ano, largura: 9, alinhar: 'center' },
      { nome: 'Estoque', v: m => ESTOQUES[m.estoque] }, { nome: 'FIPE', v: m => m.fipe, fmt: 'moeda', largura: 15 }, { nome: 'Preço pedido', v: m => m.preco, fmt: 'moeda', largura: 15 },
      { nome: 'Vendido por', v: m => m.valorVenda, fmt: 'moeda', largura: 15 }, { nome: 'Comissão', v: m => m.comissao, fmt: 'moeda', largura: 15 }, { nome: 'Gastos', v: m => m.gastos, fmt: 'moeda', largura: 15 }, { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 15 },
      { nome: 'Dias em estoque', v: m => m.diasEmEstoque, fmt: 'int' }, { nome: 'Combo', v: m => m.combo, largura: 18 }, { nome: 'Observação', v: m => m.origem === 'importado' ? 'Importado do estoque existente' : (m.obs || ''), largura: 28 },
      { nome: 'Registrado por', v: m => m.usuario, largura: 24 }
    ], todas), 'Movimentações');
    return wb;
  }

  // ---------- PDF (jsPDF + autotable, carregados só quando precisa) ----------
  function gerarPDF(jsPDF, rel, fmtR) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, M = 14, CW = W - 2 * M;
    const roxo = [72, 34, 88], destaque = [124, 58, 173], lilas = [240, 230, 246], tinta = [36, 20, 51], cinza = [107, 90, 122];
    const fmtN = v => num(v) == null ? '—' : Math.round(v).toLocaleString('pt-BR');
    const moeda = v => num(v) == null ? '—' : fmtR(v);
    const pct = v => num(v) == null ? '—' : v.toFixed(1).replace('.', ',') + '%';
    const varTxt = (a, b) => { const v = variacao(a, b); return v == null ? '' : (v >= 0 ? '+' : '') + v.toFixed(0) + '% vs ' + (rel.nomeAnterior || 'anterior'); };
    const dataBR = iso => new Date(iso).toLocaleDateString('pt-BR');
    const ultimoDia = new Date(Date.parse(rel.fim) - 1).toISOString();

    // Cabeçalho
    doc.setFillColor(...roxo); doc.rect(0, 0, W, 26, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('CARRU', M, 12);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text({ mensal: 'Relatório mensal', semanal: 'Relatório semanal' }[rel.tipo] || 'Relatório', M, 19);
    doc.text('Soluções automotivas', W - M, 12, { align: 'right' });
    doc.text(dataBR(rel.ini) + ' a ' + dataBR(ultimoDia), W - M, 19, { align: 'right' });
    let y = 38;
    doc.setTextColor(...roxo); doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text(rel.rotulo, M, y);
    y += 6; doc.setTextColor(...cinza); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text('Gerado em ' + new Date(rel.geradoEm).toLocaleString('pt-BR') + (rel.ate < rel.fim ? ' · período ainda em andamento (dados até a geração)' : ''), M, y);

    // Cartões de indicadores (2 linhas de 4)
    const a = rel.atual, b = rel.anterior, e = rel.estoque || {};
    const cards = [
      ['Vendas', fmtN(a.vendas), varTxt(a.vendas, b.vendas)], ['Faturamento', moeda(a.faturamento), varTxt(a.faturamento, b.faturamento)],
      ['Comissões recebidas', a.comissoes == null ? 'sem comissão' : moeda(a.comissoes), a.comissoes == null ? 'informe a comissão na venda' : varTxt(a.comissoes, b.comissoes)], ['Lucro', a.lucro == null ? 'sem dados' : moeda(a.lucro), a.lucro == null ? 'informe a comissão na venda' : varTxt(a.lucro, b.lucro)],
      ['Dias médios em estoque', a.diasMedio == null ? '—' : fmtN(a.diasMedio), ''], ['Entradas no estoque', fmtN(a.entradas), varTxt(a.entradas, b.entradas)],
      ['Removidos sem venda', fmtN(a.removidos), a.vendidosFora ? `${a.vendidosFora} vendido${a.vendidosFora === 1 ? '' : 's'} por fora` : ''], ['Estoque atual', fmtN(e.qtd) + (e.qtd === 1 ? ' carro' : ' carros'), e.valorPedido ? moeda(e.valorPedido) + ' pedidos' : '']
    ];
    y += 6;
    const cw = (CW - 3 * 4) / 4, ch = 22;
    cards.forEach((c, i) => {
      const x = M + (i % 4) * (cw + 4), yy = y + Math.floor(i / 4) * (ch + 4);
      doc.setFillColor(...lilas); doc.roundedRect(x, yy, cw, ch, 2.5, 2.5, 'F');
      doc.setTextColor(...cinza); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.text(c[0], x + 3, yy + 5.5);
      doc.setTextColor(...tinta); doc.setFont('helvetica', 'bold'); doc.setFontSize(c[1].length > 14 ? 10.5 : 12.5); doc.text(c[1], x + 3, yy + 13);
      if (c[2]) { doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...cinza); doc.text(doc.splitTextToSize(c[2], cw - 5)[0], x + 3, yy + 18.5); }
    });
    y += 2 * ch + 4 + 8;

    // Resumo em texto
    doc.setTextColor(...roxo); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Resumo', M, y);
    y += 5.5; doc.setTextColor(...tinta); doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    const linhas = doc.splitTextToSize(rel.texto || '', CW); doc.text(linhas, M, y); y += linhas.length * 4.6 + 6;

    // Gráfico: faturamento dos últimos 12 meses (uma série, uma cor; rótulo só no mês do relatório e no maior)
    const meses = rel.meses || [];
    if (meses.some(m => m.faturamento > 0)) {
      if (y > 215) { doc.addPage(); y = 20; }
      doc.setTextColor(...roxo); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Faturamento nos últimos 12 meses', M, y);
      const gy = y + 6, gh = 42, base = gy + gh, max = Math.max(...meses.map(m => m.faturamento)) || 1;
      const slot = CW / meses.length, bw = slot * 0.62;
      doc.setDrawColor(217, 207, 227); doc.setLineWidth(0.2); doc.line(M, base, M + CW, base);
      const iMax = meses.findIndex(m => m.faturamento === max), iUlt = meses.length - 1;
      meses.forEach((m, i) => {
        const x = M + i * slot + (slot - bw) / 2, hgt = m.faturamento / max * gh;
        if (hgt > 0) { doc.setFillColor(...(i === iUlt ? roxo : destaque)); doc.roundedRect(x, base - hgt, bw, hgt, 0.8, 0.8, 'F'); }
        doc.setTextColor(...cinza); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.text(m.rotulo, x + bw / 2, base + 4, { align: 'center' });
        if ((i === iMax || i === iUlt) && m.faturamento > 0) { doc.setTextColor(...tinta); doc.setFontSize(6.8); doc.text(fmtN(m.faturamento / 1000) + ' mil', x + bw / 2, base - hgt - 1.5, { align: 'center' }); }
      });
      y = base + 12;
    }

    const tabela = (titulo, head, body, opts = {}) => {
      if (y > 250) { doc.addPage(); y = 20; }
      doc.setTextColor(...roxo); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(titulo, M, y);
      doc.autoTable(Object.assign({
        startY: y + 3, head: [head], body: body.length ? body : [[{ content: opts.vazio || 'Nada no período.', colSpan: head.length, styles: { halign: 'center', textColor: cinza } }]],
        margin: { left: M, right: M }, theme: 'grid',
        styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8, textColor: tinta, lineColor: [217, 207, 227], lineWidth: 0.15 },
        headStyles: { fillColor: roxo, textColor: 255, fontStyle: 'bold', halign: 'center' },
        alternateRowStyles: { fillColor: [246, 244, 248] }
      }, opts.extra || {}));
      y = doc.lastAutoTable.finalY + 9;
    };
    const dir = { halign: 'right' };
    tabela('Indicadores comparados', ['Indicador', 'Período', 'Anterior', 'Variação'],
      indicadores(rel).map(k => [k.nome, k.fmt === 'moeda' ? moeda(k.atual) : k.fmt === 'pct' ? pct(k.atual) : fmtN(k.atual), k.fmt === 'moeda' ? moeda(k.antes) : k.fmt === 'pct' ? pct(k.antes) : fmtN(k.antes), k.var == null ? '—' : (k.var >= 0 ? '+' : '') + k.var.toFixed(1).replace('.', ',') + '%']),
      { extra: { columnStyles: { 1: dir, 2: dir, 3: dir } } });
    if ((a.porConta || []).length) tabela('Comissões por conta', ['Conta', 'Tipo', 'Vendas', 'Comissões'],
      a.porConta.map(r => [r.nome, r.tipo || '—', fmtN(r.vendas), moeda(r.comissoes)]), { extra: { columnStyles: { 2: dir, 3: dir } } });
    if ((a.porProprietario || []).length) tabela('Vendas por proprietário', ['Proprietário', 'Tipo', 'Vendas', 'Valor vendido', 'Comissões'],
      a.porProprietario.map(r => [r.nome, r.tipo, fmtN(r.vendas), moeda(r.faturamento), moeda(r.comissoes)]), { extra: { columnStyles: { 2: dir, 3: dir, 4: dir } } });
    if ((a.porComprador || []).length) tabela('Vendas por comprador', ['Comprador', 'Tipo', 'Compras', 'Valor comprado', 'Comissões'],
      a.porComprador.map(r => [r.nome, r.tipo, fmtN(r.vendas), moeda(r.faturamento), moeda(r.comissoes)]), { extra: { columnStyles: { 2: dir, 3: dir, 4: dir } } });
    tabela(`Vendas do período (${(rel.vendas || []).length})`, ['Data', 'Carro', 'Ano', 'Estoque', 'Pedido', 'Vendido por', 'Comissão', 'Lucro', 'Dias'],
      (rel.vendas || []).map(m => [dataBR(m.em), m.carro + (m.versao ? ' ' + m.versao : ''), m.ano, ESTOQUES[m.estoque] || '', moeda(m.preco), moeda(m.valorVenda), moeda(m.comissao), moeda(m.lucro), m.diasEmEstoque == null ? '—' : fmtN(m.diasEmEstoque)]),
      { vazio: 'Nenhuma venda registrada no período.', extra: { columnStyles: { 4: dir, 5: dir, 6: dir, 7: dir, 8: dir }, styles: { fontSize: 7.5, cellPadding: 1.6, textColor: tinta, lineColor: [217, 207, 227], lineWidth: 0.15 } } });
    if ((rel.topMarcas || []).length) tabela('Marcas mais vendidas', ['Marca', 'Vendas', 'Faturamento'], rel.topMarcas.map(r => [r.nome, fmtN(r.vendas), moeda(r.faturamento)]), { extra: { columnStyles: { 1: dir, 2: dir } } });
    tabela('Carros parados há 60 dias ou mais', ['Carro', 'Ano', 'Estoque', 'Preço pedido', 'Dias no estoque'],
      ((rel.estoque || {}).parados || []).map(c => [c.carro + (c.versao ? ' ' + c.versao : ''), c.ano, ESTOQUES[c.estoque] || '', moeda(c.preco), fmtN(c.dias)]),
      { vazio: 'Nenhum carro parado há 60 dias ou mais.', extra: { columnStyles: { 3: dir, 4: dir } } });

    // Rodapé com página
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...cinza);
      doc.text('CARRU Anúncios · ' + rel.rotulo, M, 290); doc.text(`Página ${i} de ${n}`, W - M, 290, { align: 'right' });
    }
    return doc;
  }

  g.CARRU_REGRAS = {
    normTxt, semRepetir, trocarValores, num, dias, chaveMes, rotuloMes, mesAnterior, limitesMes, limitesSemana, periodo, noPeriodo,
    TIPOS, ESTOQUES, TIPOS_CONTA, STATUS_CONSULTORIA, comissaoDaConsultoria, movimentoConsultoria, consultoriasEfetivas, resumoConsultorias, normalizarPlaca, placaValida, formatarPlaca, separarModeloFipe, corrigirPortugues, corrigirCamposIA, limparFrasesIA, pareceTextoPronto, marcarValores, soDigitos, formatarTelefone, temProprietario, nomeProprietario, tipoProprietario, validarProprietario, normalizarProprietario, chaveProprietario, acharProprietario, proprietariosParecidos, buscarProprietarios, mesmoTelefone, donoComTelefone, proprietarioCombina, vendasPorProprietario, vendasPorComprador, vendasPorPessoa, normalizarDestinos, somaDestinos, distribuirComissao, escalarDestinos, textoDestinos, somaTipo, inicioDoCarro, movimento, lucroDaVenda, ajustarVenda, vendaAtualDoCarro, movimentosIniciais, vendasEfetivas, ordenar,
    resumo, comissoesPorConta, porMes, ranking, estoqueAtual, variacao, textoFechamento, indicadores, criarRelatorio, gerarPlanilha, gerarPDF
  };
})(typeof window !== 'undefined' ? window : globalThis);
