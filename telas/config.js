// CARRU Anúncios · Tela: Configurações.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Tela: Configurações ----------
function vConfig() {
  const f = { ...S.cfg };
  const inp = (k, label, area, hint) => h('div', { class: 'field' }, h('label', { for: 'c-' + k }, label),
    area ? h('textarea', { id: 'c-' + k, rows: 3, value: f[k], disabled: S.admin ? null : true, oninput: e => { f[k] = e.target.value; } })
         : h('input', { id: 'c-' + k, type: 'text', value: f[k], disabled: S.admin ? null : true, oninput: e => { f[k] = e.target.value; } }),
    hint ? h('div', { class: 'muted small' }, hint) : null);
  const ativos = [...S.cars.values()].filter(ativo);
  const nFotos = ativos.reduce((a, c) => a + (c.fotos || []).length, 0);
  const uso = h('div', { class: 'stack' }, h('div', { class: 'muted small' }, `${ativos.length} carros no estoque · ${nFotos} fotos`), cartaoEspaco());
  // (o espaço usado aparece em cartaoEspaco, logo abaixo)
  return h('div', { class: 'stack' },
    h('h1', null, 'Configurações'),
    !S.admin ? h('div', { class: 'notice info' }, 'Só o administrador pode alterar as configurações.') : null,
    // Aparência: vale só para este aparelho e não precisa salvar (js/tema.js)
    window.CARRU_TEMA ? h('section', { class: 'card stack' }, h('h3', null, 'Aparência'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Tema do app' },
        ...[['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([v, l]) =>
          h('button', { type: 'button', 'aria-pressed': String(window.CARRU_TEMA.escolha() === v), onclick: () => { window.CARRU_TEMA.definir(v); render(); } }, l))),
      h('div', { class: 'muted small' }, 'Automático segue o tema do celular ou do computador. A escolha vale só para este aparelho. O botão de sol/lua no topo também troca o tema.')) : null,
    secaoIA(),
    h('section', { class: 'card stack' }, h('h3', null, 'Margem'),
      h('div', { class: 'grid2' },
        inp('margemMin', 'Margem mínima para sugerir (% abaixo da FIPE)', false, 'Com o carro em estado ótimo ou bom.'),
        inp('margemAlta', 'Margem alta (%)', false, 'Acima disso a margem aparece mesmo com o carro em estado regular ou ruim.'))),
    secaoContas(f),
    h('section', { class: 'card stack' }, h('h3', null, 'Repasse'),
      inp('aviso', 'Aviso de repasse (em itálico no fim dos textos)', true),
      inp('listaAbertura', 'Abertura da lista'), inp('listaChamada', 'Chamada da lista'), inp('listaFecho', 'Fechamento da lista', true),
      inp('comboFecho', 'Frase de fechamento do combo', true)),
    h('section', { class: 'card stack' }, h('h3', null, 'Loja (catálogo e Instagram)'),
      h('div', { class: 'grid2' }, inp('vendedor', 'Vendedor de contato'), inp('telefone', 'Telefone')),
      inp('lojaRodape', 'Rodapé da loja', true), inp('assinatura', 'Assinatura')),
    // Modelos reais de texto que a IA imita no catálogo e no Instagram (padrão em js/modelos-texto.js)
    (() => {
      // Caixa de tamanho fixo, com rolagem por dentro (o texto dos modelos é longo)
      const contar = v => String(v || '').split(/^\s*-{5,}\s*$/m).filter(x => x.trim()).length;
      const qtd = h('span', { class: 'small muted' });
      const ajusta = () => { const n = contar(ta.value); qtd.textContent = n ? `${n} ${n === 1 ? 'modelo' : 'modelos'} salvos` : 'Nenhum modelo'; };
      const ta = h('textarea', { id: 'c-modelosLoja', value: f.modelosLoja || '', disabled: S.admin ? null : true, 'aria-label': 'Modelos de texto da loja',
        style: 'height:min(320px, 45vh);min-height:160px;overflow-y:auto;resize:vertical;font-size:max(16px, .92em)',
        oninput: e => { f.modelosLoja = e.target.value; ajusta(); } });
      ajusta();
      return h('section', { class: 'card stack' }, h('h3', null, 'Modelos de texto da loja (para a IA)'),
        h('div', { class: 'muted small' }, 'A IA escreve o catálogo e o Instagram imitando estes anúncios reais. Cole aqui os textos que vocês gostam, separando um do outro com uma linha só com -----. Use {{PRECO}} e {{FIPE}} no lugar dos valores. Comece um modelo com [MODELO OPORTUNIDADE] para o formato de preço especial.'),
        h('div', { class: 'field' }, ta), qtd,
        S.admin ? h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => { f.modelosLoja = MODELOS_LOJA_PADRAO; ta.value = f.modelosLoja; ajusta(); toast('Modelos padrão restaurados. Toque em Salvar configurações.'); } }, 'Restaurar modelos padrão')) : null);
    })(),
    S.admin ? h('div', { class: 'actions end' },
      h('button', { class: 'btn', onclick: () => { S.cfg = { ...S.cfg }; render(); } }, 'Descartar mudanças'),
      h('button', { class: 'btn primary', onclick: async () => {
        const m = parseNum(f.margemMin); if (m == null || m < 0 || m > 100) { toast('Margem mínima deve ser um número de 0 a 100'); return; }
        f.margemMin = m;
        const ma = parseNum(f.margemAlta); if (ma == null || ma <= 0 || ma > 100) { toast('Margem alta deve ser um número de 1 a 100'); return; }
        f.margemAlta = ma;
        const erroContas = validarContas(f.contas); if (erroContas) { toast(erroContas); return; }
        try { await S.db.doc('config/geral').set(f); toast('Configurações salvas'); } catch (e) { toast(dbErro(e)); }
      } }, 'Salvar configurações')) : null,
    h('section', { class: 'card stack' }, h('h3', null, 'Uso e espaço'), uso),
    (() => {
      let ult = null; try { ult = localStorage.getItem(ULT_BACKUP); } catch {}
      const d = ult ? Math.floor((Date.now() - Date.parse(ult)) / 864e5) : null;
      return h('section', { class: 'card stack' }, h('h3', null, 'Backup'),
        h('div', { class: 'small muted' }, 'Baixa um arquivo com todos os carros (inclusive vendidos e na lixeira), combos, configurações, movimentações e relatórios. Guarde no Google Drive ou no computador. As fotos continuam no Supabase.'),
        h('div', { class: 'notice ' + (d == null || d > 30 ? 'warn' : 'good') }, d == null ? 'Nenhum backup feito neste aparelho ainda.' : d === 0 ? 'Último backup: hoje.' : `Último backup: há ${d} ${d === 1 ? 'dia' : 'dias'}` + (d > 30 ? '. Recomendado fazer um por mês.' : '.')),
        h('div', { class: 'actions' },
          h('button', { class: 'btn primary', onclick: () => { baixarBackup(); render(); } }, 'Baixar backup'),
          S.admin ? h('button', { class: 'btn', onclick: restaurarBackup }, 'Restaurar de um arquivo') : null),
        h('div', { class: 'small muted' }, 'Restaurar só adiciona o que estiver faltando. Nada que já existe no app é apagado ou alterado.'),
        h('div', { class: 'small muted' }, h('a', { href: 'testes.html', target: '_blank', rel: 'noopener' }, 'Rodar testes automáticos do app ↗')));
    })(),
    window.CARRU_LOGOUT ? h('section', { class: 'card stack' }, h('h3', null, 'Conta'),
      h('div', { class: 'muted small' }, 'Conectado como ' + (window.CARRU_EMAIL ? window.CARRU_EMAIL() : '')),
      h('div', { class: 'actions' }, h('button', { class: 'btn danger', onclick: () => window.CARRU_LOGOUT() }, 'Sair da conta'))) : null);
}

// ---------- Contas da comissão (PF / PJ) ----------
// Edita f.contas (cópia das configurações); grava junto com "Salvar configurações".
function secaoContas(f) {
  f.contas = JSON.parse(JSON.stringify(contasComissao())).map(x => Object.assign({ pct: 0 }, x));
  const corpo = h('div', { class: 'stack' });
  const desenhar = () => {
    const totPct = f.contas.reduce((a, x) => a + (parseNum(x.pct) || 0), 0);
    fill(corpo,
      f.contas.map((x, i) => h('div', { class: 'conta-linha' },
        h('div', { class: 'field' }, h('label', { for: 'ct-nome-' + i }, 'Nome da conta'),
          h('input', { id: 'ct-nome-' + i, type: 'text', value: x.nome, placeholder: 'Ex.: PJ CARRU · Itaú', disabled: S.admin ? null : true, oninput: e => { x.nome = e.target.value; } })),
        h('div', { class: 'field' }, h('label', { for: 'ct-tipo-' + i }, 'Tipo'),
          h('select', { id: 'ct-tipo-' + i, disabled: S.admin ? null : true, onchange: e => { x.tipo = e.target.value; } },
            Object.entries(RG.TIPOS_CONTA).map(([v, l]) => h('option', { value: v, selected: x.tipo === v ? 'selected' : null }, `${v} · ${l}`)))),
        h('div', { class: 'field' }, h('label', { for: 'ct-pct-' + i }, 'Divisão padrão (%)'),
          h('input', { id: 'ct-pct-' + i, type: 'text', inputmode: 'decimal', value: parseNum(x.pct) ? String(x.pct).replace('.', ',') : '', placeholder: '0', disabled: S.admin ? null : true,
            oninput: e => { const v = parseFloat(String(e.target.value).replace(',', '.')); x.pct = isFinite(v) ? v : 0; aviso.textContent = textoPct(); } })),
        S.admin && f.contas.length > 1 ? h('button', { class: 'btn danger', type: 'button', 'aria-label': 'Remover conta ' + (x.nome || ''), onclick: () => { f.contas.splice(i, 1); desenhar(); } }, 'Remover') : h('span'))),
      aviso,
      S.admin ? h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => { f.contas.push({ id: 'c' + Date.now().toString(36), nome: '', tipo: 'PJ', pct: 0 }); desenhar(); } }, '+ Adicionar conta')) : null);
    aviso.textContent = textoPct(totPct);
  };
  const textoPct = () => {
    const t = f.contas.reduce((a, x) => a + (parseNum(x.pct) || 0), 0);
    return t === 0 ? 'Sem divisão padrão: na venda você digita quanto vai para cada conta.'
      : t === 100 ? 'Divisão padrão: 100% da comissão já vem dividida na venda (dá para mudar na hora).'
      : t < 100 ? `Divisão padrão soma ${String(t).replace('.', ',')}%. O resto fica para preencher na venda.`
      : `A divisão padrão soma ${String(t).replace('.', ',')}%, passou de 100%. Ajuste antes de salvar.`;
  };
  const aviso = h('div', { class: 'notice info small' });
  desenhar();
  return h('section', { class: 'card stack' }, h('h3', null, 'Contas da comissão (PF / PJ)'),
    h('div', { class: 'muted small' }, 'Para onde vai a comissão de cada venda. Na venda, você diz quanto vai para cada conta; a divisão padrão já preenche os valores. Renomear uma conta não muda os totais que ela já tem nos relatórios.'),
    corpo);
}
function validarContas(contas) {
  if (!Array.isArray(contas) || !contas.length) return 'Cadastre pelo menos uma conta da comissão';
  if (contas.some(x => !String(x.nome || '').trim())) return 'Dê um nome para cada conta da comissão';
  const t = contas.reduce((a, x) => a + (parseNum(x.pct) || 0), 0);
  if (t > 100) return 'A divisão padrão das contas passou de 100%';
  contas.forEach(x => { x.nome = String(x.nome).trim(); x.pct = Math.max(0, Number(x.pct) || 0); });
  return null;
}

// IA: qual modelo respondeu por último neste aparelho e o estado das chaves no servidor (GET /api/ia)
function secaoIA() {
  if (window.CARRU_DEMO_RESET) return null;   // demonstração pública: não tem servidor nem IA
  let ult = null; try { ult = JSON.parse(localStorage.getItem('carru-ultima-ia') || 'null'); } catch {}
  const estado = h('div', { class: 'small muted' }, 'Conferindo o servidor...');
  fetch('/api/ia').then(r => r.json()).then(j => {
    const cl = j.claude || {}, ge = j.gemini || {};
    estado.textContent = `Principal: ${j.principal === 'claude' ? 'Claude Haiku 5.5' : 'Gemini'} · Claude: ${cl.chave === 'ok' ? 'chave ok' : cl.chave || '?'} · Gemini (reserva): ${ge.chave === 'ok' ? 'chave ok' : ge.chave || '?'}`;
  }).catch(() => { estado.textContent = 'Não consegui conferir o servidor agora.'; });
  const nomeModelo = m => /^claude/.test(m) ? 'Claude Haiku 5.5' : /^gemini/.test(m) ? 'Gemini (' + m + ')' : m || '?';
  return h('section', { class: 'card stack' }, h('h3', null, 'IA'),
    estado,
    ult ? h('div', { class: 'notice ' + (ult.falhaClaude ? 'warn' : 'good') },
      `Última resposta neste aparelho: ${nomeModelo(ult.modelo)}, em ${new Date(ult.em).toLocaleString('pt-BR')}.`,
      ult.falhaClaude ? h('div', { class: 'small' }, 'O Claude falhou e o Gemini respondeu. Motivo: ' + ult.falhaClaude) : null)
      : h('div', { class: 'small muted' }, 'Ainda não houve resposta da IA neste aparelho desde esta atualização.'));
}

// Registro da tela
TELAS.config = vConfig;

// ---------- Espaço de fotos e vídeos (plano grátis do Supabase: 1 GB) ----------
const ESPACO_AVISO = 0.8, ORIGINAIS_DIAS = 90;
const mbTxt = b => b >= 1073741824 ? (b / 1073741824).toFixed(2).replace('.', ',') + ' GB' : Math.round(b / 1048576) + ' MB';
// Busca o uso (no máximo a cada 10 minutos) e guarda em S.espaco; redesenha a tela quando chega
async function carregarEspaco(forcar) {
  if (!S.assets || !S.assets.list) return null;
  if (!forcar && S.espaco && Date.now() - S.espaco.em < 600000) return S.espaco;
  try { const r = await S.assets.list(); const u = r && r.usage; S.espaco = u && u.maxBytes ? Object.assign({ em: Date.now() }, u) : { em: Date.now(), erro: 'sem_dados' }; }
  catch (e) { S.espaco = { em: Date.now(), erro: (e && e.code) || 'erro' }; }
  // Arquivos soltos (que nenhum carro usa): entram no total, então o aviso explica quanto dá para liberar
  if (!S.espaco.erro && S.assets.soltos) try {
    const l = await S.assets.soltos();
    S.espaco.soltos = { lista: l, bytes: l.reduce((a, x) => a + (Number(x.s) || 0), 0) };
  } catch (e) { S.espaco.soltosErro = (e && e.code) || 'erro'; }
  return S.espaco;
}
// Limite do plano escolhido em Configurações (padrão 1 GB, plano grátis) e porcentagem sempre de 0 a 100
const limiteEspaco = () => { const g = Number(S.cfg && S.cfg.espacoGB); return (g > 0 ? g : 1) * 1073741824; };
const pctEspaco = () => S.espaco && !S.espaco.erro ? Math.max(0, Math.min(100, Math.round((Number(S.espaco.bytes) || 0) / limiteEspaco() * 100))) : 0;
const espacoEstourado = () => !!(S.espaco && !S.espaco.erro && S.espaco.bytes >= limiteEspaco());
const espacoCheio = () => !!(S.espaco && !S.espaco.erro && S.espaco.maxBytes && S.espaco.bytes / limiteEspaco() >= ESPACO_AVISO);
async function salvarPlanoEspaco(g) {
  try { await S.db.doc('config/geral').set({ ...S.cfg, espacoGB: g }); S.cfg = { ...S.cfg, espacoGB: g }; toast('Plano salvo'); render(); }
  catch (e) { toast(dbErro(e)); }
}
async function apagarArquivosSoltos() {
  const s = S.espaco && S.espaco.soltos;
  if (!s || !s.lista.length) { toast('Nenhum arquivo solto'); return; }
  if (!await confirmBox('Apagar arquivos soltos?', `${s.lista.length} ${s.lista.length === 1 ? 'arquivo' : 'arquivos'} (${mbTxt(s.bytes)}) que nenhum carro, consultoria ou relatório usa: sobras de envios que não terminaram ou de coisas já apagadas. Os carros não mudam. Não dá para desfazer.`, 'Apagar soltos', true)) return;
  try { const r = await S.assets.apagarSoltos(s.lista); toast(`${r.apagados} ${r.apagados === 1 ? 'arquivo apagado' : 'arquivos apagados'}`); }
  catch (e) { toast(e && e.code === 'sem_permissao_apagar' ? AVISO_PERMISSAO_APAGAR : 'Não consegui apagar agora. Tente de novo.'); }
  await carregarEspaco(true); render();
}
const AVISO_PERMISSAO_APAGAR = 'O Supabase não deixou apagar. Rode de novo o supabase/setup.sql no SQL Editor do Supabase e tente outra vez.';
// Leva vídeos e fotos originais do Supabase (1 GB grátis) para o Cloudflare R2 (10 GB grátis)
let movendoR2 = null;
const textoMovendoR2 = () => `Movendo para o Cloudflare: ${movendoR2.feitos} de ${movendoR2.total} arquivos (${mbTxt(movendoR2.bytes)} de ${mbTxt(movendoR2.totalBytes)}). Deixe esta tela aberta.`;
async function moverMidiaParaR2() {
  if (movendoR2) return;
  if (!await confirmBox('Mover para o Cloudflare?', 'Os vídeos e as fotos originais vão para o Cloudflare R2 (10 GB grátis) e saem do Supabase. Os carros não mudam e os vídeos continuam tocando durante a mudança. Deixe esta tela aberta até terminar; se fechar, é só tocar de novo depois que ele continua.', 'Mover')) return;
  movendoR2 = { feitos: 0, total: 0, bytes: 0, totalBytes: 0 }; render();
  try {
    const r = await S.assets.moverParaR2((feitos, total, bytes, totalBytes) => {
      movendoR2 = { feitos, total, bytes, totalBytes };
      const el = document.getElementById('progresso-r2'); if (el) el.textContent = textoMovendoR2();
    });
    toast(!r.total ? 'Nada para mover' : r.naoApagados ? `Copiei para o Cloudflare, mas ${AVISO_PERMISSAO_APAGAR.charAt(0).toLowerCase() + AVISO_PERMISSAO_APAGAR.slice(1)}` : r.falhas ? `${r.movidos} arquivos movidos e ${r.falhas} falharam. Toque de novo para tentar.` : `${r.movidos} arquivos movidos para o Cloudflare`);
  } catch (e) { toast('Não consegui mover agora. Tente de novo.'); }
  movendoR2 = null; await carregarEspaco(true); render();
}
// Carros vendidos há mais de ORIGINAIS_DIAS dias que ainda têm fotos originais guardadas
const vendidosComOriginais = () => [...(S.cars instanceof Map ? S.cars.values() : S.cars || [])].filter(c => c.status === 'vendido' && c.vendidoEm && Date.now() - Date.parse(c.vendidoEm) > ORIGINAIS_DIAS * 864e5 && Object.keys(c.fotosOriginais || {}).length);
async function liberarOriginaisVendidos() {
  const cs = vendidosComOriginais(), n = cs.reduce((a, c) => a + Object.keys(c.fotosOriginais).length, 0);
  if (!cs.length) { toast('Nenhum carro vendido há mais de ' + ORIGINAIS_DIAS + ' dias com fotos originais'); return; }
  if (!await confirmBox('Apagar fotos originais?', `${n} ${n === 1 ? 'foto original' : 'fotos originais'} de ${cs.length} ${cs.length === 1 ? 'carro vendido' : 'carros vendidos'} há mais de ${ORIGINAIS_DIAS} dias. As fotos continuam no app, só que na versão reduzida (o Baixar passa a entregar a reduzida). Não dá para desfazer.`, 'Apagar originais', true)) return;
  let ok = 0;
  for (const c of cs) {
    for (const oid of Object.values(c.fotosOriginais)) { try { await S.assets.deleteOriginal(oid); ok++; } catch {} }
    try { await atualizar(c._id, { fotosOriginais: {} }); } catch (e) { toast(dbErro(e)); return; }
  }
  toast(`${ok} ${ok === 1 ? 'foto original apagada' : 'fotos originais apagadas'}`);
  await carregarEspaco(true); render();
}
// Barra de uso de 0 a 100% (verde, amarela a partir de 80%, vermelha a partir de 90%)
const barraEspaco = (pct, rotulo) => h('div', { role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': rotulo, style: 'height:10px;border-radius:6px;background:var(--line);overflow:hidden' },
  h('div', { style: `height:100%;width:${pct}%;background:${pct >= 90 ? 'var(--bad)' : pct >= ESPACO_AVISO * 100 ? 'var(--warn)' : 'var(--good)'}` }));
function cartaoEspaco() {
  const box = h('div', { class: 'stack' });
  const desenhar = () => {
    const e = S.espaco;
    if (!e) { fill(box, h('div', { class: 'muted small' }, 'Calculando o espaço usado...')); return; }
    if (e.erro) { fill(box, h('div', { class: 'notice info small' }, e.erro === 'sem_funcao_uso' ? 'Para ver o espaço usado, rode de novo o supabase/setup.sql no SQL Editor do Supabase.' : 'Não consegui ver o espaço usado agora.')); return; }
    const pct = pctEspaco(), lim = limiteEspaco(), p = e.porPasta || {};
    const vendidos = vendidosComOriginais();
    // Com o Cloudflare R2 ligado, o Supabase guarda só as fotos do app: cada lugar tem a sua barra
    const r2 = !!(S.assets.r2Ativo && S.assets.r2Ativo()), pctR2 = e.r2 ? Math.max(0, Math.min(100, Math.round(e.r2.bytes / e.r2.maxBytes * 100))) : 0;
    const partes = [['Fotos do app', p.fotos], ['Fotos originais', p.originais], ['Vídeos', p.videos]].filter(([n, b]) => !r2 || n === 'Fotos do app' || b > 0);
    fill(box,
      h('div', { class: 'spread' }, h('b', null, r2 ? `Supabase (fotos do app): ${mbTxt(e.bytes)} de ${mbTxt(lim)}` : `Fotos e vídeos: ${mbTxt(e.bytes)} de ${mbTxt(lim)}`), h('span', { class: 'small muted' }, pct + '%')),
      barraEspaco(pct, r2 ? 'Espaço usado no Supabase' : 'Espaço usado'),
      h('div', { class: 'small muted' }, partes.map(([n, b]) => `${n} ${mbTxt(b || 0)}`).join(' · ')),
      e.r2 ? [
        h('div', { class: 'spread' }, h('b', null, `Cloudflare (vídeos e fotos originais): ${mbTxt(e.r2.bytes)} de ${mbTxt(e.r2.maxBytes)}`), h('span', { class: 'small muted' }, pctR2 + '%')),
        barraEspaco(pctR2, 'Espaço usado no Cloudflare')] : null,
      movendoR2 ? h('div', { class: 'notice info small', id: 'progresso-r2' }, textoMovendoR2())
        : S.admin && S.assets.r2Ativo && S.assets.r2Ativo() && (p.videos || 0) + (p.originais || 0) > 0 ? h('div', { class: 'notice info small spread' },
          h('span', null, h('b', null, `${mbTxt((p.videos || 0) + (p.originais || 0))} de vídeos e fotos originais ainda estão no Supabase.`), ' Leve para o Cloudflare R2 para liberar o espaço do Supabase.'),
          h('button', { class: 'btn', type: 'button', onclick: moverMidiaParaR2 }, 'Mover para o Cloudflare'))
        : S.admin && S.assets.r2Ativo && !S.assets.r2Ativo() ? h('div', { class: 'small muted' }, 'Para ter 10 GB grátis para vídeos, ligue o Cloudflare R2 (passo a passo no manual, em Uso e espaço).') : null,
      e.soltos && e.soltos.bytes ? h('div', { class: 'notice info small spread' },
        h('span', null, h('b', null, `${mbTxt(e.soltos.bytes)} são arquivos soltos`), ' (nenhum carro usa: sobras de envios que não terminaram ou de coisas já apagadas).'),
        S.admin ? h('button', { class: 'btn', type: 'button', onclick: apagarArquivosSoltos }, `Apagar soltos (${e.soltos.lista.length})`) : null)
        : e.soltosErro === 'sem_funcao_soltos' ? h('div', { class: 'small muted' }, 'Para ver arquivos soltos (que nenhum carro usa), rode de novo o supabase/setup.sql no SQL Editor do Supabase.') : null,
      espacoCheio() ? h('div', { class: 'notice ' + (pct >= 90 ? 'bad' : 'warn') }, espacoEstourado() ? `O espaço do plano está cheio: tem ${mbTxt(e.bytes)} guardados e o limite é ${mbTxt(lim)}, então novos envios podem falhar. Se o seu plano for maior, troque abaixo. ` : pct >= 90 ? 'O espaço está quase acabando: logo não vai dar para enviar fotos e vídeos. ' : 'O espaço passou de 80%. ', 'Para liberar: apague as fotos originais de carros vendidos há tempo (botão abaixo), exclua carros da Lixeira ou remova vídeos de carros vendidos.') : null,
      // Com o R2 ligado não faz sentido pagar mais espaço no Supabase: o seletor só aparece se já estiver no Pro
      S.admin && (!r2 || lim > 1073741824) ? h('div', { class: 'field' }, h('label', { for: 'c-espacoGB' }, 'Plano do Supabase (limite de fotos e vídeos)'),
        h('select', { id: 'c-espacoGB', onchange: ev => salvarPlanoEspaco(Number(ev.target.value)) },
          ...[[1, 'Grátis: 1 GB'], [100, 'Pro: 100 GB']].map(([v, l]) => h('option', { value: String(v), selected: lim === v * 1073741824 ? true : null }, l))),
        h('div', { class: 'muted small' }, 'Confira o plano no painel do Supabase (Organization → Billing). A porcentagem usa esse limite.')) : null,
      S.admin && S.assets.deleteOriginal ? h('div', { class: 'actions' },
        h('button', { class: 'btn', disabled: vendidos.length ? null : true, onclick: liberarOriginaisVendidos },
          vendidos.length ? `Apagar originais de vendidos há mais de ${ORIGINAIS_DIAS} dias (${vendidos.length} ${vendidos.length === 1 ? 'carro' : 'carros'})` : `Nenhum vendido há mais de ${ORIGINAIS_DIAS} dias com originais`)) : null);
  };
  const seguro = () => { try { desenhar(); } catch (e) { console.error(e); fill(box, h('div', { class: 'muted small' }, 'Não consegui mostrar o espaço usado agora.')); } };
  seguro();
  carregarEspaco(true).then(() => { if (box.isConnected) seguro(); });
  return box;
}
