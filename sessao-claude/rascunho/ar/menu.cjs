const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const w of [1440, 1280]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  await p.goto('http://localhost:5182/#/gravacoes/cortes'); await p.waitForTimeout(1200);
  console.log(w, 'wrap overflow', await p.evaluate(() => { const t = document.querySelector('.ar-table'); return [t.scrollWidth, t.clientWidth]; }));
  await p.locator('.ar-menu button').nth(2).click(); await p.waitForTimeout(200);
  await p.screenshot({ path: `/tmp/claude-0/s/106239091815/scratchpad/shots/ar-menu-${w}.png` });
  await p.goto('http://localhost:5182/#/gravacoes/timelapse'); await p.waitForTimeout(1200);
  console.log(w, 'tl overflow', await p.evaluate(() => { const t = document.querySelector('.ar-table'); return [t.scrollWidth, t.clientWidth]; }));
  }
  await b.close();
})();
