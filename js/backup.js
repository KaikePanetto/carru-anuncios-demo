// CARRU Anúncios · Backup e restauração.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
'use strict';

// ---------- Backup ----------
const ULT_BACKUP = 'carru-ultimo-backup';
function baixarBackup() {
  const lista = m => [...m.values()];
  const dados = { app: 'CARRU Anúncios', versao: 1, geradoEm: nowISO(), carros: lista(S.cars), combos: lista(S.combos), consultorias: lista(S.consultorias || new Map()), config: S.cfg, movimentos: S.movs, relatorios: lista(S.relatorios), proprietarios: lista(S.proprietarios) };
  baixarArquivo(new Blob([JSON.stringify(dados, null, 1)], { type: 'application/json' }), `carru-backup-${new Date().toISOString().slice(0, 10)}.json`);
  try { localStorage.setItem(ULT_BACKUP, nowISO()); } catch {}
  toast('Backup baixado');
}
// Restaurar só ADICIONA o que está faltando (nunca apaga nem sobrescreve o que já existe)
function restaurarBackup() {
  const inp = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
  inp.addEventListener('change', async () => {
    const f = inp.files[0]; inp.remove(); if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch { toast('Arquivo inválido'); return; }
    if (!d || d.app !== 'CARRU Anúncios') { toast('Este arquivo não é um backup do CARRU'); return; }
    const falta = (arr, mapa) => (arr || []).filter(x => x && x._id && !mapa.has(x._id));
    const movIds = new Set(S.movs.map(m => m._id));
    const fc = falta(d.carros, S.cars), fcb = falta(d.combos, S.combos), fr = falta(d.relatorios, S.relatorios), fm = (d.movimentos || []).filter(m => m && m._id && !movIds.has(m._id));
    const fp = falta(d.proprietarios, S.proprietarios), fcs = falta(d.consultorias, S.consultorias || new Map());
    const total = fc.length + fcb.length + fr.length + fm.length + fp.length + fcs.length;
    if (!total) { toast('Nada para restaurar: tudo do backup já está no app'); return; }
    if (!await confirmBox('Restaurar backup?', `Serão adicionados ${fc.length} carros, ${fcb.length} combos, ${fm.length} movimentações, ${fr.length} relatórios e ${fp.length} proprietários e ${fcs.length} consultorias que estão no backup e não existem no app. Nada que já existe será alterado.`, 'Restaurar')) return;
    try {
      const put = (col, x) => { const o = Object.assign({}, x); delete o._id; return S.db.collection(col).doc(x._id).set(o); };
      for (const x of fc) await put('carros', x);
      for (const x of fcb) await put('combos', x);
      for (const x of fm) await put('movimentos', x);
      for (const x of fr) await put('relatorios', x);
      for (const x of fp) await put('proprietarios', x);
      for (const x of fcs) await put('consultorias', x);
      toast(`Restaurado: ${total} itens`);
    } catch (e) { toast(dbErro(e)); }
  });
  document.body.append(inp); inp.click();
}
