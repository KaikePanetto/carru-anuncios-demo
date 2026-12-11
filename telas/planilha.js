// CARRU Anúncios · Planilha ao vivo: o Excel e o Google Planilhas leem um link secreto e se atualizam sozinhos.
// Arquivo comum (não é módulo): tudo aqui fica visível para os outros arquivos. A ordem de carga está no index.html.
// Aparece como a aba "Planilha ao vivo" dentro de Relatórios. O servidor que entrega os dados é functions/api/planilha.js.
'use strict';

// Código que o usuário roda uma vez no Supabase (o mesmo do supabase/setup.sql, item 5)
const SQL_PLANILHA = `create or replace function public.planilha_dados(t text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when t is not null and length(t) >= 32
         and t = (select data->>'token' from public.docs where path = 'config/planilha')
    then jsonb_build_object(
      'movimentos', (select coalesce(jsonb_agg((data - 'proprietario' - 'proprietarioId' - 'comprador' - 'compradorId' - 'usuario' - 'obs' - 'cliente' - 'clienteId' - 'fornecedor' - 'fornecedorId' - 'fornecedorTipo') || jsonb_build_object('_id', split_part(path, '/', 2))), '[]'::jsonb) from public.docs where collection = 'movimentos'),
      'carros', (select coalesce(jsonb_agg((data - 'historico' - 'historicoPreco' - 'textos' - 'fotos' - 'fotosOriginais' - 'videos' - 'midiaIA' - 'descricao' - 'pontosFortes' - 'problemas' - 'proprietario' - 'proprietarioId' - 'comprador' - 'compradorId' - 'placa' - 'obsInterna') || jsonb_build_object('_id', split_part(path, '/', 2))), '[]'::jsonb) from public.docs where collection = 'carros'))
    else null end
$$;
revoke all on function public.planilha_dados(text) from public;
grant execute on function public.planilha_dados(text) to anon, authenticated;`;

// Abas disponíveis (precisam existir em ABAS no functions/api/planilha.js)
const ABAS_PLANILHA = [
  ['resumo', 'Resumo', 'Indicadores deste mês, do mês passado, do ano e de tudo'],
  ['vendas', 'Vendas', 'Uma linha por venda, com valor, custo, lucro e dias em estoque'],
  ['mensal', 'Mês a mês', 'Vendas, faturamento e lucro dos últimos 24 meses'],
  ['estoque', 'Estoque atual', 'Carros disponíveis e reservados, com dias parados'],
  ['consultorias', 'Consultorias', 'Consultorias fechadas: valor do carro, comissões e lucro (sem nomes)'],
  ['movimentacoes', 'Movimentações', 'Tudo: entradas, vendas, vendas desfeitas e remoções']
];
const SUPABASE_SQL_URL = 'https://supabase.com/dashboard';
// Excel usa o formato CSV (títulos sempre na 1ª linha e colunas novas sem quebrar); Google usa o HTML (IMPORTHTML)
const linkPlanilha = (token, aba, csv) => `${location.origin}/api/planilha?t=${token}&aba=${aba}` + (csv ? '&formato=csv' : '');
const novoTokenPlanilha = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');

async function criarLinkPlanilha(trocar) {
  if (trocar && !await confirmBox('Trocar o link?', 'O link atual para de funcionar. Planilhas já ligadas a ele precisam receber o link novo.', 'Trocar link', true)) return;
  try {
    await S.db.doc('config/planilha').set({ token: novoTokenPlanilha(), criadoEm: nowISO(), por: window.CARRU_EMAIL ? window.CARRU_EMAIL() : '' });
    S.planilhaStatus = null; toast(trocar ? 'Link trocado' : 'Link criado');
  } catch (e) { toast(dbErro(e)); }
}

// Confere se o link já responde (ou se falta rodar o código no Supabase)
function conferirPlanilha(tok) {
  S.planilhaStatus = 'testando';
  const volta = st => { S.planilhaStatus = st; if (S.view === 'relatorios' && S.rel.aba === 'planilha') render(); };
  fetch(linkPlanilha(tok, 'resumo'), { cache: 'no-store' }).then(r => volta(r.ok ? 'ok' : r.status === 503 ? 'falta-sql' : 'erro')).catch(() => volta('erro'));
}

function vPlanilhaAoVivo() {
  const tok = S.planilha && S.planilha.token;
  if (tok && !S.planilhaStatus) conferirPlanilha(tok);
  const passo = (n, titulo, ...conteudo) => h('section', { class: 'card stack' }, h('h3', null, `${n}. ${titulo}`), ...conteudo);
  const copiar = (txt, label) => h('button', { class: 'btn', type: 'button', onclick: () => copyText(txt, label) }, 'Copiar');
  const status = !tok ? null : {
    testando: h('div', { class: 'notice info' }, 'Conferindo se o link está funcionando...'),
    ok: h('div', { class: 'notice good' }, 'Funcionando. Já pode ligar a planilha no Excel ou no Google.'),
    'falta-sql': h('div', { class: 'notice warn' }, 'Falta o passo 1: rode o código no Supabase. Depois toque em "Conferir de novo".'),
    erro: h('div', { class: 'notice warn' }, 'Não consegui conferir agora (sem internet, ou o site ainda está publicando). Toque em "Conferir de novo".')
  }[S.planilhaStatus];

  return h('div', { class: 'stack' },
    h('div', { class: 'notice info' }, 'Uma planilha que se atualiza sozinha, sem baixar nada. No Excel do computador, ela atualiza ao abrir e a cada 10 minutos. No Google Planilhas (celular e computador), atualiza sozinha mais ou menos a cada hora.'),
    passo(1, 'Ativar no banco (uma vez só)',
      h('div', { class: 'small muted' }, 'No Supabase, abra o SQL Editor, cole o código e clique em Run. Deve aparecer "Success".'),
      h('div', { class: 'actions' }, copiar(SQL_PLANILHA, 'Código'), h('a', { class: 'btn ghost', href: SUPABASE_SQL_URL, target: '_blank', rel: 'noopener' }, 'Abrir SQL Editor ↗'))),
    passo(2, 'Criar o link secreto',
      h('div', { class: 'small muted' }, tok
        ? `Link criado em ${new Date(S.planilha.criadoEm).toLocaleString('pt-BR')}. Quem tiver o link vê os números da loja (só leitura): não compartilhe fora da empresa.`
        : 'O link dá acesso só de leitura aos números da loja. Ninguém consegue alterar nada por ele.'),
      status,
      h('div', { class: 'actions' },
        !tok ? h('button', { class: 'btn primary', onclick: () => criarLinkPlanilha(false) }, 'Criar link') : null,
        tok ? h('button', { class: 'btn', onclick: () => { S.planilhaStatus = null; render(); } }, 'Conferir de novo') : null,
        tok && S.admin ? h('button', { class: 'btn danger', onclick: () => criarLinkPlanilha(true) }, 'Trocar link') : null)),
    tok ? passo(3, 'Ligar no Excel (computador)',
      h('ol', { class: 'small', style: 'margin:0;padding-left:20px;display:grid;gap:6px' },
        h('li', null, 'Abra o Excel, crie uma pasta de trabalho em branco e salve no OneDrive, fora da pasta "app" (por exemplo, "CARRU - Relatórios").'),
        h('li', null, 'Vá em ', h('b', null, 'Dados → Obter Dados → De Outras Fontes → Da Web'), '. Cole o link de uma aba (abaixo) e clique em OK. Se perguntar, escolha ', h('b', null, 'Anônimo'), '.'),
        h('li', null, 'Na janela de prévia, clique em ', h('b', null, 'Carregar'), '. Repita para as outras abas, todas no mesmo arquivo.'),
        h('li', null, 'Para atualizar sozinho: ', h('b', null, 'Dados → Consultas e Conexões'), ', botão direito em cada consulta → ', h('b', null, 'Propriedades'), ' → marque ', h('b', null, '"Atualizar a cada 10 minutos"'), ' e ', h('b', null, '"Atualizar dados ao abrir o arquivo"'), '.'),
        h('li', null, 'Pronto: é só abrir o arquivo para ver tudo atualizado.')),
      h('div', { class: 'stack', style: 'gap:6px' }, ABAS_PLANILHA.map(([k, nome, desc]) => h('div', { class: 'rowcard notimg' },
        h('div', { style: 'min-width:0' }, h('b', null, nome), h('div', { class: 'small muted' }, desc)),
        copiar(linkPlanilha(tok, k, true), 'Link do Excel'))))) : null,
    tok ? passo(4, 'Ou no Google Planilhas (celular e computador)',
      h('div', { class: 'small muted' }, 'Crie uma planilha no Google com uma aba para cada assunto e cole na célula A1 de cada aba a fórmula correspondente:'),
      h('div', { class: 'stack', style: 'gap:6px' }, ABAS_PLANILHA.map(([k, nome]) => {
        const f = `=IMPORTHTML("${linkPlanilha(tok, k)}";"table";1)`;
        return h('div', { class: 'rowcard notimg' }, h('div', { style: 'min-width:0' }, h('b', null, nome), h('div', { class: 'small muted', style: 'overflow-wrap:anywhere' }, f)),
          h('div', { style: 'display:flex;gap:6px' }, copiar(f, 'Fórmula'), h('a', { class: 'btn ghost', href: linkPlanilha(tok, k), target: '_blank', rel: 'noopener' }, 'Ver ↗')));
      }))) : null);
}
