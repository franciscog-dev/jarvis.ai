# Arquitetura do Jarvis

## Visão geral

O Jarvis é um aplicativo web sem framework. Os dados financeiros são mantidos em centavos, criptografados no navegador e enviados ao servidor apenas em um resumo necessário para cada conversa.

| Área | Arquivo | Responsabilidade |
| --- | --- | --- |
| Interface e estado | `public/app.js` | PIN, sessão, navegação, formulários e persistência local |
| Assistente | `public/assistant.js` | Chat, lembretes, validação e execução local das ações da IA |
| Gráficos | `public/month-chart.js` | Cálculos puros e SVG dos gráficos mensais |
| Personalidade | `server/prompt.js` | Tom, método financeiro, limites e segurança do Jarvis |
| API | `server/worker.js` | Validação HTTP, ferramentas da IA, chamada à Responses API e arquivos estáticos |
| Build | `scripts/build.mjs` | Empacota os arquivos públicos no Worker e gera `dist/` |

## Fluxo do chat

1. O navegador envia a mensagem e um contexto financeiro reduzido para `/api/chat`.
2. O Worker adiciona as instruções do Jarvis e consulta a OpenAI.
3. Respostas informativas voltam como texto. Pedidos de alteração voltam como ações estruturadas.
4. O navegador valida cada ação, altera uma cópia dos dados e só então salva o cofre criptografado.

O modelo nunca escreve diretamente no armazenamento. Exclusões exigem intenção explícita no prompt e um ID já presente no contexto.

## Dados e segurança

- Valores monetários usam inteiros em centavos.
- O cofre usa AES-GCM derivado do PIN e fica no `localStorage`.
- A chave da OpenAI existe apenas no ambiente do servidor.
- `.env`, `.env.*`, `dist/` e dados de execução não devem ser enviados ao GitHub.
- O PIN local não substitui autenticação de usuário quando o Supabase for conectado.

## Próxima evolução recomendada

Antes de transformar em APK, separar gradualmente `public/app.js` em módulos de cofre, estado, lançamentos e telas. Ao conectar o Supabase, usar autenticação e políticas RLS por usuário; não enviar a chave de serviço ao navegador.
