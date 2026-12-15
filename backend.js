/*
  CARRU Anúncios · Backend da DEMONSTRAÇÃO (substitui o backend.js na versão pública).
  Sem Supabase e sem servidor: os dados são fictícios e ficam só no navegador (localStorage).
  Oferece ao app a mesma interface do backend real: window.claude.use('db' | 'user' | 'assets' | 'sample' | 'dictation').
*/
(function () {
  'use strict';
  const CHAVE = 'carru-demo-v6';   // mude a versão quando os dados de exemplo mudarem (todo mundo recebe os novos)
  const dia = 864e5, agora = Date.now();
  const iso = d => new Date(agora - d * dia).toISOString();

  // ---------- Dados de exemplo (fictícios) ----------
  function semente() {
    const docs = {};
    let n = 0;
    const carro = c => { docs['carros/demo' + (++n)] = Object.assign({ fotos: [], textos: {}, historico: [], historicoPreco: [], margemModo: 'auto', tags: [], pontosFortes: [], problemas: [] }, c); };
    // Repasse disponível
    carro({ marca: 'Toyota', modelo: 'Corolla Cross', versao: 'XRX Híbrido', ano: '2021/22', km: 75000, cor: 'Branco', cambio: 'Automático', combustivel: 'Híbrido', cidade: 'Serra', estoque: 'repasse', fipe: 139000, preco: 128000, custo: 121000, status: 'disponivel', estadoGeral: 'otimo', criadoEm: iso(9), tags: ['Garantia Toyota'], pontosFortes: ['Garantia de fábrica até 2031', 'Revisões na Toyota', 'Teto solar'], textos: { paragrafo: 'Carro muito novo, com pneus ainda com os pelinhos. Todas as revisões feitas na Toyota e garantia de fábrica até 2031.' } });
    carro({ marca: 'Volkswagen', modelo: 'T-Cross', versao: '200 TSI', ano: '2023/24', km: 71000, cor: 'Preto', cambio: 'Automático', combustivel: 'Flex', cidade: 'Vitória', estoque: 'repasse', fipe: 103700, preco: 92990, custo: 88000, status: 'disponivel', estadoGeral: 'bom', criadoEm: iso(6), textos: { paragrafo: 'Comprado do showroom de concessionária, procedência comprovada. Estrutura impecável e mecânica em dia.' } });
    carro({ marca: 'Jeep', modelo: 'Compass', versao: 'Limited S', ano: '2022', km: 52000, cor: 'Cinza', cambio: 'Automático', combustivel: 'Flex', cidade: 'Serra', estoque: 'repasse', fipe: 148000, preco: 139900, custo: 131000, status: 'reservado', estadoGeral: 'bom', criadoEm: iso(4), obsInterna: 'Reservado para o cliente Marcos até sexta. Chave reserva na gaveta da recepção.', textos: { paragrafo: 'Som Beats original, porta-malas elétrico, manual e chave reserva. Pequenos sinais de uso no para-choque.' } });
    carro({ marca: 'Hyundai', modelo: 'HB20', versao: 'Comfort 1.0', ano: '2020', km: 61000, cor: 'Prata', cambio: 'Mecânico', combustivel: 'Flex', cidade: 'Cariacica', estoque: 'repasse', fipe: 62000, preco: 55900, custo: 51500, status: 'disponivel', estadoGeral: 'bom', criadoEm: iso(18), reduzirRestante: 2, historicoPreco: [{ de: null, para: 58900, em: iso(18) }, { de: 58900, para: 55900, em: iso(3) }], textos: { paragrafo: 'Econômico e bem cuidado, pneus bons. Um risco leve na porta traseira.' } });
    carro({ marca: 'Peugeot', modelo: '408', versao: 'Allure', ano: '2014', km: 79000, cor: 'Prata', cambio: 'Mecânico', combustivel: 'Flex', cidade: 'Serra', estoque: 'repasse', fipe: 37900, preco: 29900, custo: 26000, status: 'disponivel', estadoGeral: 'bom', criadoEm: iso(74), textos: { paragrafo: 'Proprietário investiu na parte superior do motor há 6 meses. Pequenos detalhes nos para-choques e rasgos pequenos nos bancos dianteiros.' } });
    carro({ marca: 'Chevrolet', modelo: 'Onix', versao: 'LT 1.0 Turbo', ano: '2022', km: 38000, cor: 'Vermelho', cambio: 'Automático', combustivel: 'Flex', cidade: 'Vila Velha', estoque: 'repasse', fipe: 84000, preco: 76900, custo: 71000, status: 'disponivel', estadoGeral: 'otimo', criadoEm: iso(2), textos: { paragrafo: 'Único dono, todas as revisões na concessionária. Sem detalhes.' } });
    // Motos (o mesmo estoque, com tipo 'moto')
    carro({ tipo: 'moto', marca: 'Honda', modelo: 'CG 160', versao: 'Titan', ano: '2021', km: 25000, cor: 'Vermelha', cambio: 'Mecânico', combustivel: 'Flex', cidade: 'Serra', estoque: 'repasse', fipe: 15200, preco: 12900, custo: 11500, status: 'disponivel', estadoGeral: 'bom', criadoEm: iso(6), textos: { paragrafo: 'Motor perfeito, nunca abriu. Pneus bons, relação nova. Um amassadinho leve no tanque.' } });
    carro({ tipo: 'moto', marca: 'Yamaha', modelo: 'Fazer', versao: 'FZ25 ABS', ano: '2023', km: 9000, cor: 'Azul', cambio: 'Mecânico', combustivel: 'Gasolina', cidade: 'Vitória', estoque: 'loja', fipe: 22500, preco: 21490, custo: 19500, status: 'disponivel', criadoEm: iso(9), pontosFortes: ['Único dono', 'Revisões na concessionária', 'Freio ABS'] });
    // Loja disponível
    carro({ marca: 'GWM', modelo: 'Haval H6', versao: 'PHEV 19 Híbrido Plugin', ano: '2024/25', km: 33000, cor: 'Preto', cambio: 'Automático', combustivel: 'Híbrido', cidade: 'Vitória', estoque: 'loja', fipe: 192990, preco: 188990, promoDe: 192990, custo: 180000, status: 'disponivel', criadoEm: iso(12), pontosFortes: ['Único dono', 'Revisões na concessionária', 'Garantia de fábrica'], fichaConferida: true });
    carro({ marca: 'Volkswagen', modelo: 'Taos', versao: 'Highline 1.4 250 TSI', ano: '2024', km: 28000, cor: 'Branco', cambio: 'Automático', combustivel: 'Flex', cidade: 'Serra', estoque: 'loja', fipe: 179000, preco: 172900, custo: 162000, status: 'disponivel', criadoEm: iso(7), pontosFortes: ['Único dono', 'Teto solar panorâmico', 'Pneus novos'] });
    carro({ marca: 'Volkswagen', modelo: 'Nivus', versao: 'Comfortline 200 TSI', ano: '2021', km: 44500, cor: 'Azul', cambio: 'Automático', combustivel: 'Flex', cidade: 'Serra', estoque: 'loja', fipe: 95500, preco: 91990, promoDe: 94990, custo: 85000, status: 'disponivel', criadoEm: iso(21), pontosFortes: ['4 pneus novos', 'Menor km do estado'] });
    carro({ marca: 'Fiat', modelo: 'Argo', versao: 'Drive 1.0', ano: '2021', km: 30000, cor: 'Branco', cambio: 'Mecânico', combustivel: 'Flex', cidade: 'Serra', estoque: 'loja', fipe: 74000, preco: 69900, custo: 64000, status: 'disponivel', criadoEm: iso(15), pontosFortes: ['Único dono', 'Revisões na concessionária'] });
    // Combo de exemplo: dois carros que só vendem junto (aparecem só na aba Combos)
    carro({ marca: 'Ford', modelo: 'Fiesta', versao: 'SE 1.0', ano: '2014', km: 90000, cor: 'Prata', cambio: 'Mecânico', combustivel: 'Flex', cidade: 'Serra', estoque: 'repasse', soCombo: true, fipe: 32000, preco: 28000, status: 'disponivel', estadoGeral: 'bom', criadoEm: iso(5), textos: { paragrafo: 'Carro pronto, sem detalhe para fazer. Pneus bons.' } });
    const fiesta = 'demo' + n;
    carro({ marca: 'Fiat', modelo: 'Palio Weekend', versao: 'Trekking 1.8', ano: '2009', km: 140000, cor: 'Preto', cambio: 'Mecânico', combustivel: 'Flex', cidade: 'Serra', estoque: 'repasse', soCombo: true, fipe: 24000, preco: 21000, status: 'disponivel', estadoGeral: 'regular', criadoEm: iso(5), textos: { paragrafo: 'Mecânica boa, alguns detalhes de lataria. Documento em dia.' } });
    docs['combos/demo-combo1'] = { titulo: 'CARROS BARATOS', valor: 46000, ids: [fiesta, 'demo' + n], status: 'aberto', criadoEm: iso(5), atualizadoEm: iso(5) };
    // Vendidos nos últimos meses (alimentam os relatórios)
    const vendidos = [
      ['Honda', 'Civic', 'EXL 2.0', '2018', 'repasse', 98000, 85000, 79000, 83000, 40, 8],
      ['Toyota', 'Corolla', 'XEi 2.0', '2019', 'loja', 105000, 99900, 88000, 97000, 70, 38],
      ['Renault', 'Kwid', 'Zen 1.0', '2021', 'repasse', 48000, 42900, 39000, 42000, 52, 46],
      ['Hyundai', 'Creta', 'Limited 1.0 Turbo', '2022', 'loja', 118000, 112900, 103000, 111000, 85, 61],
      ['Fiat', 'Toro', 'Freedom 1.8', '2020', 'repasse', 96000, 87900, 82000, 86500, 101, 72],
      ['Volkswagen', 'Polo', 'Highline 200 TSI', '2021', 'loja', 89000, 84900, 77000, 83500, 118, 95],
      ['Chevrolet', 'Tracker', 'Premier 1.2 Turbo', '2022', 'loja', 124000, 118900, 108000, 116000, 140, 110],
      ['Nissan', 'Kicks', 'SV 1.6', '2020', 'repasse', 82000, 74900, 69500, 73800, 155, 128],
      ['Jeep', 'Renegade', 'Longitude 1.8', '2019', 'repasse', 79000, 71900, 66000, 70500, 170, 141],
      ['Toyota', 'Yaris', 'XL 1.5', '2021', 'loja', 86000, 82900, 75000, 81500, 190, 160],
      ['Ford', 'Ka', 'SE 1.0', '2019', 'repasse', 46000, 39900, 36000, 39000, 205, 182],
      ['Honda', 'HR-V', 'EXL 1.8', '2019', 'loja', 112000, 106900, 97000, 105000, 228, 199],
      ['Fiat', 'Mobi', 'Like 1.0', '2022', 'repasse', 52000, 46900, 43000, 46000, 240, 216],
      ['Volkswagen', 'Virtus', 'Comfortline 200 TSI', '2021', 'loja', 94000, 89900, 82000, 88000, 262, 235]
    ];
    for (const [marca, modelo, versao, ano, estoque, fipe, preco, custo, valorVenda, entrou, vendeu] of vendidos)
      carro({ marca, modelo, versao, ano, km: 40000 + (n * 3700) % 50000, cor: 'Prata', cambio: 'Automático', combustivel: 'Flex', cidade: 'Serra', estoque, fipe, preco, custo, valorVenda, status: 'vendido', estadoGeral: 'bom', criadoEm: iso(entrou), vendidoEm: iso(vendeu) });
    // Consultorias de exemplo (Loja / Catálogo → Consultorias): uma procurando, uma negociando e uma fechada
    docs['consultorias/demo-cons1'] = { status: 'procurando', cliente: { tipo: 'PF', nome: 'Bruno Exemplo', telefone: '(27) 90000-0001' }, procura: 'Sedã econômico, câmbio manual, para trabalhar', valorMax: 50000, carro: {}, criadoEm: iso(2), atualizadoEm: iso(2), historico: [{ em: iso(2), texto: 'Consultoria aberta' }] };
    docs['consultorias/demo-cons2'] = { status: 'negociando', cliente: { tipo: 'PF', nome: 'Ana Exemplo', telefone: '(27) 90000-0002' }, procura: 'SUV automático até 2021, para a família', valorMax: 110000,
      carro: { marca: 'Hyundai', modelo: 'Creta', versao: 'Pulse 1.6', ano: '2020', km: 58000, cor: 'Branco', cambio: 'Automático', combustivel: 'Flex', valor: 98000, fipe: 101500,
        texto: 'Carro muito conservado, com um dono só e as revisões feitas na concessionária. Os pneus estão bons e o interior está bem cuidado. Tem um risquinho no para-choque traseiro, nada que atrapalhe.' },
      fornecedor: { tipo: 'PJ', nome: 'Loja Exemplo Veículos', telefone: '(27) 90000-0003', responsavel: 'Carlos' },
      opcoes: [
        { id: 'op-1', carro: { marca: 'Hyundai', modelo: 'Creta', versao: 'Pulse 1.6', ano: '2020', km: 58000, cor: 'Branco', cambio: 'Automático', combustivel: 'Flex', valor: 98000, fipe: 101500,
          texto: 'Carro muito conservado, com um dono só e as revisões feitas na concessionária. Os pneus estão bons e o interior está bem cuidado. Tem um risquinho no para-choque traseiro, nada que atrapalhe.' },
          fornecedor: { tipo: 'PJ', nome: 'Loja Exemplo Veículos', telefone: '(27) 90000-0003', responsavel: 'Carlos' } },
        { id: 'op-2', carro: { marca: 'Jeep', modelo: 'Renegade', versao: 'Longitude 1.8', ano: '2019', km: 71000, cor: 'Cinza', cambio: 'Automático', combustivel: 'Flex', valor: 92000, fipe: 94800,
          texto: 'Bem rodado de estrada, motor e câmbio sem barulho nenhum. Bancos de couro em bom estado. Os pneus da frente vão precisar de troca em breve.' },
          fornecedor: { tipo: 'PF', nome: 'Particular Exemplo 2', telefone: '(27) 90000-0006' } }
      ], comissaoCliente: 1500, comissaoFornecedor: 1000, criadoEm: iso(6), atualizadoEm: iso(1), historico: [{ em: iso(6), texto: 'Consultoria aberta' }] };
    docs['consultorias/demo-cons3'] = { status: 'fechada', fechadaEm: iso(20), cliente: { tipo: 'PF', nome: 'Carla Exemplo', telefone: '(27) 90000-0004' }, procura: 'Corolla automático', carro: { marca: 'Toyota', modelo: 'Corolla', versao: 'GLi 2.0', ano: '2019', km: 70000, cor: 'Prata', cambio: 'Automático', combustivel: 'Flex', valor: 92000 },
      fornecedor: { tipo: 'PF', nome: 'Particular Exemplo', telefone: '(27) 90000-0005' }, comissaoCliente: 2000, gastos: 150, comissaoDestinos: [{ contaId: 'pf', nome: 'Pessoa Física', tipo: 'PF', valor: 2000 }], criadoEm: iso(35), atualizadoEm: iso(20), historico: [] };
    docs['movimentos/consultoria-demo-cons3-a'] = { tipo: 'consultoria', em: iso(20), carroId: 'demo-cons3', consultoriaId: 'demo-cons3', carro: 'Toyota Corolla', marca: 'Toyota', modelo: 'Corolla', versao: 'GLi 2.0', ano: '2019', km: 70000, cor: 'Prata', cambio: 'Automático', combustivel: 'Flex',
      estoque: 'consultoria', tipoVeiculo: 'carro', clienteId: '', cliente: 'Carla Exemplo', fornecedorId: '', fornecedor: 'Particular Exemplo', fornecedorTipo: 'PF', entradaEm: iso(35),
      valorVenda: 92000, comissaoCliente: 2000, comissaoFornecedor: null, comissao: 2000, gastos: 150, destinos: [{ contaId: 'pf', nome: 'Pessoa Física', tipo: 'PF', valor: 2000 }], lucro: 1850, diasAteFechar: 15 };
    docs['config/geral'] = {};
    return docs;
  }

  // ---------- Armazenamento no navegador ----------
  let docs;
  try { docs = JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { docs = null; }
  if (!docs) docs = semente();
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(docs)); } catch {} };
  salvar();
  window.CARRU_DEMO_RESET = () => { localStorage.removeItem(CHAVE); Object.keys(localStorage).filter(k => k.startsWith('carru-')).forEach(k => localStorage.removeItem(k)); location.reload(); };

  const ouvintes = new Set();
  const avisa = () => setTimeout(() => ouvintes.forEach(f => f()), 0);
  const col = p => p.split('/').slice(0, -1).join('/');
  const copia = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const snapDoc = p => ({ id: p.split('/').pop(), exists: p in docs, data: () => copia(docs[p]), metadata: { fromCache: false } });
  const mesclar = (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' ? mesclar(o[k], b[k]) : b[k]; return o; };
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const docRef = p => ({
    id: p.split('/').pop(), path: p,
    async get() { return snapDoc(p); },
    async set(d) { docs[p] = copia(d); salvar(); avisa(); },
    async update(d) { if (!(p in docs)) throw { code: 'invalid_argument' }; docs[p] = mesclar(docs[p], copia(d)); salvar(); avisa(); },
    async delete() { delete docs[p]; salvar(); avisa(); },
    onSnapshot(next) { const f = () => next(snapDoc(p)); ouvintes.add(f); f(); return () => ouvintes.delete(f); },
    collection(sub) { return colRef(p + '/' + sub); }
  });
  const colRef = c => ({
    path: c,
    doc(id) { return docRef(c + '/' + (id || novoId())); },
    async add(d) { const r = docRef(c + '/' + novoId()); await r.set(d); return r; },
    onSnapshot(next) { const f = () => { const ds = Object.keys(docs).filter(k => col(k) === c).map(snapDoc); next({ docs: ds, size: ds.length, empty: !ds.length, metadata: { fromCache: false }, docChanges: () => [] }); }; ouvintes.add(f); f(); return () => ouvintes.delete(f); }
  });

  // Fotos: na demonstração, guardadas como imagem embutida no navegador
  const fotos = {};
  const videosDemo = {};
  window.CARRU_VIDEO_URL = id => videosDemo[id] || '';
  window.CARRU_FOTO_URL = id => fotos[id] || docs['fotos/' + id]?.url || '';
  const assets = {
    async upload(blob) {
      const url = await new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = erro; r.readAsDataURL(blob); });
      const id = novoId() + '.jpg'; fotos[id] = url; docs['fotos/' + id] = { url }; salvar();
      return { id, url, sizeBytes: blob.size, contentType: 'image/jpeg' };
    },
    async delete(id) { delete fotos[id]; delete docs['fotos/' + id]; salvar(); return { deleted: true }; },
    // Na demonstração o vídeo fica só na memória (some ao recarregar a página)
    novoIdVideo() { return novoId() + '.mp4'; },
    async uploadVideo(blob, aoProgresso, idPronto) { const id = idPronto || novoId() + '.mp4'; videosDemo[id] = URL.createObjectURL(blob); if (aoProgresso) aoProgresso(1, 1, blob.size); return { id, url: videosDemo[id] }; },
    async deleteVideo(id) { delete videosDemo[id]; return { deleted: true }; },
    // Na demonstração o original fica só na memória (some ao recarregar a página)
    async uploadOriginal(file) { const id = novoId() + '.jpg'; videosDemo['o:' + id] = file; return { id }; },
    async baixarOriginal(id) { const b = videosDemo['o:' + id]; if (!b) throw new Error('sem original'); return b; },
    async deleteOriginal(id) { delete videosDemo['o:' + id]; return { deleted: true }; },
    // Na demonstração o espaço é fictício
    async list() { return { assets: [], usage: { bytes: 318767104, maxBytes: 1073741824, porPasta: { fotos: 41943040, videos: 199229440, originais: 77594624 } } }; },
    async soltos() { return []; },
    r2Ativo: () => false,
    async apagarSoltos() { return { apagados: 0 }; }
  };

  window.CARRU_EMAIL = () => 'demonstracao@carru.app';
  window.CARRU_LOGOUT = async () => window.CARRU_DEMO_RESET();
  const caps = { db: { doc: docRef, collection: colRef }, user: { async confirmarSenha(s) { return !!String(s || '').trim(); }, async canEdit() { return true; }, async id() { return 'demo'; }, async me() { return { id: 'demo', email: 'demonstracao@carru.app' }; } }, assets, sample: null, dictation: null };
  window.claude = { async use(nome) { return caps[nome] || null; } };
})();
