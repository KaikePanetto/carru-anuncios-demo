// CARRU Anúncios · Tela: Lixeira.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Tela: Lixeira ----------
function vLixeira() {
  const list = [...S.cars.values()].filter(c => c.deletadoEm).sort((a, b) => String(b.deletadoEm).localeCompare(String(a.deletadoEm)));
  const dias = c => Math.floor((Date.now() - Date.parse(c.deletadoEm)) / 864e5);
  const vencidos = list.filter(c => dias(c) >= TRASH_DAYS);
  const apagarDeVez = async (c) => {
    for (const fid of (c.fotos || [])) { try { await S.assets?.delete(fid); } catch {} }
    for (const vid of (c.videos || [])) { try { await S.assets?.deleteVideo?.(vid); } catch {} }
    for (const oid of Object.values(c.fotosOriginais || {})) { try { await S.assets?.deleteOriginal?.(oid); } catch {} }
    for (const m of Object.values(c.midiaIA || {})) for (const fid of ((m && m.quadros) || [])) { try { await S.assets?.delete(fid); } catch {} }
    await colCarros().doc(c._id).delete();
  };
  return h('div', { class: 'stack' },
    h('div', { class: 'pagehead' }, h('div', null, h('h1', null, 'Lixeira'), h('div', { class: 'muted small' }, `Carros apagados ficam aqui por ${TRASH_DAYS} dias.`)),
      S.admin && vencidos.length ? h('button', { class: 'btn danger', onclick: async () => {
        if (!await confirmBox('Excluir definitivamente?', `${vencidos.length} ${vencidos.length === 1 ? 'carro está' : 'carros estão'} há mais de ${TRASH_DAYS} dias na lixeira. Eles e suas fotos serão excluídos para sempre.`, 'Excluir para sempre', true)) return;
        for (const c of vencidos) { try { await apagarDeVez(c); } catch (e) { toast(dbErro(e)); return; } }
        toast('Lixeira esvaziada');
      } }, `Esvaziar itens com mais de ${TRASH_DAYS} dias (${vencidos.length})`) : null),
    !S.admin ? h('div', { class: 'notice info' }, 'Só o administrador pode restaurar ou excluir carros da lixeira.') : null,
    list.length ? h('div', { class: 'stack', style: 'gap:6px' }, list.map(c => h('div', { class: 'rowcard' },
      thumbFor(c),
      h('div', { style: 'min-width:0' }, h('div', { style: 'font-weight:600' }, titulo(c)), h('div', { class: 'small muted' }, `Apagado há ${dias(c)} ${dias(c) === 1 ? 'dia' : 'dias'} · ${c.estoque === 'loja' ? 'Loja' : 'Repasse'}`)),
      S.admin ? h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: async () => { try { await atualizar(c._id, { deletadoEm: null }); registrarMov('restauracao', c); toast('Carro restaurado'); } catch (e) { toast(dbErro(e)); } } }, 'Restaurar'),
        h('button', { class: 'btn danger', onclick: async () => {
          if (!await confirmBox('Excluir para sempre?', `${titulo(c)} e suas ${(c.fotos || []).length} fotos serão excluídos. Não dá para desfazer.`, 'Excluir para sempre', true)) return;
          try { await apagarDeVez(c); toast('Excluído'); } catch (e) { toast(dbErro(e)); }
        } }, 'Excluir')) : h('span')))) :
      h('div', { class: 'empty' }, h('h2', null, 'Lixeira vazia'), h('p', null, 'Carros apagados aparecem aqui e podem ser restaurados.')));
}

// Registro da tela
TELAS.lixeira = vLixeira;
