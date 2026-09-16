# Atualização de 16/09 — acesso somente pela conta

PIN e persistência financeira local foram removidos. Preferências e tokens de
sessão podem permanecer no dispositivo. O cofre antigo só aparece como recuperação
opcional, apenas para conta vazia, com download prévio disponível; é removido após
salvamento bem-sucedido. Exportações atuais são JSON, sem novo PIN.

Créditos e extras: consulte LAUNCH-AND-BILLING.md. A proposta da IA agora é cifrada
e válida por nove minutos; reservas expiram em dez. A cobrança ocorre no commit.

**As seções abaixo são histórico de implementação; descrições antigas de PIN,
execução local e franquias mensais não representam mais o aplicativo atual.**

# Atualização de 15/09 — confirmação e executor da IA

A conta existente foi encontrada confirmada no Auth. A tela agora orienta entrar
com senha após usar o link, e não engole erros do carregamento do espaço.
O alvo de redirecionamento/SMTP ainda depende da configuração do dashboard;
não foi possível observar o erro concreto exibido no dispositivo do usuário.

O chat agora usa contexto lido no banco pelo servidor sob o JWT do usuário.
A resposta da IA gera um plano assinado, vinculado ao usuário/revisão e válido por
10 minutos. O servidor valida e executa as ações; uma falha recusa todo o lote.
Exclusões, valores acima de R$10.000, séries acima de 12 meses e lotes maiores
pedem confirmação do plano. A alteração e seu recibo persistem na mesma transação;
repetir o mesmo plano recupera o recibo, sem executar novamente. Limite: 30 pedidos
por hora por conta. Chave OpenAI permanece exclusivamente no Worker.

`public/actions.js` contém regras puras usadas pelo servidor e pelos testes.
O frontend não executa mais as ferramentas retornadas pela IA. Os recibos são
isolados por usuário e representam idempotência de escrita; não são uma certificação
independente da origem IA para consumidores externos do banco.

Ainda pendentes: conversão da persistência de compatibilidade para o modelo
normalizado, compartilhamento familiar e configuração/validação de e-mail real.
O histórico abaixo descreve estados anteriores e não substitui esta atualização.

# Beta com conta — atualização de 15/09/2026

A interface agora oferece cadastro, login por senha, confirmação, recuperação,
sessão persistente opcional e saída pelo Supabase Auth. O modo local com PIN
continua separado. Uma conta nova começa vazia e sem Diária Shake ativa.

## Persistência desta beta

`public/cloud.js` usa a chave publicável e RPCs autenticadas. O estado do cliente
é salvo em `personal_workspaces`, um documento de compatibilidade por usuário
associado a um household. O banco confere autoria, participação e revisão em cada
salvamento. Revisões antigas são recusadas, sem sobrescrever a outra edição.
Não há salvamento offline nem atualização em tempo real: recarregar ou usar
Ajustes → Sua conta → Atualizar dados busca a versão atual.

**Os lançamentos da beta ainda não são gravados nas tabelas normalizadas abaixo.**
Essa ponte permite testar todas as telas existentes sem uma conversão destrutiva.
Não confundir os RPCs do modelo normalizado com os usados pelo cliente atual.
Compartilhamento familiar fica indisponível até concluir o adaptador normalizado.
A auditoria do documento registra revisão/autor, sem copiar conversas privadas.

A importação explícita aceita o cofre local ou um backup, pede o PIN no navegador
e só permite uma conta vazia. O original não é removido. O backup da nuvem também
é cifrado no navegador com um PIN escolhido na exportação. Nunca envia o PIN.

`/api/chat` agora verifica o token com Supabase Auth antes de usar OpenAI. As ações
ainda são validadas/executadas pelo cliente e persistidas pelo RPC. Um executor de
ferramentas no servidor, limites de consumo e idempotência de comandos completos
continuam necessários antes de abrir um serviço comercial. O site permanece privado.
No modo exclusivamente local, o chat pede login; os controles financeiros continuam.

## Configuração externa necessária para testar os e-mails

O conector disponível não expõe atualização da configuração de Auth/SMTP.
Não foi possível verificar a entrega real de e-mails nem alterar os callbacks.
No dashboard de `slpsmklvdvibbtqbedxm`, configurar:

- Authentication → URL Configuration → Site URL e Redirect URLs:
  `https://mes-claro-pessoal.franciscogabr-contat.chatgpt.site/`.
- Manter confirmação de e-mail e cadastro por e-mail/senha habilitados.
- Configurar SMTP antes de liberar outros usuários. O remetente padrão do Supabase
  tem limites e pode restringir destinatários aos membros da organização.
- Templates de confirmação e recuperação podem incluir `{{ .Token }}` para permitir
  código de seis dígitos. O formulário também aceita o link original de verificação
  do projeto: útil se o callback ainda aponta para localhost.

Nenhum e-mail de teste foi enviado e nenhum usuário de teste permanente foi criado.
Não desativar confirmação como atalho. O projeto não está liberado para produção
multiusuário somente porque o formulário de cadastro está implementado.

## Design e validação

Ajustes → Aparência permite Jarvis, Glass e Material (interpretação própria),
claro/escuro e redução de efeitos. Preferências visuais são locais ao dispositivo.
`appearance.js` e `appearance.css` isolam o design das regras financeiras.
O SDK Supabase tem versão fixada no lockfile; `npm run build` gera o bundle local
em `public/vendor/supabase.js`. Não depende de um CDN em tempo de execução.

Testes de navegador usam uma API de Auth isolada para não enviar e-mails; cobrem
cadastro/recuperação, login/logout, persistência e conflito. Os testes SQL executam
RLS e CAS em PostgreSQL; um teste transacional no banco hospedado também confirmou
que outro usuário obtém zero linhas. A transação foi revertida.

## Histórico da fundação (estado anterior, para referência)

# Migração multiusuário — estado da implementação

Esta branch contém a fundação PostgreSQL testada e o layout para celular. **Ainda não conecta a interface
ao Supabase e não deve ser apresentada como uma versão multiusuário pronta.**
O aplicativo continua usando o cofre local. O banco hospedado já está criado, mas login, importação e sincronização ainda não estão conectados à interface.

## Implementado

- Espaços financeiros (`households`) com proprietário, editor e leitor.
- Perfis próprios, contas, categorias, recorrências e exceções, compras parceladas,
  lançamentos, dívidas, limites e lembretes.
- Conversas e mensagens privadas por autor, mesmo entre membros do mesmo espaço.
- Auditoria automática de alterações financeiras, com autor e dados antes/depois.
- Estrutura de registro de ações da IA, sem permissão de escrita pelo navegador.
- RLS e permissões explícitas em todas as tabelas públicas.
- Chaves estrangeiras compostas impedem cruzar contas, categorias ou responsáveis
  de espaços diferentes, mesmo se um usuário descobrir um UUID válido.
- `create_installment_plan`: operação atômica, idempotência por usuário/espaço,
  centavos exatos e vencimentos ajustados ao último dia de meses menores.
- `project_recurrence`: projeção semanal/mensal limitada a uma janela de até 367
  dias, datas de início/fim, pausas e exceções, sem duplicação de ocorrências.
- Configuração local com cadastro e acesso anônimo desativados.
- Testes PostgreSQL em PGlite e verificação automática no GitHub Actions.

## Contrato financeiro

Valores são `bigint` em centavos e limitados ao intervalo seguro do JavaScript.
Não usar `parseFloat` em entradas monetárias. O saldo deve ser calculado por conta
a partir do saldo inicial e das transações; não duplicá-lo em uma coluna de cache.

`due_on` é o vencimento previsto e `occurred_on` é o dia efetivo da movimentação.
Uma transação confirmada exige `occurred_on`. Atraso é calculado a partir da data
atual, do vencimento e do status; não existe um status persistido que envelheça.
As datas passadas são permitidas. Lembretes usam `timestamptz` e guardam o fuso.

O plano parcelado é criado exclusivamente pela função. Sua composição é
imutável; cancelar uma parcela mantém o histórico, enquanto apagá-la é recusado.
O cancelamento não deve ser interpretado como parcela paga. Total originalmente
comprado, parcelas confirmadas, pendentes e canceladas devem aparecer separados.

A projeção cria somente `forecast`, nunca `confirmed`. Reexecutar a projeção não
altera ocorrências já existentes, incluindo as confirmadas. Alterar a regra ou
adicionar uma exceção não reescreve previsões antigas: a futura interface deverá
oferecer uma operação explícita de ajuste das ocorrências ainda não confirmadas.
Para confirmar uma Diária Shake prevista, atualizar seu lançamento existente;
não criar um lançamento manual adicional com o mesmo título.

Contas de cartão estão modeladas, mas fechamento de fatura e transferências
pareadas ainda precisam de um fluxo próprio. Não representar uma transferência
como receita e despesa independentes, pois isso infla o gráfico de movimentações.

Dados pessoais do protótipo não são sementes globais. Novos usuários começam sem
auxílio, Diária Shake, dívidas, lançamentos ou contas fictícias. Responsáveis por
dívidas são um participante real ou um nome informado; “esposa” não é um papel
fixo do banco. Um leitor não pode escrever nem por chamada direta a uma função.

## Como validar

```sh
npm ci
npm run check
```

`tests/database.test.mjs` executa as migrações em um PostgreSQL WASM real (PGlite)
e simula os papéis `anon`/`authenticated` e a função `auth.uid()` do Supabase.
Ele não valida o serviço GoTrue, a API HTTP PostgREST, envio de e-mails, concorrência
entre conexões independentes ou a configuração do projeto hospedado. Esses testes
de integração continuam necessários antes de liberar usuários.

As migrações são para um **projeto novo/vazio**. Se houver tabelas existentes,
inspecionar o banco e gerar uma migração compatível antes de aplicar. Não executar
reset em produção. A configuração TOML é local e não muda a conta hospedada.

## Etapas restantes para ativação

1. Conectar o Supabase e selecionar ou criar um projeto, conferindo organização,
   região e plano sem assumir uma contratação paga.
2. Inspecionar o banco, aplicar as migrações e repetir testes com usuários de teste
   pela API real, inclusive revogação de sessão e isolamento entre famílias.
3. Configurar Auth hospedado: e-mail/senha, confirmação, recuperação, cadastro
   fechado, URLs reais de callback/reset e SMTP. Não enviar convites sem o pedido
   explícito do usuário para os destinatários corretos.
4. Migrar o frontend progressivamente para Vite/TypeScript, mantendo visual,
   gráficos, formulários, temas e lembretes. Separar autenticação, repositórios e
   estado por usuário/espaço. Não sincronizar todo o estado com uma substituição
   de JSON que sobrescreva alterações feitas por outra pessoa.
5. Implementar login, recuperação e sessão configurável com Supabase Auth. PIN
   opcional é bloqueio local, não a identidade online. Sair deve limpar memória,
   histórico visível e dados associados ao usuário anterior.
6. Implementar importação explícita do backup criptografado: descriptografar no
   navegador com PIN, mostrar prévia e totais, mapear IDs por tipo, importar em uma
   transação idempotente e conferir contagens/centavos. Só considerar concluída
   após verificação no servidor. Preservar o original e nunca enviar o PIN.
7. Implementar Edge Function autenticada para o chat. Validar token no servidor,
   carregar o contexto do banco sob RLS, validar argumentos e usar ferramentas
   permitidas. Não reutilizar `/api/chat` atual como endpoint público multiusuário:
   ele pressupõe a proteção privada da hospedagem Sites.
8. Executar ações no servidor, com idempotência, auditoria, limites de uso e
   confirmação ligada ao pedido exato para exclusões/alterações em massa. Persistir
   o resultado real e só então entregar a resposta. O modelo não recebe SQL livre.
   A chave OpenAI e qualquer chave de serviço ficam apenas em segredos do backend.
9. Validar dois usuários reais, login/logout/reset, conflitos, importação, chat e
   falhas de rede; publicar a versão integrada no host acordado.

## Hospedagem: correção da recomendação inicial

O código permanece no repositório privado `franciscog-dev/jarvis.ai`. Não foi
criado um workflow Pages: a documentação do GitHub restringe Pages para SaaS
comercial e desaconselha fluxos que enviam senhas. Isso é incompatível com a
direção comercial e autenticada do Jarvis; a recomendação inicial de Pages
precisa ser substituída antes da publicação multiusuário.

O frontend será independente do host. A versão privada atual do Sites permanece
disponível durante a migração. Escolher a hospedagem definitiva com o usuário,
sem tornar o repositório público nem contratar um plano por suposição.

Referências oficiais:

- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/database/functions
- https://supabase.com/docs/guides/auth/passwords
- https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits


## Atualização de 14/09/2026

Projeto Supabase criado na organização franciscog, região sa-east-1, plano cotado
em US$ 0/mês: `slpsmklvdvibbtqbedxm`. As quatro migrações foram aplicadas.
O teste transacional no banco hospedado confirmou que outro usuário não lê nem
insere dados no espaço alheio. Os usuários e registros de teste foram revertidos.

O ambiente hospedado possui concessões diretas padrão para anon em funções:
a quarta migração revoga essas concessões explicitamente, além de PUBLIC.
O teste local agora reproduz esse padrão. Permanecem alertas esperados do auditor
para as três funções autenticadas SECURITY DEFINER (todas validam auth.uid e
permissões) e informação de RLS sem política na tabela privada de idempotência,
que intencionalmente nega acesso direto. Referências do auditor:
https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy

Layout mobile em public/mobile.css: cinco destinos na barra inferior, planejamento
em Ajustes, controles de toque, formulários inferiores, áreas seguras, chat em tela
cheia e tela de PIN compacta. O bloqueio remove também o chat da tela.


## Revisão funcional e mobile

Revisão local concluída com 18 testes de regras/SQL e 4 testes de navegador
(celulares de 360, 390 e 430 px, fluxos de receita, parcelas, dívidas e lembretes,
recarregamento, navegação e bloqueio). Foram inspecionados os temas claro e escuro.
Ícones usam SVG compartilhado para evitar glyphs ausentes e o índice sem ícone
que exibia undefined na aba Dívidas. Ajustados também dados opcionais vazios,
validação de datas/valores da IA, rejeição atômica de ações inválidas, cancelamento
da conversa em andamento ao bloquear, verificação periódica de lembretes,
restauração da sessão após backup e conversão base64 sem limite de argumentos.

A revisão não transforma o protótipo em uma versão multiusuário ativa: continuam
pendentes login por e-mail, importação e sincronização na interface, além do
executor autenticado da IA. Não há migração automática dos dados locais.
