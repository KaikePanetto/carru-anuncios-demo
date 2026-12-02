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

  const regen = async (btn, kind) => {
    if (!S.sample) { toast('IA indisponível aqui'); return; }
    if (S.writing) return;
    S.writing = kind + c._id;
    btn.disabled = true; const old = btn.textContent; btn.textContent = 'Escrevendo... (pode levar até 1 minuto)';
    try {
      if (kind === 'grupo') {
        const r = await iaParagrafo(c);
        await atualizar(c._id, { historico: comHistorico(c, 'Nova versão do texto do anúncio gerada pela IA'), textos: Object.assign({}, T, { paragrafo: String(r.paragrafo || T.paragrafo || ''), resumoCurto: String(r.resumoCurto || T.resumoCurto || '') }) });
      } else {
        const r = await iaCatalogo(c, S.ajusteIA || '');
        await atualizar(c._id, { fichaConferida: false, historico: comHistorico(c, T.catalogoDesc ? 'Nova versão do catálogo e do Instagram gerada pela IA' : 'Catálogo e Instagram escritos pela IA'), textos: Object.assign({}, T, { catalogoNome: String(r.nome || ''), catalogoDesc: String(r.descricao || ''), instagram: String(r.instagram || '') }) });
      }
      toast('Texto novo pronto');
    } catch (e) { toast(e && e.code && !['invalid_argument', 'quota_exceeded'].includes(e.code) ? iaErro(e) : dbErro(e)); }
    S.writing = null;
    btn.disabled = false; btn.textContent = old;
    if (S.view === 'carro') render();
  };
  const busyBtn = (b, kind) => { if (S.writing === kind + c._id) { b.disabled = true; b.textContent = 'Escrevendo... (pode levar até 1 minuto)'; } return b; };

  if (S.tab === 'grupo') {
    const txt = textoGrupo(c);
    const b = h('button', { class: 'btn' }, 'Gerar outra versão');
    b.onclick = () => regen(b, 'grupo'); busyBtn(b, 'grupo');
    copyMain = { txt, label: 'Anúncio', btn: 'Copiar anúncio' };
    add(panel,
      !T.paragrafo ? h('div', { class: 'notice warn' }, 'Ainda não há texto sobre o estado do carro. Toque em "Gerar outra versão" ou escreva em Editar.') : null,
      h('button', { class: 'btn primary block', onclick: () => { copyText(txt, 'Anúncio'); registrarCopia(c); } }, 'Copiar anúncio'),
      bubble(txt, 'Anúncio', () => registrarCopia(c)),
      h('div', { class: 'muted small' }, 'Dica: toque no texto para copiar tudo.'),
      h('div', { class: 'actions' }, b),
      h('div', { class: 'muted small' }, motivoMargem(c)));
  } else {
    const has = T.catalogoDesc;
    const b = h('button', { class: 'btn' + (has ? '' : ' primary') }, has ? 'Gerar outra versão' : 'Escrever com IA');
    b.onclick = () => regen(b, 'catalogo'); busyBtn(b, 'catalogo');
    if (!has) add(panel,h('div', { class: 'empty' }, h('h2', null, 'Texto ainda não escrito'), h('p', null, 'A IA escreve o catálogo e a legenda do Instagram a partir dos dados do carro.'), b));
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
          h('div', { class: 'copyrow' }, h('div', { class: 'field' }, h('label', null, `Nome do produto (${(T.catalogoNome || '').length}/60)`), h('div', { class: 'bubble' }, T.catalogoNome || '')), h('button', { class: 'btn', onclick: () => copyText(T.catalogoNome || '', 'Nome') }, 'Copiar')),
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
    S.autoCatalogo = false;
    if (isLoja && !T.catalogoDesc && S.sample && !S.writing) {
      const btn = panel.querySelector('.empty .btn') || h('button');
      setTimeout(() => regen(btn, 'catalogo'), 0);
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
    if (desfaz && !await confirmBox('Desfazer a venda?', `${titulo(c)} volta para o estoque e a venda sai dos relatórios (fica registrada como "venda desfeita").`, 'Desfazer venda')) return;
    try {
      const patch = { status: st, vendidoEm: st === 'vendido' ? nowISO() : null, historico: comHistorico(c, `Situação: ${ST_NOME[antes]} → ${ST_NOME[st]}` + (venda ? ` por ${fmtN(venda.valorVenda)}` : '')) };
      if (venda) { patch.valorVenda = venda.valorVenda; patch.comissaoRecebida = venda.comissao; Object.assign(patch, destinosNoCarro(venda)); if (venda.custo != null) patch.custo = venda.custo; }
      if (desfaz) { patch.valorVenda = null; patch.comissaoRecebida = null; Object.assign(patch, destinosNoCarro(null)); }
      await atualizar(c._id, patch);
      if (venda) registrarMov('venda', Object.assign({}, c, patch), { valorVenda: venda.valorVenda, comissao: venda.comissao, destinos: venda.destinos });
      if (desfaz) registrarMov('venda_desfeita', c);
      toast(st === 'vendido' ? 'Venda registrada' : desfaz ? 'Venda desfeita' : 'Situação atualizada');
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
    h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => go('estoque') }, '← Estoque'),
    h('div', { class: 'split' },
      h('div', { class: 'stack' },
        fotos.length ? h('img', { class: 'hero-photo', src: blobUrl(fotos[0]), alt: titulo(c), onclick: () => verFoto(fotos, 0) }) : h('div', { class: 'thumb', style: 'width:100%;height:110px;font-size:1.4rem' }, 'sem foto'),
        fotos.length > 1 ? h('div', { class: 'photos' }, fotos.slice(1).map((id, i) => h('div', { class: 'photo' }, h('img', { src: blobUrl(id), alt: `Foto ${i + 2}`, loading: 'lazy', style: 'cursor:zoom-in', onclick: () => verFoto(fotos, i + 1) })))) : null,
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
          RG.num(c.custo) != null ? [h('dt', null, 'Custo'), h('dd', null, fmtR(c.custo))] : null,
          c.status === 'vendido' && RG.num(c.valorVenda) != null ? [h('dt', null, 'Vendido por'), h('dd', null, fmtR(c.valorVenda) + (RG.num(c.custo) != null ? ` · lucro ${fmtR(c.valorVenda - c.custo)}` : ''))] : null,
          c.status === 'vendido' ? [h('dt', null, 'Comissão recebida'), h('dd', null, RG.num(c.comissaoRecebida) != null ? fmtR(c.comissaoRecebida) : 'não informada')] : null,
          c.status === 'vendido' && RG.num(c.comissaoRecebida) != null ? [h('dt', null, 'Para onde foi'), h('dd', null, textoDestinosR(c.comissaoDestinos) || 'não informado')] : null,
          !isLoja && c.estadoGeral ? [h('dt', null, 'Estado geral'), h('dd', null, ESTADOS[c.estadoGeral])] : null),
        h('div', { class: 'actions grid n' + (2 + ((c.status || 'disponivel') !== 'vendido' ? 1 : 0) + (S.admin ? 1 : 0)) },
          h('button', { class: 'btn', onclick: () => editarCarro(c._id) }, 'Editar'),
          (c.status || 'disponivel') !== 'vendido' ? h('button', { class: 'btn', onclick: () => setStatus('vendido') }, 'Vendido') : h('button', { class: 'btn', onclick: () => setStatus('disponivel') }, 'Disponível'),
          (c.status || 'disponivel') === 'disponivel' ? h('button', { class: 'btn', onclick: () => setStatus('reservado') }, 'Reservar')
            : c.status === 'reservado' ? h('button', { class: 'btn', onclick: () => setStatus('disponivel') }, 'Tirar reserva') : null,
          S.admin ? h('button', { class: 'btn danger', onclick: async () => {
            if (!await confirmBox('Mover para a lixeira?', `${titulo(c)} sai do estoque e fica na lixeira por ${TRASH_DAYS} dias, podendo ser restaurado.`, 'Mover para a lixeira', true)) return;
            try { await atualizar(c._id, { deletadoEm: nowISO() }); registrarMov('remocao', c); toast('Movido para a lixeira'); go('estoque'); } catch (e) { toast(dbErro(e)); }
          } }, 'Apagar') : null),
        c.status === 'vendido' ? h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => corrigirVenda(c) }, 'Corrigir valores da venda')) : null,
        // observação interna: junto da situação/reserva, só aqui na página do carro (nunca nos textos de anúncio)
        String(c.obsInterna || '').trim() ? h('div', { class: 'notice warn obs-interna' },
          h('div', { class: 'small', style: 'font-weight:700;margin-bottom:2px' }, 'Observação interna · não aparece nos anúncios'),
          h('div', { style: 'white-space:pre-wrap' }, c.obsInterna.trim())) : null,
        blocoDonoCarro(c),
        reduzBox,
        histBox),
      h('div', { class: 'card stack' },
        h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(S.tab === k), onclick: () => { S.tab = k; render(); } }, l))),
        panel)),
    copyMain && copyMain.txt ? h('div', { class: 'copybar' },
      h('button', { class: 'btn primary block', onclick: () => { copyText(copyMain.txt, copyMain.label); registrarCopia(c); } }, copyMain.btn)) : null);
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
function verFoto(fotos, i) {
  let idx = i;
  const img = h('img', { src: blobUrl(fotos[idx]), alt: '' });
  // teclado: ← → passam as fotos, Esc fecha
  const tecla = e => { if (e.key === 'ArrowLeft') nav(-1); else if (e.key === 'ArrowRight') nav(1); else if (e.key === 'Escape') close(); };
  const close = () => { ov.remove(); document.removeEventListener('keydown', tecla); };
  let ultimaTroca = 0;
  const nav = d => { if (fotos.length < 2) return; idx = (idx + d + fotos.length) % fotos.length; img.src = blobUrl(fotos[idx]); link.href = blobUrl(fotos[idx]); ultimaTroca = Date.now(); };
  const link = h('a', { class: 'btn', href: blobUrl(fotos[idx]), target: '_blank', rel: 'noopener' }, 'Abrir em nova aba');
  // clique fora fecha, mas não logo depois de passar foto (clique rápido nas setas não pode fechar sem querer)
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov && Date.now() - ultimaTroca > 700) close(); } },
    h('div', { class: 'dialog viewer', style: 'max-width:900px' }, img,
      h('div', { class: 'row', style: 'justify-content:space-between' },
        fotos.length > 1 ? h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => nav(-1) }, '←'), h('button', { class: 'btn', onclick: () => nav(1) }, '→')) : h('span'),
        h('div', { class: 'row' }, link, h('button', { class: 'btn primary', onclick: close }, 'Fechar')))));
  document.body.append(ov);
  document.addEventListener('keydown', tecla);
}

// Registro da tela
TELAS.carro = vCarro;
