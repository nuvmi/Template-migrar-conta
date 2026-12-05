const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +process.argv[3] || 1440, height: 900 } });
  await p.goto('http://127.0.0.1:5283/#' + process.argv[2]); await p.waitForTimeout(1200);
  console.log(await p.evaluate(() => [...document.querySelectorAll('.table-wrap')].map(t => [t.scrollWidth, t.clientWidth, [...t.querySelectorAll('th')].map(th => th.textContent + ':' + Math.round(th.getBoundingClientRect().width)).join(' ')])));
  if (process.argv[4]) await p.screenshot({ path: process.argv[4] });
  await b.close();
})();
