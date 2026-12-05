const { chromium } = require('playwright');
const BASE = 'http://localhost:5184/#';
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/shots';
(async () => {
  const browser = await chromium.launch();
  const width = Number(process.env.W || 1440);
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
  const sentence = () => page.locator('.rg-sentence').innerText();
  await page.goto(BASE + '/perimetros/novo?camera=cam-04'); await page.waitForTimeout(1200);
  await page.getByLabel('Nome da regra').fill('Jardim · noite');
  // try save empty to see problems
  await page.getByRole('button', { name: 'Salvar regra' }).first().click(); await page.waitForTimeout(300);
  console.log('problems:', await page.locator('.rg-problems').innerText().catch(() => 'none'));
  const box = await page.locator('.rg-draw').boundingBox();
  for (const [x, y] of [[.2, .3], [.6, .25], [.65, .85], [.2, .8]]) await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  console.log('points', await page.locator('.rg-dot').count());
  // drag point 1
  const d = await page.locator('.rg-dot').first().boundingBox();
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width * .1, box.y + box.height * .1, { steps: 5 }); await page.mouse.up();
  console.log('dot1 after drag', await page.locator('.rg-dot').first().getAttribute('aria-valuetext'));
  await page.locator('.rg-dot').nth(1).focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowDown');
  console.log('dot2 after keys', await page.locator('.rg-dot').nth(1).getAttribute('aria-valuetext'));
  console.log('S1', await sentence());
  await page.getByText('adicionar objeto').click(); await page.locator('.rg-object-groups').getByRole('button', { name: 'Carro' }).click();
  console.log('S2', await sentence());
  await page.getByText('Ficar na área', { exact: true }).click();
  await page.getByLabel('Tempo na área').fill('12');
  console.log('S3', await sentence());
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-detect.png`, fullPage: true });
  await page.getByRole('tab', { name: 'Quando' }).click();
  await page.getByRole('button', { name: /Noite/ }).click();
  console.log('window', await page.locator('.rg-window-label').first().innerText(), '|', await page.locator('.rg-summary').innerText());
  await page.locator('.rg-moment summary').click();
  console.log('moment 02:00 terça', await page.locator('.rg-moment .rg-now').innerText());
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-when.png`, fullPage: true });
  await page.getByRole('tab', { name: 'Quem é avisado' }).click();
  await page.locator('.rg-check').first().click();
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-notify.png`, fullPage: true });
  await page.getByRole('tab', { name: 'Resposta' }).click();
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-response.png`, fullPage: true });
  await page.getByRole('button', { name: 'Salvar regra' }).first().click(); await page.waitForTimeout(1000);
  console.log('after save url', page.url());
  await page.goto(BASE + '/perimetros?camera=cam-04'); await page.waitForTimeout(1000);
  console.log('cam-04 rules', await page.locator('.rg-table tbody tr').count(), await page.locator('.rg-count-link').first().innerText().catch(() => '-'));
  // line mode
  await page.goto(BASE + '/perimetros/per-02/editar'); await page.waitForTimeout(1200);
  console.log('line sides', await page.locator('.rg-side text').allTextContents(), 'S', await sentence());
  await page.getByRole('button', { name: 'B → A' }).click();
  console.log('S line ba', await sentence());
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-line.png`, fullPage: true });
  // central
  await page.goto(BASE + '/alertas/evt-016'); await page.waitForTimeout(1200);
  console.log('dispatch before', await page.locator('.rg-dispatch .rg-class-current').innerText());
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-evt016.png`, fullPage: true });
  await page.getByRole('button', { name: 'Confirmar e enviar' }).click(); await page.waitForTimeout(800);
  console.log('dispatch after', await page.locator('.rg-dispatch .rg-class-current').innerText(), '| class', await page.locator('.rg-class-current').nth(1).innerText());
  // false positive
  await page.goto(BASE + '/perimetros/per-03'); await page.waitForTimeout(1000);
  console.log('per-03 rate before', await page.locator('.stat').nth(2).innerText());
  await page.getByRole('button', { name: 'Testar' }).click(); await page.waitForTimeout(800);
  const link = await page.locator('.rg-page table a.an-row-link').first().getAttribute('href');
  await page.goto(BASE + link.replace('#', '')); await page.waitForTimeout(1000);
  if (await page.locator('.av-critical-backdrop').count()) { console.log('popup crítico apareceu'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  if (await page.locator('.av-critical-backdrop').count()) { await page.locator('.av-critical-backdrop button').first().click(); await page.waitForTimeout(300); }
  await page.locator('.page-actions').getByRole('button', { name: 'Resolver' }).click(); await page.waitForTimeout(300);
  await page.getByText('Falso positivo', { exact: true }).last().click();
  await page.getByRole('button', { name: 'Resolver ocorrência' }).last().click(); await page.waitForTimeout(300);
  console.log('err', await page.locator('.rg-error').innerText().catch(() => 'none'));
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-classify.png` });
  await page.locator('.modal').getByRole('button', { name: 'Sombra' }).click();
  await page.getByRole('button', { name: 'Resolver ocorrência' }).last().click(); await page.waitForTimeout(800);
  console.log('class now', await page.locator('.rg-class-current').allInnerTexts());
  await page.goto(BASE + '/perimetros/per-03'); await page.waitForTimeout(1000);
  console.log('per-03 rate after', await page.locator('.stat').nth(2).innerText());
  await page.goto(BASE + '/alertas?cls=false_positive'); await page.waitForTimeout(1000);
  console.log('fp card', await page.locator('.rg-fp-card').innerText(), 'rows', await page.locator('.an-table tbody tr').count());
  await page.screenshot({ path: `${OUT}/rg-flow-${width}-alertas-fp.png`, fullPage: true });
  console.log('errors', errors);
  await browser.close();
})();
