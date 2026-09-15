// Signed proposals bind the model's plan to one user, revision and expiration.
// Domain-separated HMAC: the OpenAI credential is never returned to the client.
const encode=value=>btoa(String.fromCharCode(...new TextEncoder().encode(value))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode=value=>new TextDecoder().decode(Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)));
async function signingKey(secret){return crypto.subtle.importKey('raw',new TextEncoder().encode('jarvis-action-approval-v1:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
export async function signPlan(plan,secret){
  const value=encode(JSON.stringify(plan));
  const signature=await crypto.subtle.sign('HMAC',await signingKey(secret),new TextEncoder().encode(value));
  return value+'.'+btoa(String.fromCharCode(...new Uint8Array(signature))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
export async function verifyPlan(token,userId,secret){
  if(typeof token!=='string'||token.length>100000)throw Error('Plano inválido.');
  const [value,signature,...extra]=token.split('.');
  if(!signature||extra.length)throw Error('Plano inválido.');
  const bytes=Uint8Array.from(atob(signature.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  if(!await crypto.subtle.verify('HMAC',await signingKey(secret),bytes,new TextEncoder().encode(value)))throw Error('Plano inválido.');
  const plan=JSON.parse(decode(value));
  if(plan.userId!==userId||plan.expires<Date.now()||!Array.isArray(plan.actions)||plan.actions.length>20)throw Error('Plano expirado ou inválido. Envie o pedido novamente.');
  return plan;
}
