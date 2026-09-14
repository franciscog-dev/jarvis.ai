import {test, expect} from '@playwright/test';

for (const width of [360,390,430]) {
  test(`mobile workspace fits ${width}px and keeps actions usable`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:5173');
    await page.locator('[name=pin]').fill('123456');
    await page.locator('[name=confirm]').fill('123456');
    await page.locator('#unlock button[type=submit], #unlock .lock-submit').click();
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('aside nav button:visible')).toHaveCount(5);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    for(const view of ['transactions','bills','debts','settings','overview']){
      await page.locator(`aside [data-view=${view}]`).click();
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
    await page.locator('aside [data-view=settings]').click();
    await page.locator('#mobilePlanning').click();
    await expect(page.locator('.heading h1')).toHaveText('Planejamento');
    await page.locator('.jarvis-orb').click();
    const panel=await page.locator('.jarvis-panel').boundingBox();
    expect(panel.width).toBe(width);
    expect(panel.height).toBe(844);
    await page.locator('.jarvis-close').click();
    await page.locator('#lock').click();
    await expect(page.locator('#unlock')).toBeVisible();
    await expect(page.locator('.jarvis-layer')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('receita, parcelamento, dívida e lembrete permanecem após recarregar',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:5173');
  await page.locator('[name=pin]').fill('123456');await page.locator('[name=confirm]').fill('123456');
  await page.locator('.lock-submit').click();await expect(page.locator('main')).toBeVisible();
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
  await page.locator('aside [data-view=debts]').click();await page.locator('#new').click();
  await page.locator('#debtForm [name=title]').fill('Dívida teste');await page.locator('#debtForm [name=amount]').fill('350');
  await page.locator('#debtForm [name=owner]').selectOption('wife');await page.locator('#debtForm button.primary').click();
  await expect(page.locator('#debtList')).toContainText('Dívida teste');
  await page.locator('.jarvis-orb').click();await page.locator('[data-jarvis-tab=reminders]').click();
  await page.locator('#quickReminder [name=title]').fill('Pagar internet');await page.locator('#quickReminder button').click();
  await expect(page.locator('.reminder-list')).toContainText('Pagar internet');
  await page.locator('.jarvis-close').click();await page.reload();await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('.balance .amount')).toHaveText('R$ 60,00');
  await page.locator('aside [data-view=transactions]').click();await expect(page.locator('#content')).toContainText('Compra teste');
  await page.locator('aside [data-view=overview]').click();await page.screenshot({path:'test-results/mobile-overview.png',fullPage:true});
  await page.locator('.theme-toggle').first().click();await page.screenshot({path:'test-results/mobile-light.png',fullPage:true});
});
