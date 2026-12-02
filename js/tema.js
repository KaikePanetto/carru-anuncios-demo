// CARRU Anúncios · Tema claro, escuro ou automático (segue o aparelho).
// Carregado no <head>, antes do estilo, para a tela já abrir no tema certo (sem piscar).
// A escolha fica salva em cada aparelho (localStorage). As cores dos dois temas estão em estilo.css.
// Uso: CARRU_TEMA.escolha() → 'auto' | 'claro' | 'escuro';  CARRU_TEMA.definir('escuro');  CARRU_TEMA.alternar();
(function () {
  'use strict';
  const CHAVE = 'carru-tema';
  const raiz = document.documentElement;
  const escuroNoAparelho = () => !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

  function escolha() {
    let v = null; try { v = localStorage.getItem(CHAVE); } catch {}
    return v === 'claro' || v === 'escuro' ? v : 'auto';
  }
  const efetivo = () => { const e = escolha(); return e === 'auto' ? (escuroNoAparelho() ? 'escuro' : 'claro') : e; };

  function aplicar() {
    const e = escolha();
    if (e === 'claro') raiz.setAttribute('data-theme', 'light');
    else if (e === 'escuro') raiz.setAttribute('data-theme', 'dark');
    else raiz.removeAttribute('data-theme');   // automático: o CSS segue prefers-color-scheme
    // cor da barra do navegador no celular
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', efetivo() === 'escuro' ? '#262055' : '#482b63');
    document.querySelectorAll('[data-tema-botao]').forEach(atualizarBotao);
  }

  function definir(v) {
    try { if (v === 'claro' || v === 'escuro') localStorage.setItem(CHAVE, v); else localStorage.removeItem(CHAVE); } catch {}
    aplicar();
  }
  // Botão rápido do topo: troca entre claro e escuro a partir do que está na tela agora
  const alternar = () => definir(efetivo() === 'escuro' ? 'claro' : 'escuro');

  const SOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';
  const LUA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  function atualizarBotao(b) {
    const escuro = efetivo() === 'escuro';
    b.innerHTML = escuro ? SOL : LUA;
    const txt = escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro';
    b.setAttribute('aria-label', txt); b.title = txt;
  }

  // Se estiver no automático e o aparelho trocar de tema (ex.: à noite), acompanha
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const seguir = () => { if (escolha() === 'auto') aplicar(); };
    if (mq.addEventListener) mq.addEventListener('change', seguir); else if (mq.addListener) mq.addListener(seguir);
  }
  // Outra aba trocou o tema: aplica aqui também
  window.addEventListener('storage', e => { if (e.key === CHAVE) aplicar(); });
  // Liga o botão do topo assim que a página carregar
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-tema-botao]').forEach(b => { b.addEventListener('click', alternar); atualizarBotao(b); });
  });

  window.CARRU_TEMA = { escolha, efetivo, definir, alternar };
  aplicar();
})();
