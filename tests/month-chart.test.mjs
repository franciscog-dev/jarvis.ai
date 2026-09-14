import test from 'node:test';
import assert from 'node:assert/strict';
import {monthlySeries,balanceSeries} from '../public/month-chart.js';

test('série mensal preserva centavos e separa receitas de despesas',()=>{
  const rows=monthlySeries([
    {date:'2026-09-02',type:'income',amount:6000,done:true},
    {date:'2026-09-03',type:'expense',amount:1550,done:false}
  ],'2026-09','cumulative');
  assert.deepEqual(rows[2],{day:3,income:6000,expense:1550});
});

test('saldo projetado inclui diária sem alterar o confirmado',()=>{
  const rows=balanceSeries([], '2026-09', 10000, ['2026-09-01'], 6000);
  assert.equal(rows[0].confirmed,10000);
  assert.equal(rows[0].expected,16000);
  assert.equal(rows[0].shake,6000);
});
