// CARRU Anúncios · Tela: Novo / Editar carro.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Arrastar para ordenar (fotos e vídeos do formulário) ----------
// Mouse: clicar e arrastar. Celular: segurar um instante (~0,2 s) e arrastar (um toque rápido continua rolando a tela).
// A foto "flutua" seguindo o dedo; as outras deslizam para abrir espaço (animação FLIP); ao soltar, ela encaixa no lugar.
// Os itens precisam de data-id; ao soltar, aoMudar recebe os ids na nova ordem (só se mudou).
function ordenarArrastando(caixa, aoMudar) {
  let item = null, inicio = null, ativo = false, timer = null, ordemAntes = '', engolirClique = false;
  let fantasma = null, desloc = { x: 0, y: 0 }, ultimo = { x: 0, y: 0 }, quadro = 0, rolagem = 0;
  const ids = () => [...caixa.children].map(el => el.getAttribute('data-id'));
  const parar = () => { clearTimeout(timer); timer = null; };
  const posicoes = () => new Map([...caixa.children].map(el => [el, el.getBoundingClientRect()]));
  // FLIP: depois de trocar a ordem no DOM, cada item sai de onde estava e desliza até o lugar novo
  const animar = antes => {
    for (const el of caixa.children) {
      if (el === item) continue;
      const a = antes.get(el), b = el.getBoundingClientRect();
      if (!a) continue;
      const dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) continue;
      el.style.transition = 'none'; el.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => { el.style.transition = 'transform .18s cubic-bezier(.2,.8,.2,1)'; el.style.transform = ''; });
    }
  };
  const comecar = () => {
    ativo = true; ordemAntes = ids().join('|');
    const r = item.getBoundingClientRect();
    desloc = { x: inicio.x - r.left, y: inicio.y - r.top };
    fantasma = item.cloneNode(true);
    fantasma.classList.add('fantasma');
    Object.assign(fantasma.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: '0', zIndex: '1000', pointerEvents: 'none' });
    document.body.append(fantasma);
    item.classList.add('lugar');
    caixa.classList.add('em-arraste');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch {}
    seguir(inicio.x, inicio.y);
  };
  const seguir = (x, y) => {
    ultimo = { x, y };
    if (quadro) return;
    quadro = requestAnimationFrame(() => {
      quadro = 0;
      if (!fantasma) return;
      fantasma.style.transform = `translate(${ultimo.x - desloc.x - parseFloat(fantasma.style.left)}px, ${ultimo.y - desloc.y - parseFloat(fantasma.style.top)}px) scale(1.06)`;
      reordenar(ultimo.x, ultimo.y);
      // perto da borda de cima/baixo da tela: rola a página devagar
      const borda = 60, h = window.innerHeight;
      rolagem = ultimo.y < borda ? -8 : ultimo.y > h - borda ? 8 : 0;
      if (rolagem) rolar();
    });
  };
  const rolar = () => { if (!ativo || !rolagem) return; window.scrollBy(0, rolagem); requestAnimationFrame(() => { if (rolagem) { reordenar(ultimo.x, ultimo.y); rolar(); } }); };
  const reordenar = (x, y) => {
    // escolhe o item mais perto do dedo (funciona também no espaço entre as fotos)
    let melhor = null, dist = Infinity;
    for (const el of caixa.children) {
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const d = Math.hypot(x - cx, (y - cy) * 1.3);
      if (d < dist) { dist = d; melhor = el; }
    }
    if (!melhor || melhor === item) return;
    const r = melhor.getBoundingClientRect();
    const mesmaLinha = y >= r.top && y <= r.bottom;
    const depois = mesmaLinha ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
    const ref = depois ? melhor.nextSibling : melhor;
    if (ref === item || (depois ? item.previousSibling === melhor : item.nextSibling === melhor)) return;
    const antes = posicoes();
    caixa.insertBefore(item, ref);
    animar(antes);
  };
  const soltar = () => {
    parar(); rolagem = 0;
    const mudou = ativo && ids().join('|') !== ordemAntes;
    if (ativo) engolirClique = true;
    const f = fantasma, it = item;
    ativo = false; item = null; inicio = null; fantasma = null;
    caixa.classList.remove('em-arraste');
    if (!f) { if (it) it.classList.remove('lugar'); return; }
    // encaixa: o fantasma desliza até o lugar final e some
    const r = it.getBoundingClientRect();
    f.style.transition = 'transform .16s ease-out';
    f.style.transform = `translate(${r.left - parseFloat(f.style.left)}px, ${r.top - parseFloat(f.style.top)}px) scale(1)`;
    setTimeout(() => { f.remove(); it.classList.remove('lugar'); if (mudou) aoMudar(ids()); }, 170);
  };
  caixa.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('.ops')) return;
    item = e.target.closest('[data-id]');
    if (!item || item.parentNode !== caixa) { item = null; return; }
    inicio = { x: e.clientX, y: e.clientY, id: e.pointerId, mouse: e.pointerType === 'mouse' };
    engolirClique = false;
    if (!inicio.mouse) timer = setTimeout(() => { if (item) comecar(); }, 200);
  });
  caixa.addEventListener('pointermove', e => {
    if (!item || !inicio || e.pointerId !== inicio.id) return;
    if (!ativo) {
      const dist = Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y);
      if (inicio.mouse && dist > 4) { comecar(); try { caixa.setPointerCapture(e.pointerId); } catch {} }
      else if (!inicio.mouse && dist > 10) { parar(); item = null; inicio = null; return; }   // era rolagem
      else return;
    }
    e.preventDefault();
    seguir(e.clientX, e.clientY);
  });
  // No celular, enquanto arrasta, a tela não pode rolar
  caixa.addEventListener('touchmove', e => {
    if (!ativo) return;
    e.preventDefault();
    const t = e.touches[0]; if (t) seguir(t.clientX, t.clientY);
  }, { passive: false });
  ['pointerup', 'pointercancel'].forEach(ev => caixa.addEventListener(ev, e => { if (ev === 'pointercancel' && ativo && e.pointerType !== 'mouse') return; if (item || ativo) soltar(); }));
  caixa.addEventListener('touchend', () => { if (ativo) soltar(); else parar(); });
  caixa.addEventListener('contextmenu', e => { if (ativo || timer) e.preventDefault(); });
  // Depois de arrastar, o "clique" de soltar não pode abrir o vídeo
  caixa.addEventListener('click', e => { if (engolirClique) { e.stopPropagation(); e.preventDefault(); engolirClique = false; } }, true);
  return caixa;
}

// ---------- Tela: Novo / Editar ----------
function blankCar() {
  return { tipo: S.novoTipo === 'moto' ? 'moto' : 'carro', estoque: S.estoque, status: 'disponivel', marca: '', modelo: '', versao: '', ano: '', km: '', combustivel: '', cambio: '', cor: '', cidade: '',
    estadoGeral: '', pontosFortes: [], problemas: [], descricao: '', fipe: '', preco: '', vendeLojaPor: '', margemModo: 'auto', tags: [],
    promoDe: '', promoObs: '', obsInterna: '', fichaConferida: false, fotos: [], videos: [], textos: {}, compradorId: null, comprador: null, historicoPreco: [], reduzirRestante: 0, soCombo: false, proprietario: null, proprietarioId: null };
}
function novoCarro(opts = {}) {
  const data = blankCar();
  if (opts.soCombo) { data.estoque = 'repasse'; data.soCombo = true; data.tipo = 'carro'; }
  S.draft = { id: null, data, aiFields: new Set(), novasFotos: [], busy: false, msg: null, returnTo: opts.returnTo || null };
  go('novo');
}
function editarCarro(id) {
  const c = S.cars.get(id); if (!c) return;
  const data = JSON.parse(JSON.stringify(c)); delete data._id;
  S.draft = { id, data: Object.assign(blankCar(), { tipo: "carro" }, data), aiFields: new Set(), novasFotos: [], busy: false, msg: null, precoOriginal: c.preco, original: JSON.parse(JSON.stringify(data)) };
  go('editar');
}
let dictUnsub = [];
function vForm() {
  const D = S.draft; if (!D) { go('estoque'); return h('div'); }
  const c = D.data;
  const isLoja = c.estoque === 'loja';
  const moto = ehMoto(c);
  const set = (k, v) => { c[k] = v; D.aiFields.delete(k); };
  const fld = (k, label, opts = {}) => {
    const cls = 'field' + (D.aiFields.has(k) ? ' ai' : '') + (opts.req && D.tentouSalvar && !String(c[k] ?? '').trim() ? ' missing' : '');
    let input;
    if (opts.select) input = h('select', { id: 'f-' + k, onchange: e => { set(k, e.target.value); refreshMargem(); } },
      h('option', { value: '' }, '—'), ...opts.select.map(o => Array.isArray(o) ? h('option', { value: o[0], selected: c[k] === o[0] ? 'selected' : null }, o[1]) : h('option', { value: o, selected: c[k] === o ? 'selected' : null }, o)));
    else if (opts.area) input = h('textarea', { id: 'f-' + k, rows: opts.rows || 3, value: Array.isArray(c[k]) ? c[k].join('\n') : (c[k] ?? ''), placeholder: opts.ph || '',
      oninput: e => set(k, opts.list ? e.target.value.split('\n').map(s => s.trim()).filter(Boolean) : e.target.value) });
    else input = h('input', { id: 'f-' + k, type: 'text', inputmode: opts.num ? 'numeric' : null, value: opts.num ? (c[k] === '' || c[k] == null ? '' : fmtN(c[k])) : (Array.isArray(c[k]) ? c[k].join(', ') : (c[k] ?? '')), placeholder: opts.ph || '',
      oninput: e => { set(k, opts.list ? e.target.value.split(',').map(s => s.trim()).filter(Boolean) : opts.num ? (parseNum(e.target.value) ?? '') : e.target.value); if (opts.num) refreshMargem(); },
      onblur: e => { if (opts.num && c[k] !== '') e.target.value = fmtN(c[k]); } });
    return h('div', { class: cls }, h('label', { for: 'f-' + k }, label + (opts.req ? ' *' : '')), input, opts.hint ? h('div', { class: 'muted small' }, opts.hint) : null);
  };

  // descrição + IA + ditado
  const desc = h('textarea', { id: 'f-descricao', rows: 5, value: c.descricao, placeholder: moto ? (isLoja ? 'Ex.: Honda CB 500X 2022, 12 mil km, único dono, revisões na concessionária, pneus novos, 39.900' : 'Ex.: CG 160 Titan 2021, 25 mil km, vermelha, em Serra. Motor perfeito, tanque com um amassadinho, pneus bons. FIPE 15 mil, quero 13 mil.')
      : isLoja ? 'Ex.: Nivus Comfortline 200 TSI 2021, 44.500 km, único dono, revisões na concessionária, 4 pneus novos, 91.990' : 'Ex.: Corolla XEI 2019, 80 mil km, automático, prata, em Vila Velha. Estrutura boa, banco de couro gasto, pneus bons. FIPE 105 mil, quero 95 mil.',
    oninput: e => { c.descricao = e.target.value; },
    onpaste: e => { const fs = [...((e.clipboardData && e.clipboardData.files) || [])].filter(f => /^image\//.test(f.type)); if (fs.length) { e.preventDefault(); adicionarPrints(D, fs); } } });
  const aiBtn = h('button', { class: 'btn primary', disabled: D.busy || !S.sample ? true : null, onclick: async () => {
    const prints = D.prints || [];
    if (!c.descricao.trim() && !prints.length) { D.msg = { t: 'warn', m: 'Escreva, dite ou mande um print do carro primeiro.' }; render(); return; }
    D.busy = true; D.msg = { t: 'info', m: prints.length ? 'Preenchendo... a IA está lendo ' + (prints.length === 1 ? 'o print' : 'os prints') + (c.descricao.trim() ? ' e a descrição.' : '.') : 'Preenchendo... a IA está lendo a descrição.' }; render();
    try {
      const r = await iaPreencher(c.descricao, c.estoque, prints.map(p => ({ mime: p.mime, dados: p.dados })), nomeTipo(c));
      // O que a IA leu nos prints vira a descrição do carro (é dela que saem os textos dos anúncios depois)
      const lida = r && String(r.descricaoLida || '').trim();
      if (lida && !c.descricao.includes(lida)) { c.descricao = c.descricao.trim() ? c.descricao.trim() + '\n\n' + lida : lida; D.aiFields.add('descricao'); }
      const keys = ['marca', 'modelo', 'versao', 'ano', 'km', 'combustivel', 'cambio', 'cor', 'cidade', 'estadoGeral', 'pontosFortes', 'problemas', 'fipe', 'preco', 'vendeLojaPor', 'tags'];
      for (const k of keys) {
        let v = r && r[k];
        if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
        if (['km', 'fipe', 'preco', 'vendeLojaPor'].includes(k)) { v = parseNum(v); if (v == null) continue; }
        if (Array.isArray(v)) v = v.map(String); else if (typeof v !== 'number') v = String(v);
        if (k === 'estadoGeral' && !ESTADOS[v]) continue;
        c[k] = v; D.aiFields.add(k);
      }
      c.textos = c.textos || {};
      if (r && r.paragrafo) { c.textos.paragrafo = String(r.paragrafo); D.aiFields.add('paragrafo'); }
      if (r && r.resumoCurto) { c.textos.resumoCurto = String(r.resumoCurto); D.aiFields.add('resumoCurto'); }
      D.msg = { t: 'good', m: 'Pronto. Confira os campos destacados em amarelo antes de salvar.' };
    } catch (e) { D.msg = { t: 'bad', m: iaErro(e) }; }
    D.busy = false; render();
  } }, D.busy ? 'Preenchendo...' : 'Preencher com IA');

  const mic = micButton({ id: 'f-descricao', get: () => c.descricao, set: v => { c.descricao = v; } }, () => { D.msg = { t: 'warn', m: 'O ditado não está disponível aqui. Use o microfone do teclado do celular.' }; render(); });

  // fotos
  const fotosBox = h('div', { class: 'stack' });
  const renderFotos = () => {
    fill(fotosBox,
      h('div', { class: 'spread' }, h('h3', null, `Fotos (${c.fotos.length}/${MAX_FOTOS})`),
        S.assets ? h('label', { class: 'btn' + (c.fotos.length >= MAX_FOTOS ? ' disabled' : '') }, '+ Adicionar fotos',
          h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, disabled: c.fotos.length >= MAX_FOTOS ? true : null, onchange: e => enviarFotos([...e.target.files]) })) : null),
      !S.assets ? h('div', { class: 'notice info' }, 'Envio de fotos indisponível agora. Verifique a internet.') : null,
      c.fotos.length ? ordenarArrastando(h('div', { class: 'photos ordenar' }, c.fotos.map((id, i) => h('div', { class: 'photo', 'data-id': id },
        h('img', { src: blobUrl(id), alt: `Foto ${i + 1}`, loading: 'lazy' }),
        i === 0 ? h('span', { class: 'cover' }, 'CAPA') : null,
        h('div', { class: 'ops' },
          i > 0 ? h('button', { type: 'button', title: 'Usar como capa', 'aria-label': 'Usar como capa', onclick: () => { c.fotos.splice(i, 1); c.fotos.unshift(id); renderFotos(); } }, 'Capa') : null,
          h('button', { type: 'button', 'aria-label': 'Remover foto', onclick: () => {
            c.fotos.splice(i, 1); D.removidas = (D.removidas || []).concat(id);
            if (c.fotosOriginais && c.fotosOriginais[id]) { D.originaisRemovidos = (D.originaisRemovidos || []).concat(c.fotosOriginais[id]); c.fotosOriginais = Object.assign({}, c.fotosOriginais); delete c.fotosOriginais[id]; }
            renderFotos(); } }, '✕'))))),
        ids => { c.fotos = ids; renderFotos(); }) : null,
      h('div', { class: 'muted small' }, c.fotos.length > 1 ? 'Arraste as fotos para mudar a ordem (no celular, segure a foto e arraste). A primeira é a capa.' : 'A primeira foto vira a capa do carro no estoque, na lista e no combo.'),
      D.fotoMsg ? h('div', { class: 'notice ' + D.fotoMsg.t }, D.fotoMsg.m) : null);
  };
  async function enviarFotos(files) {
    const livres = MAX_FOTOS - c.fotos.length;
    const lote = files.filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)).slice(0, livres);
    let semOriginal = 0, motivoOriginal = '';
    for (let i = 0; i < lote.length; i++) {
      D.fotoMsg = { t: 'info', m: `Enviando foto ${i + 1} de ${lote.length}...` }; renderFotos();
      try {
        const blob = await comprimir(lote[i]);
        const r = await S.assets.upload(blob, { type: 'image/jpeg' });
        c.fotos.push(r.id); D.novasFotos.push(r.id);
        // Guarda também a foto como saiu do celular (para baixar na qualidade original)
        if (S.assets.uploadOriginal) {
          try { const o = await S.assets.uploadOriginal(lote[i]); c.fotosOriginais = Object.assign({}, c.fotosOriginais, { [r.id]: o.id }); (D.novosOriginais = D.novosOriginais || []).push(o.id); }
          catch (e) { semOriginal++; motivoOriginal = e && e.code; }
        }
      } catch (e) {
        const code = e && e.code;
        D.fotoMsg = { t: 'bad', m: code === 'quota_or_state' ? 'O espaço de fotos acabou. Apague carros antigos da lixeira.' : code === 'rate_limited' ? 'Muitos envios seguidos. Espere um pouco e tente de novo.' : 'Não consegui enviar uma das fotos. Tente de novo.' };
        renderFotos(); return;
      }
    }
    D.fotoMsg = files.length > livres ? { t: 'warn', m: `Limite de ${MAX_FOTOS} fotos: ${files.length - livres} ficaram de fora.` }
      : semOriginal ? { t: 'warn', m: `Fotos enviadas, mas ${semOriginal === lote.length ? 'a qualidade original não foi guardada' : `${semOriginal} sem a qualidade original`}. ` + (motivoOriginal === 'sem_pasta_originais' ? 'Falta criar a pasta de originais: rode de novo o supabase/setup.sql no Supabase.' : motivoOriginal === 'quota_or_state' ? 'O espaço acabou ou a foto passou de 50 MB.' : 'Confira a internet e envie de novo para guardar o original.') }
      : { t: 'good', m: 'Fotos enviadas (a original fica guardada para baixar). Lembre de salvar o carro.' };
    renderFotos();
  }
  renderFotos();

  // vídeos (para mandar a clientes e postar; não vão para a IA)
  const videosBox = h('div', { class: 'stack' });
  const renderVideos = () => {
    const vs = c.videos || (c.videos = []);
    const podeEnviar = S.assets && S.assets.uploadVideo && vs.length < MAX_VIDEOS && !D.enviandoVideo;
    fill(videosBox,
      h('div', { class: 'spread' }, h('h3', null, `Vídeos (${vs.length}/${MAX_VIDEOS})`),
        S.assets && S.assets.uploadVideo ? h('label', { class: 'btn' + (podeEnviar ? '' : ' disabled') }, '+ Adicionar vídeo',
          h('input', { type: 'file', accept: 'video/*', multiple: true, hidden: true, disabled: podeEnviar ? null : true, onchange: e => enviarVideos([...e.target.files]) })) : null),
      vs.length ? ordenarArrastando(h('div', { class: 'photos ordenar' }, vs.map((id, i) => {
        const mini = miniVideo(id, `Vídeo ${i + 1}`, () => verVideo(vs, i));
        mini.setAttribute('data-id', id);
        mini.append(h('div', { class: 'ops' },
          h('button', { type: 'button', 'aria-label': 'Remover vídeo', onclick: () => {
            vs.splice(i, 1); D.videosRemovidos = (D.videosRemovidos || []).concat(id);
            D.removidas = (D.removidas || []).concat(quadrosDaMidiaIA(c, id));
            if (c.midiaIA) { c.midiaIA = Object.assign({}, c.midiaIA); delete c.midiaIA[id]; }
            renderVideos();
          } }, '✕')));
        return mini;
      })), ids => { c.videos = ids; renderVideos(); }) :
        h('div', { class: 'muted small' }, `Até ${MAX_VIDEOS} vídeos. Vídeos com mais de ${MAX_VIDEO_MB} MB são diminuídos aqui mesmo antes de enviar. Toque no vídeo para assistir; arraste para mudar a ordem.`),
      h('div', { class: 'notice info small' }, h('b', null, 'Qualidade original no iPhone: '), 'escolhendo pela galeria (Fototeca), o próprio iPhone pode comprimir o vídeo antes de enviar. Para ir igualzinho ao do celular: na galeria, toque em Compartilhar → Salvar em Arquivos; aqui, toque em + Adicionar vídeo → Escolher Arquivo. Até 50 MB o app não mexe no vídeo: quem baixa recebe o mesmo arquivo. Acima disso, o app diminui o tamanho antes de enviar (o vídeo continua inteiro, num arquivo só).'),
      D.videoMsg ? h('div', { class: 'notice ' + D.videoMsg.t }, D.videoMsg.m,
        D.videoMsg.botao && (D.videosGrandes || []).length ? h('div', { style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn primary', onclick: () => {
          const fs = D.videosGrandes; D.videosGrandes = null;
          enviarVideos(fs, prepararReducaoVideo(fs.find(f => f.size > MAX_VIDEO_MB * 1048576) || fs[0]));   // começa dentro do toque (iPhone)
        } }, 'Diminuir e enviar')) : null) : null);
  };
  // Resolução do vídeo (para conferir se chegou na qualidade do celular)
  const resolucaoVideo = f => new Promise(res => {
    const v = document.createElement('video'), url = URL.createObjectURL(f);
    let feito = false;
    const fim = r => { if (feito) return; feito = true; URL.revokeObjectURL(url); res(r); };
    v.preload = 'metadata'; v.muted = true;
    v.onloadedmetadata = () => fim(v.videoWidth ? `${Math.max(v.videoWidth, v.videoHeight)}×${Math.min(v.videoWidth, v.videoHeight)}` : '');
    v.onerror = () => fim(''); setTimeout(() => fim(''), 5000); v.src = url;
  });
  async function enviarVideos(files, prep) {
    const vs = c.videos || (c.videos = []);
    const enviados = [];
    const livres = MAX_VIDEOS - vs.length;
    const lote = files.filter(f => /^video\//.test(f.type) || /\.(mp4|mov|webm)$/i.test(f.name)).slice(0, livres);
    const LIM = MAX_VIDEO_MB * 1048576;
    const grandes = prep ? [] : lote.filter(f => f.size > LIM);
    const ok = prep ? lote : lote.filter(f => f.size <= LIM);
    let reduzidos = 0;
    D.novosVideos = D.novosVideos || [];
    D.enviandoVideo = true;
    for (let i = 0; i < ok.length; i++) {
      if (ok[i].size > LIM) {
        const orig = (ok[i].size / 1048576).toFixed(0);
        try {
          ok[i] = await reduzirVideo(prep, ok[i], pct => { D.videoMsg = { t: 'info', m: `Diminuindo o vídeo ${i + 1} de ${ok.length} (${orig} MB): ${pct}%. Leva o tempo do vídeo. Deixe a tela aberta e o app na frente...` }; renderVideos(); }, LIM);
          reduzidos++;
        } catch (e) {
          encerrarReducaoVideo(prep); D.enviandoVideo = false;
          D.videosGrandes = e && (e.code === 'longo' || e.code === 'ilegivel') ? ok.slice(i + 1) : e && e.code === 'sem_suporte' ? null : ok.slice(i);
          D.videoMsg = { t: 'bad', m: msgReducaoVideo(e), botao: true };
          renderVideos(); return;
        }
      }
      const mb = (ok[i].size / 1048576).toFixed(0);
      D.videoMsg = { t: 'info', m: `Enviando vídeo ${i + 1} de ${ok.length} (${mb} MB). Não feche esta tela...` }; renderVideos();
      try {
        const tipo = ok[i].type || (/\.mov$/i.test(ok[i].name) ? 'video/quicktime' : 'video/mp4');
        const r = await S.assets.uploadVideo(ok[i].type ? ok[i] : new Blob([ok[i]], { type: tipo }));
        vs.push(r.id); D.novosVideos.push(r.id);
        const res = await resolucaoVideo(ok[i]);
        enviados.push([res, (ok[i].size / 1048576).toFixed(1).replace('.', ',') + ' MB'].filter(Boolean).join(', '));
        // imagens (1 por segundo) e transcrição para a IA usar nos textos; se falhar, a IA gera depois, na hora do texto
        try {
          const m = await prepararVideoParaIA(ok[i], msg => { D.videoMsg = { t: 'info', m: `Vídeo ${i + 1} de ${ok.length}: ${msg}` }; renderVideos(); });
          if (m) { c.midiaIA = Object.assign({}, c.midiaIA, { [r.id]: m }); D.novasFotos.push(...m.quadros); }
        } catch {}
      } catch (e) {
        const code = e && e.code;
        D.enviandoVideo = false; encerrarReducaoVideo(prep);
        D.videoMsg = { t: 'bad', m: code === 'sem_pasta_videos' ? 'A pasta de vídeos ainda não foi criada no Supabase. Rode de novo o supabase/setup.sql (veja docs/INSTALACAO.md).'
          : code === 'quota_or_state' ? `O vídeo passou do limite (${MAX_VIDEO_MB} MB) ou o espaço acabou. Tente um vídeo menor.` : 'Não consegui enviar o vídeo. Confira a internet e tente de novo.' };
        renderVideos(); return;
      }
    }
    D.enviandoVideo = false; encerrarReducaoVideo(prep);
    const avisos = [];
    if (grandes.length) {
      D.videosGrandes = grandes;
      avisos.push(`${grandes.length === 1 ? 'Um vídeo tem' : grandes.length + ' vídeos têm'} mais de ${MAX_VIDEO_MB} MB. Toque em "Diminuir e enviar": o app diminui o tamanho aqui mesmo, sem cortar o vídeo (leva o tempo do vídeo; deixe a tela aberta).`);
    }
    if (files.length > livres) avisos.push(`Limite de ${MAX_VIDEOS} vídeos por carro.`);
    D.videoMsg = avisos.length ? { t: 'info', m: (ok.length ? 'Vídeos enviados. ' : '') + avisos.join(' '), botao: grandes.length > 0 } : ok.length ? { t: 'good', m: reduzidos ? `${ok.length === 1 ? 'Vídeo enviado' : 'Vídeos enviados'} (${enviados.join('; ')}). ${reduzidos === 1 ? 'Um foi diminuído' : reduzidos + ' foram diminuídos'} para caber no limite de ${MAX_VIDEO_MB} MB. Lembre de salvar o carro.` : `${ok.length === 1 ? 'Vídeo enviado exatamente como chegou' : 'Vídeos enviados exatamente como chegaram'} (${enviados.join('; ')}). Confira se bate com o vídeo no celular. Lembre de salvar o carro.` } : null;
    renderVideos();
  }
  renderVideos();

  // margem
  const margemBox = h('div', { class: 'stack' });
  function refreshMargem() {
    if (isLoja) { margemBox.replaceChildren(); return; }
    const m = margem(c);
    fill(margemBox,
      h('h3', null, 'Margem'),
      h('div', { class: 'notice ' + (mostraMargem(c) ? 'good' : 'info') },
        m ? `${fmtR(m.valor)} · ${motivoMargem(c)}` : motivoMargem(c)),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Mostrar margem no anúncio' },
        ...[['auto', 'Automático'], ['sim', 'Mostrar'], ['nao', 'Não mostrar']].map(([v, l]) =>
          h('button', { type: 'button', 'aria-pressed': String((c.margemModo || 'auto') === v), onclick: () => { c.margemModo = v; refreshMargem(); } }, l))),
      h('div', { class: 'muted small' }, mostraMargem(c) ? 'A margem vai aparecer no anúncio e na lista.' : 'A margem não vai aparecer no anúncio.'));
  }
  refreshMargem();

  const salvar = async () => {
    D.tentouSalvar = true;
    // Nenhum campo é obrigatório: o que não for informado fica fora do anúncio (a km sai como "A confirmar").
    // Só pede marca ou modelo para o carro ter um nome na lista.
    if (!String(c.marca ?? '').trim() && !String(c.modelo ?? '').trim()) {
      D.msg = { t: 'bad', m: 'Informe pelo menos a marca ou o modelo, para o carro ter um nome.' }; render(); return;
    }
    // Proprietário (opcional): precisa do nome; grava no cadastro de proprietários e guarda uma cópia no carro
    const errosProp = RG.validarProprietario(c.proprietario);
    if (errosProp.length) { D.msg = { t: 'bad', m: errosProp.join('. ') + '.' }; toast(errosProp[0]); render(); return; }
    c.proprietario = RG.normalizarProprietario(c.proprietario);
    try {
      c.proprietarioId = c.proprietario ? await salvarProprietario(c.proprietario, c.proprietarioId) : null;
      if (c.proprietarioId) c.proprietario = RG.normalizarProprietario(S.proprietarios.get(c.proprietarioId));
    } catch (e) { toast(dbErro(e)); return; }
    // Mudou a situação para "Vendido" no formulário: pergunta o valor real da venda (vai para os relatórios)
    const stAntes = D.id ? ((D.original || {}).status || 'disponivel') : null, stDepois = c.status || 'disponivel';
    const vendeuAgora = stDepois === 'vendido' && stAntes !== 'vendido', desfezVenda = stAntes === 'vendido' && stDepois !== 'vendido';
    let vendaFeita = null;
    if (vendeuAgora) {
      vendaFeita = await vendaBox(c); if (!vendaFeita) return;
      Object.assign(c, camposDaVenda(vendaFeita)); c.vendidoEm = nowISO();
    }
    const eraFora = !!(D.original || {}).vendidoPorFora;
    if (desfezVenda) { c.vendidoEm = null; Object.assign(c, camposSemVenda()); }
    D.busy = true; render();
    try {
      const novoPreco = parseNum(c.preco), antigo = parseNum(D.precoOriginal);
      if (D.id && antigo && novoPreco && novoPreco !== antigo) {
        c.historicoPreco = (c.historicoPreco || []).concat({ de: antigo, para: novoPreco, em: nowISO() });
        if (novoPreco < antigo) c.reduzirRestante = 2; else c.reduzirRestante = 0;
      }
      // Carro novo da Loja com anúncio completo na descrição: vira o texto do catálogo do jeito que veio (sem IA)
      const textoPronto = !D.id && c.estoque === 'loja' && !(c.textos && c.textos.catalogoDesc) && RG.pareceTextoPronto(c.descricao);
      if (textoPronto) {
        const desc = RG.marcarValores(c.descricao.trim(), parseNum(c.preco), parseNum(c.fipe), parseNum(c.promoDe));
        c.textos = Object.assign({}, c.textos, { catalogoDesc: desc, instagram: desc, catalogoNome: [titulo(c), c.versao, c.ano].filter(Boolean).join(' ').slice(0, 60) });
      }
      if (!D.id) {
        c.historicoPreco = [{ de: null, para: novoPreco, em: nowISO() }];
        c.historico = [evt(`Cadastrado em ${c.estoque === 'loja' ? 'Loja' : 'Repasse'} por ${fmtR(novoPreco)}` + (c.fotos.length ? ` com ${c.fotos.length} ${c.fotos.length === 1 ? 'foto' : 'fotos'}` : ''))];
        if (textoPronto) c.historico.push(evt('Catálogo e Instagram: usado o texto enviado na descrição'));
      } else {
        const mud = diffHistorico(D.original || {}, c);
        if (mud.length) c.historico = comHistorico(c, ...mud);
      }
      if (c.status === 'vendido' && !c.vendidoEm) c.vendidoEm = nowISO();
      // Anúncio do grupo editado à mão: leva junto os valores que mudaram (preço, km, FIPE...)
      if (D.id && D.original) { const novosTextos = atualizarAnuncioManual(D.original, c); if (novosTextos) c.textos = novosTextos; }
      const id = await salvarCarro(D.id, c);
      const salvo = Object.assign(JSON.parse(JSON.stringify(c)), { _id: id, criadoEm: c.criadoEm || (D.id ? (S.cars.get(id) || {}).criadoEm : nowISO()) });
      if (!D.id) registrarMov('entrada', salvo);
      if (vendeuAgora) registrarVenda(salvo, vendaFeita);
      if (desfezVenda) registrarVendaDesfeita(salvo, eraFora);
      // Carro já vendido que ganhou ou trocou de proprietário: a venda passa a contar para ele nos relatórios
      if (D.id && !vendeuAgora && stDepois === 'vendido' && (c.proprietarioId || null) !== ((D.original || {}).proprietarioId || null)) donoNaVenda(id, c.proprietarioId);
      if (D.removidas && S.assets) for (const fid of D.removidas) S.assets.delete(fid).catch(() => {});
      if (D.videosRemovidos && S.assets && S.assets.deleteVideo) for (const vid of D.videosRemovidos) S.assets.deleteVideo(vid).catch(() => {});
      if (D.originaisRemovidos && S.assets && S.assets.deleteOriginal) for (const oid of D.originaisRemovidos) S.assets.deleteOriginal(oid).catch(() => {});
      const auto = c.estoque === 'loja' && !(c.textos && c.textos.catalogoDesc) && !!S.sample;
      const back = D.returnTo;
      S.draft = null; toast(textoPronto ? 'Carro salvo com o texto do catálogo que você mandou' : auto ? 'Carro salvo. Escrevendo o texto do catálogo...' : 'Carro salvo');
      // Volta para a tela de onde o formulário foi aberto, sem deixar o formulário no histórico.
      if (D.id && D.original && typeof atualizarCombosManuais === 'function') atualizarCombosManuais(id, paresValoresCarro(D.original, c), D.original.preco, c.preco);
      if (back && back.combo && !D.id) { try { await adicionarAoCombo(back.combo, id); } catch (er) { toast(dbErro(er)); } history.back(); }
      else if (D.id) { S.tab = null; history.back(); }
      else go('carro', { carId: id, tab: null, autoCatalogo: auto }, { replace: true });
    } catch (e) { D.busy = false; D.msg = { t: 'bad', m: dbErro(e) }; render(); }
  };
  const cancelar = async () => {
    if (D.novasFotos.length && S.assets) for (const fid of D.novasFotos) S.assets.delete(fid).catch(() => {});
    if (D.novosVideos && D.novosVideos.length && S.assets && S.assets.deleteVideo) for (const vid of D.novosVideos) S.assets.deleteVideo(vid).catch(() => {});
    if (D.novosOriginais && D.novosOriginais.length && S.assets && S.assets.deleteOriginal) for (const oid of D.novosOriginais) S.assets.deleteOriginal(oid).catch(() => {});
    S.draft = null;
    history.back();   // volta para a tela de onde o formulário foi aberto
  };

  const par = c.textos || (c.textos = {});
  // Aberto pelo combo: o carro é de repasse e só vende junto (sem escolher o estoque)
  const doCombo = !D.id && D.returnTo && D.returnTo.combo ? (S.combos.get(D.returnTo.combo) || { titulo: '' }) : null;
  return h('div', { class: 'stack' },
    h('h1', null, D.id ? (moto ? 'Editar moto' : 'Editar carro') : doCombo ? `${moto ? 'Nova moto' : 'Novo carro'} do ${nomeCombo(doCombo)}` : `${moto ? 'Nova moto' : 'Novo carro'} ${isLoja ? 'da loja' : 'de repasse'}`),
    doCombo ? h('div', { class: 'notice info small' }, 'Mesmo cadastro do repasse. Ao salvar, o carro entra no combo e você volta para a página do combo, onde pode adicionar mais um carro.') : null,
    h('section', { class: 'stack' },
      h('h3', null, 'Tipo de veículo:'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Carro ou moto' },
        h('button', { type: 'button', 'aria-pressed': String(!moto), onclick: () => { c.tipo = 'carro'; S.novoTipo = 'carro'; go(S.view); } }, 'Carro'),
        h('button', { type: 'button', 'aria-pressed': String(moto), onclick: () => { c.tipo = 'moto'; S.novoTipo = 'moto'; go(S.view); } }, 'Moto')),
      doCombo ? null : h('h3', null, moto ? 'Esta moto é para:' : 'Este carro é para:'),
      doCombo ? null : h('div', { class: 'pick-type', role: 'group', 'aria-label': 'Estoque do veículo' },
        h('button', { type: 'button', 'aria-pressed': String(!isLoja), onclick: () => { c.estoque = 'repasse'; go(S.view); } },
          h('b', null, 'Repasse'), h('span', { class: 'small muted' }, 'Venda para lojistas. Gera o anúncio do grupo, entra na lista e no combo.')),
        h('button', { type: 'button', 'aria-pressed': String(isLoja), onclick: () => { c.estoque = 'loja'; go(S.view); } },
          h('b', null, 'Loja / Catálogo'), h('span', { class: 'small muted' }, 'Venda ao cliente final. A IA escreve o texto do catálogo do WhatsApp e do Instagram.')))),
    h('section', { class: 'card stack' },
      h('h3', null, moto ? '1. Descreva a moto' : '1. Descreva o carro'),
      h('div', { class: 'muted small' }, 'Fale ou escreva do seu jeito: modelo, ano, km, o que tem de bom e de problema, FIPE e preço. Também dá para mandar prints (anúncio, conversa, ficha) para a IA ler.'),
      h('div', { class: 'field' + (D.aiFields.has('descricao') ? ' ai' : '') }, h('label', { for: 'f-descricao', class: 'sr' }, moto ? 'Descrição da moto' : 'Descrição do carro'), desc),
      caixaPrints(D),
      h('div', { class: 'actions' }, mic, botaoPrint(D), aiBtn),
      !S.sample ? h('div', { class: 'notice info' }, 'IA indisponível nesta visualização: preencha os campos abaixo à mão.') : null,
      D.msg ? h('div', { class: 'notice ' + D.msg.t, role: 'status' }, D.msg.m) : null),
    h('section', { class: 'card stack' }, fotosBox),
    h('section', { class: 'card stack' }, videosBox),
    h('section', { class: 'card stack' },
      h('h3', null, '2. Confira os dados'),
      h('div', { class: 'grid2' },
        fld('marca', 'Marca', { ph: moto ? 'Honda' : 'Toyota' }), fld('modelo', 'Modelo', { ph: moto ? 'CG 160' : 'Corolla' }), fld('versao', moto ? 'Versão / cilindrada' : 'Versão', { ph: moto ? 'Titan 160 cc' : 'XEI 2.0 aut.' }),
        fld('ano', 'Ano', { ph: '2019 ou 2010/11' }), fld('km', 'KM', { num: true, ph: '80.000', hint: 'Em branco, o anúncio mostra "A confirmar".' }), fld('cor', 'Cor'),
        fld('cambio', 'Câmbio', { select: moto ? CAMBIOS_MOTO : CAMBIOS }), fld('combustivel', 'Combustível', { select: COMBUST }), fld('cidade', 'Cidade', { ph: 'Vila Velha' }),
        fld('fipe', 'FIPE (R$)', { num: true, ph: '105.000' }), fld('preco', isLoja ? 'Preço (R$)' : 'Preço pedido (R$)', { num: true, ph: '95.000' }),
        isLoja ? null : fld('estadoGeral', 'Estado geral', { select: Object.entries(ESTADOS) }),
        isLoja ? null : fld('vendeLojaPor', 'Vende na loja por (R$)', { num: true }),
        fld('comissao', 'Comissão combinada (R$)', { num: true, ph: '2.500', hint: 'Quanto a CARRU recebe ao vender este carro. Vem preenchida na venda e pode ser ajustada. Só aparece nos relatórios.' }),
        fld('gastos', 'Gastos da CARRU com o carro (R$, opcional)', { num: true, ph: '0', hint: 'Conserto, lavagem, documentação, frete... Sai do lucro (lucro = comissão − gastos). Não é o valor do dono. Só aparece nos relatórios.' })),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => buscarPelaPlaca(c, r => aplicarPlaca(c, D, r)) }, c.placa ? 'FIPE pela placa (' + RG.formatarPlaca(c.placa) + ')' : 'FIPE pela placa'),
        h('button', { class: 'btn', type: 'button', onclick: () => buscarFipe(c, v => { c.fipe = v; D.aiFields.delete('fipe'); render(); }) }, 'Buscar FIPE automática'),
        h('a', { class: 'btn ghost', href: 'https://veiculos.fipe.org.br/', target: '_blank', rel: 'noopener' }, 'Site oficial da FIPE ↗')),
      h('div', { class: 'grid2' },
        fld('pontosFortes', isLoja ? 'Pontos fortes e procedência (um por linha)' : 'Pontos fortes (um por linha)', { area: true, list: true }),
        fld('problemas', isLoja ? 'Observações (um por linha)' : 'Problemas (um por linha)', { area: true, list: true })),
      fld('tags', 'Etiquetas na lista (separe por vírgula)', { list: true, ph: 'Pequena monta, Showroom' })),
    // Situação e anotações da equipe juntas: reserva, só em combo e observação interna
    h('section', { class: 'card stack' },
      h('h3', null, 'Situação e anotações'),
      isLoja ? null : h('div', { class: 'grid2' },
        fld('status', 'Situação', { select: [['disponivel', 'Disponível'], ['reservado', 'Reservado'], ['vendido', 'Vendido']] })),
      isLoja ? null : h('label', { class: 'row', style: 'cursor:pointer' },
        h('input', { type: 'checkbox', id: 'f-socombo', checked: !!c.soCombo, style: 'width:22px;height:22px', onchange: e => { c.soCombo = e.target.checked; } }),
        h('span', null, h('b', null, 'Só vende junto (combo)'), h('br'), h('span', { class: 'small muted' }, 'O cliente quer vender este carro só em combo. Ele não entra na lista de disponíveis.'))),
      // anotação só para a equipe: nunca entra em anúncios, listas, combos, Instagram, planilha nem na IA
      fld('obsInterna', 'Observação interna (opcional)', { area: true, rows: 3, ph: 'Ex.: reservado para o cliente João até sexta; chave reserva na gaveta; trocar pneu antes de entregar',
        hint: 'Só aparece aqui no sistema, na página do carro. Não vai para nenhum texto de anúncio nem para a IA.' })),
    secaoProprietario(c, D),
    isLoja ? h('section', { class: 'card stack' },
      h('h3', null, 'Promoção (opcional)'),
      h('div', { class: 'grid2' }, fld('promoDe', 'Preço "de" (R$)', { num: true, ph: '94.990' }), fld('promoObs', 'Observações da promoção', { ph: 'Condição especial de Black Friday' })),
      h('div', { class: 'muted small' }, 'Em branco, nada de promoção aparece no texto.')) :
    h('section', { class: 'card stack' }, margemBox,
      h('div', { class: 'field' + (D.aiFields.has('paragrafo') ? ' ai' : '') }, h('label', { for: 'f-paragrafo' }, 'Texto do estado do carro (vai no anúncio do grupo)'),
        h('textarea', { id: 'f-paragrafo', rows: 4, value: par.paragrafo || '', oninput: e => { par.paragrafo = e.target.value; D.aiFields.delete('paragrafo'); } })),
      h('div', { class: 'field' + (D.aiFields.has('resumoCurto') ? ' ai' : '') }, h('label', { for: 'f-resumo' }, 'Frase curta (vai no combo)'),
        h('input', { id: 'f-resumo', type: 'text', value: par.resumoCurto || '', oninput: e => { par.resumoCurto = e.target.value; D.aiFields.delete('resumoCurto'); } }))),
    h('div', { class: 'actions end' },
      h('button', { class: 'btn', onclick: cancelar }, 'Cancelar'),
      h('button', { class: 'btn primary', disabled: D.busy ? true : null, onclick: salvar }, D.busy ? 'Salvando...' : 'Salvar carro')));
}

// FIPE pela placa: guarda a placa e a FIPE; marca, modelo, versão, ano, cor e combustível só entram se estiverem vazios
function aplicarPlaca(c, D, r) {
  c.placa = r.placa;
  if (r.fipe) { c.fipe = r.fipe; D.aiFields.add('fipe'); }
  const vazio = k => !String(c[k] ?? '').trim();
  const comb = COMBUST.find(x => norm(x) === norm(r.combustivel)) || (/flex|alcool.*gasolina|gasolina.*alcool/i.test(norm(r.combustivel)) ? 'Flex' : '');
  const titulo1 = t => String(t || '').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, l) => a + l.toUpperCase());   // TOYOTA -> Toyota
  const cor = titulo1(r.cor);
  r = Object.assign({}, r, { marca: r.marca && r.marca === r.marca.toUpperCase() && r.marca.length > 3 ? titulo1(r.marca) : r.marca });
  for (const [k, v] of [['marca', r.marca], ['modelo', r.modelo], ['versao', r.versao], ['ano', r.ano], ['cor', cor], ['combustivel', comb]]) {
    if (v && vazio(k)) { c[k] = String(v); D.aiFields.add(k); }
  }
  D.msg = { t: 'good', m: 'FIPE preenchida pela placa. Confira os campos destacados.' };
  render();
}

// ---------- Prints como descrição (a IA lê a imagem) ----------
// Ficam só no formulário (D.prints) para a IA ler; não são salvos no carro nem viram fotos do anúncio.
const MAX_PRINTS = 4;
function printParaIA(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const lado = 1600, k = Math.min(1, lado / Math.max(img.width, img.height));   // texto do print continua legível
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      const dataUrl = cv.toDataURL('image/jpeg', 0.85);
      res({ mime: 'image/jpeg', dados: dataUrl.split(',')[1], url: dataUrl, nome: file.name || 'print' });
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('imagem inválida')); };
    img.src = url;
  });
}
async function adicionarPrints(D, files) {
  D.prints = D.prints || [];
  const livres = MAX_PRINTS - D.prints.length;
  if (livres <= 0) { toast(`No máximo ${MAX_PRINTS} prints por vez`); return; }
  let falhou = 0;
  for (const f of [...files].filter(f => /^image\//.test(f.type)).slice(0, livres)) {
    try { D.prints.push(await printParaIA(f)); } catch { falhou++; }
  }
  if (files.length > livres) toast(`No máximo ${MAX_PRINTS} prints por vez`);
  else if (falhou) toast('Não consegui abrir uma das imagens');
  render();
}
function botaoPrint(D) {
  const inp = h('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none', onchange: e => { adicionarPrints(D, e.target.files); e.target.value = ''; } });
  return h('label', { class: 'btn', title: 'Mandar print para a IA ler', style: 'cursor:pointer' + (D.busy || !S.sample ? ';opacity:.5;pointer-events:none' : '') }, inp, (D.prints || []).length ? `Prints (${D.prints.length})` : 'Mandar print');
}
function caixaPrints(D) {
  const ps = D.prints || [];
  if (!ps.length) return null;
  return h('div', { class: 'stack', style: 'gap:6px' },
    h('div', { class: 'prints' }, ps.map((p, i) => h('div', { class: 'print' },
      h('img', { src: p.url, alt: 'Print ' + (i + 1) }),
      h('button', { type: 'button', class: 'print-x', 'aria-label': 'Tirar print ' + (i + 1), onclick: () => { ps.splice(i, 1); render(); } }, '×')))),
    h('div', { class: 'muted small' }, 'Toque em "Preencher com IA" para ler. Os prints não são salvos no carro. A IA não usa preço nem FIPE que aparecer no print: confira esses valores à mão.'));
}

// ---------- Proprietário do carro (PF ou PJ) ----------
// Nome da pessoa ou da empresa, telefone e, se for empresa, o responsável. Fica no cadastro de proprietários (telas/proprietarios.js).
function secaoProprietario(c, D) {
  const p = c.proprietario || (c.proprietario = { tipo: 'PF' });
  return h('section', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, 'Proprietário do carro'), h('span', { class: 'muted small' }, 'opcional')),
    escolherDono(c.proprietarioId, x => { c.proprietarioId = x._id; c.proprietario = RG.normalizarProprietario(x); toast('Proprietário preenchido'); render(); }),
    camposDono(p, render),
    h('div', { class: 'muted small' }, 'Fica salvo no cadastro de proprietários (menu Mais) para usar em outros carros. Não vai para anúncios, IA nem para a planilha ao vivo.'));
}

// Registro da tela
TELAS.novo = vForm;
TELAS.editar = vForm;
