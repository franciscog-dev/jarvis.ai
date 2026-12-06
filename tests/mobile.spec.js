import {test, expect} from '@playwright/test';

// Versão local: não há conta, login ou servidor. Os dados ficam no
// navegador (IndexedDB, com fallback para localStorage). Os testes semeiam
// o localStorage antes de carregar o app; o app lê dele quando o
// IndexedDB está vazio e depois salva no IndexedDB.

function baseWorkspace(overrides = {}) {
  return {
    transactions: [], debts: [], reminders: [], chat: [], budgets: {}, opening: 0,
    settings: {
      onboarding: {version: 1, name: 'Gabriel'},
      dailyShake: {enabled: false, amount: 6000, startDate: '2026-09-01', endDate: '', holidays: []},
    },
    ...overrides,
  };
}

async function startWith(page, payload = baseWorkspace()) {
  await page.goto('http://127.0.0.1:5173/app');
  await page.evaluate((json) => { localStorage.setItem('jarvis-local-workspace-v1', json); }, JSON.stringify(payload));
  await page.goto('http://127.0.0.1:5173/app');
  await expect(page.locator('main')).toBeVisible();
}

async function navigate(page, view) {
  if (page.viewportSize().width <= 760) await page.locator('#moreMenu').click();
  await page.locator(`aside [data-view=${view}]`).click();
}

for (const width of [360, 390, 430]) {
  test(`mobile workspace fits ${width}px and keeps actions usable`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await startWith(page);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('.mobile-dock button:visible')).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const view of ['transactions', 'bills', 'debts', 'settings', 'overview']) {
      await navigate(page, view);
      await expect(page.locator('body')).not.toContainText('undefined');
      await expect(page.locator('body')).not.toContainText('NaN');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.locator('#new').click();
    await expect(page.locator('dialog')).toBeVisible();
    const modal = await page.locator('dialog').boundingBox();
    expect(modal.x).toBeGreaterThanOrEqual(0);
    expect(modal.x + modal.width).toBeLessThanOrEqual(width + 1);
    await page.locator('[data-close]').first().click();
    await navigate(page, 'budgets');
    await expect(page.locator('.heading h1')).toHaveText('Planejamento');
    await page.locator('.jarvis-orb').click();
    await expect(page.locator('.jarvis-panel')).toBeVisible();
    await expect(page.locator('.jarvis-panel')).toContainText('Lembretes');
    const panel = await page.locator('.jarvis-panel').boundingBox();
    expect(panel.width).toBeLessThanOrEqual(width);
    await page.locator('.jarvis-close').click();
    await page.locator('#lock').click();
    await expect(page.locator('.heading h1')).toHaveText('Seus dados');
    expect(errors).toEqual([]);
  });
}

test('receita, parcelamento, dívida e lembrete permanecem após recarregar', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await startWith(page);
  await page.locator('#new').click();
  await page.locator('#entry [name=title]').fill('Receita de teste');
  await page.locator('#entry [name=type]').selectOption('income');
  await page.locator('#entry [name=amount]').fill('60,00');
  await page.locator('#entry [name=done]').check();
  await page.locator('#entry button.primary').click();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 60,00');
  await page.locator('#new').click();
  await page.locator('#entry [name=title]').fill('Compra teste'); await page.locator('#entry [name=amount]').fill('100,01');
  await page.locator('#schedule').selectOption('installment'); await page.locator('[name=installments]').fill('3');
  await page.locator('#entry button.primary').click();
  await navigate(page, 'debts'); await page.locator('#new').click();
  await page.locator('#debtForm [name=title]').fill('Dívida teste'); await page.locator('#debtForm [name=amount]').fill('350');
  await page.locator('#debtForm [name=owner]').selectOption('wife'); await page.locator('#debtForm button.primary').click();
  await expect(page.locator('#debtList')).toContainText('Dívida teste');
  await page.locator('.jarvis-orb').click();
  await page.locator('#quickReminder [name=title]').fill('Pagar internet'); await page.locator('#quickReminder button').click();
  await expect(page.locator('.reminder-list')).toContainText('Pagar internet');
  await page.locator('.jarvis-close').click(); await page.reload(); await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 60,00');
  await navigate(page, 'transactions'); await expect(page.locator('#content')).toContainText('Compra teste');
  await navigate(page, 'overview'); await page.screenshot({path: 'test-results/mobile-overview.png', fullPage: true});
  await page.locator('.theme-toggle').first().click(); await page.screenshot({path: 'test-results/mobile-light.png', fullPage: true});
});

test('estilos são selecionáveis, persistentes e cabem no celular nos dois temas', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await startWith(page);
  for (const style of ['jarvis', 'glass', 'material']) {
    await navigate(page, 'settings');
    await page.locator(`[name=design][value=${style}]`).check();
    for (const theme of ['dark', 'light']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('.theme-toggle').first().click();
      await expect(page.locator('html')).toHaveAttribute('data-design', style);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await navigate(page, 'overview');
      await page.screenshot({path: `test-results/${style}-${theme}.png`, fullPage: true});
      await navigate(page, 'settings');
    }
  }
  await expect(page.locator('#reduceEffects')).toHaveCount(0); await page.emulateMedia({reducedMotion: 'reduce'}); await page.reload();
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'material');
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
});

test('dados locais: exemplo, exportação, importação e apagar', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await startWith(page);
  await navigate(page, 'profile');
  await expect(page.locator('.profile-identity')).toContainText('Gabriel');
  await expect(page.locator('#authForm')).toHaveCount(0);
  await expect(page.locator('#localExport')).toBeVisible();
  await expect(page.locator('#localImport')).toBeVisible();
  await expect(page.locator('#localSample')).toBeVisible();
  await expect(page.locator('#localClear')).toBeVisible();
  // Exportar: baixa um backup JSON com o nome esperado.
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#localExport').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('jarvis-backup');
  // Dados de exemplo: valores fictícios, claramente marcados.
  await page.locator('#localSample').click();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 2.463,30');
  await navigate(page, 'profile');
  await expect(page.locator('#localNote')).toContainText('dados de exemplo');
  await page.reload();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 2.463,30');
  // Importar um backup substitui os dados.
  const imported = baseWorkspace({opening: 5000, transactions: [{id: '00000000-0000-4000-8000-000000000001', title: 'Receita importada', amount: 10000, type: 'income', category: 'Outros', date: '2026-12-01', done: true, note: ''}]});
  await navigate(page, 'profile');
  await page.locator('#localImportFile').setInputFiles({name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imported))});
  await expect(page.locator('.balance .amount')).toHaveText('R$ 150,00');
  // Apagar: pede confirmação e volta para o onboarding.
  await navigate(page, 'profile');
  page.on('dialog', (d) => d.accept());
  await page.locator('#localClear').click();
  await expect(page.locator('.conversation-onboarding')).toBeVisible();
});

test('landing works on mobile: demonstration and CTA opens the app', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.setViewportSize({width: 390, height: 844}); await page.goto('http://127.0.0.1:5173');
  await expect(page.locator('h1')).toContainText('Seu dinheiro.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('[data-demo=income]').click(); await expect(page.locator('#demoAnswer')).toContainText('R$ 60');
  await page.screenshot({path: 'test-results/landing-mobile.png', fullPage: true});
  await page.locator('.final-cta .button').click();
  await expect(page.locator('.conversation-onboarding')).toBeVisible();
  await page.setViewportSize({width: 1440, height: 1000}); await page.goto('http://127.0.0.1:5173'); await page.screenshot({path: 'test-results/landing-desktop.png', fullPage: true});
});

test('conversational onboarding creates a percentage plan and does not repeat', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844}); await page.goto('http://127.0.0.1:5173/app');
  const next = () => page.locator('#onboardForm button[type=submit]').click();
  await expect(page.locator('.conversation-onboarding')).toBeVisible(); await page.locator('[name=name]').fill('Gabriel'); await page.locator('[name=goal][value=forecast]').check(); await next();
  await page.locator('[name=incomeKind][value=mixed]').check(); await page.locator('[name=income]').fill('3.000'); await page.locator('[name=timing]').fill('Dia 5 e diárias'); await next();
  await page.locator('#addFixed').click(); await page.locator('[name=title0]').fill('Aluguel'); await page.locator('[name=amount0]').fill('900'); await page.locator('[name=day0]').fill('10'); await next();
  await page.locator('[name=variable]').fill('600'); await page.locator('[name=annual]').fill('1200'); await next();
  await page.locator('[name=debtMonthly]').fill('200'); await page.locator('[name=overdue][value=no]').check(); await next();
  await page.locator('[name=reserve]').fill('500'); await page.locator('[name=opening]').fill('1.250,50'); await page.locator('[name=theme][value=light]').check(); await next();
  await expect(page.locator('[name=pct_needs]')).toHaveValue('60'); await expect(page.locator('[name=pct_wants]')).toHaveValue('20');
  await page.locator('[name=pct_future]').fill('25'); await next(); await expect(page.locator('#onboardError')).toContainText('100%');
  await page.locator('[name=pct_future]').fill('20');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path: 'test-results/onboarding-plan-mobile.png', fullPage: true}); await next();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 1.250,50');
  await page.reload(); await expect(page.locator('.conversation-onboarding')).toHaveCount(0);
  await navigate(page, 'budgets'); await expect(page.locator('.personal-plan')).toContainText('R$ 3.000,00');
  await page.screenshot({path: 'test-results/planning-mobile.png', fullPage: true});
  await page.setViewportSize({width: 1440, height: 1000}); await page.screenshot({path: 'test-results/planning-desktop.png', fullPage: true});
  await page.locator('#editFinancialPlan').click(); await expect(page.locator('[name=name]')).toHaveValue('Gabriel'); await page.locator('#cancelOnboarding').click(); await expect(page.locator('.personal-plan')).toBeVisible();
});

test('landing respects device motion preference without an effects button', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'no-preference'}); await page.goto('http://127.0.0.1:5173');
  await expect(page.locator('html')).toHaveClass(/motion-on/);
  await expect(page.locator('.motion-toggle')).toHaveCount(0);
  await page.emulateMedia({reducedMotion: 'reduce'}); await expect(page.locator('html')).toHaveClass(/effects-paused/);
});

test('menu recolhe, perfil mostra os dados locais', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 1000}); await startWith(page);
  await page.locator('#collapseMenu').click(); await expect(page.locator('html')).toHaveClass(/menu-collapsed/);
  await navigate(page, 'profile'); await expect(page.locator('.profile-identity')).toContainText('Gabriel');
  await page.screenshot({path: 'test-results/profile-desktop.png', fullPage: true, animations: 'disabled'});
  await page.setViewportSize({width: 360, height: 844}); await expect(page.locator('html')).not.toHaveClass(/menu-open/); await page.screenshot({path: 'test-results/profile-mobile.png', fullPage: true, animations: 'disabled'}); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await navigate(page, 'settings'); await expect(page.locator('#content')).not.toContainText('Diária Shake'); await page.locator('#soundToggle').uncheck();
  await navigate(page, 'budgets'); await expect(page.locator('.optional-limits')).not.toHaveAttribute('open'); await page.locator('.optional-limits summary').click(); await page.locator('#addLimit').click(); await page.locator('#amountForm [name=value]').fill('150'); await page.locator('#amountForm .primary').click();
  await page.locator('.optional-limits summary').click(); await expect(page.locator('.optional-limits')).toContainText('R$ 150,00');
  await page.reload(); await navigate(page, 'settings'); await expect(page.locator('#soundToggle')).not.toBeChecked();
  await page.locator('#moreMenu').click(); await page.screenshot({path: 'test-results/menu-mobile.png', animations: 'disabled'}); await page.keyboard.press('Escape'); await expect(page.locator('html')).not.toHaveClass(/menu-open/);
});
