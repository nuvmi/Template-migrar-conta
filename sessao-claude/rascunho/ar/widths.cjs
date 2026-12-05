const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('http://localhost:5182/#/gravacoes/timelapse'); await p.waitForTimeout(1200);
  console.log(await p.evaluate(() => [...document.querySelectorAll('.ar-table th')].map(th => th.textContent + ':' + th.offsetWidth)));
  await b.close(); })();
