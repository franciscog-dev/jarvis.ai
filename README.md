# Jarvis — Assistente financeiro pessoal

> Projeto pessoal para organizar o mês, entender o saldo e transformar conversas em ações financeiras práticas.

[![Validate Jarvis](https://github.com/franciscog-dev/jarvis.ai/actions/workflows/check.yml/badge.svg)](https://github.com/franciscog-dev/jarvis.ai/actions/workflows/check.yml)

O Jarvis é um aplicativo web feito para uso pessoal: registrar receitas e despesas, acompanhar dívidas e contas, planejar o mês e conversar com um assistente de IA sobre as próprias finanças — sem planilha interminável e sem complicação.

**Não é um produto comercial: não tem planos, assinaturas, cobrança ou venda. É um projeto pessoal, em desenvolvimento, usado para aprender e praticar desenvolvimento web, dados e integração com IA.**

## O que ele faz

- Cadastro, login, recuperação de senha e dados individuais no Supabase.
- Onboarding em formato de conversa para entender renda, despesas fixas, objetivos e saldo inicial.
- Receitas, despesas, lançamentos retroativos, recorrências e compras parceladas.
- Contas a pagar, dívidas por responsável e urgência, lembretes e extrato.
- Gráficos de receitas x despesas e saldo projetado do mês.
- Planejamento por porcentagens, adaptado à renda e aos compromissos informados.
- Chat do Jarvis para consultas e ações financeiras em linguagem natural.
- Temas claro e escuro; estilos Jarvis, Glass e Material.
- Interface responsiva com menu retrátil no computador e gaveta de navegação no celular.

## Visual premium

O visual é dark premium em vidro: fundo escuro suave com brilhos de azul e dourado, cartões translúcidos com desfoque, cantos arredondados e botões em formato de pílula. Um acento só — o dourado — marca o saldo total, o botão principal e os alertas; receita é verde, despesa é vermelha e dívida é vinho, só nesses indicadores.

No painel, o saldo aparece em número grande com contagem animada ao carregar, e o card de saídas mostra um anel de progresso do orçamento do mês (quando há limites definidos). A navegação tem uma pílula que desliza para a aba ativa, no computador e no celular. As microanimações duram 150–250 ms (check ao salvar, entrada do gráfico e dos cartões) e são desligadas quando o sistema pede redução de movimento. Os três estilos (Jarvis, Glass, Material) continuam funcionando em Ajustes.

## Stack

- **Front-end:** HTML, CSS, JavaScript (módulos ES, sem framework)
- **Back-end / worker:** JavaScript (Node), com validação das ações da IA
- **Banco e autenticação:** Supabase — Auth + PostgreSQL com RLS
- **IA:** OpenAI, via worker no servidor
- **Testes:** Node test runner + Playwright
- **CI:** GitHub Actions (`npm run check` + Playwright)

## Como a IA funciona — o ponto mais importante do projeto

Valores financeiros são guardados em centavos, para evitar erro de arredondamento.

A IA **não escreve direto no banco**. Ela propõe ações estruturadas (criar lançamento, marcar como pago, criar dívida, etc.), o aplicativo valida permissões e dados, e só então salva a alteração — com recibo da operação. Uma proposta já executada não executa de novo.

O uso da IA tem um limite simples de 30 pedidos por hora, por usuário, só para evitar abuso e controlar o custo. Não há compra, crédito pago ou cobrança.

## Arquitetura

```text
Navegador
  ├─ Interface e sessão → public/
  ├─ Autenticação e dados → Supabase Auth + PostgreSQL (RLS)
  └─ Chat do Jarvis → Worker com OpenAI e ações validadas
```

| Caminho | Responsabilidade |
| --- | --- |
| `public/` | Interface, gráficos, onboarding, chat e navegação |
| `server/` | Worker da IA e validação das ações |
| `supabase/migrations/` | Modelo de dados, RLS e auditoria |
| `tests/` | Regras financeiras, integração e interface mobile |
| `docs/` | Arquitetura, manutenção e onboarding |

## Configurando o seu Supabase

O aplicativo precisa de um projeto Supabase próprio. Sem ele, a tela de login aparece, mas não há onde salvar os dados.

1. Crie um projeto em [supabase.com](https://supabase.com) e aplique as migrações de `supabase/migrations/` — incluindo `202612060001_personal_use.sql`, que deixa o banco no formato pessoal, sem cobrança.
2. Em `public/config.js`, preencha `SUPABASE_URL` e `SUPABASE_KEY` com a URL e a chave pública do seu projeto. A chave pública é feita para o front-end; o acesso aos dados é protegido por RLS.
3. No worker, configure `OPENAI_API_KEY`. Opcionalmente, `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` como variáveis de ambiente — elas têm prioridade sobre o `config.js`.

Nunca inclua credenciais secretas em commits, no frontend ou em arquivos públicos. A `service_role key` não é usada por este projeto.

## Rodando localmente

```bash
npm install
npm run check
```

Para a interface local:

```bash
python3 scripts/preview.py
```

Abra `http://127.0.0.1:5173`. Rode `npm run build` antes se ainda não rodou o `npm run check`: o preview serve os arquivos de `public/` direto, e o arquivo `public/vendor/supabase.js` só é gerado pelo build. O teste de interface usa um ambiente isolado do Supabase; ele não envia e-mails.

## Variáveis de servidor

| Variável | Uso |
| --- | --- |
| `OPENAI_API_KEY` | Respostas do Jarvis |
| `OPENAI_MODEL` | Modelo opcional da IA |
| `SUPABASE_URL` | Opcional: sobrescreve o `config.js` no worker |
| `SUPABASE_PUBLISHABLE_KEY` | Opcional: sobrescreve o `config.js` no worker |

## Status

Projeto pessoal em desenvolvimento. O núcleo financeiro e o assistente estão prontos. A cobrança e os créditos pagos foram removidos do código, do front-end e do banco nesta versão. O que ainda falta é principalmente polimento: uma demo pública sem login e prints da interface.

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Guia de manutenção](docs/MAINTENANCE.md)
- [Planejamento e conversa inicial](docs/FINANCIAL-ONBOARDING.md)
- [Supabase e persistência](docs/SUPABASE-MIGRATION.md)

## Por que eu fiz

Eu queria um lugar só meu para ver para onde o dinheiro vai, sem depender de planilha. O Jarvis nasceu para resolver o meu próprio controle financeiro — e virou o meu projeto principal para praticar front-end, JavaScript, banco de dados e integração com IA.
