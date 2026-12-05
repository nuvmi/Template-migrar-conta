const { chromium } = require('playwright');
const [,, route, name, w, h] = process.argv;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w || 1440, height: +h || 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:5181/#' + route);
  await p.waitForTimeout(2500);
  const info = await p.evaluate(() => ({ url: location.hash, h1: document.querySelectorAll('h1').length, sw: document.documentElement.scrollWidth, iw: innerWidth, title: document.querySelector('h1')?.textContent }));
  console.log(JSON.stringify(info), errs);
  await p.screenshot({ path: `/tmp/claude-0/s/106239091815/scratchpad/shots/gv-${name}.png`, fullPage: true });
  await b.close();
})();
