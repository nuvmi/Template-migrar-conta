const { chromium } = require('playwright');
(async () => {
  const [route, w, h, out, scroll] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h } });
  await p.goto('http://127.0.0.1:5283/#' + route); await p.waitForTimeout(1200);
  if (scroll) await p.evaluate(y => { const m = document.querySelector('main') || document.scrollingElement; window.scrollTo(0, +y); document.querySelectorAll('main, .main-shell, .content').forEach(e => e.scrollTop = +y); }, scroll);
  await p.waitForTimeout(300);
  await p.screenshot({ path: out }); await b.close();
})();
