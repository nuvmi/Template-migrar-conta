const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
for(const [n,r] of [['aud','/auditoria?registro=aud-33'],['sol','/solicitacoes?aba=decide&pedido=req-01']]){await p.goto('http://localhost:4180/#'+r);await p.waitForTimeout(900);await p.screenshot({path:`shots/p4-${n}.png`});}
await b.close();})();
