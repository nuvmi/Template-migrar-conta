const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto('http://localhost:4181/#/saude'); await p.waitForTimeout(1200);
  await p.getByRole('button', { name: 'Simular' }).click();
  const opts = await p.locator('#hl-sim-cam option').allTextContents();
  await p.selectOption('#hl-sim-cam', { index: opts.findIndex(o => o.includes('Residencial Aurora')) });
  await p.getByRole('button', { name: 'Queda do local inteiro' }).click(); await p.waitForTimeout(1200);
  console.log(await p.evaluate(() => { const tr = document.querySelector('.hl-site-toggle').closest('tr'); return tr.className + ' || ' + [...tr.querySelectorAll('.badge')].map(b => b.className + ':' + b.textContent).join(','); }));
  await b.close();
})();
