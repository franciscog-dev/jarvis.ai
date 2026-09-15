import {validateWorkspace} from './workspace-validation.js';
import {createClient} from './vendor/supabase.js';
export const SUPABASE_URL='https://slpsmklvdvibbtqbedxm.supabase.co';
export const SUPABASE_KEY='sb_publishable_IAZEALct2itx9tvNvunYwQ_nbm62L6p';
const STORAGE_KEY='jarvis-auth-v1';
const storage={
  getItem:key=>localStorage.getItem(key)||sessionStorage.getItem(key),
  setItem:(key,value)=>{const persistent=localStorage.getItem('jarvis-remember-account')==='true';(persistent?sessionStorage:localStorage).removeItem(key);(persistent?localStorage:sessionStorage).setItem(key,value)},
  removeItem:key=>{localStorage.removeItem(key);sessionStorage.removeItem(key)}
};
export const supabase=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{storage,storageKey:STORAGE_KEY,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let workspace=null, account=null, recovery=location.hash.includes('type=recovery'), changed=()=>{};
export const isCloud=()=>!!account;
export const currentAccount=()=>account;
export function onAccountEnded(callback){changed=callback;}
export async function authHeaders(){const {data:{session},error}=await supabase.auth.getSession();if(error||!session)throw Error('Entre na sua conta para usar o Jarvis.');return {authorization:`Bearer ${session.access_token}`};}
export async function loadWorkspace(){
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)throw Error('Entre novamente para continuar.');
  const {data,error}=await supabase.rpc('open_personal_workspace');
  if(error)throw new Error('Sua conta foi autenticada, mas não foi possível abrir o espaço financeiro. Tente entrar novamente. Código: '+(error.code||'conexão'));
  if(!data?.[0])throw Error('Seu espaço não está disponível.');
  const {data:{session:latest}}=await supabase.auth.getSession();if(latest?.user?.id!==user.id)throw Error('A sessão foi encerrada.');
  validateWorkspace(data[0].payload);account=user;workspace=data[0];return structuredClone(workspace.payload);
}
export async function saveWorkspace(payload){
  validateWorkspace(payload);
  const userId=account?.id, revision=workspace?.revision;
  if(!userId||!Number.isInteger(revision))throw Error('Entre novamente para salvar.');
  const {data,error}=await supabase.rpc('save_personal_workspace',{expected_revision:revision,next_payload:payload});
  if(error){if(error.code==='42501')throw Error('Seu acesso de edição não está ativo. Confira o plano em Ajustes. Seus dados continuam disponíveis para consulta e backup.');if(error.code==='40001')throw Error('Há uma versão mais recente em outra aba ou dispositivo. Recarregue a página antes de editar.');throw Error('Não foi possível salvar na nuvem. Verifique a conexão e tente novamente.');}
  if(account?.id!==userId)throw Error('A sessão foi encerrada.');
  workspace={...workspace,payload:structuredClone(payload),revision:data};
}
export async function signOut(){
  const {error}=await supabase.auth.signOut({scope:'local'});
  if(error)throw Error('Não foi possível encerrar a sessão. Tente novamente.');
  workspace=null;account=null;changed();
}
export async function startCloud(onReady,showLocal){
  const requestedMode=new URLSearchParams(location.search).get('auth')==='signup'?'signup':'login';
  supabase.auth.onAuthStateChange((event)=>{
    if(event==='PASSWORD_RECOVERY'){recovery=true;queueMicrotask(()=>showAuth(onReady,showLocal,'update'));}
    if(event==='SIGNED_OUT'){workspace=null;account=null;queueMicrotask(changed);}
  });
  const {data:{session}}=await supabase.auth.getSession();
  if(!session&&sessionStorage.getItem('jarvis-session-v1')){showLocal();return;}
  if(recovery&&session){showAuth(onReady,showLocal,'update');return;}
  if(session){try{await onReady(await loadWorkspace());return;}catch(error){showAuth(onReady,showLocal,'login',session.user?.email||'',error.message);return;}}
  const callback=new URLSearchParams(location.hash.slice(1)||location.search.slice(1));
  const failed=callback.get('error_code')||callback.get('error');
  if(failed)history.replaceState(null,'',location.pathname);
  showAuth(onReady,showLocal,requestedMode,'',failed?'O link expirou ou já foi utilizado. Se você já confirmou o e-mail, entre com sua senha. Para recuperar acesso, solicite um novo link.':'');
}
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function friendly(error){
  if(/invalid login/i.test(error.message))return 'E-mail ou senha incorretos.';
  if(/email not confirmed/i.test(error.message))return 'Confirme seu e-mail antes de entrar. Você pode reenviar a confirmação abaixo.';
  if(/rate|too many|security purposes/i.test(error.message))return 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.';
  if(/email.*address.*invalid/i.test(error.message))return 'Confira o endereço de e-mail.';
  if(/expired|invalid.*token/i.test(error.message))return 'Este link expirou ou já foi usado. Se você clicou em confirmar no e-mail, volte e entre com sua senha. Caso contrário, solicite outro link.';
  if(error.message.startsWith('Sua conta foi autenticada')||error.message.startsWith('Os dados têm'))return error.message;
  if(/email.*sending|email.*send|email_provider_disabled|email_address_not_authorized/i.test(error.message))return 'O envio de e-mail ainda precisa ser configurado pelo administrador. Tente novamente depois.';
  return 'Não foi possível concluir. Confira a conexão e tente novamente.';
}
export function showAuth(onReady,showLocal,mode='login',email='',notice=''){
  const app=document.querySelector('#app');
  const titles={login:'Bem-vindo de volta.',signup:'Seu próximo capítulo.',reset:'Vamos recuperar seu acesso.',verify:'Confira seu e-mail.',update:'Uma nova senha.'};
  const subtitles={login:'Entre para acompanhar seu dinheiro de onde estiver.',signup:'Crie sua conta. Organize o presente, planeje o próximo passo.',reset:'Enviaremos as instruções para redefinir sua senha.',verify:'Abra a mensagem que enviamos e confirme seu acesso.',update:'Escolha uma senha de pelo menos 10 caracteres.'};
  app.innerHTML=`<div class="lockscreen auth-screen"><div class="lock-shell"><section class="lock-visual" aria-hidden="true"><div class="hud-brand">JARVIS · FINANÇAS COM CLAREZA</div><div class="arc-stage"><div class="arc-reactor"><i></i><i></i><i></i><strong>J</strong></div></div><div class="hud-copy"><span class="eyebrow">MENOS RUÍDO. MAIS CONTROLE.</span><h2>Um passo à frente.<br><em>No seu ritmo.</em></h2><p>Seu dinheiro organizado.<br>Seu assistente por perto.</p></div></section><section class="lockcard"><div class="lock-top"><div class="brand"><span class="brandmark">J</span>Jarvis</div><div class="row"><button type="button" class="theme-toggle" id="authTheme" aria-label="Alternar tema claro e escuro">◐</button><span class="auth-beta">BETA</span></div></div><h1>${titles[mode]}</h1><p>${subtitles[mode]}</p><form id="authForm">${mode!=='update'?`<label>E-mail<input name="email" type="email" autocomplete="email" value="${escape(email)}" required maxlength="254" placeholder="voce@exemplo.com"></label>`:''}${['login','signup','update'].includes(mode)?`<label>Senha<div class="password-field"><input name="password" type="password" autocomplete="${mode==='login'?'current-password':'new-password'}" minlength="${mode==='login'?1:10}" maxlength="128" required placeholder="${mode==='login'?'Sua senha':'Pelo menos 10 caracteres'}"><button type="button" id="showPassword" aria-label="Mostrar senha" aria-pressed="false">Mostrar</button></div></label>`:''}${['signup','update'].includes(mode)?'<label>Confirme a senha<input name="confirmation" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>':''}${['login','signup'].includes(mode)?`<label class="effects-choice"><input name="remember" type="checkbox" ${localStorage.getItem('jarvis-remember-account')==='true'?'checked':''}> Manter conectado neste dispositivo</label>`:''}${mode==='verify'?'<button type="button" class="secondary" data-auth="login">Já confirmei meu e-mail · entrar</button><p class="cloud-status">O link do e-mail só pode ser usado uma vez. Depois de confirmar, volte para entrar com sua senha.</p><label>Código ou link recebido<input name="token" type="text" autocomplete="one-time-code" placeholder="Cole o link de confirmação ou o código" required></label><small>Se o link não abrir o Jarvis, copie o endereço do botão do e-mail e cole aqui.</small>':''}<p class="auth-notice" role="status">${escape(notice)}</p><div class="error" id="authError" role="alert"></div><button class="primary lock-submit" type="submit">${({login:'Entrar',signup:'Criar minha conta',reset:'Enviar instruções',verify:'Confirmar e-mail',update:'Salvar nova senha'})[mode]} <span aria-hidden="true">→</span></button></form><div class="auth-links">${mode==='verify'?'':mode==='login'?'<button data-auth="reset">Esqueci minha senha</button><button data-auth="signup">Ainda não tenho conta</button><button id="resendEmail">Reenviar confirmação</button>':'<button data-auth="login">Voltar para entrar</button>'}</div>${mode==='login'?`<button class="secondary auth-local" id="useLocal">${localStorage.getItem('mesclaro-v1')?'Abrir meus dados locais com PIN':'Usar apenas neste navegador'}</button>`:''}<p class="auth-foot">Seus dados ficam vinculados à sua conta. Não use a opção de manter conectado em um dispositivo compartilhado.</p></section></div></div>`;
  app.querySelector('#authTheme').onclick=()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;localStorage.setItem('jarvis-theme',theme);document.dispatchEvent(new CustomEvent('jarvis-theme-change',{detail:theme}));};
  app.querySelectorAll('[data-auth]').forEach(button=>button.onclick=()=>showAuth(onReady,showLocal,button.dataset.auth,app.querySelector('[name=email]')?.value||''));
  app.querySelector('#useLocal')?.addEventListener('click',showLocal);
  app.querySelector('#showPassword')?.addEventListener('click',event=>{const input=app.querySelector('[name=password]'),visible=input.type==='password';input.type=visible?'text':'password';event.target.textContent=visible?'Ocultar':'Mostrar';event.target.setAttribute('aria-pressed',String(visible));event.target.setAttribute('aria-label',visible?'Ocultar senha':'Mostrar senha');});
  app.querySelector('#resendEmail')?.addEventListener('click',async event=>{
    const input=app.querySelector('[name=email]');if(!input.reportValidity())return;event.target.disabled=true;
    const {error}=await supabase.auth.resend({type:'signup',email:input.value,options:{emailRedirectTo:location.origin+location.pathname}});
    if(error){app.querySelector('#authError').textContent=friendly(error);event.target.disabled=false;}else showAuth(onReady,showLocal,'verify',input.value,'Se houver uma conta pendente, enviaremos uma confirmação.');
  });
  app.querySelector('#authForm').onsubmit=async event=>{
    event.preventDefault();const form=new FormData(event.target),email=form.get('email')?.trim(),password=form.get('password'),button=event.submitter;
    if(form.has('confirmation')&&password!==form.get('confirmation')){app.querySelector('#authError').textContent='As senhas não coincidem.';return;}
    button.disabled=true;app.querySelector('#authError').textContent='';
    try{
      if(['login','signup'].includes(mode))localStorage.setItem('jarvis-remember-account',String(form.has('remember')));
      if(mode==='login'){
        recovery=false;
        const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;
      }else if(mode==='signup'){
        recovery=false;
        const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;
        if(!data.session){showAuth(onReady,showLocal,'verify',email,'Confirme o e-mail para ativar sua conta.');return;}
      }else if(mode==='reset'){
        const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;
        showAuth(onReady,showLocal,'verify',email,'Se este e-mail tiver uma conta, você receberá as instruções.');recovery=true;return;
      }else if(mode==='verify'){
        const token=String(form.get('token')).trim();let params;
        if(/^https:\/\//.test(token)){const url=new URL(token);if(url.origin!==SUPABASE_URL||url.pathname!=='/auth/v1/verify')throw Error('invalid token');const type=url.searchParams.get('type');if(!['signup','email','recovery'].includes(type))throw Error('invalid token');recovery=type==='recovery';params={token_hash:url.searchParams.get('token_hash')||url.searchParams.get('token'),type:type==='signup'?'email':type};}
        else params={email,token,type:recovery?'recovery':'email'};
        const {error}=await supabase.auth.verifyOtp(params);if(error)throw error;
        if(recovery){showAuth(onReady,showLocal,'update');return;}
      }else if(mode==='update'){
        const {error}=await supabase.auth.updateUser({password});if(error)throw error;recovery=false;
      }
      await onReady(await loadWorkspace());
    }catch(error){app.querySelector('#authError').textContent=friendly(error);button.disabled=false;}
  };
}
