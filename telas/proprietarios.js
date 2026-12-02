// CARRU Anúncios · Tela: Clientes (pessoas e empresas: proprietárias dos carros e/ou compradoras; um cadastro só).
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
// Cadastro agrupado: busca por empresa, pessoa, responsável ou telefone; cada um mostra os carros e as vendas (contabilidade).
'use strict';

// Números de um proprietário: carros em estoque, vendas efetivas e totais
function numerosDono(id) {
  const carros = carrosDoDono(id);
  const vendas = RG.vendasEfetivas(S.movs).filter(m => m.proprietarioId === id);
  return {
    estoque: carros.filter(c => (c.status || 'disponivel') !== 'vendido'),
    vendidosSemRegistro: carros.filter(c => c.status === 'vendido' && !vendas.some(m => m.carroId === c._id)),
    vendas,
    faturamento: vendas.reduce((t, m) => t + (RG.num(m.valorVenda) || 0), 0),
    comissoes: vendas.reduce((t, m) => t + (RG.num(m.comissao) || 0), 0),
    // A mesma pessoa/empresa como compradora
    compras: RG.vendasEfetivas(S.movs).filter(m => m.compradorId === id),
    compradosSemRegistro: carrosCompradosPor(id).filter(c => !RG.vendasEfetivas(S.movs).some(m => m.carroId === c._id && m.compradorId === id))
  };
}

function vProprietarios() {
  const tipo = S.donoTipo || 'todos', q = S.donoBusca || '';
  const todos = listaDonos();
  const papel = S.donoPapel || 'todos';
  const lista = todos.filter(p => (tipo === 'todos' || p.tipo === tipo) && RG.proprietarioCombina(p, q) && (papel === 'todos' || (papel === 'compradores' ? numerosDono(p._id).compras.length : carrosDoDono(p._id).length || numerosDono(p._id).vendas.length)));
  const semDono = [...S.cars.values()].filter(c => !c.deletadoEm && !RG.nomeProprietario(donoDoCarro(c))).length;
  const busca = h('input', { type: 'search', id: 'dono-busca', placeholder: 'Buscar empresa, pessoa, responsável ou telefone', value: q, 'aria-label': 'Buscar cliente',
    oninput: e => { S.donoBusca = e.target.value; const pos = e.target.selectionStart; render(); const el = document.getElementById('dono-busca'); el.focus(); el.setSelectionRange(pos, pos); } });
  return h('div', { class: 'stack' },
    h('div', { class: 'spread' },
      h('div', null, h('h1', null, 'Clientes'), h('div', { class: 'muted small' }, `Proprietários e compradores, num cadastro só · ${fmtN(todos.filter(p => p.tipo !== 'PJ').length)} pessoas · ${fmtN(todos.filter(p => p.tipo === 'PJ').length)} empresas`)),
      h('button', { class: 'btn primary', onclick: async () => {
        const r = await donoBox('Novo cliente', null, { semEscolher: true }); if (!r) return;
        try { const id = await salvarProprietario(r.dados); toast('Cliente salvo'); go('proprietario', { donoId: id }); } catch (e) { toast(dbErro(e)); }
      } }, 'Novo cliente')),
    h('section', { class: 'card stack' },
      h('div', { class: 'field' }, busca),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Filtrar por tipo' },
        ...[['todos', 'Todos'], ['PF', 'Pessoas'], ['PJ', 'Empresas']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(tipo === v), onclick: () => { S.donoTipo = v; render(); } }, l))),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Filtrar por papel' },
        ...[['todos', 'Todos'], ['proprietarios', 'Proprietários'], ['compradores', 'Compradores']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(papel === v), onclick: () => { S.donoPapel = v; render(); } }, l)))),
    semDono ? h('div', { class: 'notice info' }, `${fmtN(semDono)} ${semDono === 1 ? 'carro ainda não tem' : 'carros ainda não têm'} proprietário. Abra o carro e toque em "Adicionar proprietário", ou abra um proprietário e use "Adicionar carros já cadastrados".`) : null,
    lista.length ? h('div', { class: 'stack' }, lista.map(p => {
      const n = numerosDono(p._id);
      return h('button', { class: 'card dono-item', onclick: () => go('proprietario', { donoId: p._id }) },
        h('div', { style: 'min-width:0' },
          h('div', { class: 'name' }, p.nome, ' ', h('span', { class: 'chip' }, p.tipo === 'PJ' ? 'Empresa' : 'Pessoa física'),
            carrosDoDono(p._id).length || n.vendas.length ? [' ', h('span', { class: 'chip' }, 'Proprietário')] : null,
            n.compras.length || carrosCompradosPor(p._id).length ? [' ', h('span', { class: 'chip good' }, 'Comprador')] : null),
          h('div', { class: 'muted small' }, [p.tipo === 'PJ' && p.responsavel ? 'Responsável: ' + p.responsavel : '', p.telefone].filter(Boolean).join(' · ') || 'Sem telefone')),
        h('div', { class: 'small muted', style: 'text-align:right;white-space:nowrap' }, `${fmtN(n.estoque.length)} em estoque`, h('br'), `${fmtN(n.vendas.length)} ${n.vendas.length === 1 ? 'venda' : 'vendas'}`,
          n.compras.length ? [h('br'), `${fmtN(n.compras.length)} ${n.compras.length === 1 ? 'compra' : 'compras'}`] : null));
    })) : h('div', { class: 'empty' }, h('p', null, todos.length ? 'Ninguém encontrado. Tente outra busca.' : 'Nenhum cliente cadastrado ainda. Eles entram aqui quando você preenche o proprietário no cadastro do carro, o comprador na venda, ou pelo botão "Novo cliente".')));
}

function vProprietario() {
  const p = S.proprietarios.get(S.donoId);
  if (!p) return h('div', { class: 'stack' },
    h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => go('proprietarios') }, '← Clientes'),
    h('div', { class: 'empty' }, h('p', null, 'Cliente não encontrado.')));
  const n = numerosDono(p._id), wa = linkWhats(p.telefone);
  const linhaCarro = c => h('button', { class: 'car', onclick: () => go('carro', { carId: c._id, tab: null }) },
    thumbFor(c),
    h('div', { style: 'min-width:0' },
      h('div', { class: 'name' }, titulo(c)),
      h('div', { class: 'sub' }, [c.versao, c.ano, c.estoque === 'loja' ? 'Loja' : 'Repasse'].filter(Boolean).join(' · ')),
      h('div', { class: 'price' }, c.preco ? fmtR(c.preco) : 'Sem preço'),
      h('div', { class: 'chips' }, chipsFor(c))));
  return h('div', { class: 'stack' },
    h('button', { class: 'btn ghost', style: 'justify-self:start;padding-left:0', onclick: () => go('proprietarios') }, '← Clientes'),
    h('section', { class: 'card stack' },
      h('div', null, h('div', { class: 'muted small' }, p.tipo === 'PJ' ? 'Empresa (PJ)' : 'Pessoa física (PF)'), h('h1', null, p.nome)),
      h('dl', { class: 'kv' },
        p.tipo === 'PJ' ? [h('dt', null, 'Responsável'), h('dd', null, p.responsavel || '—')] : null,
        h('dt', null, 'Telefone'), h('dd', null, p.telefone ? h('a', { href: 'tel:' + RG.soDigitos(p.telefone) }, p.telefone) : '—'),
        h('dt', null, 'No cadastro desde'), h('dd', null, p.criadoEm ? new Date(p.criadoEm).toLocaleDateString('pt-BR') : '—')),
      h('div', { class: 'actions' },
        wa ? h('a', { class: 'btn', href: wa, target: '_blank', rel: 'noopener' }, 'Chamar no WhatsApp') : null,
        h('button', { class: 'btn', onclick: async () => {
          const r = await donoBox('Editar cliente', p, { semEscolher: true, id: p._id, dica: 'A mudança vale para todos os carros e vendas desta pessoa ou empresa.' }); if (!r) return;
          try { if (await editarCadastroDono(p._id, r.dados)) { toast('Cliente atualizado'); render(); } } catch (e) { toast(dbErro(e)); }
        } }, 'Editar dados'),
        h('button', { class: 'btn', onclick: () => vincularCarros(p) }, 'Adicionar carros já cadastrados'),
        S.admin ? h('button', { class: 'btn danger', onclick: async () => {
          const qtd = carrosDoDono(p._id).length;
          if (!await confirmBox('Apagar do cadastro?', `${p.nome} sai do cadastro de clientes.` + (qtd ? ` Os ${qtd} carros dele continuam com o nome guardado, e as vendas continuam nos relatórios.` : ''), 'Apagar', true)) return;
          try { await colDonos().doc(p._id).delete(); S.proprietarios.delete(p._id); toast('Apagado do cadastro'); go('proprietarios'); } catch (e) { toast(dbErro(e)); }
        } }, 'Apagar') : null)),
    h('div', { class: 'stats' },
      stat('Em estoque', fmtN(n.estoque.length)),
      stat('Vendas', fmtN(n.vendas.length)),
      stat('Valor vendido', fmtR(n.faturamento), 'soma das vendas'),
      stat('Comissões', fmtR(n.comissoes), 'recebidas nessas vendas'),
      stat('Compras', fmtN(n.compras.length), n.compras.length ? fmtR(n.compras.reduce((t, m) => t + (RG.num(m.valorVenda) || 0), 0)) + ' em carros comprados' : 'carros que comprou da CARRU')),
    h('section', { class: 'card stack' }, h('h3', null, `Carros em estoque (${n.estoque.length})`),
      n.estoque.length ? h('div', { class: 'stack' }, n.estoque.map(linhaCarro)) : h('div', { class: 'small muted' }, 'Nenhum carro desta pessoa ou empresa no estoque agora.')),
    h('section', { class: 'card stack' }, h('h3', null, `Vendas (${n.vendas.length})`),
      tabelaHTML([{ nome: 'Data', v: m => new Date(m.em).toLocaleDateString('pt-BR') }, { nome: 'Carro', v: m => m.carro + (m.versao ? ' ' + m.versao : '') + (m.ano ? ' ' + m.ano : '') },
        { nome: 'Vendido por', num: true, v: m => m.valorVenda == null ? '—' : fmtR(m.valorVenda) }, { nome: 'Comissão', num: true, v: m => m.comissao == null ? '—' : fmtR(m.comissao) },
        { nome: 'Para onde foi', v: m => RG.textoDestinos(m.destinos, fmtN) || '—' }], n.vendas.slice().reverse(), 'Nenhuma venda registrada para esta pessoa ou empresa.'),
      n.vendidosSemRegistro.length ? h('div', { class: 'small muted' }, `${n.vendidosSemRegistro.length} carro(s) marcado(s) como vendido sem valores registrados: abra o carro e use "Corrigir valores da venda".`) : null),
    h('section', { class: 'card stack' }, h('h3', null, `Compras (${n.compras.length})`),
      h('div', { class: 'small muted' }, 'Carros que esta pessoa ou empresa comprou. O comprador é escolhido na hora de registrar a venda (ou depois, no carro vendido).'),
      tabelaHTML([{ nome: 'Data', v: m => new Date(m.em).toLocaleDateString('pt-BR') }, { nome: 'Carro', v: m => m.carroId && S.cars.has(m.carroId) ? h('a', { href: '#', onclick: e => { e.preventDefault(); go('carro', { carId: m.carroId, tab: null }); } }, m.carro + (m.versao ? ' ' + m.versao : '') + (m.ano ? ' ' + m.ano : '')) : m.carro + (m.ano ? ' ' + m.ano : '') },
        { nome: 'Comprou por', num: true, v: m => m.valorVenda == null ? '—' : fmtR(m.valorVenda) }, { nome: 'Comissão', num: true, v: m => m.comissao == null ? '—' : fmtR(m.comissao) },
        { nome: 'Proprietário do carro', v: m => m.proprietario || '—' }], n.compras.slice().reverse(), 'Nenhuma compra registrada para esta pessoa ou empresa.')));
}

// Janela para ligar vários carros já cadastrados a este proprietário
function vincularCarros(p) {
  const cand = [...S.cars.values()].filter(c => !c.deletadoEm && c.proprietarioId !== p._id)
    .sort((a, b) => (RG.nomeProprietario(donoDoCarro(a)) ? 1 : 0) - (RG.nomeProprietario(donoDoCarro(b)) ? 1 : 0) || String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || '')));
  if (!cand.length) { toast('Todos os carros já são deste proprietário'); return; }
  const marcados = new Set();
  let filtro = '';
  const lista = h('div', { class: 'stack', style: 'max-height:50dvh;overflow:auto' });
  const desenhar = () => lista.replaceChildren(...cand.filter(c => !filtro || [c.marca, c.modelo, c.versao, c.ano, c.cor].join(' ').toLowerCase().includes(filtro)).map(c => {
    const dono = RG.nomeProprietario(donoDoCarro(c));
    return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: marcados.has(c._id) ? true : null, onchange: e => { e.target.checked ? marcados.add(c._id) : marcados.delete(c._id); } }),
      h('span', null, h('b', null, titulo(c)), ' ', [c.versao, c.ano, c.status === 'vendido' ? 'vendido' : ''].filter(Boolean).join(' · '),
        dono ? h('span', { class: 'muted small' }, ' · hoje: ' + dono) : null));
  }));
  desenhar();
  const fechar = () => ov.remove();
  const ov = h('div', { class: 'overlay', onclick: e => { if (e.target === ov) fechar(); } },
    h('div', { class: 'dialog stack', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Adicionar carros', style: 'max-height:calc(100dvh - 32px);overflow:auto' },
      h('h2', null, 'Carros de ' + p.nome),
      h('p', { class: 'muted small', style: 'margin:0' }, 'Marque os carros que pertencem a esta pessoa ou empresa. Carros já vendidos também passam a contar para ela nos relatórios.'),
      h('input', { type: 'search', placeholder: 'Filtrar carros', 'aria-label': 'Filtrar carros', oninput: e => { filtro = e.target.value.trim().toLowerCase(); desenhar(); } }),
      lista,
      h('div', { class: 'actions end' },
        h('button', { class: 'btn', onclick: fechar }, 'Cancelar'),
        h('button', { class: 'btn primary', onclick: async () => {
          if (!marcados.size) { toast('Marque pelo menos um carro'); return; }
          fechar();
          try { for (const id of marcados) { const c = S.cars.get(id); if (c) await definirDono(c, null, p._id); } toast(`${marcados.size} ${marcados.size === 1 ? 'carro ligado' : 'carros ligados'} a ${p.nome}`); render(); }
          catch (e) { toast(dbErro(e)); }
        } }, 'Salvar'))));
  document.body.append(ov);
}

// Registro da tela
TELAS.proprietarios = vProprietarios;
TELAS.proprietario = vProprietario;
