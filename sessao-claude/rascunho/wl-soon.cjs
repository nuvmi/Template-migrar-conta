const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
await p.goto('http://localhost:4191/#/listas-alerta?aba=caracteristicas');await p.waitForTimeout(1200);
await p.locator('.wl-soon').click();await p.waitForTimeout(500);console.log(p.url(), await p.locator('.wl-table tbody tr').count());
await p.locator('.wl-soon').click();await p.waitForTimeout(300);console.log(p.url());await b.close();})();
