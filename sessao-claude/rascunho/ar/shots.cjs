const { chromium } = require('playwright');
const BASE = 'http://localhost:5182/#';
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/shots';
const urls = (process.env.U || '/gravacoes/cortes,/gravacoes/cortes?vista=calendario,/gravacoes/cortes?vista=calendario&escala=semana,/gravacoes/cortes?vista=calendario&escala=dia,/gravacoes/cortes/crt-01,/gravacoes/cortes/crt-03,/gravacoes/cortes/crt-04,/gravacoes/timelapse,/gravacoes/timelapse/novo?camera=cam-12,/gravacoes/timelapse/tlp-01,/gravacoes/timelapse/tlp-03').split(',');
(async () => {
  const browser = await chromium.launch();
  for (const width of (process.env.W ? [Number(process.env.W)] : [1440, 390])) {
    const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
    for (const u of urls) {
      await page.goto(BASE + u); await page.waitForTimeout(1200);
      const info = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, h1text: document.querySelector('h1')?.textContent, overflow: document.documentElement.scrollWidth > innerWidth }));
      console.log(width, u, JSON.stringify(info));
      await page.screenshot({ path: `${OUT}/ar-${width}-${u.replace(/[/?=&]/g, '_')}.png`, fullPage: true });
    }
    console.log('errors', width, errors);
    await ctx.close();
  }
  await browser.close();
})();
