const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:5181/#/gravacoes?camera=cam-01');
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const k = 'nuvmi-vision-app-v3'; const s = JSON.parse(localStorage.getItem(k)); s.collections.cameras.find(c => c.id === 'cam-05').point = 'Acesso principal'; localStorage.setItem(k, JSON.stringify(s)); });
  await p.reload(); await p.waitForTimeout(2000);
  console.log(await p.locator('.gv-options').textContent());
  await p.getByLabel(/Incluir outras câmeras/).check();
  console.log(await p.locator('.gv-summary').textContent());
  await p.getByRole('button', { name: 'Gerar corte' }).click(); await p.waitForTimeout(800);
  console.log(await p.locator('.gv-clip-row').first().textContent());
  // test 3 running -> queue notice
  for (let i = 0; i < 2; i++) { await p.getByRole('button', { name: 'Gerar corte' }).click(); await p.waitForTimeout(600); }
  console.log('queue', await p.locator('.callout-info').textContent().catch(() => 'none'), await p.getByRole('button', { name: 'Gerar corte' }).isDisabled());
  // empty name blocks
  await p.getByLabel(/Nome do corte/).fill('');
  console.log('problems', await p.locator('.gv-problems').textContent(), await p.getByRole('button', { name: 'Gerar corte' }).isDisabled());
  console.log(errs);
  await b.close();
})();
