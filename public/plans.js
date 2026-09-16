export const plans=[
 {id:'essential',name:'Essencial',monthly:1490,annual:14900,dailyCredits:0,tagline:'Seu controle financeiro, sem complicação.',features:['Receitas, despesas e contas a pagar','Parcelamentos e recorrências','Gráficos, dívidas e lembretes','Dados na nuvem e acesso no celular','Sem créditos diários de IA']},
 {id:'plus',name:'Plus',monthly:2990,annual:29900,dailyCredits:2,tagline:'Seu assistente para organizar o dia a dia.',features:['Tudo do Essencial','2 créditos de IA por dia','Lançamentos e consultas por conversa','7 dias para experimentar sem cartão']},
 {id:'pro',name:'Pro',monthly:4990,annual:49900,dailyCredits:5,tagline:'Mais espaço para conversar com o Jarvis.',features:['Tudo do Plus','5 créditos de IA por dia','Até 5 conversas com ações ou 10 consultas/dia','Para uma rotina financeira mais ativa']}
];
export const brl=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
