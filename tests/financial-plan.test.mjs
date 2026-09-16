import {test} from 'node:test';import assert from 'node:assert/strict';
import {defaultPlan,cents,validatePlan,suggestPercentages,allocation,planWarnings,commitments} from '../public/financial-plan.js';
test('budget suggestions adapt to essentials without inventing money',()=>{
 const p=defaultPlan();assert.deepEqual(suggestPercentages(p),{needs:50,wants:30,future:20});assert.match(planWarnings(p)[0],/Sem renda/);
 p.income=100000;p.variable=90000;p.percentages=suggestPercentages(p);assert.deepEqual(p.percentages,{needs:90,wants:0,future:10});
 p.variable=150000;p.percentages=suggestPercentages(p);assert.deepEqual(p.percentages,{needs:100,wants:0,future:0});assert.ok(planWarnings(p).some(x=>x.includes('superam')));
});
test('allocation conserves cents and annual expenses are counted once',()=>{
 const p=defaultPlan();p.income=10001;p.annual=12000;p.variable=30000;p.debtMonthly=20000;p.fixed=[{title:'Internet',category:'Moradia',essential:true,day:5,amount:10000}];
 assert.equal(Object.values(allocation(p)).reduce((a,b)=>a+b,0),10001);assert.equal(commitments(p).needs,61000);
 assert.equal(cents('1.250,50'),125050);assert.equal(cents(''),null);assert.throws(()=>cents('-10'));assert.throws(()=>cents('12abc'));
 p.percentages.future=21;assert.throws(()=>validatePlan(p),/100/);
});
