# Landing, onboarding e cobrança

## Entregue

- `/` é a landing; `/app` mantém o aplicativo e recebe login/cadastro.
- Onboarding em três etapas, campos opcionais, preservação do saldo existente,
  preferência visual e conclusão persistida na conta.
- Teste Plus por sete dias, sem cartão, iniciado no servidor uma única vez.
- Até 35 pedidos à IA durante o teste; 150/mês civil no Plus, 500 no Pro.
- Franquia horária continua em 30 para reduzir picos. Essencial não inclui IA.
- Após expirar, dados permanecem legíveis/exportáveis; alterações exigem assinatura.
- Contas legadas mantêm a beta anterior até concluir o primeiro onboarding.
- Tabela de cobrança protegida por RLS; navegador não pode trocar seu próprio plano.

## Pesquisa e proposta de preços — 15/09/2026

Referências primárias consultadas:
- Pierre: https://lp.pierre.finance/lp/converse — Pro R$39/mês e R$399/ano;
  Premium R$199/mês e R$1.990/ano. Inclui recursos que o Jarvis ainda não oferece,
  como conexão bancária; comparação é posicionamento, não equivalência funcional.
- Organizze Manual: R$35/mês e R$199,90 à vista por ano.
  https://ajuda.organizze.com.br/hc/pt-br/articles/5661263190035

Jarvis: Essencial R$14,90/mês ou R$149/ano; Plus R$29,90 ou R$299/ano;
Pro R$49,90 ou R$499/ano. Anual equivale a dez mensalidades, cobrado integralmente.
As franquias de IA diferenciam Plus e Pro sem anunciar funções inexistentes.
Não há promessa de IA ilimitada, Open Finance, WhatsApp real ou atendimento humano.
Os preços são uma proposta inicial; margem depende de custo real da IA, impostos,
Stripe, infraestrutura e suporte, ainda sem dados de clientes pagantes.

## Stripe: implementação e bloqueios de ativação

A conexão do plugin Stripe foi confirmada pelo usuário. Entretanto, suas operações
não foram expostas no catálogo de ferramentas desta execução. Não foram criados
produtos/preços/clientes/assinaturas na conta Stripe e nenhum pagamento foi realizado.

O servidor implementa checkout, portal e webhook com assinatura verificada pelo SDK.
O redirecionamento de sucesso não concede acesso: a confirmação vem do webhook.
Eventos repetidos são deduplicados; o webhook consulta a assinatura atual para
lidar com eventos fora de ordem. Planos/preços vêm de IDs permitidos no servidor.
O primeiro checkout gera um customer ligado ao auth.user.id; tentativas usam
idempotência. Nenhum número de cartão passa pelo frontend/backend Jarvis.
O teste grátis é interno, sem assinatura Stripe e sem renovação automática.
Assinar durante o teste inicia cobrança imediata, informada na tela.

Ainda não está habilitada cobrança. `BILLING_ENABLED` precisa ser `true` e todas as
configurações precisam existir para o checkout ser liberado. Não colocar essa flag
em true até concluir o teste de webhook, portal, expiração e cancelamento.

Configurações de servidor:
- STRIPE_SECRET_KEY (segredo; testar com modo test primeiro)
- STRIPE_WEBHOOK_SECRET (segredo do endpoint)
- SUPABASE_SERVICE_ROLE_KEY (segredo; jamais exposto ao navegador)
- STRIPE_PRICE_ESSENTIAL_MONTH / YEAR
- STRIPE_PRICE_PLUS_MONTH / YEAR
- STRIPE_PRICE_PRO_MONTH / YEAR
- BILLING_ENABLED=true somente após testes completos

`scripts/setup-stripe.mjs` cria três produtos e seis preços idempotentemente usando
uma chave injetada no ambiente. Ele recusa live por padrão. Saída contém somente
IDs públicos de preços. Configurar customer portal para permitir cancelamento e
somente os preços autorizados. Eventos necessários: customer.subscription.created,
customer.subscription.updated e customer.subscription.deleted.

**O host Sites atual é privado.** Um webhook Stripe não pode depender do login
privado do Sites. Antes de cobrar, publicar o backend/webhook em um endereço
publicamente alcançável ou hospedar o webhook numa Edge Function do Supabase com
validação da assinatura Stripe. Não alterar a audiência deste site sem autorização.
A privacidade, identidade comercial, canal de suporte e termos também precisam
estar completos antes de abrir contratação pública. A página de privacidade atual
é uma descrição factual da beta, não uma política comercial definitiva.

## Testes

`npm run check` cobre regras/SQL. `npx playwright test` cobre landing mobile/desktop,
CTA, preços anuais, onboarding, persistência e app. O preview local usa
`python3 scripts/preview.py`, reproduzindo `/` e `/app`.
Testes de pagamento real, entrega de eventos e portal não foram realizados sem
as credenciais/recursos da conta Stripe. Não confundir scaffold com cobrança ativa.

Validação desta versão: 29 testes de regras/SQL passaram. Os nove cenários de
navegador passaram (o cenário de landing foi repetido após corrigir o transbordamento
dos anéis decorativos). Capturas mobile/desktop e onboarding foram inspecionadas.
A migration foi aplicada no Supabase e os grants conferidos: authenticated somente
lê a própria cobrança; somente service_role executa apply_billing_event.

O advisor mantém avisos sobre RPCs SECURITY DEFINER intencionalmente autenticadas
e tabelas privadas sem políticas (acesso direto negado). A proteção contra senhas
vazadas está desativada no Auth e deve ser configurada antes da abertura pública:
https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
