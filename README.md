# Jarvis.ai

Aplicativo web pessoal para controle financeiro, contas a pagar, dívidas, projeções mensais, lembretes e operações por chat com IA.

## Recursos

- receitas e despesas, inclusive lançamentos anteriores;
- recorrências mensais e compras parceladas;
- controle de dívidas por responsável e urgência;
- gráficos de fluxo e saldo projetado;
- previsão da Diária Shake;
- temas claro e escuro;
- PIN local com dados criptografados;
- sessão configurável por aba;
- assistente Jarvis para consultar e alterar dados por linguagem natural.

## Estrutura

- `public/`: interface do navegador;
- `server/`: Worker que serve o aplicativo e chama a OpenAI;
- `scripts/build.mjs`: gera o artefato em `dist/`;
- `.openai/hosting.json`: configuração do OpenAI Sites.

Leia também [Arquitetura](docs/ARCHITECTURE.md) e [Guia de manutenção](docs/MAINTENANCE.md).

## Desenvolvimento

```bash
npm run check
```

O servidor espera `OPENAI_API_KEY` e, opcionalmente, `OPENAI_MODEL` no ambiente de execução. Nunca coloque uma chave real no repositório. Arquivos `.env` estão ignorados pelo Git.

## Armazenamento e contas na beta

Cadastro, login e recuperação usam Supabase Auth. A conta salva seu espaço pessoal
na nuvem com controle de revisão; o cofre local com PIN permanece separado e pode
ser importado explicitamente. Estilos Jarvis, Glass e Material em Ajustes → Aparência.

Leia [o estado da migração](docs/SUPABASE-MIGRATION.md) para configurar os e-mails,
entender a persistência de compatibilidade e os limites antes do lançamento público.
O executor da IA já roda no servidor. Compartilhamento familiar, migração completa para as tabelas normalizadas e publicação Pages continuam pendentes.
