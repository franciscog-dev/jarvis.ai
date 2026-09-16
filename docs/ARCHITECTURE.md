# Arquitetura do Jarvis

A interface usa módulos JavaScript. Valores financeiros são inteiros em centavos.
Supabase Auth identifica a conta; o estado financeiro fica em `personal_workspaces`,
um documento por usuário com RLS e controle de revisão. As tabelas normalizadas
estão preparadas, mas o adaptador e o compartilhamento familiar continuam pendentes.

| Área | Arquivo |
| --- | --- |
| Navegação e formulários | public/app.js |
| Conta e persistência Supabase | public/cloud.js |
| Chat e lembretes | public/assistant.js |
| Regras puras de ações | public/actions.js |
| Créditos e compras | public/credits.js |
| Personalidade | server/prompt.js |
| Executor autenticado da IA | server/worker.js |
| Propostas cifradas e temporárias | server/approvals.js |
| Webhook de extras | supabase/functions/stripe-credits |

O servidor autentica o JWT, lê o contexto sob RLS e reserva créditos. A OpenAI
retorna ferramentas estruturadas. O executor valida o lote e salva estado, recibo
e consumo na mesma transação. Repetir uma proposta já executada recupera o recibo.
Consultas custam meio crédito; ações concluídas custam um por conversa.

O navegador guarda somente sessão/preferências. O módulo legacy-recovery lê o
cofre antigo apenas sob pedido explícito; remove-o somente após importação salva.
As chaves OpenAI, Supabase de serviço e assinatura Stripe nunca vão ao frontend.
O PIN não participa do acesso atual. Exportações atuais são JSON sem criptografia.

Leia LAUNCH-AND-BILLING.md e SUPABASE-MIGRATION.md para limitações da beta.
