import test from 'node:test';
import assert from 'node:assert/strict';
import {__executeAction as executeAction} from '../public/assistant.js';

const api={
  addMonths(date,offset){
    const [year,month,day]=date.split('-').map(Number);
    const target=new Date(year,month-1+offset,1,12);
    const last=new Date(target.getFullYear(),target.getMonth()+1,0).getDate();
    return `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,'0')}-${String(Math.min(day,last)).padStart(2,'0')}`;
  }
};

const emptyState=()=>({opening:0,transactions:[],debts:[],reminders:[],budgets:{},settings:{dailyShake:{}}});

test('compra parcelada mantém o total exato em centavos',()=>{
  const state=emptyState();
  const result=executeAction(state,{name:'create_transaction',arguments:{
    type:'expense',title:'Notebook',amount_reais:1000,date:'2026-09-30',category:'Compras',confirmed:false,schedule:'installment',count:3
  }},api);
  assert.equal(result.ok,true);
  assert.equal(state.transactions.length,3);
  assert.equal(state.transactions.reduce((sum,item)=>sum+item.amount,0),100000);
  assert.equal(state.transactions.at(-1).date,'2026-11-30');
});

test('exclusão com ID inexistente é recusada',()=>{
  const state=emptyState();
  const result=executeAction(state,{name:'delete_debt',arguments:{id:'desconhecido'}},api);
  assert.deepEqual(result,{ok:false,error:'dívida não encontrada'});
});
