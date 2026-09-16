# Planejamento e conversa inicial

Sete tópicos guiados: foco/escopo, renda líquida e frequência, contas fixas com
categoria/vencimento/essencialidade, variáveis e despesas anuais, parcelas e
atrasos, reserva/saldo inicial e revisão dos percentuais.

O roteiro é determinístico e gratuito, não uma chamada ao modelo. O chat livre
continua separado. As perguntas não pedem CPF, banco, credenciais ou detalhes
familiares desnecessários. Campos vazios são desconhecidos, não zero. A renda
variável usa a estimativa conservadora informada pela pessoa, sem inventar média.

Fontes consultadas em 16/09/2026:
- Banco Central, Caderno de Educação Financeira, seção 2.3: receitas/despesas
  fixas e variáveis, compromissos sazonais, parcelas e objetivos.
  https://www.bcb.gov.br/content/cidadaniafinanceira/documentos_cidadania/Cuidando_do_seu_dinheiro_Gestao_de_Financas_Pessoais/caderno_cidadania_financeira.pdf
- CFPB, My spending rule to live by: renda líquida, referência 50/20/30 e
  personalização da regra à situação individual.
  https://files.consumerfinance.gov/f/documents/cfpb_worksheet_my-spending-rule-to-live-by.pdf

A adaptação Jarvis usa 50% essenciais, 30% estilo de vida e 20% reserva/objetivos
como referência. Pagamentos obrigatórios de dívidas ficam em essenciais, e
amortizações extras no grupo de objetivos (convenção explícita, diferente do
agrupamento simplificado do CFPB). Essenciais sobem até cobrir compromissos
informados, respeitando 100%. Fixos discricionários também são considerados.
Se despesas superam renda, o déficit é mostrado; nunca disfarçado por percentuais.
As três porcentagens são editáveis, somam 100% e conservam centavos na alocação.

`financial-plan.js`: regras puras. `onboarding.js`: conversa. `planning.js`:
resumo e acompanhamento aproximado por categoria. `settings.financialPlan`:
perfil no documento Supabase da conta. `complete_financial_onboarding` compõe
RPCs existentes como SECURITY INVOKER e grava perfil/onboarding em uma transação.
Revision CAS evita sobrescrever edição concorrente. O trial nunca é renovado.

Contas informadas são estimativas, não transações: não alteram saldos, parcelas,
recorrências ou limites antigos. Não somar estimativa + lançamento como gasto.
Meses usam o perfil atual; não há histórico de versões mensais desse perfil.
O acompanhamento por categoria classifica Assinaturas/Lazer como estilo de vida;
Outros fica explicitamente sem classificação. Essa aproximação é explicada na UI.

Usuários existentes acessam Planejamento → Montar/Revisar com Jarvis; não são
forçados a repetir o onboarding nem recebem um novo trial. A conversa só é salva
na confirmação final; respostas em andamento permanecem em memória da página.
