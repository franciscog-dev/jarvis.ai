// Authenticated encryption keeps the reservation secret off the client while binding
// each proposal to its account, revision and expiry. Tokens before v2 must be retried.
const encode=bytes=>BufferlessBase64(new Uint8Array(bytes));
function BufferlessBase64(bytes){let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
const decode=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
async function planKey(secret){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('jarvis-sealed-proposal-v2:'+secret));return crypto.subtle.importKey('raw',hash,'AES-GCM',false,['encrypt','decrypt']);}
export async function signPlan(plan,secret){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await planKey(secret),new TextEncoder().encode(JSON.stringify(plan)));
 return 'v2.'+encode(iv)+'.'+encode(cipher);
}
export async function verifyPlan(token,userId,secret){
 if(typeof token!=='string'||token.length>150000)throw Error('Plano inválido.');
 const [version,iv,cipher,...rest]=token.split('.');
 if(version!=='v2'||!cipher||rest.length)throw Error('Plano inválido.');
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await planKey(secret),decode(cipher));
 const plan=JSON.parse(new TextDecoder().decode(raw));
 if(plan.userId!==userId||plan.expires<Date.now()||!Array.isArray(plan.actions)||plan.actions.length>20)throw Error('Plano expirado ou inválido. Envie o pedido novamente.');
 return plan;
}
