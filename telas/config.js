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
  const uso = h('div', { class: 'muted small' }, `${ativos.length} carros no estoque · ${nFotos} fotos`);
  if (S.assets && S.admin) S.assets.list().then(r => { const u = r.usage; if (u && u.maxBytes) uso.textContent += ` · ${(u.bytes / 1048576).toFixed(0)} MB de ${(u.maxBytes / 1048576).toFixed(0)} MB usados em fotos`; }).catch(() => {});
  return h('div', { class: 'stack' },
    h('h1', null, 'Configurações'),
    !S.admin ? h('div', { class: 'notice info' }, 'Só o administrador pode alterar as configurações.') : null,
    h('section', { class: 'card stack' }, h('h3', null, 'Margem'),
      inp('margemMin', 'Margem mínima para sugerir (% abaixo da FIPE)', false, 'A margem só é sugerida quando o carro também está em estado ótimo ou bom.')),
    h('section', { class: 'card stack' }, h('h3', null, 'Repasse'),
      inp('aviso', 'Aviso de repasse (em itálico no fim dos textos)', true),
      inp('listaAbertura', 'Abertura da lista'), inp('listaChamada', 'Chamada da lista'), inp('listaFecho', 'Fechamento da lista', true),
      inp('comboFecho', 'Frase de fechamento do combo', true)),
    h('section', { class: 'card stack' }, h('h3', null, 'Loja (catálogo e Instagram)'),
      h('div', { class: 'grid2' }, inp('vendedor', 'Vendedor de contato'), inp('telefone', 'Telefone')),
      inp('lojaRodape', 'Rodapé da loja', true), inp('assinatura', 'Assinatura')),
    // Modelos reais de texto que a IA imita no catálogo e no Instagram (padrão em js/modelos-texto.js)
    (() => {
      const ta = h('textarea', { id: 'c-modelosLoja', class: 'autogrow', value: f.modelosLoja || '', disabled: S.admin ? null : true,
        oninput: e => { f.modelosLoja = e.target.value; ajusta(); } });
      const ajusta = () => { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; };
      requestAnimationFrame(ajusta); setTimeout(ajusta, 0);
      return h('section', { class: 'card stack' }, h('h3', null, 'Modelos de texto da loja (para a IA)'),
        h('div', { class: 'muted small' }, 'A IA escreve o catálogo e o Instagram imitando estes anúncios reais. Cole aqui os textos que vocês gostam, separando um do outro com uma linha só com -----. Use {{PRECO}} e {{FIPE}} no lugar dos valores. Comece um modelo com [MODELO OPORTUNIDADE] para o formato de preço especial.'),
        h('div', { class: 'field' }, ta),
        S.admin ? h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => { f.modelosLoja = MODELOS_LOJA_PADRAO; ta.value = f.modelosLoja; ajusta(); toast('Modelos padrão restaurados. Toque em Salvar configurações.'); } }, 'Restaurar modelos padrão')) : null);
    })(),
    S.admin ? h('div', { class: 'actions end' },
      h('button', { class: 'btn', onclick: () => { S.cfg = { ...S.cfg }; render(); } }, 'Descartar mudanças'),
      h('button', { class: 'btn primary', onclick: async () => {
        const m = parseNum(f.margemMin); if (m == null || m < 0 || m > 100) { toast('Margem mínima deve ser um número de 0 a 100'); return; }
        f.margemMin = m;
        try { await S.db.doc('config/geral').set(f); toast('Configurações salvas'); } catch (e) { toast(dbErro(e)); }
      } }, 'Salvar configurações')) : null,
    h('section', { class: 'card stack' }, h('h3', null, 'Uso'), uso),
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

// Registro da tela
TELAS.config = vConfig;
