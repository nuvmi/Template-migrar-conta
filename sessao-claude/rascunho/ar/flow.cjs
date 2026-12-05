const { chromium } = require('playwright');
const BASE = 'http://localhost:5182/#';
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/shots';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // 1) criar link no crt-01
  await page.goto(BASE + '/gravacoes/cortes/crt-01'); await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Criar link de compartilhamento' }).click();
  await page.getByRole('button', { name: '3 dias' }).click();
  await page.getByLabel('Pedir senha para abrir').check();
  await page.fill('#ar-link-password', 'segredo123');
  await page.getByRole('button', { name: 'Criar link', exact: true }).click(); await page.waitForTimeout(700);
  console.log('url shown:', await page.locator('.ar-url code').textContent());
  console.log('password visible in DOM:', (await page.content()).includes('segredo123'));
  await page.screenshot({ path: OUT + '/ar-flow-link.png' });
  await page.getByRole('button', { name: 'Concluir' }).click(); await page.waitForTimeout(400);
  // 2) simular abertura
  const before = await page.locator('.ar-log li').count();
  await page.getByRole('button', { name: 'Simular abertura' }).first().click(); await page.waitForTimeout(800);
  console.log('log entries', before, '->', await page.locator('.ar-log li').count(), '| first:', await page.locator('.ar-log li').first().innerText());
  // 3) prorrogar
  await page.getByRole('button', { name: 'Prorrogar validade' }).click(); await page.waitForTimeout(300);
  console.log('options:', await page.locator('.ar-choice').allInnerTexts());
  await page.locator('.ar-choice').last().click();
  await page.locator('.modal').getByRole('button', { name: 'Prorrogar' }).click(); await page.waitForTimeout(800);
  console.log('validade agora:', await page.locator('.ar-facts div', { hasText: 'Validade' }).innerText());
  // 4) download
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Baixar todas/ }).click()]);
  console.log('download file:', dl.suggestedFilename());
  await page.screenshot({ path: OUT + '/ar-flow-detail.png', fullPage: true });
  // 5) expirado
  await page.goto(BASE + '/gravacoes/cortes/crt-04'); await page.waitForTimeout(1000);
  console.log('expired buttons baixar/link:', await page.getByRole('button', { name: /Baixar/ }).count(), await page.getByRole('button', { name: /link/i }).count());
  await page.goto(BASE + '/gravacoes/cortes?status=expired'); await page.waitForTimeout(800);
  console.log('expired row actions:', await page.locator('.ar-row-actions').first().innerText());
  // menu …
  await page.goto(BASE + '/gravacoes/cortes'); await page.waitForTimeout(900);
  await page.locator('.ar-menu button').last().click(); await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/ar-flow-menu.png' });
  // 6) timelapse recalcula
  await page.goto(BASE + '/gravacoes/timelapse/novo?camera=cam-12'); await page.waitForTimeout(1200);
  const sum = () => page.locator('.ar-summary p').innerText();
  console.log('A', await sum());
  await page.fill('#tl-sd', '2026-11-25'); await page.waitForTimeout(200);
  console.log('B período maior', await sum());
  await page.getByRole('radio', { name: /2 min/ }).click();
  console.log('C 2 min', await sum());
  await page.getByLabel('Só neste horário de cada dia (opcional)').check(); await page.waitForTimeout(200);
  console.log('D janela', await sum());
  await page.getByRole('button', { name: /Criar timelapse/ }).click(); await page.waitForTimeout(500);
  console.log('problems:', await page.locator('.ar-problems').innerText().catch(() => 'none'));
  await page.fill('#tl-name', 'Obra hall · teste'); 
  await page.getByRole('button', { name: /Criar timelapse/ }).click(); await page.waitForTimeout(1500);
  console.log('after create url:', page.url(), await page.locator('h1').innerText());
  await page.screenshot({ path: OUT + '/ar-flow-tl-created.png', fullPage: true });
  console.log('errors', errors);
  await browser.close();
})();
