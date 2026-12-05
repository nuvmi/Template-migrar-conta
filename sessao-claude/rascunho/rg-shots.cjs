const { chromium } = require('playwright');
const BASE = 'http://localhost:5184/#';
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/shots';
const urls = (process.env.URLS || '/perimetros,/perimetros/novo,/perimetros/per-01,/perimetros/per-01/editar,/perimetros/novo?tipo=panico,/perimetros/per-06,/alertas,/alertas/evt-016,/alertas/evt-015').split(',');
(async () => {
  const browser = await chromium.launch();
  for (const width of (process.env.W ? [Number(process.env.W)] : [1440, 390])) {
    const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
    for (const u of urls) {
      await page.goto(BASE + u); await page.waitForTimeout(1200);
      const info = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, h1text: document.querySelector('h1')?.textContent, scroll: document.documentElement.scrollWidth > window.innerWidth, sw: document.documentElement.scrollWidth }));
      console.log(width, u, JSON.stringify(info));
      await page.screenshot({ path: `${OUT}/rg-${width}-${u.replace(/[/?=&]/g, '_')}.png`, fullPage: true });
    }
    console.log('errors', errors);
    await ctx.close();
  }
  await browser.close();
})();
