# Guia de manutenção

## Antes de alterar

Execute `npm run check`. Ele roda os testes de regras financeiras e do
armazenamento local e valida a sintaxe dos arquivos principais. Não há
build com empacotador nem servidor nesta versão.

## Mudanças comuns

- Novo gráfico: mantenha os cálculos puros em `public/month-chart.js` e cubra-os em `tests/month-chart.test.mjs`.
- Nova tela ou formulário: altere `public/app.js` sem misturar chamadas a serviços externos.
- Nova regra de ação: adicione a validação em `public/actions.js` e cubra-a em `tests/assistant-actions.test.mjs`.
- Mudança no formato dos dados: atualize `public/workspace-validation.js` e `public/store.js` (incluindo os dados de exemplo) e cubra-a em `tests/store.test.mjs`.
- Nova preferência de aparência ou som: guarde-a localmente, no mesmo navegador, como as existentes.

## Convenções

- Dinheiro sempre em centavos no estado financeiro.
- Datas no formato `AAAA-MM-DD`.
- Toda resposta inserida no HTML deve passar por escape.
- Exclusões e substituições de dados precisam ser explícitas (confirmação antes de apagar).
- Nada é enviado para fora do navegador: não há chamada de rede para dados financeiros.

## Checklist de publicação

1. `npm run check`
2. conferir `git diff --check`
3. publicar o mesmo commit testado

## Navegação, perfil e som

- `public/navigation.js`: ordem dos destinos, menu recolhível no desktop e gaveta no celular. O estado de recolhimento é uma preferência local; não guarda dados financeiros.
- `public/workspace-navigation.css`: layout responsivo da navegação.
- `public/sounds.js`: toques curtos sintetizados após cliques reais. Ajustes permite silenciar neste dispositivo. Não usa microfone nem reprodução em segundo plano.
- Limites por categoria ficam em uma seção opcional no Planejamento. Limites antigos são preservados.
- A configuração pessoal Diária Shake não aparece mais nos Ajustes. Dados antigos continuam preservados por compatibilidade.
- A tela “Seus dados” (Perfil) concentra exportar backup, importar backup, carregar dados de exemplo e apagar todos os dados — apagar exige confirmação.

Validação desta atualização: regras financeiras, persistência local, planejamento, gaveta mobile, preferências de som e os fluxos de exemplo/importar/apagar. Os testes de interface usam o aplicativo local, sem conta e sem servidor.
