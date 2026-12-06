// Temporary, read-only recovery of pre-account vaults. Never creates a local vault.
export function mountLegacyRecovery(box,api){
 sessionStorage.removeItem('jarvis-session-v1');localStorage.removeItem('jarvis-lock-preference');
 const legacy=localStorage.getItem('mesclaro-v1');if(!box||!legacy)return;
 box.innerHTML='<details class="legacy-recovery"><summary>Encontramos dados de uma versão antiga</summary><p>Importe esta cópia uma vez para sua conta. Após salvar, ela será removida do navegador.</p><button class="secondary" id="recoverLegacy">Recuperar dados antigos</button><button class="secondary" id="downloadLegacy">Guardar cópia antiga</button></details>';
 box.querySelector('#downloadLegacy').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([legacy],{type:'application/json'}));a.href=url;a.download='jarvis-copia-antiga.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 box.querySelector('#recoverLegacy').onclick=()=>{
 const {modal}=api;
 modal.innerHTML='<form><h2>Recuperar dados antigos</h2><p>O PIN antigo é necessário apenas para ler esta cópia. O acesso ao Jarvis continuará sendo por e-mail e senha.</p><label>PIN antigo<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><p class="error" role="alert"></p><div class="formactions"><button type="button" class="secondary" data-close>Cancelar</button><button class="primary">Importar para minha conta</button></div></form>';
 modal.showModal();modal.querySelector('[data-close]').onclick=()=>modal.close();
 modal.querySelector('form').onsubmit=async event=>{event.preventDefault();event.submitter.disabled=true;
 try{
 const current=api.getData();if(current.transactions.length||current.debts.length||current.reminders.length||current.opening!==0||Object.keys(current.budgets).length)throw Error('A conta já tem registros. Guarde a cópia antiga para evitar substituir seus dados atuais.');
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),enc=JSON.parse(legacy);
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(new FormData(event.target).get('pin')),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(enc.salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
 const decoded=api.normalizeData(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(enc.iv)},key,bytes(enc.cipher)))));
 decoded.settings.onboarding=current.settings.onboarding;
 await api.persist(decoded);
 for(const name of ['mesclaro-v1','mesclaro-attempts','mesclaro-cooldown'])localStorage.removeItem(name);
 modal.close();api.render();api.toast('Dados recuperados no Supabase. Cópia antiga removida deste navegador.');
 }catch(error){modal.querySelector('.error').textContent=error.name==='OperationError'?'Não foi possível abrir a cópia com esse PIN.':error.message;event.submitter.disabled=false;}}
 };
}
