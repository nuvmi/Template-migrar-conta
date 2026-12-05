const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; p.on('console', m => { if (['error','warning'].includes(m.type())) errs.push(m.text()); }); p.on('pageerror', e => errs.push(e.message));
await p.goto('http://127.0.0.1:5193/#/cameras/cam-01/editar?etapa=conexao'); await p.waitForSelector('#cw-password');
console.log('placeholder:', await p.getAttribute('#cw-password','placeholder'));
console.log('h1:', await p.locator('h1').allTextContents(), 'save btn:', await p.locator('.cw-nav button').allTextContents());
await p.locator('.cw-step >> nth=6').click(); await p.waitForTimeout(400); console.log((await p.locator('.cw-step-card').innerText()).slice(0,600));
console.log('errors', errs); await b.close(); })();
