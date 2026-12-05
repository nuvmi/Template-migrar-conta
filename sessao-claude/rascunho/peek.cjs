const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
p.on('console', m => console.log('console', m.type(), m.text())); p.on('pageerror', e => console.log('pageerror', e.message));
await p.goto('http://127.0.0.1:5193' + (process.argv[2]||'/cameras/nova')); await p.waitForTimeout(4000);
console.log(p.url()); console.log((await p.evaluate(() => document.body.innerText)).slice(0, 800)); await p.screenshot({path:'peek.png'}); await b.close(); })();
