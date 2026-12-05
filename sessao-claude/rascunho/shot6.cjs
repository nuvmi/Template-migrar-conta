const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const [n,r,w,h] of [['lista','/listas-alerta',1440,900],['conf','/alertas/evt-021',1440,900],['face','/alertas/evt-022',1440,900],['clone','/listas-alerta/clones/pc-01',1440,900],['form','/listas-alerta/novo',1440,900],['listam','/listas-alerta',390,844]]){
 const p=await (await b.newContext({viewport:{width:w,height:h}})).newPage();await p.goto('http://localhost:4180/#'+r);await p.waitForTimeout(900);await p.screenshot({path:`shots/me6-${n}.png`});}
await b.close();})();
