# Arquitetura do Jarvis — versão local

A interface usa módulos JavaScript. Valores financeiros são inteiros em centavos.
Não há servidor, conta, login ou chave: o aplicativo funciona só no navegador.

| Área | Arquivo |
| --- | --- |
| Navegação e formulários | public/app.js |
| Armazenamento local (IndexedDB + localStorage) | public/store.js |
| Lembretes | public/assistant.js |
| Regras puras de ações | public/actions.js |
| Validação do workspace | public/workspace-validation.js |
| Plano financeiro | public/financial-plan.js |
| Gráficos | public/month-chart.js |

## Persistência

`public/store.js` guarda um único workspace local, validado por
`public/workspace-validation.js`:

1. **IndexedDB** (banco `jarvis-local`, objeto `main`) — caminho principal.
2. **localStorage** (chave `jarvis-local-workspace-v1`) — reserva quando o
   IndexedDB não está disponível, e espelho do último salvamento.
3. Sem nada salvo, o aplicativo começa com um workspace vazio e abre o
   onboarding.

Os dados não saem do aparelho. Não há sincronização entre aparelhos nem
backup automático. O usuário exporta um backup em JSON (em Seus dados →
Exportar backup) e importa o mesmo arquivo em outro aparelho.

O botão “Carregar dados de exemplo” (`sampleWorkspace()` em `store.js`)
preenche o aplicativo com valores fictícios do mês atual, marcados com
`settings.sample = true`. Eles substituem os dados atuais e podem ser
apagados em Seus dados → Apagar dados.

## O que foi removido

A versão com servidor usava Supabase (Auth, Postgres com RLS e RPCs),
um worker com OpenAI e cobrança via Stripe. Tudo isso foi removido nesta
versão local, junto com a pasta `supabase/`, o `server/`, a tela de
login/cadastro/recuperação de senha e o chat de IA. O assistente de IA
existia na versão com servidor; na versão local ele está desativado —
conta/servidor é um próximo passo possível, não uma promessa. Os lembretes
continuam funcionando, sem enviar nada para fora do navegador.

As regras puras (`actions.js`, `workspace-validation.js`,
`financial-plan.js`, `month-chart.js`) não dependiam do servidor e foram
reaproveitadas sem mudança de comportamento. Exportações continuam sendo
JSON sem criptografia: o arquivo de backup contém dados financeiros e deve
ser guardado em local privado.
