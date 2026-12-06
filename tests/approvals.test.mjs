import {test} from 'node:test';
import assert from 'node:assert/strict';
import {signPlan,verifyPlan} from '../server/approvals.js';
import {requiresConfirmation} from '../server/finance.js';
test('signed action plan rejects altered content, another user and expiration',async()=>{
  const plan={id:crypto.randomUUID(),userId:'alice',expires:Date.now()+10000,revision:1,actions:[]};
  const token=await signPlan(plan,'test-only-secret');
  assert.deepEqual(await verifyPlan(token,'alice','test-only-secret'),plan);
  await assert.rejects(verifyPlan(token,'bob','test-only-secret'));
  await assert.rejects(verifyPlan(token.slice(0,5)+'x'+token.slice(6),'alice','test-only-secret'));
  await assert.rejects(verifyPlan(await signPlan({...plan,expires:0},'test-only-secret'),'alice','test-only-secret'));
  assert.equal(requiresConfirmation([{name:'delete_transaction',arguments:{}}]),true);
  assert.equal(requiresConfirmation([{name:'create_transaction',arguments:{amount_reais:60}}]),false);
});
