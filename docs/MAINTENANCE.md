# Guia de manutenção

## Antes de alterar

Execute `npm run check`. Ele testa cálculos e instruções da IA, refaz o build e valida a sintaxe dos arquivos principais.

## Mudanças comuns

- Personalidade ou método financeiro: edite `server/prompt.js` e ajuste `tests/prompt.test.mjs`.
- Nova ação do chat: adicione a ferramenta em `server/worker.js` e a validação correspondente em `public/actions.js`.
- Novo gráfico: mantenha os cálculos puros em `public/month-chart.js` e cubra-os em `tests/month-chart.test.mjs`.
- Nova tela ou formulário: altere `public/app.js` sem misturar chamadas à OpenAI.
- Nova variável secreta: configure-a apenas no ambiente de hospedagem e mantenha o nome documentado, nunca o valor.

## Convenções

- Dinheiro sempre em centavos no estado financeiro.
- Datas no formato `AAAA-MM-DD`.
- Toda resposta inserida no HTML deve passar por escape.
- Toda ação da IA deve ser validada e executada no servidor.
- Exclusões e substituições de dados precisam ser explícitas.

## Checklist de publicação

1. `npm run check`
2. conferir `git diff --check`
3. confirmar que `git status --ignored` mostra os arquivos `.env` como ignorados
4. publicar o mesmo commit testado

Créditos: SQL em supabase/migrations; interface em public/credits.js.
Se editar server/credit-webhook.js, mantenha a cópia da Edge Function idêntica.
Navegador neste ambiente: `node scripts/test-browser.mjs`.


## Navegação, perfil e som

- `public/navigation.js`: ordem dos destinos, menu recolhível no desktop e gaveta no celular. O estado de recolhimento é uma preferência local; não guarda dados financeiros.
- `public/workspace-navigation.css`: layout responsivo da navegação e cartões de assinatura.
- `public/billing.js`: apresentação dos planos em Perfil; preços continuam centralizados em `plans.js`. A disponibilidade é determinada pelo servidor, nunca pela interface.
- `public/sounds.js`: toques curtos sintetizados após cliques reais. Ajustes permite silenciar neste dispositivo. Não usa microfone nem reprodução em segundo plano.
- Limites por categoria ficam em uma seção opcional no Planejamento. Limites antigos são preservados.
- A configuração pessoal Diária Shake não aparece mais nos Ajustes. Dados antigos continuam preservados por compatibilidade.
- Saída da conta exige confirmação, tanto pelo cabeçalho quanto pelo Perfil.

Validação desta atualização: regras financeiras, persistência com conflito, planejamento, gaveta mobile, preferências de som, preços anuais e cancelamento da saída. Os testes de interface usam uma API isolada; não realizam pagamentos nem enviam e-mails.
