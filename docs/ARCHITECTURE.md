# Arquitetura do Jarvis

A interface usa módulos JavaScript. Valores financeiros são inteiros em centavos.
Supabase Auth identifica a conta; o estado financeiro fica em `personal_workspaces`,
um documento por usuário com RLS e controle de revisão. As tabelas normalizadas
estão preparadas, mas o adaptador e o compartilhamento familiar continuam pendentes.

| Área | Arquivo |
| --- | --- |
| Navegação e formulários | public/app.js |
| Conta e persistência Supabase | public/cloud.js |
| Configuração do projeto Supabase | public/config.js |
| Chat e lembretes | public/assistant.js |
| Regras puras de ações | public/actions.js |
| Personalidade | server/prompt.js |
| Executor autenticado da IA | server/worker.js |
| Propostas cifradas e temporárias | server/approvals.js |

O servidor autentica o JWT, lê o contexto sob RLS e verifica um limite
simples de uso (30 pedidos de IA por hora, por usuário). A OpenAI
retorna ferramentas estruturadas. O executor valida o lote e salva estado e
recibo na mesma transação. Repetir uma proposta já executada recupera o recibo.
Não há cobrança, planos ou créditos: o limite existe só para controlar o
custo da IA em uso pessoal.

O navegador guarda somente sessão/preferências. O módulo legacy-recovery lê o
cofre antigo apenas sob pedido explícito; remove-o somente após importação salva.
As chaves OpenAI e Supabase de serviço nunca vão ao frontend. A chave pública
do Supabase fica em `public/config.js` — ela é feita para o front-end e o
acesso aos dados é protegido por RLS; cada instalação usa o seu próprio projeto.
O PIN não participa do acesso atual. Exportações atuais são JSON sem criptografia.

Leia SUPABASE-MIGRATION.md para limitações atuais. A migração
`202612060001_personal_use.sql` removeu a cobrança e os créditos pagos do
banco; as migrações anteriores são histórico e não devem ser reescritas.
