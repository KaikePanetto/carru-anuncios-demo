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
  const TIPOS = { entrada: 'Entrada no estoque', venda: 'Venda', venda_desfeita: 'Venda desfeita', remocao: 'Removido (lixeira)', restauracao: 'Restaurado da lixeira' };
  const ESTOQUES = { repasse: 'Repasse', loja: 'Loja' };
  function inicioDoCarro(c) {
    return c.criadoEm || (c.historico && c.historico[0] && c.historico[0].em) || (c.historicoPreco && c.historicoPreco[0] && c.historicoPreco[0].em) || c.atualizadoEm || null;
  }
  // Foto dos números do carro no momento do evento (para a contabilidade não mudar se o carro for editado depois)
  function movimento(tipo, c, extra = {}, em = new Date().toISOString()) {
    const fipe = num(c.fipe), preco = num(c.preco), custo = num(extra.custo !== undefined ? extra.custo : c.custo);
    const m = {
      tipo, em, carroId: c._id || extra.carroId || null,
      carro: [c.marca, c.modelo].filter(Boolean).join(' ').trim() || 'Carro sem nome',
      marca: c.marca || '', modelo: c.modelo || '', versao: c.versao || '', ano: String(c.ano || ''), km: num(c.km),
      cor: c.cor || '', cambio: c.cambio || '', combustivel: c.combustivel || '', cidade: c.cidade || '',
      estoque: c.estoque === 'loja' ? 'loja' : 'repasse', estadoGeral: c.estadoGeral || '',
      fipe, preco, custo, vendeLojaPor: num(c.vendeLojaPor), entradaEm: inicioDoCarro(c)
    };
    if (tipo === 'venda') {
      m.valorVenda = num(extra.valorVenda) != null ? num(extra.valorVenda) : preco;
      m.lucro = m.valorVenda != null && custo != null ? m.valorVenda - custo : null;
      m.descontoPedido = preco != null && m.valorVenda != null ? preco - m.valorVenda : null;
      m.abaixoFipe = fipe != null && m.valorVenda != null ? fipe - m.valorVenda : null;
    }
    if (tipo === 'venda' || tipo === 'remocao') m.diasEmEstoque = dias(m.entradaEm, em);
    if (tipo === 'remocao') m.jaVendido = (c.status || 'disponivel') === 'vendido';
    for (const k of ['combo', 'usuario', 'obs', 'origem']) if (extra[k]) m[k] = extra[k];
    return m;
  }
  // Primeira vez: cria o histórico a partir dos carros que já existem (ids fixos, então rodar de novo não duplica)
  function movimentosIniciais(cars, jaRegistrados = new Set()) {
    const out = [];
    for (const c of cars) {
      if (!c || !c._id || jaRegistrados.has(c._id)) continue;
      const ini = inicioDoCarro(c) || new Date().toISOString();
      out.push({ id: 'mig-entrada-' + c._id, data: movimento('entrada', c, { origem: 'importado' }, ini) });
      if ((c.status || 'disponivel') === 'vendido') out.push({ id: 'mig-venda-' + c._id, data: movimento('venda', c, { origem: 'importado', valorVenda: c.valorVenda }, c.vendidoEm || c.atualizadoEm || ini) });
      if (c.deletadoEm) out.push({ id: 'mig-remocao-' + c._id, data: movimento('remocao', c, { origem: 'importado' }, c.deletadoEm) });
    }
    return out;
  }
  const ordenar = movs => movs.slice().sort((a, b) => String(a.em).localeCompare(String(b.em)));
  // Vendas que valem: uma "venda desfeita" cancela a última venda daquele carro
  function vendasEfetivas(movs) {
    const pilhas = new Map(), soltas = [];
    for (const m of ordenar(movs)) {
      const k = m.carroId || null;
      if (m.tipo === 'venda') { if (!k) { soltas.push(m); continue; } if (!pilhas.has(k)) pilhas.set(k, []); pilhas.get(k).push(m); }
      else if (m.tipo === 'venda_desfeita' && k && pilhas.has(k)) pilhas.get(k).pop();
    }
    return ordenar(soltas.concat(...pilhas.values()));
  }

  // ---------- Relatórios ----------
  function resumo(movs, p) {
    const vendas = vendasEfetivas(movs).filter(m => noPeriodo(m.em, p));
    const comLucro = vendas.filter(m => num(m.lucro) != null);
    const comDias = vendas.map(m => num(m.diasEmEstoque)).filter(v => v != null);
    const fat = soma(vendas, m => m.valorVenda);
    const porEstoque = {};
    for (const e of Object.keys(ESTOQUES)) {
      const vs = vendas.filter(m => m.estoque === e);
      porEstoque[e] = { vendas: vs.length, faturamento: soma(vs, m => m.valorVenda), lucro: soma(vs.filter(m => num(m.lucro) != null), m => m.lucro) };
    }
    return {
      vendas: vendas.length,
      faturamento: fat,
      ticketMedio: vendas.length ? fat / vendas.length : null,
      lucro: comLucro.length ? soma(comLucro, m => m.lucro) : null,
      vendasComCusto: comLucro.length,
      margemLucro: comLucro.length && soma(comLucro, m => m.valorVenda) ? soma(comLucro, m => m.lucro) / soma(comLucro, m => m.valorVenda) * 100 : null,
      diasMedio: media(comDias),
      descontoMedio: media(vendas.map(m => num(m.descontoPedido)).filter(v => v != null)),
      entradas: movs.filter(m => m.tipo === 'entrada' && noPeriodo(m.em, p)).length,
      removidos: movs.filter(m => m.tipo === 'remocao' && !m.jaVendido && noPeriodo(m.em, p)).length,
      porEstoque, lista: vendas
    };
  }
  function porMes(movs, meses = 12, agora = new Date()) {
    const out = [];
    let chave = chaveMes(agora.toISOString());
    for (let i = 0; i < meses; i++) { out.unshift(chave); chave = mesAnterior(chave); }
    const vendas = vendasEfetivas(movs);
    return out.map(k => {
      const vs = vendas.filter(m => chaveMes(m.em) === k), cl = vs.filter(m => num(m.lucro) != null);
      return { chave: k, rotulo: rotuloMes(k), vendas: vs.length, faturamento: soma(vs, m => m.valorVenda), lucro: cl.length ? soma(cl, m => m.lucro) : null, entradas: movs.filter(m => m.tipo === 'entrada' && chaveMes(m.em) === k).length };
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
      custo: soma(ativos, c => c.custo), comCusto: ativos.filter(c => num(c.custo) != null).length,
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
      if (atual.lucro != null) L.push(`O lucro das ${atual.vendasComCusto} vendas com custo informado foi ${fmtR(atual.lucro)}` + (atual.margemLucro != null ? ` (${atual.margemLucro.toFixed(1).replace('.', ',')}% sobre o valor vendido).` : '.'));
      if (atual.diasMedio != null) L.push(`Os carros vendidos ficaram em média ${Math.round(atual.diasMedio)} dias no estoque.`);
      const r = atual.porEstoque;
      if (r.repasse.vendas && r.loja.vendas) L.push(`Repasse: ${r.repasse.vendas} (${fmtR(r.repasse.faturamento)}). Loja: ${r.loja.vendas} (${fmtR(r.loja.faturamento)}).`);
    }
    L.push(`Entraram ${atual.entradas} ${atual.entradas === 1 ? 'carro' : 'carros'} no estoque` + (atual.removidos ? ` e ${atual.removidos} ${atual.removidos === 1 ? 'foi removido' : 'foram removidos'} sem venda.` : '.'));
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
      k('Vendas', r => r.vendas, 'int'), k('Faturamento', r => r.faturamento, 'moeda'), k('Ticket médio', r => r.ticketMedio, 'moeda'),
      k('Lucro (vendas com custo)', r => r.lucro, 'moeda'), k('Margem de lucro (%)', r => r.margemLucro, 'pct'),
      k('Dias médios em estoque', r => r.diasMedio, 'int'), k('Desconto médio sobre o pedido', r => r.descontoMedio, 'moeda'),
      k('Entradas no estoque', r => r.entradas, 'int'), k('Removidos sem venda', r => r.removidos, 'int'),
      k('Vendas no Repasse', r => r.porEstoque.repasse.vendas, 'int'), k('Faturamento no Repasse', r => r.porEstoque.repasse.faturamento, 'moeda'),
      k('Vendas na Loja', r => r.porEstoque.loja.vendas, 'int'), k('Faturamento na Loja', r => r.porEstoque.loja.faturamento, 'moeda')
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
    const semLista = x => { const o = Object.assign({}, x); delete o.lista; return o; };
    const compacto = m => ({ em: m.em, carro: m.carro, versao: m.versao, ano: m.ano, km: m.km, estoque: m.estoque, cidade: m.cidade, fipe: m.fipe, preco: m.preco, valorVenda: m.valorVenda, custo: m.custo, lucro: m.lucro, descontoPedido: m.descontoPedido, diasEmEstoque: m.diasEmEstoque, combo: m.combo || '' });
    const fmtR = opts.fmtR || (v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    return {
      tipo: opts.tipo, chave, rotulo, ini: p.ini, fim: p.fim, ate, geradoEm: agora.toISOString(), automatico: !!opts.automatico,
      atual: semLista(r), anterior: semLista(ra), nomeAnterior: nomeAnt,
      vendas: r.lista.map(compacto),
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
      { nome: 'Data', v: m => dataExcel(m.em), fmt: 'data', largura: 17 }, { nome: 'Carro', v: m => m.carro, largura: 22, destaque: true }, { nome: 'Versão', v: m => m.versao, largura: 20 },
      { nome: 'Ano', v: m => m.ano, largura: 9, alinhar: 'center' }, { nome: 'Estoque', v: m => ESTOQUES[m.estoque] },
      { nome: 'Preço pedido', v: m => m.preco, fmt: 'moeda', largura: 15 }, { nome: 'Vendido por', v: m => m.valorVenda, fmt: 'moeda', largura: 15, destaque: true },
      { nome: 'Custo', v: m => m.custo, fmt: 'moeda', largura: 15 }, { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 15, destaque: true },
      { nome: 'Dias em estoque', v: m => m.diasEmEstoque, fmt: 'int' }, { nome: 'Combo', v: m => m.combo, largura: 18 }
    ], rel.vendas), 'Vendas do período');

    // 2) Mês a mês (12 meses)
    const meses = porMes(movs, 12, agora);
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Desempenho mês a mês', 'Últimos 12 meses · ' + geradoEm, [
      { nome: 'Mês', v: m => rotuloMes(m.chave, true), largura: 20, destaque: true }, { nome: 'Vendas', v: m => m.vendas, fmt: 'int' },
      { nome: 'Faturamento', v: m => m.faturamento, fmt: 'moeda', largura: 18 }, { nome: 'Ticket médio', v: m => m.vendas ? m.faturamento / m.vendas : null, fmt: 'moeda', largura: 16 },
      { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 16 }, { nome: 'Entradas', v: m => m.entradas, fmt: 'int' }
    ], meses), 'Mês a mês');

    // 3) Vendas (todas)
    const vendas = vendasEfetivas(movs).slice().reverse();
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Vendas', `${vendas.length} vendas · faturamento total ${fmtR(rTudo.faturamento)} · ${geradoEm}`, [
      { nome: 'Data', v: m => dataExcel(m.em), fmt: 'data', largura: 17 }, { nome: 'Carro', v: m => m.carro, largura: 22, destaque: true }, { nome: 'Versão', v: m => m.versao, largura: 20 },
      { nome: 'Ano', v: m => m.ano, largura: 9, alinhar: 'center' }, { nome: 'KM', v: m => m.km, fmt: 'int' }, { nome: 'Cor', v: m => m.cor }, { nome: 'Câmbio', v: m => m.cambio },
      { nome: 'Estoque', v: m => ESTOQUES[m.estoque] }, { nome: 'Cidade', v: m => m.cidade, largura: 14 },
      { nome: 'FIPE', v: m => m.fipe, fmt: 'moeda', largura: 15 }, { nome: 'Preço pedido', v: m => m.preco, fmt: 'moeda', largura: 15 },
      { nome: 'Vendido por', v: m => m.valorVenda, fmt: 'moeda', largura: 15, destaque: true }, { nome: 'Desconto s/ pedido', v: m => m.descontoPedido, fmt: 'moeda', largura: 15 },
      { nome: 'Abaixo da FIPE', v: m => m.abaixoFipe, fmt: 'moeda', largura: 15 }, { nome: 'Custo', v: m => m.custo, fmt: 'moeda', largura: 15 },
      { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 15, destaque: true }, { nome: 'Margem (%)', v: m => num(m.lucro) != null && m.valorVenda ? m.lucro / m.valorVenda * 100 : null, fmt: 'pct' },
      { nome: 'Dias em estoque', v: m => m.diasEmEstoque, fmt: 'int' }, { nome: 'Combo', v: m => m.combo, largura: 18 }, { nome: 'Registrado por', v: m => m.usuario, largura: 24 }
    ], vendas), 'Vendas');

    // 4) Estoque atual
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Estoque atual', `${est.qtd} carros · ${fmtR(est.valorPedido)} em preço pedido · ${geradoEm}`, [
      { nome: 'Carro', v: c => [c.marca, c.modelo].filter(Boolean).join(' '), largura: 22, destaque: true }, { nome: 'Versão', v: c => c.versao, largura: 20 },
      { nome: 'Ano', v: c => String(c.ano || ''), largura: 9, alinhar: 'center' }, { nome: 'KM', v: c => num(c.km), fmt: 'int' }, { nome: 'Estoque', v: c => ESTOQUES[c.estoque === 'loja' ? 'loja' : 'repasse'] },
      { nome: 'Situação', v: c => c.status === 'reservado' ? 'Reservado' : 'Disponível' }, { nome: 'Cidade', v: c => c.cidade, largura: 14 },
      { nome: 'FIPE', v: c => num(c.fipe), fmt: 'moeda', largura: 15 }, { nome: 'Preço pedido', v: c => num(c.preco), fmt: 'moeda', largura: 15 },
      { nome: 'Custo', v: c => num(c.custo), fmt: 'moeda', largura: 15 }, { nome: 'Entrada', v: c => dataExcel(inicioDoCarro(c)), fmt: 'dia', largura: 12 },
      { nome: 'Dias em estoque', v: c => c._dias, fmt: 'int', destaque: true }
    ], est.lista), 'Estoque atual');

    // 5) Todas as movimentações
    const todas = ordenar(movs).reverse();
    XLSX.utils.book_append_sheet(wb, aba(XLSX, 'Movimentações', `${todas.length} registros · ${geradoEm}`, [
      { nome: 'Data', v: m => dataExcel(m.em), fmt: 'data', largura: 17 }, { nome: 'Tipo', v: m => TIPOS[m.tipo] || m.tipo, largura: 20, destaque: true },
      { nome: 'Carro', v: m => m.carro, largura: 22 }, { nome: 'Versão', v: m => m.versao, largura: 20 }, { nome: 'Ano', v: m => m.ano, largura: 9, alinhar: 'center' },
      { nome: 'Estoque', v: m => ESTOQUES[m.estoque] }, { nome: 'FIPE', v: m => m.fipe, fmt: 'moeda', largura: 15 }, { nome: 'Preço pedido', v: m => m.preco, fmt: 'moeda', largura: 15 },
      { nome: 'Vendido por', v: m => m.valorVenda, fmt: 'moeda', largura: 15 }, { nome: 'Custo', v: m => m.custo, fmt: 'moeda', largura: 15 }, { nome: 'Lucro', v: m => m.lucro, fmt: 'moeda', largura: 15 },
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
      ['Ticket médio', moeda(a.ticketMedio), varTxt(a.ticketMedio, b.ticketMedio)], ['Lucro', a.lucro == null ? 'sem custo' : moeda(a.lucro), a.lucro == null ? 'informe o custo na venda' : varTxt(a.lucro, b.lucro)],
      ['Dias médios em estoque', a.diasMedio == null ? '—' : fmtN(a.diasMedio), ''], ['Entradas no estoque', fmtN(a.entradas), varTxt(a.entradas, b.entradas)],
      ['Removidos sem venda', fmtN(a.removidos), ''], ['Estoque atual', fmtN(e.qtd) + (e.qtd === 1 ? ' carro' : ' carros'), e.valorPedido ? moeda(e.valorPedido) + ' pedidos' : '']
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
    tabela(`Vendas do período (${(rel.vendas || []).length})`, ['Data', 'Carro', 'Ano', 'Estoque', 'Pedido', 'Vendido por', 'Lucro', 'Dias'],
      (rel.vendas || []).map(m => [dataBR(m.em), m.carro + (m.versao ? ' ' + m.versao : ''), m.ano, ESTOQUES[m.estoque] || '', moeda(m.preco), moeda(m.valorVenda), moeda(m.lucro), m.diasEmEstoque == null ? '—' : fmtN(m.diasEmEstoque)]),
      { vazio: 'Nenhuma venda registrada no período.', extra: { columnStyles: { 4: dir, 5: dir, 6: dir, 7: dir }, styles: { fontSize: 7.5, cellPadding: 1.6, textColor: tinta, lineColor: [217, 207, 227], lineWidth: 0.15 } } });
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
    normTxt, semRepetir, num, dias, chaveMes, rotuloMes, mesAnterior, limitesMes, limitesSemana, periodo, noPeriodo,
    TIPOS, ESTOQUES, inicioDoCarro, movimento, movimentosIniciais, vendasEfetivas, ordenar,
    resumo, porMes, ranking, estoqueAtual, variacao, textoFechamento, indicadores, criarRelatorio, gerarPlanilha, gerarPDF
  };
})(typeof window !== 'undefined' ? window : globalThis);
