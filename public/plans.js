export const plans=[
 {id:'essential',name:'Essencial',monthly:1490,annual:14900,messages:0,tagline:'Seu controle financeiro, sem complicação.',features:['Receitas, despesas e contas a pagar','Parcelamentos e recorrências','Gráficos, dívidas e lembretes','Backup e acesso no celular']},
 {id:'plus',name:'Plus',monthly:2990,annual:29900,messages:150,tagline:'Seu assistente para organizar o dia a dia.',features:['Tudo do Essencial','150 pedidos à IA por mês','Lançamentos e consultas por conversa','7 dias para experimentar sem cartão']},
 {id:'pro',name:'Pro',monthly:4990,annual:49900,messages:500,tagline:'Mais espaço para conversar com o Jarvis.',features:['Tudo do Plus','500 pedidos à IA por mês','Mesmos controles, maior franquia','Para uma rotina financeira mais ativa']}
];
export const brl=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
