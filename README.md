# Jarvis — Assistente financeiro pessoal

> Projeto pessoal para organizar o mês, entender o saldo e planejar as finanças — sem planilha interminável e sem complicação.

[![Validate Jarvis](https://github.com/franciscog-dev/jarvis.ai/actions/workflows/check.yml/badge.svg)](https://github.com/franciscog-dev/jarvis.ai/actions/workflows/check.yml)

O Jarvis é um aplicativo web feito para uso pessoal: registrar receitas e despesas, acompanhar dívidas e contas, planejar o mês e criar lembretes.

**Não é um produto comercial: não tem planos, assinaturas, cobrança ou venda. É um projeto pessoal, em desenvolvimento, usado para aprender e praticar desenvolvimento web.**

## O que ele faz

- Onboarding em formato de conversa para entender renda, despesas fixas, objetivos e saldo inicial.
- Receitas, despesas, lançamentos retroativos, recorrências e compras parceladas.
- Contas a pagar, dívidas por responsável e urgência, lembretes e extrato.
- Gráficos de receitas x despesas e saldo projetado do mês.
- Planejamento por porcentagens, adaptado à renda e aos compromissos informados.
- Exportar backup em JSON, importar backup, carregar dados de exemplo e apagar os dados.
- Temas claro e escuro; estilos Jarvis, Glass e Material.
- Interface responsiva com menu retrátil no computador e gaveta de navegação no celular.

## Sem cadastro, sem servidor

Esta versão funciona só no navegador. Não há conta, login, senha, chave ou servidor: abra e use.

Os dados ficam guardados neste navegador, no IndexedDB, com o localStorage como reserva. Nada é enviado para nenhum servidor. Se você limpar os dados do navegador ou trocar de aparelho, os dados não acompanham — por isso existe a exportação de backup em JSON (em Seus dados → Exportar backup).

O botão **Carregar dados de exemplo** preenche o aplicativo com valores fictícios, claramente marcados, para testar na hora. Eles substituem os dados atuais e podem ser apagados a qualquer momento.

## Sobre o assistente de IA

O assistente de IA existia na versão com servidor: ele precisava de servidor, conta e chave da OpenAI. **Na versão local ele está desativado** — não há chat com IA, nem chamada a nenhum serviço de IA, nem chave exposta no navegador. Os lembretes continuam funcionando, sem enviar nada para fora do navegador. Uma conta com sincronização (e, com ela, o assistente) é um próximo passo possível, não uma promessa.

Valores financeiros são guardados em centavos, para evitar erro de arredondamento.

## História e próximos passos

A ideia inicial do Jarvis era outra: ser um SaaS de controle financeiro, com planos e assinaturas, conta na nuvem e chat com IA. **Esta versão aqui é a versão local, feita para testes e visualização** — abra e use, sem configurar nada.

A evolução prevista é:

- **Supabase** — conta e login, sincronização entre celular e computador e backup dos dados na nuvem, com cada usuário acessando só os próprios dados (RLS).
- **Chat com IA** — registrar gastos e dívidas conversando, com a IA propondo ações em linguagem natural e o servidor validando tudo antes de salvar (ela nunca escreve direto no banco).

O código completo da versão com servidor (Supabase + worker de IA) está preservado na branch [`versao-com-servidor`](https://github.com/franciscog-dev/jarvis.ai/tree/versao-com-servidor), pronta para ser configurada — basta criar o projeto no Supabase, aplicar as migrations e preencher as chaves.

## Visual premium

O visual é dark premium em vidro: fundo escuro suave com brilhos de azul e dourado, cartões translúcidos com desfoque, cantos arredondados e botões em formato de pílula. Um acento só — o dourado — marca o saldo total, o botão principal e os alertas; receita é verde, despesa é vermelha e dívida é vinho, só nesses indicadores.

No painel, o saldo aparece em número grande com contagem animada ao carregar, e o card de saídas mostra um anel de progresso do orçamento do mês (quando há limites definidos). A navegação tem uma pílula que desliza para a aba ativa, no computador e no celular. As microanimações duram 150–250 ms (check ao salvar, entrada do gráfico e dos cartões) e são desligadas quando o sistema pede redução de movimento. Os três estilos (Jarvis, Glass, Material) continuam funcionando em Ajustes.

## Stack

- **Front-end:** HTML, CSS, JavaScript (módulos ES, sem framework)
- **Armazenamento:** IndexedDB com fallback para localStorage
- **Testes:** Node test runner + Playwright
- **CI:** GitHub Actions (`npm run check` + Playwright)

## Arquitetura

```text
Navegador
  ├─ Interface → public/
  └─ Dados → IndexedDB (reserva: localStorage)
```

| Caminho | Responsabilidade |
| --- | --- |
| `public/` | Interface, gráficos, onboarding, lembretes e navegação |
| `public/store.js` | Armazenamento local, dados de exemplo, exportar/importar |
| `tests/` | Regras financeiras, armazenamento local e interface mobile |
| `docs/` | Arquitetura, manutenção e onboarding |

## Rodando localmente

```bash
npm install
npm run check
```

Para a interface local:

```bash
python3 scripts/preview.py
```

Abra `http://127.0.0.1:5173`. O preview serve os arquivos de `public/` direto.

Para publicar, basta hospedar a pasta `public/` como site estático — por exemplo, arrastando-a no [Netlify Drop](https://app.netlify.com/drop). Não há variável de ambiente nem segredo para configurar.

## Status

Projeto pessoal em desenvolvimento. O núcleo financeiro está pronto. A cobrança, o servidor, o Supabase e o chat de IA foram removidos do código nesta versão local. O que ainda falta é principalmente polimento: prints da interface e testes de navegador confirmados no CI.

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Guia de manutenção](docs/MAINTENANCE.md)
- [Planejamento e conversa inicial](docs/FINANCIAL-ONBOARDING.md)

## Por que eu fiz

Eu queria um lugar só meu para ver para onde o dinheiro vai, sem depender de planilha. O Jarvis nasceu para resolver o meu próprio controle financeiro — e virou o meu projeto principal para praticar front-end, JavaScript e organização de dados.
