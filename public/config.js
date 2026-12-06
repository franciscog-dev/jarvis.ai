// Configuração do projeto Supabase usado pelo Jarvis.
//
// Preencha com os dados do SEU projeto Supabase (criado em supabase.com).
// A chave abaixo é a chave pública (publishable): ela é feita para ir no
// front-end. O acesso aos dados continua protegido por RLS no banco —
// cada conta só lê e escreve os próprios registros.
//
// NUNCA coloque aqui a service_role key nem nenhuma chave secreta. Chaves
// secretas vivem só nas variáveis de ambiente do servidor (worker).
//
// Para rodar localmente com o projeto do Francisco, troque os valores
// abaixo pelos do projeto dele — sem commitar segredos.
export const SUPABASE_URL = 'https://seu-projeto.supabase.co';
export const SUPABASE_KEY = 'sua-chave-publicavel';
