import {test, expect} from '@playwright/test';

async function navigate(page,view){if(page.viewportSize().width<=760)await page.locator('#moreMenu').click();await page.locator(`aside [data-view=${view}]`).click();}

async function cloudLogin(page){
 const user={id:'00000000-0000-4000-8000-000000000050',email:'qa@example.invalid',email_confirmed_at:new Date().toISOString(),aud:'authenticated',app_metadata:{},user_metadata:{}};
 const token=[{alg:'HS256'},{sub:user.id,exp:Math.floor(Date.now()/1000)+3600},'test'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
 const session={access_token:token,refresh_token:'qa-refresh',token_type:'bearer',expires_in:3600,user};
 let payload={transactions:[],debts:[],reminders:[],chat:[],budgets:{},opening:0,settings:{onboarding:{version:1},dailyShake:{enabled:false,amount:6000,startDate:'2026-09-01',endDate:'',holidays:[]}}},revision=0,advanced=false;
 await page.route('https://slpsmklvdvibbtqbedxm.supabase.co/**',async route=>{
  const path=new URL(route.request().url()).pathname;let body={},status=200;
  if(path.endsWith('/token'))body=session;else if(path.endsWith('/user'))body=user;else if(path.endsWith('/open_personal_workspace'))body=[{payload,revision}];
  else if(path.endsWith('/save_personal_workspace')){payload=route.request().postDataJSON().next_payload;body=++revision;}
  else if(path.endsWith('/billing_accounts'))body={plan:'plus',status:'trialing',trial_ends_at:new Date(Date.now()+604800000).toISOString()};
  else if(path.endsWith('/get_ai_credit_balance')||path.endsWith('/advance_ai_day')){if(path.endsWith('/advance_ai_day'))advanced=true;body={active:true,daily:advanced?4:2,purchased:0,allowance:2,advanced:advanced?2:0,owedToday:0,tomorrow:advanced?0:2,canAdvance:!advanced};}
  else if(path.endsWith('/credit_packages'))body=[{credits:1,amount_cents:100,livemode:false},{credits:5,amount_cents:500,livemode:false}];
  else if(path.endsWith('/logout')){status=204;body=null;}
  await route.fulfill({status,contentType:'application/json',body:body===null?'':JSON.stringify(body)});
 });
 await page.route('**/api/billing/config',r=>r.fulfill({json:{enabled:false}}));
 await page.goto('http://127.0.0.1:5173/app');
 await expect(page.locator('#useLocal')).toHaveCount(0);await expect(page.locator('[name=pin]')).toHaveCount(0);
 await page.locator('[name=email]').fill(user.email);await page.locator('[name=password]').fill('test-password');await page.locator('#authForm button[type=submit]').click();
 await expect(page.locator('main')).toBeVisible();
}


for (const width of [360,390,430]) {
  test(`mobile workspace fits ${width}px and keeps actions usable`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await cloudLogin(page);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('.mobile-dock button:visible')).toHaveCount(5);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    for(const view of ['transactions','bills','debts','settings','overview']){
      await navigate(page,view);
      await expect(page.locator('body')).not.toContainText('undefined');
      await expect(page.locator('body')).not.toContainText('NaN');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    }
    await page.locator('#new').click();
    await expect(page.locator('dialog')).toBeVisible();
    const modal=await page.locator('dialog').boundingBox();
    expect(modal.x).toBeGreaterThanOrEqual(0);
    expect(modal.x+modal.width).toBeLessThanOrEqual(width+1);
    await page.locator('[data-close]').first().click();
    await navigate(page,'budgets');
    await expect(page.locator('.heading h1')).toHaveText('Planejamento');
    await page.locator('.jarvis-orb').click();
    const panel=await page.locator('.jarvis-panel').boundingBox();
    expect(panel.width).toBe(width);
    expect(panel.height).toBe(844);
    await page.locator('.jarvis-close').click();
    await page.locator('#lock').click();await page.locator('#confirmLogout').click();
    await expect(page.locator('#authForm')).toBeVisible();
    await expect(page.locator('.jarvis-layer')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('receita, parcelamento, dívida e lembrete permanecem após recarregar',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await cloudLogin(page);
  await page.locator('#new').click();
  await page.locator('#entry [name=title]').fill('Receita de teste');
  await page.locator('#entry [name=type]').selectOption('income');
  await page.locator('#entry [name=amount]').fill('60,00');
  await page.locator('#entry [name=done]').check();
  await page.locator('#entry button.primary').click();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 60,00');
  await page.locator('#new').click();
  await page.locator('#entry [name=title]').fill('Compra teste');await page.locator('#entry [name=amount]').fill('100,01');
  await page.locator('#schedule').selectOption('installment');await page.locator('[name=installments]').fill('3');
  await page.locator('#entry button.primary').click();
  await navigate(page,'debts');await page.locator('#new').click();
  await page.locator('#debtForm [name=title]').fill('Dívida teste');await page.locator('#debtForm [name=amount]').fill('350');
  await page.locator('#debtForm [name=owner]').selectOption('wife');await page.locator('#debtForm button.primary').click();
  await expect(page.locator('#debtList')).toContainText('Dívida teste');
  await page.locator('.jarvis-orb').click();await page.locator('[data-jarvis-tab=reminders]').click();
  await page.locator('#quickReminder [name=title]').fill('Pagar internet');await page.locator('#quickReminder button').click();
  await expect(page.locator('.reminder-list')).toContainText('Pagar internet');
  await page.locator('.jarvis-close').click();await page.reload();await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 60,00');
  await navigate(page,'transactions');await expect(page.locator('#content')).toContainText('Compra teste');
  await navigate(page,'overview');await page.screenshot({path:'test-results/mobile-overview.png',fullPage:true});
  await page.locator('.theme-toggle').first().click();await page.screenshot({path:'test-results/mobile-light.png',fullPage:true});
});

test('estilos são selecionáveis, persistentes e cabem no celular nos dois temas',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await cloudLogin(page);
  for(const style of ['jarvis','glass','material']){
    await navigate(page,'settings');
    await page.locator(`[name=design][value=${style}]`).check();
    for(const theme of ['dark','light']){
      if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('.theme-toggle').first().click();
      await expect(page.locator('html')).toHaveAttribute('data-design',style);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await navigate(page,'overview');
      await page.screenshot({path:`test-results/${style}-${theme}.png`,fullPage:true});
      await navigate(page,'settings');
    }
  }
  await expect(page.locator('#reduceEffects')).toHaveCount(0);await page.emulateMedia({reducedMotion:'reduce'});await page.reload();
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-design','material');
  expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
});

// Browser integration uses an isolated Auth/Data API double: no emails are sent.
// Hosted SQL isolation is tested separately against real PostgreSQL.
test('conta carrega, salva na nuvem, avisa conflito e encerra a sessão',async({page})=>{
  const user={id:'00000000-0000-4000-8000-000000000011',aud:'authenticated',role:'authenticated',email:'test@example.invalid',email_confirmed_at:new Date().toISOString(),app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString()};
  const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated'},'test'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  const session={access_token:token,refresh_token:'test-refresh',token_type:'bearer',expires_in:3600,user};
  let payload={transactions:[],debts:[],reminders:[],chat:[],budgets:{},opening:0,settings:{onboarding:{version:1},dailyShake:{enabled:false,amount:6000,startDate:'2026-09-01',endDate:'',holidays:[]}}},revision=0,conflict=false;
  await page.route('https://slpsmklvdvibbtqbedxm.supabase.co/**',async route=>{
    const path=new URL(route.request().url()).pathname;let body={},status=200;
    if(path.endsWith('/token'))body=session;
    else if(path.endsWith('/user'))body=user;
    else if(path.endsWith('/open_personal_workspace'))body=[{id:'workspace',payload,revision}];
    else if(path.endsWith('/save_personal_workspace')){
      const request=route.request().postDataJSON();
      if(conflict||request.expected_revision!==revision){status=409;body={code:'40001',message:'Workspace changed'};}
      else{payload=request.next_payload;body=++revision;}
    }else if(path.endsWith('/logout')){status=204;body=null;}
    await route.fulfill({status,contentType:'application/json',body:body===null?'':JSON.stringify(body)});
  });
  await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:5173/app');
  await page.locator('[name=email]').fill(user.email);await page.locator('[name=password]').fill('test-password');await page.locator('#authForm button[type=submit]').click();
  await expect(page.locator('main')).toBeVisible();await expect(page.locator('.balance .amount')).toHaveText('R$ 0,00');
  const vault=await page.evaluate(async()=>{
    const source={transactions:[],debts:[],reminders:[{id:crypto.randomUUID(),title:'Lembrete importado',date:'2026-09-20',time:'09:00',done:false}],chat:[],budgets:{},opening:0,settings:{onboarding:{version:1},dailyShake:{enabled:false,amount:6000,startDate:'2026-09-01',endDate:'',holidays:[]}}};
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode('123456'),'PBKDF2',false,['deriveKey']);
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt']);
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(source)));
    const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
    const enc=JSON.stringify({v:1,salt:b64(salt),iv:b64(iv),cipher:b64(cipher)});localStorage.setItem('mesclaro-v1',enc);return enc;
  });
  await navigate(page,'profile');await page.locator('.legacy-recovery summary').click();await page.locator('#recoverLegacy').click();await page.locator('dialog [name=pin]').fill('123456');await page.locator('dialog button.primary').click();
  await expect(page.locator('dialog')).not.toBeVisible();expect(payload.reminders[0].title).toBe('Lembrete importado');
  expect(await page.evaluate(()=>localStorage.getItem('mesclaro-v1'))).toBe(null);
  await navigate(page,'overview');

  await page.locator('#new').click();await page.locator('#entry [name=title]').fill('Receita sincronizada');await page.locator('#entry [name=type]').selectOption('income');await page.locator('#entry [name=amount]').fill('60');await page.locator('#entry [name=done]').check();await page.locator('#entry button.primary').click();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 60,00');expect(payload.transactions).toHaveLength(1);
  await page.reload();await expect(page.locator('.balance .amount')).toHaveText('R$ 60,00');
  conflict=true;await page.locator('#new').click();await page.locator('#entry [name=title]').fill('Conflito');await page.locator('#entry [name=amount]').fill('10');await page.locator('#entry button.primary').click();
  await expect(page.locator('#formerror')).toContainText('versão mais recente');expect(payload.transactions).toHaveLength(1);
  await page.locator('[data-close]').first().click();await navigate(page,'profile');
  await expect(page.locator('#content')).toContainText(user.email);await page.locator('#accountLogout').click();await page.locator('#confirmLogout').click();
  await expect(page.locator('#authForm')).toBeVisible();await expect(page.locator('main')).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('mesclaro-v1'))).toBe(null);
});

test('cadastro valida senha, confirma email e recuperação permite nova senha',async({page})=>{
  const user={id:'00000000-0000-4000-8000-000000000012',aud:'authenticated',email:'signup@example.invalid',email_confirmed_at:new Date().toISOString(),app_metadata:{},user_metadata:{},created_at:new Date().toISOString()};
  const token=[{alg:'HS256'},{sub:user.id,exp:Math.floor(Date.now()/1000)+3600},'test'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  const session={access_token:token,refresh_token:'test',token_type:'bearer',expires_in:3600,user};
  let signups=0,updated=false;
  await page.route('https://slpsmklvdvibbtqbedxm.supabase.co/**',async route=>{
    const path=new URL(route.request().url()).pathname;let body={};
    if(path.endsWith('/signup')){signups++;body={user};}
    else if(path.endsWith('/verify'))body=session;
    else if(path.endsWith('/user')){body=user;if(route.request().method()==='PUT')updated=true;}
    else if(path.endsWith('/open_personal_workspace'))body=[{revision:0,payload:{transactions:[],debts:[],reminders:[],chat:[],budgets:{},opening:0,settings:{onboarding:{version:1},dailyShake:{enabled:false,amount:6000,startDate:'2026-09-01',endDate:'',holidays:[]}}}}];
    await route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto('http://127.0.0.1:5173/app');await page.locator('[data-auth=signup]').click();
  await page.locator('[name=email]').fill(user.email);await page.locator('[name=password]').fill('strong-test-password');await page.locator('[name=confirmation]').fill('different-password');await page.locator('#authForm button[type=submit]').click();
  await expect(page.locator('#authError')).toContainText('não coincidem');expect(signups).toBe(0);
  await page.locator('[name=confirmation]').fill('strong-test-password');await page.locator('#authForm button[type=submit]').click();
  await expect(page.locator('[name=token]')).toBeVisible();expect(signups).toBe(1);
  await page.locator('[data-auth=login]').click();await page.locator('[data-auth=reset]').click();await page.locator('#authForm button[type=submit]').click();
  await expect(page.locator('[name=token]')).toBeVisible();await page.locator('[name=token]').fill('https://slpsmklvdvibbtqbedxm.supabase.co/auth/v1/verify?type=recovery&token=test');await page.locator('#authForm button[type=submit]').click();
  await expect(page.locator('[name=confirmation]')).toBeVisible();await page.locator('[name=password]').fill('new-test-password');await page.locator('[name=confirmation]').fill('new-test-password');await page.locator('#authForm button[type=submit]').click();
  await expect(page.locator('main')).toBeVisible();expect(updated).toBe(true);
});

test('landing works on mobile: pricing toggle, demonstration and signup CTA',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:5173');
 await expect(page.locator('h1')).toContainText('Seu dinheiro.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator('[data-demo=income]').click();await expect(page.locator('#demoAnswer')).toContainText('R$ 60');
 await page.locator('[data-period=year]').click();await expect(page.locator('#planGrid')).toContainText('R$ 299,00 cobrados uma vez por ano');
 await page.screenshot({path:'test-results/landing-mobile.png',fullPage:true});
 await page.locator('.plan.featured a').click();await expect(page.locator('#authForm')).toBeVisible();await expect(page.locator('[name=confirmation]')).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await page.goto('http://127.0.0.1:5173');await page.screenshot({path:'test-results/landing-desktop.png',fullPage:true});
});

test('conversational onboarding creates a percentage plan and does not repeat after login',async({page})=>{
 const user={id:'00000000-0000-4000-8000-000000000099',aud:'authenticated',email:'onboard@example.invalid',email_confirmed_at:new Date().toISOString(),app_metadata:{},user_metadata:{},created_at:new Date().toISOString()};
 const token=[{alg:'HS256'},{sub:user.id,exp:Math.floor(Date.now()/1000)+3600},'test'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
 const session={access_token:token,refresh_token:'test',token_type:'bearer',expires_in:3600,user};
 let payload={transactions:[],debts:[],reminders:[],chat:[],budgets:{},opening:0,settings:{dailyShake:{enabled:false,amount:6000,startDate:'2026-09-01',endDate:'',holidays:[]}}},calls=0;
 await page.route('https://slpsmklvdvibbtqbedxm.supabase.co/**',async route=>{
  const path=new URL(route.request().url()).pathname;let body={};
  if(path.endsWith('/token'))body=session;else if(path.endsWith('/user'))body=user;else if(path.endsWith('/open_personal_workspace'))body=[{revision:calls,payload}];
  else if(path.endsWith('/complete_financial_onboarding')){const args=route.request().postDataJSON();calls++;payload.settings.onboarding={version:1,name:args.display_name,goal:args.primary_goal};payload.settings.financialPlan=args.financial_plan;payload.opening=args.opening_cents||0;body=null;}
  await route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:5173/app');await page.locator('[name=email]').fill(user.email);await page.locator('[name=password]').fill('test-password');await page.locator('#authForm button[type=submit]').click();
 const next=()=>page.locator('#onboardForm button[type=submit]').click();
 await expect(page.locator('.conversation-onboarding')).toBeVisible();await page.locator('[name=name]').fill('Gabriel');await page.locator('[name=goal][value=forecast]').check();await next();
 await page.locator('[name=incomeKind][value=mixed]').check();await page.locator('[name=income]').fill('3.000');await page.locator('[name=timing]').fill('Dia 5 e diárias');await next();
 await page.locator('#addFixed').click();await page.locator('[name=title0]').fill('Aluguel');await page.locator('[name=amount0]').fill('900');await page.locator('[name=day0]').fill('10');await next();
 await page.locator('[name=variable]').fill('600');await page.locator('[name=annual]').fill('1200');await next();
 await page.locator('[name=debtMonthly]').fill('200');await page.locator('[name=overdue][value=no]').check();await next();
 await page.locator('[name=reserve]').fill('500');await page.locator('[name=opening]').fill('1.250,50');await page.locator('[name=theme][value=light]').check();await next();
 await expect(page.locator('[name=pct_needs]')).toHaveValue('60');await expect(page.locator('[name=pct_wants]')).toHaveValue('20');
 await page.locator('[name=pct_future]').fill('25');await next();await expect(page.locator('#onboardError')).toContainText('100%');expect(calls).toBe(0);
 await page.locator('[name=pct_future]').fill('20');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'test-results/onboarding-plan-mobile.png',fullPage:true});await next();
 await expect(page.locator('.balance .amount')).toHaveText('R$ 1.250,50');expect(calls).toBe(1);expect(payload.transactions).toHaveLength(0);
 await page.reload();await expect(page.locator('.conversation-onboarding')).toHaveCount(0);
 await navigate(page,'budgets');await expect(page.locator('.personal-plan')).toContainText('R$ 3.000,00');
 await page.screenshot({path:'test-results/planning-mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'test-results/planning-desktop.png',fullPage:true});
 await page.locator('#editFinancialPlan').click();await expect(page.locator('[name=name]')).toHaveValue('Gabriel');await page.locator('#cancelOnboarding').click();await expect(page.locator('.personal-plan')).toBeVisible();expect(calls).toBe(1);
});

test('credits display daily balance and require confirmation before borrowing tomorrow',async({page})=>{
 await page.setViewportSize({width:390,height:844});await cloudLogin(page);
 await page.locator('.jarvis-orb').click();await page.locator('.chat-credits').click();
 await expect(page.locator('#creditsDialog')).toContainText('0,5');
 await expect(page.locator('#creditsDialog')).toContainText('Nenhuma cobrança real');
 await page.locator('#advanceCredit').click();await expect(page.locator('#creditsDialog')).toContainText('Amanhã sua cota diária será zero');
 await page.locator('#confirmAdvance').click();await expect(page.locator('#advanceCredit')).toBeDisabled();
 await expect(page.locator('#creditsDialog')).toContainText('Você já trouxe a cota de amanhã');
 await page.screenshot({path:'test-results/credits-mobile.png',fullPage:true});
 expect(await page.evaluate(()=>localStorage.getItem('mesclaro-v1'))).toBe(null);
});

test('landing respects device motion preference without an effects button',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('http://127.0.0.1:5173');
 await expect(page.locator('html')).toHaveClass(/motion-on/);
 await expect(page.locator('.motion-toggle')).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('html')).toHaveClass(/effects-paused/);
});

 test('menu recolhe, perfil mostra planos e sair exige confirmação',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await cloudLogin(page);
 await page.locator('#collapseMenu').click();await expect(page.locator('html')).toHaveClass(/menu-collapsed/);
 await navigate(page,'profile');await expect(page.locator('.profile-identity')).toContainText('qa@example.invalid');
 await expect(page.locator('.subscription-plan')).toHaveCount(3);await page.locator('[data-period=year]').click();await expect(page.locator('#billingCard')).toContainText('R$ 299,00 cobrados por ano');
 await page.screenshot({path:'test-results/profile-desktop.png',fullPage:true,animations:'disabled'});
 await page.locator('#accountLogout').click();await page.locator('#cancelLogout').click();await expect(page.locator('main')).toBeVisible();
 await page.setViewportSize({width:360,height:844});await expect(page.locator('html')).not.toHaveClass(/menu-open/);await page.screenshot({path:'test-results/profile-mobile.png',fullPage:true,animations:'disabled'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await navigate(page,'settings');await expect(page.locator('#content')).not.toContainText('Diária Shake');await expect(page.locator('#billingCard')).toHaveCount(0);await page.locator('#soundToggle').uncheck();
 await navigate(page,'budgets');await expect(page.locator('.optional-limits')).not.toHaveAttribute('open');await page.locator('.optional-limits summary').click();await page.locator('#addLimit').click();await page.locator('#amountForm [name=value]').fill('150');await page.locator('#amountForm .primary').click();
 await page.locator('.optional-limits summary').click();await expect(page.locator('.optional-limits')).toContainText('R$ 150,00');
 await page.reload();await navigate(page,'settings');await expect(page.locator('#soundToggle')).not.toBeChecked();
 await page.locator('#moreMenu').click();await page.screenshot({path:'test-results/menu-mobile.png',animations:'disabled'}); await page.keyboard.press('Escape');await expect(page.locator('html')).not.toHaveClass(/menu-open/);
 });
