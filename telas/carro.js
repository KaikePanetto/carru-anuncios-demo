// CARRU Anúncios · Tela: Detalhe do carro.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Tela: Detalhe do carro ----------
function vCarro() {
  const c = S.cars.get(S.carId);
  if (!c || c.deletadoEm) return h('div', { class: 'empty' }, h('h2', null, 'Carro não encontrado'), h('button', { class: 'btn', onclick: () => go('estoque') }, 'Voltar ao estoque'));
  const isLoja = c.estoque === 'loja';
  const tabs = isLoja ? [['catalogo', 'Catálogo WhatsApp'], ['instagram', 'Instagram']] : [['grupo', 'Anúncio do grupo']];
  if (!S.tab || !tabs.some(t => t[0] === S.tab)) S.tab = tabs[0][0];
  const panel = h('div', { class: 'stack' });
  const T = c.textos || {};
  let copyMain = null;

  // opts.auto: disparo automático depois de cadastrar o carro (se a IA falhar, tenta mais uma vez sozinho)
  const regen = async (btn, kind, opts = {}) => {
    if (!S.sample) { toast('IA indisponível aqui'); return; }
    if (S.writing) return;
    S.falhaTexto = null;
    S.writing = kind + c._id;
    btn.disabled = true; const old = btn.textContent; btn.textContent = 'Escrevendo... (pode levar até 1 minuto)';
    try {
      if (kind === 'grupo') {
        const r = await iaParagrafo(c, S.ajusteIA || '');
        if (!String(r.paragrafo || '').trim()) throw Object.assign(new Error('vazio'), { code: 'empty_completion' });
        await atualizar(c._id, { historico: comHistorico(c, 'Nova versão do texto do anúncio gerada pela IA'), textos: Object.assign({}, T, { paragrafo: String(r.paragrafo || T.paragrafo || ''), resumoCurto: String(r.resumoCurto || T.resumoCurto || ''), grupoManual: null, grupoManualPreco: null }) });
      } else {
        const r = await iaCatalogo(c, S.ajusteIA || '');
        if (!String(r.descricao || '').trim()) throw Object.assign(new Error('vazio'), { code: 'empty_completion' });
        await atualizar(c._id, { fichaConferida: false, historico: comHistorico(c, T.catalogoDesc ? 'Nova versão do catálogo e do Instagram gerada pela IA' : 'Catálogo e Instagram escritos pela IA'), textos: Object.assign({}, T, { catalogoNome: String(r.nome || ''), catalogoDesc: String(r.descricao || ''), instagram: String(r.instagram || '') }) });
      }
      S.ajusteIA = '';   // o pedido valeu para esta versão; a próxima começa sem pedido
      toast('Texto novo pronto');
    } catch (e) {
      const msg = e && e.code && !['invalid_argument', 'quota_exceeded'].includes(e.code) ? iaErro(e) : dbErro(e);
      // O aviso fica na tela (não só no balão que some), com o motivo e o botão para tentar de novo
      S.falhaTexto = { chave: kind + c._id, m: msg };
      const repetivel = !(e && ['session_expired', 'sampling_disabled', 'not_granted', 'invalid_argument', 'quota_exceeded'].includes(e.code));
      if (opts.auto && !opts.segunda && repetivel) {
        S.falhaTexto.m = msg + ' Vou tentar de novo sozinho em alguns segundos.';
        const id = c._id;
        setTimeout(() => {
          const atual = S.cars.get(id);
          if (!atual || (atual.textos && atual.textos.catalogoDesc) || S.writing) return;
          if (S.view === 'carro' && S.carId === id) { S.autoCatalogo = 'segunda'; render(); }
        }, 15000);
      }
      toast(msg);
    }
    S.writing = null;
    btn.disabled = false; btn.textContent = old;
    if (S.view === 'carro') render();
  };
  const busyBtn = (b, kind) => { if (S.writing === kind + c._id) { b.disabled = true; b.textContent = 'Escrevendo... (pode levar até 1 minuto)'; } return b; };

  if (S.tab === 'grupo') {
    const txt = textoGrupo(c);
    const manualGrupo = !!String(T.grupoManual || '').trim();
    const precoMudou = manualGrupo && parseNum(T.grupoManualPreco) != null && parseNum(T.grupoManualPreco) !== parseNum(c.preco);
    const b = h('button', { class: 'btn' }, 'Gerar outra versão');
    b.onclick = () => regen(b, 'grupo'); busyBtn(b, 'grupo');
    const falhouGrupo = S.falhaTexto && S.falhaTexto.chave === 'grupo' + c._id ? S.falhaTexto.m : null;
    copyMain = { txt, label: 'Anúncio', btn: 'Copiar anúncio' };
    add(panel,
      !T.paragrafo ? h('div', { class: 'notice warn' }, 'Ainda não há texto sobre o estado do carro. Toque em "Gerar outra versão" ou em "Editar texto".') : null,
      h('button', { class: 'btn primary block', onclick: () => { copyText(txt, 'Anúncio'); registrarCopia(c); } }, 'Copiar anúncio'),
      manualGrupo ? h('div', { class: 'notice ' + (precoMudou ? 'warn' : 'good') + ' small' },
        h('div', null, precoMudou ? `Anúncio editado à mão. O preço mudou para ${fmtR(c.preco)}, mas não achei o preço antigo (${fmtR(T.grupoManualPreco)}) no seu texto para trocar: confira o anúncio.` : 'Anúncio editado à mão. Quando você muda preço, FIPE, km, ano, cor ou câmbio em Editar, o app troca esses valores no seu texto; o resto fica como você escreveu.'),
        h('div', { class: 'actions', style: 'margin-top:8px' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
          if (!await confirmBox('Voltar ao anúncio automático?', 'O texto editado à mão é descartado e o anúncio volta a ser montado com os dados do carro.', 'Voltar ao automático')) return;
          try { await atualizar(c._id, { historico: comHistorico(c, 'Anúncio voltou ao automático'), textos: Object.assign({}, T, { grupoManual: null, grupoManualPreco: null }) }); toast('Anúncio automático de volta'); } catch (er) { toast(dbErro(er)); }
        } }, 'Voltar ao automático'))) : null,
      // Editar à mão: muda o anúncio inteiro (fica salvo). Se o texto voltar a ser igual ao automático, deixa de ser manual.
      caixaTexto({ id: 'grupo-' + c._id, texto: txt, label: 'Anúncio', aoCopiar: () => registrarCopia(c),
        dica: 'Pode mudar tudo: título, ficha, texto, preço. Se depois mudar preço, FIPE, km, ano, cor ou câmbio em Editar, o app troca esses valores aqui (escreva os números como o app escreve, ex.: R$ 60.000,00 ou 60.000).',
        aoSalvar: async v => {
          v = String(v || '').replace(/\s+$/, '');
          if (v.trim() === txt.trim()) return;
          const auto = v.trim() === textoGrupoAuto(c).trim() || !v.trim();
          try { await atualizar(c._id, { historico: comHistorico(c, auto ? 'Anúncio voltou ao automático' : 'Anúncio editado à mão'), textos: Object.assign({}, T, auto ? { grupoManual: null, grupoManualPreco: null } : { grupoManual: v, grupoManualPreco: parseNum(c.preco) }) }); toast('Anúncio salvo'); } catch (er) { toast(dbErro(er)); }
        } }),
      // pedido opcional para a próxima versão da IA (ex.: "mais animado", "destacar que é único dono")
      h('div', { class: 'field' }, h('label', { for: 't-ajuste-grupo' }, 'Pedir ajuste à IA (opcional)'),
        h('input', { id: 't-ajuste-grupo', type: 'text', value: S.ajusteIA || '', placeholder: 'Ex.: mais animado, destacar que é único dono, citar o teto solar',
          oninput: e => { S.ajusteIA = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); b.click(); } } })),
      h('div', { class: 'muted small' }, 'A IA reescreve o texto do estado seguindo o seu pedido, mas só com as informações do carro.' + (manualGrupo ? ' A versão nova substitui o anúncio editado à mão.' : '')),
      h('div', { class: 'actions' }, b),
      falhouGrupo && S.writing !== 'grupo' + c._id ? h('div', { class: 'notice bad', role: 'status' }, h('b', null, 'Não consegui escrever o texto agora. '), falhouGrupo) : null,
      h('div', { class: 'muted small' }, motivoMargem(c)));
  } else {
    const has = T.catalogoDesc;
    const b = h('button', { class: 'btn' + (has ? '' : ' primary') }, has ? 'Gerar outra versão' : 'Escrever com IA');
    b.onclick = () => regen(b, 'catalogo'); busyBtn(b, 'catalogo');
    const falhou = S.falhaTexto && S.falhaTexto.chave === 'catalogo' + c._id ? S.falhaTexto.m : null;
    if (!has) add(panel,
      falhou && S.writing !== 'catalogo' + c._id ? h('div', { class: 'notice bad', role: 'status' }, h('b', null, 'Não consegui escrever o texto agora. '), falhou) : null,
      h('div', { class: 'empty' }, h('h2', null, 'Texto ainda não escrito'), h('p', null, 'A IA escreve o catálogo e a legenda do Instagram a partir dos dados do carro.'), b));
    else {
      const fichaOk = !!c.fichaConferida;
      const ficha = h('label', { class: 'row small', style: 'cursor:pointer' },
        h('input', { type: 'checkbox', checked: fichaOk, onchange: async e => { try { await atualizar(c._id, { fichaConferida: e.target.checked }); } catch (er) { toast(dbErro(er)); } } }),
        'Conferi a ficha técnica (potência, consumo, porta-malas)');
      // Instagram usa o mesmo texto do catálogo (só tem versão própria se o catálogo passar do limite): editar o catálogo atualiza os dois
      const igual = (T.instagram || '') === (T.catalogoDesc || '');
      const salvarTexto = key => async v => {
        if (v === (T[key] || '')) return;
        const novo = { [key]: v };
        if (key === 'catalogoDesc' && igual && comPreco(v, c).length <= 2200) novo.instagram = v;
        try { await atualizar(c._id, { textos: Object.assign({}, T, novo) }); toast(novo.instagram ? 'Texto salvo (catálogo e Instagram)' : 'Texto salvo'); } catch (er) { toast(dbErro(er)); }
      };
      // pedido opcional para a próxima versão da IA (ex.: "mais curto", "foco em família")
      const ajuste = h('div', { class: 'field' }, h('label', { for: 't-ajuste' }, 'Pedir ajuste à IA (opcional)'),
        h('input', { id: 't-ajuste', type: 'text', value: S.ajusteIA || '', placeholder: 'Ex.: mais curto, foco em família, destacar a economia', oninput: e => { S.ajusteIA = e.target.value; } }));
      const novaVersao = h('section', { class: 'stack', style: 'gap:8px' }, ajuste, h('div', { class: 'actions' }, b));
      const dicaPreco = 'Onde estiver {{PRECO}}, o app coloca o preço do carro ao copiar.';
      if (S.tab === 'catalogo') {
        const precoTxt = c.promoDe ? `De ${fmtR(c.promoDe)} por ${fmtR(c.preco)}` : fmtR(c.preco);
        copyMain = { txt: comPreco(T.catalogoDesc, c), label: 'Descrição', btn: 'Copiar descrição do catálogo' };
        add(panel,
          h('button', { class: 'btn primary block', onclick: () => { copyText(comPreco(T.catalogoDesc, c), 'Descrição'); registrarCopia(c); } }, 'Copiar descrição do catálogo'),
          fichaOk ? null : h('div', { class: 'notice warn' }, 'Confira a ficha técnica antes de publicar. A IA pode errar números de potência, consumo e porta-malas.'),
          h('div', { class: 'field' }, h('label', null, `Nome do produto (${(T.catalogoNome || '').length}/60)`),
            caixaTexto({ id: 'nome-' + c._id, texto: T.catalogoNome, label: 'Nome', aoSalvar: v => salvarTexto('catalogoNome')(String(v || '').replace(/\s+/g, ' ').trim()), dica: 'O catálogo do WhatsApp aceita até 60 caracteres.' })),
          h('div', { class: 'copyrow' }, h('div', { class: 'field' }, h('label', null, 'Preço · aparece como ' + precoTxt), h('div', { class: 'bubble' }, String(parseNum(c.preco) || ''))), h('button', { class: 'btn', onclick: () => copyText(String(parseNum(c.preco) || ''), 'Preço') }, 'Copiar')),
          h('div', { class: 'field' }, h('label', null, 'Descrição do catálogo'),
            caixaTexto({ id: 'cat-' + c._id, texto: T.catalogoDesc, mostrar: t => comPreco(t, c), label: 'Descrição', aoCopiar: () => registrarCopia(c), aoSalvar: salvarTexto('catalogoDesc'), dica: dicaPreco })),
          novaVersao,
          ficha);
      } else {
        const len = comPreco(T.instagram || '', c).length;
        copyMain = { txt: comPreco(T.instagram, c), label: 'Legenda', btn: 'Copiar legenda do Instagram' };
        add(panel,
          h('button', { class: 'btn primary block', onclick: () => { copyText(comPreco(T.instagram, c), 'Legenda'); registrarCopia(c); } }, 'Copiar legenda do Instagram'),
          fichaOk ? null : h('div', { class: 'notice warn' }, 'Confira a ficha técnica antes de publicar.'),
          h('div', { class: 'muted small' }, igual ? 'Mesmo texto do catálogo (cabe no limite do Instagram).' : 'Versão reduzida, porque o texto do catálogo passa do limite do Instagram.'),
          h('div', { class: 'field' }, h('label', null, `Legenda do Instagram (${len} de 2.200 caracteres)`),
            caixaTexto({ id: 'ig-' + c._id, texto: T.instagram, mostrar: t => comPreco(t, c), label: 'Legenda', aoCopiar: () => registrarCopia(c), aoSalvar: salvarTexto('instagram'), dica: dicaPreco })),
          novaVersao,
          ficha);
      }
    }
  }

  if (S.autoCatalogo) {
    const segunda = S.autoCatalogo === 'segunda';
    S.autoCatalogo = false;
    if (isLoja && !T.catalogoDesc && S.sample && !S.writing) {
      const btn = panel.querySelector('.empty .btn') || h('button');
      setTimeout(() => regen(btn, 'catalogo', { auto: true, segunda }), 0);
    }
  }

  // histórico do anúncio: eventos registrados + preços antigos (carros cadastrados antes do histórico)
  const eventos = (c.historico && c.historico.length) ? c.historico.slice() :
    (c.historicoPreco || []).map(x => ({ em: x.em, texto: x.de ? `Preço: ${fmtN(x.de)} → ${fmtN(x.para)}` : `Cadastrado por ${fmtR(x.para)}` }));
  eventos.sort((a, b) => String(b.em).localeCompare(String(a.em)));
  const showAll = !!S.histAll;
  const ultimaRed = [...(c.historicoPreco || [])].reverse().find(x => x.de && x.para < x.de);
  const fotos = c.fotos || [];
  const ST_NOME = { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido' };
  const setStatus = async (st) => {
    const antes = c.status || 'disponivel', desfaz = antes === 'vendido' && st !== 'vendido';
    let venda = null;
    if (st === 'vendido') { venda = await vendaBox(c); if (!venda) return; }
    if (desfaz && !await confirmBox('Desfazer a venda?', c.vendidoPorFora ? `${titulo(c)} volta para o estoque (a venda por fora fica registrada como desfeita).` : `${titulo(c)} volta para o estoque e a venda sai dos relatórios (fica registrada como "venda desfeita").`, 'Desfazer venda')) return;
    const eraFora = !!c.vendidoPorFora;   // guardado antes de salvar (o carro muda depois)
    try {
      const textoVenda =!venda ? '' : venda.porFora ? ' por fora (o dono vendeu, sem ganho para a CARRU)' : ` por ${fmtN(venda.valorVenda)}` + (venda.comprador ? ` para ${venda.comprador.nome}` : '');
      const patch = { status: st, vendidoEm: st === 'vendido' ? nowISO() : null, historico: comHistorico(c, `Situação: ${ST_NOME[antes]} → ${ST_NOME[st]}` + textoVenda) };
      if (venda) Object.assign(patch, camposDaVenda(venda));
      if (desfaz) Object.assign(patch, camposSemVenda());
      await atualizar(c._id, patch);
      if (venda) registrarVenda(Object.assign({}, c, patch), venda);
      if (desfaz) registrarVendaDesfeita(c, eraFora);
      toast(venda && venda.porFora ? 'Registrado como vendido por fora' : st === 'vendido' ? 'Venda registrada' : desfaz ? 'Venda desfeita' : 'Situação atualizada');
    } catch (e) { toast(dbErro(e)); }
  };
  const setReduziu = async (n) => {
    try { await atualizar(c._id, { reduzirRestante: n, historico: comHistorico(c, n ? 'Etiqueta (REDUZIU) ligada' : 'Etiqueta (REDUZIU) desligada') }); toast(n ? '(REDUZIU) ligado' : '(REDUZIU) desligado'); } catch (e) { toast(dbErro(e)); }
  };
  const reduzBox = isLoja ? null : h('div', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, 'Etiqueta (REDUZIU)'),
      h('span', { class: 'chip ' + ((c.reduzirRestante || 0) > 0 ? 'good' : '') }, (c.reduzirRestante || 0) > 0 ? 'Ligada' : 'Desligada')),
    h('div', { class: 'small muted' }, (c.reduzirRestante || 0) > 0
      ? `Aparece no anúncio e nas próximas ${c.reduzirRestante} ${c.reduzirRestante === 1 ? 'lista copiada' : 'listas copiadas'}.` + (ultimaRed ? ` Preço reduzido de ${fmtN(ultimaRed.de)} para ${fmtN(ultimaRed.para)} em ${new Date(ultimaRed.em).toLocaleDateString('pt-BR')}.` : '')
      : 'Liga sozinha quando você baixa o preço em Editar.'),
    h('div', { class: 'actions' }, (c.reduzirRestante || 0) > 0 ? h('button', { class: 'btn', onclick: () => setReduziu(0) }, 'Desligar (REDUZIU)') : h('button', { class: 'btn', onclick: () => setReduziu(2) }, 'Ligar (REDUZIU)')));
  const histBox = h('div', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, 'Histórico do anúncio'), h('span', { class: 'small muted' }, `${eventos.length} ${eventos.length === 1 ? 'registro' : 'registros'}`)),
    eventos.length ? h('ul', { class: 'timeline' }, (showAll ? eventos : eventos.slice(0, 6)).map(e => {
      const d = new Date(e.em);
      return h('li', null, h('time', { datetime: e.em }, d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })), h('span', null, e.texto));
    })) : h('div', { class: 'small muted' }, 'Sem registros ainda. Mudanças de preço, situação e textos aparecem aqui.'),
    eventos.length > 6 ? h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { S.histAll = !showAll; render(); } }, showAll ? 'Ver menos' : `Ver tudo (${eventos.length})`)) : null);
  return h('div', { class: 'stack' },
    (() => {
      // carro de combo: volta para o combo (o carro "só vende junto" não aparece no Repasse)
      const cbs = typeof combosDoCarro === 'function' ? combosDoCarro(c._id) : [];
      if (cbs.length) return h('div', { class: 'stack', style: 'gap:6px' },
        h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => go('comboDet', { comboId: cbs[0]._id }) }, '← ' + nomeCombo(cbs[0])),
        h('div', { class: 'notice info small' }, 'Este carro faz parte do ' + cbs.map(nomeCombo).join(' e do ') + '. O que você muda aqui (preço, texto, fotos) entra no texto do combo.'));
      return h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => go(c.soCombo ? 'combo' : 'estoque') }, c.soCombo ? '← Combos' : '← Estoque');
    })(),
    h('div', { class: 'split' },
      h('div', { class: 'stack' },
        h('div', { class: 'hero-wrap' },
          fotos.length ? h('img', { class: 'hero-photo', src: blobUrl(fotos[0]), alt: titulo(c), onclick: () => verMidia(midiaDoCarro(c), 0, titulo(c)) }) : h('div', { class: 'thumb', style: 'width:100%;height:110px;font-size:1.4rem' }, 'sem foto'),
          // Selo na capa: avisa que o carro tem vídeo (os vídeos ficam no fim da fileira) e abre o primeiro
          (c.videos || []).length ? h('button', { type: 'button', class: 'hero-videos', onclick: () => verMidia(midiaDoCarro(c), fotos.length, titulo(c)) },
            h('span', { class: 'play', 'aria-hidden': 'true' }, '▶'), `${c.videos.length} ${c.videos.length === 1 ? 'vídeo' : 'vídeos'}`) : null),
        fotos.length > 1 || (c.videos || []).length ? h('div', { class: 'photos' },
          fotos.slice(1).map((id, i) => h('div', { class: 'photo' }, h('img', { src: blobUrl(id), alt: `Foto ${i + 2}`, loading: 'lazy', style: 'cursor:zoom-in', onclick: () => verMidia(midiaDoCarro(c), i + 1, titulo(c)) }))),
          (c.videos || []).map((id, i) => miniVideo(id, `Vídeo ${i + 1}`, () => verMidia(midiaDoCarro(c), fotos.length + i, titulo(c))))) : null,
        botaoBaixarMidia(c),
        h('div', null,
          h('div', { class: 'muted small' }, (isLoja ? 'Loja' : 'Repasse') + (c.cidade ? ' · ' + c.cidade : '')),
          h('h1', null, titulo(c)),
          h('div', { class: 'muted' }, [c.versao, c.ano, c.km != null && c.km !== '' ? fmtN(c.km) + ' km' : '', c.cambio, c.combustivel, c.cor].filter(Boolean).join(' · ')),
          h('div', { class: 'chips' }, chipsFor(c))),
        h('dl', { class: 'kv' },
          h('dt', null, 'Preço'), h('dd', null, fmtR(c.preco)),
          c.fipe ? [h('dt', null, 'FIPE'), h('dd', null, fmtR(c.fipe))] : null,
          margem(c) ? [h('dt', null, 'Margem'), h('dd', null, `${fmtR(margem(c).valor)} (${margem(c).pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)`)] : null,
          c.vendeLojaPor ? [h('dt', null, 'Vende na loja por'), h('dd', null, fmtR(c.vendeLojaPor))] : null,
          c.status !== 'vendido' && RG.num(c.comissao) != null ? [h('dt', null, 'Comissão combinada'), h('dd', null, fmtR(c.comissao))] : null,
          c.status === 'vendido' && c.vendidoPorFora ? [h('dt', null, 'Venda'), h('dd', null, 'Vendido por fora pelo dono · a CARRU não recebeu nada')] : null,
          RG.num(c.gastos) != null ? [h('dt', null, 'Gastos da CARRU'), h('dd', null, fmtR(c.gastos))] : null,
          c.status === 'vendido' && !c.vendidoPorFora && RG.num(c.valorVenda) != null ? [h('dt', null, 'Vendido por'), h('dd', null, fmtR(c.valorVenda) + (l => l != null ? ` · lucro ${fmtR(l)}` : '')(RG.lucroDaVenda({ comissao: c.comissaoRecebida, gastos: c.gastos })))] : null,
          c.status === 'vendido' && !c.vendidoPorFora ? [h('dt', null, 'Comissão recebida'), h('dd', null, RG.num(c.comissaoRecebida) != null ? fmtR(c.comissaoRecebida) : 'não informada')] : null,
          c.status === 'vendido' && RG.num(c.comissaoRecebida) != null ? [h('dt', null, 'Para onde foi'), h('dd', null, textoDestinosR(c.comissaoDestinos) || 'não informado')] : null,
          !isLoja && c.estadoGeral ? [h('dt', null, 'Estado geral'), h('dd', null, ESTADOS[c.estadoGeral])] : null,
          c.placa ? [h('dt', null, 'Placa'), h('dd', null, RG.formatarPlaca(c.placa))] : null),
        h('div', { class: 'actions grid n' + (3 + ((c.status || 'disponivel') !== 'vendido' ? 1 : 0) + (S.admin ? 1 : 0)) },
          h('button', { class: 'btn', onclick: () => editarCarro(c._id) }, 'Editar'),
          h('button', { class: 'btn', onclick: () => editarObsInterna(c) }, String(c.obsInterna || '').trim() ? 'Editar observação' : 'Observação'),
          (c.status || 'disponivel') !== 'vendido' ? h('button', { class: 'btn', onclick: () => setStatus('vendido') }, 'Vendido') : h('button', { class: 'btn', onclick: () => setStatus('disponivel') }, 'Disponível'),
          (c.status || 'disponivel') === 'disponivel' ? h('button', { class: 'btn', onclick: () => setStatus('reservado') }, 'Reservar')
            : c.status === 'reservado' ? h('button', { class: 'btn', onclick: () => setStatus('disponivel') }, 'Tirar reserva') : null,
          S.admin ? h('button', { class: 'btn danger', onclick: async () => {
            if (!await confirmBox('Mover para a lixeira?', `${titulo(c)} sai do estoque e fica na lixeira por ${TRASH_DAYS} dias, podendo ser restaurado.`, 'Mover para a lixeira', true)) return;
            try { await atualizar(c._id, { deletadoEm: nowISO() }); registrarMov('remocao', c); toast('Movido para a lixeira'); go('estoque'); } catch (e) { toast(dbErro(e)); }
          } }, 'Apagar') : null),
        c.status === 'vendido' && !c.vendidoPorFora ? h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => corrigirVenda(c) }, 'Corrigir valores da venda')) : null,
        // observação interna: junto da situação/reserva, só aqui na página do carro (nunca nos textos de anúncio)
        String(c.obsInterna || '').trim() ? h('div', { class: 'notice warn obs-interna' },
          h('div', { class: 'small', style: 'font-weight:700;margin-bottom:2px' }, 'Observação interna · não aparece nos anúncios'),
          h('div', { style: 'white-space:pre-wrap' }, c.obsInterna.trim())) : null,
        c.status === 'vendido' && !c.vendidoPorFora ? blocoCompradorCarro(c) : null,
    blocoDonoCarro(c),
        reduzBox,
        histBox),
      h('div', { class: 'card stack' },
        h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(S.tab === k), onclick: () => { S.tab = k; render(); } }, l))),
        panel)),
    copyMain && copyMain.txt ? h('div', { class: 'copybar' },
      h('button', { class: 'btn primary block', onclick: () => { copyText(copyMain.txt, copyMain.label); registrarCopia(c); } }, copyMain.btn)) : null);
}
// Observação interna direto na tela do carro (sem abrir o formulário). Nunca vai para os anúncios.
function editarObsInterna(c) {
  const txt = h('textarea', { id: 'obs-interna-rapida', style: 'min-height:110px', placeholder: 'Ex.: chave reserva na gaveta; trocar pneu antes de entregar' });
  txt.value = c.obsInterna || '';
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) ov.remove(); } },
    h('form', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Observação interna', onsubmit: async e => {
      e.preventDefault();
      const novo = txt.value.trim();
      try { await atualizar(c._id, { obsInterna: novo }); ov.remove(); toast(novo ? 'Observação salva.' : 'Observação removida.'); render(); } catch (err) { toast(dbErro(err)); }
    } },
      h('h2', null, 'Observação interna'),
      h('p', { class: 'muted small', style: 'margin:0' }, 'Visível só aqui no sistema. Não aparece nos anúncios.'),
      h('div', { class: 'field' }, h('label', { for: 'obs-interna-rapida' }, 'Observação'), txt),
      h('div', { class: 'actions end' }, h('button', { type: 'button', class: 'btn', onclick: () => ov.remove() }, 'Cancelar'), h('button', { type: 'submit', class: 'btn primary' }, 'Salvar'))));
  document.body.append(ov); txt.focus();
}
// Comprador do carro vendido (mesmo cadastro de pessoas e empresas): mostra, adiciona ou troca
function blocoCompradorCarro(c) {
  const p = compradorDoCarro(c), nome = RG.nomeProprietario(p);
  if (!nome) return h('section', { class: 'card stack' }, h('div', { class: 'spread' }, h('h3', null, 'Comprador'), h('span', { class: 'muted small' }, 'não informado')),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => editarCompradorDoCarro(c) }, 'Adicionar comprador')));
  const wa = linkWhats(p.telefone), id = c.compradorId && S.proprietarios.has(c.compradorId) ? c.compradorId : null;
  const tambemDono = id && carrosDoDono(id).filter(x => x._id !== c._id).length;
  return h('section', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, 'Comprador'), h('span', { class: 'chip' }, p.tipo === 'PJ' ? 'Empresa' : 'Pessoa física')),
    h('dl', { class: 'kv' },
      h('dt', null, p.tipo === 'PJ' ? 'Empresa' : 'Nome'), h('dd', null, nome),
      p.tipo === 'PJ' ? [h('dt', null, 'Responsável'), h('dd', null, p.responsavel || '—')] : null,
      h('dt', null, 'Telefone'), h('dd', null, p.telefone ? h('a', { href: 'tel:' + RG.soDigitos(p.telefone) }, p.telefone) : '—')),
    tambemDono ? h('div', { class: 'small muted' }, `Também é proprietário de ${tambemDono} ${tambemDono === 1 ? 'carro' : 'carros'} no cadastro.`) : null,
    h('div', { class: 'actions' },
      id ? h('button', { class: 'btn', onclick: () => go('proprietario', { donoId: id }) }, 'Ver cadastro') : null,
      wa ? h('a', { class: 'btn', href: wa, target: '_blank', rel: 'noopener' }, 'WhatsApp') : null,
      h('button', { class: 'btn', onclick: () => editarCompradorDoCarro(c) }, 'Trocar ou editar')));
}
// Proprietário do carro (pessoa ou empresa): mostra, adiciona ou troca, mesmo em carros já cadastrados
function blocoDonoCarro(c) {
  const p = donoDoCarro(c), nome = RG.nomeProprietario(p);
  if (!nome) return h('section', { class: 'card stack' }, h('div', { class: 'spread' }, h('h3', null, 'Proprietário'), h('span', { class: 'muted small' }, 'não informado')),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => editarDonoDoCarro(c) }, 'Adicionar proprietário')));
  const wa = linkWhats(p.telefone);
  return h('section', { class: 'card stack' },
    h('div', { class: 'spread' }, h('h3', null, 'Proprietário'), h('span', { class: 'chip' }, p.tipo === 'PJ' ? 'Empresa' : 'Pessoa física')),
    h('dl', { class: 'kv' },
      h('dt', null, p.tipo === 'PJ' ? 'Empresa' : 'Nome'), h('dd', null, nome),
      p.tipo === 'PJ' ? [h('dt', null, 'Responsável'), h('dd', null, p.responsavel || '—')] : null,
      h('dt', null, 'Telefone'), h('dd', null, p.telefone ? h('a', { href: 'tel:' + RG.soDigitos(p.telefone) }, p.telefone) : '—')),
    h('div', { class: 'actions' },
      c.proprietarioId && S.proprietarios.has(c.proprietarioId) ? h('button', { class: 'btn', onclick: () => go('proprietario', { donoId: c.proprietarioId }) }, 'Ver todos os carros') : null,
      wa ? h('a', { class: 'btn', href: wa, target: '_blank', rel: 'noopener' }, 'WhatsApp') : null,
      h('button', { class: 'btn', onclick: () => editarDonoDoCarro(c) }, 'Trocar ou editar')));
}
// Miniatura de vídeo (mesmo tamanho das fotos, com o símbolo de play); usada na tela do carro e no formulário
// Miniatura do vídeo: o vídeo carrega fora da página (sem player na tela, que faz o navegador "piscar"), tiramos
// um quadro e mostramos como <img>. A imagem fica guardada na memória (CAPAS_VIDEO) para as próximas vezes.
const CAPAS_VIDEO = new Map(), CAPAS_PEDIDAS = new Map();
function quadroDoVideo(id) {
  if (CAPAS_PEDIDAS.has(id)) return CAPAS_PEDIDAS.get(id);
  const pr = umVideoPorVez(() => new Promise(ok => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    let feito = false;
    const fim = url => { if (feito) return; feito = true; v.removeAttribute('src'); v.load(); if (url) CAPAS_VIDEO.set(id, url); ok(url || ''); };
    const tirar = () => {
      if (!v.videoWidth) return;
      try {
        const lado = 200, cv = document.createElement('canvas'), k = Math.max(lado / v.videoWidth, lado / v.videoHeight);
        cv.width = lado; cv.height = lado;
        cv.getContext('2d').drawImage(v, (lado - v.videoWidth * k) / 2, (lado - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k);
        fim(cv.toDataURL('image/jpeg', 0.75));
      } catch { fim(''); }
    };
    v.addEventListener('loadedmetadata', () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch { tirar(); } });
    v.addEventListener('seeked', tirar);
    v.addEventListener('error', () => fim(''));
    setTimeout(() => fim(''), 20000);
    v.src = videoUrl(id);
  }));
  CAPAS_PEDIDAS.set(id, pr);
  return pr;
}
function capaDoVideo(id) {
  const img = h('img', { alt: '', src: CAPAS_VIDEO.get(id) || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' });
  if (!CAPAS_VIDEO.has(id)) quadroDoVideo(id).then(url => { if (url) img.src = url; });
  return img;
}
function miniVideo(id, rotulo, aoTocar) {
  return h('div', { class: 'photo video-mini' },
    h('button', { type: 'button', class: 'video-mini-btn', 'aria-label': 'Assistir ' + rotulo.toLowerCase(), onclick: aoTocar },
      capaDoVideo(id),
      h('span', { class: 'play', 'aria-hidden': 'true' }, '▶'),
      h('span', { class: 'tag-video', 'aria-hidden': 'true' }, 'VÍDEO')));
}
// Fotos e vídeos em tela cheia, como no WhatsApp: setas passam por todos, "Baixar" salva o que está aberto.
// itens: [{ tipo: 'foto' | 'video', url, nome, rotulo }] (midiaDoCarro).
function verMidia(itens, i, nomeBase) {
  if (!itens.length) return;
  let idx = Math.max(0, Math.min(i, itens.length - 1)), ultimaTroca = 0;
  const palco = h('div', { class: 'midia-palco' });
  const rot = h('span', { class: 'small muted rot' });
  const abrir = h('a', { class: 'btn abrir-aba', target: '_blank', rel: 'noopener' }, 'Abrir em nova aba');
  const zoom = zoomavel(palco);
  const mostrar = () => {
    const it = itens[idx];
    zoom.reset();
    palco.querySelector('video')?.pause();
    fill(palco, it.tipo === 'video' ? h('video', { src: it.url, controls: true, autoplay: true, playsinline: true }) : h('img', { src: it.url, alt: it.rotulo || '' }));
    rot.textContent = itens.length > 1 ? `${it.rotulo || ''} · ${idx + 1} de ${itens.length}` : (it.rotulo || '');
    abrir.href = it.url;
  };
  const nav = d => { if (itens.length < 2) return; idx = (idx + d + itens.length) % itens.length; ultimaTroca = Date.now(); mostrar(); };
  const tecla = e => { if (e.key === 'ArrowLeft') nav(-1); else if (e.key === 'ArrowRight') nav(1); else if (e.key === 'Escape') close(); };
  const close = () => { palco.querySelector('video')?.pause(); ov.remove(); document.removeEventListener('keydown', tecla); };
  // deslizar o dedo para o lado também passa (celular)
  let x0 = null;
  palco.addEventListener('touchstart', e => { x0 = e.touches.length === 1 && !zoom.ativo() ? e.touches[0].clientX : null; }, { passive: true });
  palco.addEventListener('touchmove', e => { if (e.touches.length > 1 || zoom.ativo()) x0 = null; }, { passive: true });
  palco.addEventListener('touchend', e => { if (x0 == null || zoom.ativo()) { x0 = null; return; } const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) nav(dx < 0 ? 1 : -1); });
  const ov = h('div', { class: 'overlay overlay-viewer', onclick: e => { if (e.target === ov && Date.now() - ultimaTroca > 700) close(); } },
    h('div', { class: 'dialog viewer', style: 'max-width:900px' }, palco,
      h('div', { class: 'viewer-bar' },
        itens.length > 1 ? h('div', { class: 'row' }, h('button', { class: 'btn', 'aria-label': 'Anterior', onclick: () => nav(-1) }, '←'), rot, h('button', { class: 'btn', 'aria-label': 'Próximo', onclick: () => nav(1) }, '→')) : rot,
        h('div', { class: 'row zoom-bts' },
          h('button', { class: 'btn', 'aria-label': 'Diminuir zoom', onclick: () => zoom.passo(1 / 1.5) }, '−'),
          h('button', { class: 'btn', 'aria-label': 'Aumentar zoom', onclick: () => zoom.passo(1.5) }, '+'),
          h('button', { class: 'btn', onclick: () => baixarMidia([itens[idx]], nomeBase) }, 'Baixar'),
          abrir,
          h('button', { class: 'btn primary', onclick: close }, 'Fechar')))));
  mostrar();
  document.body.append(ov);
  document.addEventListener('keydown', tecla);
}
// Zoom no visualizador: pinça com dois dedos, roda do mouse, duplo clique/toque (alterna 1x e 2,5x) e botões − / +.
// Com zoom, arrastar move a imagem; sem zoom, deslizar o dedo passa para a próxima.
function zoomavel(palco) {
  let s = 1, x = 0, y = 0, ultimoToque = 0;
  const pts = new Map();
  let pinca = null, arrasto = null;
  const el = () => palco.firstElementChild;
  const limitar = () => {
    const w = palco.clientWidth, hh = palco.clientHeight;
    x = Math.min(0, Math.max(w - w * s, x)); y = Math.min(0, Math.max(hh - hh * s, y));
    if (s <= 1.001) { s = 1; x = 0; y = 0; }
  };
  const aplicar = () => { const e = el(); if (!e) return; limitar(); e.style.transformOrigin = '0 0'; e.style.transform = s === 1 ? '' : `translate(${x}px, ${y}px) scale(${s})`; palco.classList.toggle('com-zoom', s > 1); };
  // zoom mantendo parado o ponto (px, py) do palco
  const zoomEm = (px, py, novo) => { novo = Math.min(6, Math.max(1, novo)); x = px - (px - x) * (novo / s); y = py - (py - y) * (novo / s); s = novo; aplicar(); };
  const pos = e => { const r = palco.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  palco.addEventListener('wheel', e => { e.preventDefault(); const [px, py] = pos(e); zoomEm(px, py, s * Math.exp(-e.deltaY * 0.0022)); }, { passive: false });
  palco.addEventListener('dblclick', e => { e.preventDefault(); const [px, py] = pos(e); zoomEm(px, py, s > 1 ? 1 : 2.5); });
  palco.addEventListener('pointerdown', e => {
    if (e.target.closest && e.target.tagName === 'VIDEO' && e.offsetY > e.target.clientHeight - 50 && s === 1) return;   // barra de controles do vídeo
    pts.set(e.pointerId, pos(e));
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinca = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s }; arrasto = null; ultimoToque = 0; }
    else if (pts.size === 1) {
      if (e.pointerType !== 'mouse') { const agora = Date.now(); if (agora - ultimoToque < 300) { const [px, py] = pos(e); zoomEm(px, py, s > 1 ? 1 : 2.5); ultimoToque = 0; return; } ultimoToque = agora; }
      if (s > 1) { arrasto = { px: pos(e), x, y }; try { palco.setPointerCapture(e.pointerId); } catch {} }
    }
  });
  palco.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, pos(e));
    if (pinca && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomEm((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, pinca.s * d / (pinca.d || 1));
      e.preventDefault();
    } else if (arrasto) {
      const [px, py] = pos(e); x = arrasto.x + px - arrasto.px[0]; y = arrasto.y + py - arrasto.px[1]; aplicar(); e.preventDefault();
    }
  });
  const solta = e => { pts.delete(e.pointerId); if (pts.size < 2) pinca = null; if (!pts.size) arrasto = null; };
  palco.addEventListener('pointerup', solta); palco.addEventListener('pointercancel', solta);
  return {
    ativo: () => s > 1,
    reset: () => { s = 1; x = 0; y = 0; aplicar(); },
    passo: k => zoomEm(palco.clientWidth / 2, palco.clientHeight / 2, s * k)
  };
}
// Usado no formulário (só os vídeos)
function verVideo(lista, i) { verMidia(lista.map((id, n) => ({ tipo: 'video', url: videoUrl(id), nome: `video ${n + 1}.mp4`, rotulo: `Vídeo ${n + 1}` })), i, 'video'); }

function botaoBaixarMidia(c) {
  const nf = (c.fotos || []).length, nv = (c.videos || []).length;
  if (!nf && !nv) return null;
  return h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => escolherMidia(c) },
    nv ? `Baixar fotos e vídeos (${nf + nv})` : `Baixar fotos (${nf})`));
}

// Escolher quais fotos e vídeos baixar: toque para marcar, "Todos" marca tudo
function escolherMidia(c) {
  const itens = midiaDoCarro(c), sel = new Set();
  const grade = h('div', { class: 'midia-grade' });
  const btnBaixar = h('button', { class: 'btn primary' });
  const btnTodos = h('button', { class: 'btn' });
  const atualizar = () => {
    [...grade.children].forEach((el, i) => { el.classList.toggle('sel', sel.has(i)); el.setAttribute('aria-pressed', sel.has(i) ? 'true' : 'false'); });
    btnBaixar.textContent = sel.size ? `Baixar ${sel.size} ${sel.size === 1 ? 'arquivo' : 'arquivos'}` : 'Escolha o que baixar';
    btnBaixar.disabled = !sel.size;
    btnTodos.textContent = sel.size === itens.length ? 'Desmarcar todos' : 'Marcar todos';
  };
  itens.forEach((it, i) => grade.append(h('button', { type: 'button', class: 'midia-item', 'aria-label': it.rotulo, onclick: () => { sel.has(i) ? sel.delete(i) : sel.add(i); atualizar(); } },
    it.tipo === 'video' ? capaDoVideo(it.id) : h('img', { src: it.url, alt: '', loading: 'lazy' }),
    it.tipo === 'video' ? h('span', { class: 'play', 'aria-hidden': 'true' }, '▶') : null,
    h('span', { class: 'marca', 'aria-hidden': 'true' }, '✓'))));
  const fechar = () => ov.remove();
  btnTodos.onclick = () => { if (sel.size === itens.length) sel.clear(); else itens.forEach((_, i) => sel.add(i)); atualizar(); };
  btnBaixar.onclick = () => { const lista = itens.filter((_, i) => sel.has(i)); fechar(); baixarMidia(lista, titulo(c)); };
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) fechar(); } },
    h('div', { class: 'dialog stack', style: 'max-width:640px' },
      h('div', { class: 'spread' }, h('h3', null, 'Escolha o que baixar'), btnTodos),
      h('div', { class: 'small muted' }, 'Toque nas fotos e vídeos para marcar.'),
      grade,
      h('div', { class: 'actions' }, btnBaixar, h('button', { class: 'btn', onclick: fechar }, 'Cancelar'))));
  atualizar();
  document.body.append(ov);
}

// Registro da tela
TELAS.carro = vCarro;
