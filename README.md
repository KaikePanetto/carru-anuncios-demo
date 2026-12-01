<div align="center">

<img src="icone.png" alt="CARRU" width="88" height="88">

# CARRU Anúncios · Demonstração

**Sistema de estoque, anúncios e relatórios para revenda de veículos.**

### [Abrir a demonstração →](https://kaikepanetto.github.io/carru-anuncios-demo/)

![JavaScript](https://img.shields.io/badge/JavaScript-sem_build-F7DF1E?logo=javascript&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-na_versão_da_empresa-3ECF8E?logo=supabase&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare_Pages-na_versão_da_empresa-F38020?logo=cloudflarepages&logoColor=white)
![Demo](https://img.shields.io/badge/dados-fictícios-f3c04f)

</div>

---

<p align="center">
  <img src="docs/imagens/estoque.png" alt="Estoque de repasse" width="100%">
</p>

## Sobre

Versão pública de demonstração do **CARRU Anúncios**, sistema que desenvolvi e que está em uso real na **CARRU - Soluções automotivas**, revenda de seminovos na Grande Vitória (ES). O código da versão da empresa é privado.

Aqui tudo roda **só no navegador, com dados fictícios**: você pode cadastrar, editar, vender e apagar carros, montar listas e combos e gerar relatórios, PDF e Excel à vontade. O botão "Restaurar dados de exemplo", na faixa amarela, volta ao início.

## O que dá para testar

- **Estoque** de Repasse (lojistas) e Loja (cliente final), com etiquetas de margem, reserva, promoção e redução de preço.
- **Anúncio padronizado** para grupos de WhatsApp, copiado com um toque.
- **Lista de disponíveis e combos**, com seleção e ordenação.
- **Venda com valor real e custo**, venda desfeita e lixeira.
- **Relatórios**: painel com faturamento, lucro, ticket médio, dias até vender e estoque parado; gráfico de 12 meses; relatórios salvos com **PDF** e **Excel**.
- **Backup** e testes automáticos em [`testes.html`](https://kaikepanetto.github.io/carru-anuncios-demo/testes.html).

**Só na versão da empresa:** login, banco de dados em tempo real (Supabase), cadastro por voz com IA (Google Gemini), textos de catálogo e Instagram escritos pela IA, FIPE automática e planilha ao vivo para Excel e Google Planilhas.

<p align="center">
  <img src="docs/imagens/relatorios.png" alt="Painel de relatórios" width="49%">
  <img src="docs/imagens/carro-loja.png" alt="Anúncio de carro da loja" width="49%">
</p>

## Como foi feito

| Camada | Tecnologia |
|---|---|
| Interface | HTML, CSS e JavaScript puro, sem framework e sem etapa de build; instalável como app (PWA) |
| Organização | Uma tela por arquivo com roteador próprio; regras de negócio puras em `regras.js`, cobertas por testes |
| Dados (empresa) | Supabase: PostgreSQL com RLS, autenticação, armazenamento de fotos e sincronização em tempo real |
| Servidor (empresa) | Cloudflare Pages Functions: IA, FIPE e planilha ao vivo |
| IA (empresa) | Google Gemini, com os valores financeiros mascarados antes de qualquer envio |
| Relatórios | xlsx-js-style (Excel) e jsPDF (PDF), gerados no navegador |
| Demonstração | Camada de dados que imita a do Supabase e guarda tudo no `localStorage` |

## Rodar localmente

Não precisa instalar nada: sirva a pasta com qualquer servidor estático e abra `index.html`.

```bash
python -m http.server 8080
# abra http://localhost:8080
```

---

<div align="center">
<sub>Desenvolvido por <a href="https://github.com/KaikePanetto">@KaikePanetto</a> · Código da demonstração para fins de portfólio · Todos os direitos reservados</sub>
</div>
