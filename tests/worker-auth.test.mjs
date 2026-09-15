import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/worker.js';
test('AI endpoint refuses requests without a Supabase session before calling OpenAI',async()=>{
  const response=await worker.fetch(new Request('https://jarvis.invalid/api/chat',{method:'POST',body:'{}'}),{});
  assert.equal(response.status,401);
  assert.match((await response.json()).error,/conta/);
});
