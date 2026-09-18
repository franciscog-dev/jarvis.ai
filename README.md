# Jarvis.ai

> Assistente financeiro pessoal para organizar o mês, entender o saldo e transformar conversas em ações práticas.

[![Validate Jarvis](https://github.com/franciscog-dev/jarvis.ai/actions/workflows/check.yml/badge.svg)](https://github.com/franciscog-dev/jarvis.ai/actions/workflows/check.yml)

O Jarvis reúne controle financeiro, planejamento guiado e um assistente de IA em uma experiência web pensada primeiro para celular. A proposta é manter o uso rápido: registrar, consultar e decidir sem transformar sua vida financeira em uma planilha interminável.

## O que já existe

- Cadastro, login, recuperação de senha e dados individuais no Supabase.
- Onboarding em formato de conversa para entender renda, despesas fixas, objetivos e saldo inicial.
- Receitas, despesas, lançamentos retroativos, recorrências e compras parceladas.
- Contas a pagar, dívidas por responsável e urgência, lembretes e extrato.
- Gráficos de receitas x despesas e saldo projetado do mês.
- Planejamento por porcentagens, adaptado à renda e aos compromissos informados.
- Chat do Jarvis para consultas e ações financeiras em linguagem natural.
- Temas claro e escuro; estilos Jarvis, Glass e Material.
- Interface responsiva com menu retrátil no computador e gaveta de navegação no celular.

## Planos e créditos de IA

| Plano | Mensal | Anual | Créditos diários |
| --- | ---: | ---: | ---: |
| Essencial | R$ 14,90 | R$ 149,00 | — |
| Plus | R$ 29,90 | R$ 299,00 | 2 |
| Pro | R$ 49,90 | R$ 499,00 | 5 |

O teste gratuito oferece os recursos do Plus por 7 dias, sem cartão e sem renovação automática. Uma conversa que executa ações consome 1 crédito; uma consulta consome 0,5. Também há antecipação da cota de amanhã e pacotes extras de R$ 1 por crédito.

## Status da cobrança

| Recurso | Estado atual |
| --- | --- |
| Produtos e preços da Stripe | Configurados em modo de teste |
| Pacotes extras de 1, 5 e 10 créditos | Payment Links de teste configurados |
| Webhook de créditos no Supabase | Ativo e assinado |
| Compra real | Ainda não habilitada |
| Assinaturas mensais/anuais | Bloqueadas até validação completa |
| Customer Portal | Ainda precisa ser configurado |

A contratação recorrente permanece desativada de propósito. Antes de habilitá-la, é necessário validar checkout, webhook de assinaturas, portal do cliente, cancelamento, expiração e o endereço público do endpoint. Nenhum pagamento real deve ser processado nesta fase.

## Arquitetura

```text
Navegador
  ├─ Interface e sessão → public/
  ├─ Autenticação e dados → Supabase Auth + PostgreSQL
  ├─ Créditos extras → Payment Links + Edge Function do Supabase
  └─ Chat do Jarvis → Worker com OpenAI e ações validadas
```

Valores financeiros são armazenados em centavos. A IA não escreve diretamente no banco: ela propõe ações estruturadas, o aplicativo valida permissões e dados, e o Supabase registra a alteração.

## Estrutura do projeto

| Caminho | Responsabilidade |
| --- | --- |
| `public/` | Interface, gráficos, onboarding, chat e navegação |
| `server/` | Worker, IA, checkout e portal de cobrança |
| `supabase/migrations/` | Modelo de dados, RLS, créditos e auditoria |
| `supabase/functions/` | Webhook assinado dos créditos extras |
| `tests/` | Regras financeiras, integração e interface mobile |
| `docs/` | Arquitetura, manutenção, onboarding e lançamento |

## Rodando localmente

```bash
npm install
npm run check
```

Para a interface local:

```bash
python3 scripts/preview.py
```

Abra `http://127.0.0.1:5173`. O teste de interface usa um ambiente isolado do Supabase; ele não envia e-mails nem cobra pagamentos.

## Variáveis de servidor

Nunca inclua credenciais em commits, no frontend ou em arquivos públicos.

| Variável | Uso |
| --- | --- |
| `OPENAI_API_KEY` | Respostas do Jarvis |
| `OPENAI_MODEL` | Modelo opcional da IA |
| `STRIPE_SECRET_KEY` | Checkout e portal da Stripe |
| `STRIPE_WEBHOOK_SECRET` | Validação de eventos de assinatura |
| `SUPABASE_SERVICE_ROLE_KEY` | Operações seguras do servidor |
| `STRIPE_PRICE_*` | IDs autorizados dos preços Stripe |
| `BILLING_ENABLED` | Só deve ser `true` após a validação completa |

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Guia de manutenção](docs/MAINTENANCE.md)
- [Planejamento e conversa inicial](docs/FINANCIAL-ONBOARDING.md)
- [Supabase e persistência](docs/SUPABASE-MIGRATION.md)
- [Lançamento e cobrança](docs/LAUNCH-AND-BILLING.md)

## Próximos passos antes do lançamento pago

1. Configurar o Customer Portal da Stripe.
2. Disponibilizar o webhook de assinatura em endereço público e validar seus eventos.
3. Executar uma compra completa em modo de teste, inclusive cancelamento e reembolso.
4. Definir identidade comercial, suporte, termos e política de privacidade adequados ao produto.
5. Avaliar obrigações fiscais e Stripe Tax antes de abrir cobranças reais.
