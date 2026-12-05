const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
await p.goto('http://localhost:5193/#/');await p.waitForTimeout(1000);
await p.evaluate(()=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:'usr-02',reason:'Conferir relatórios de placas',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));});
await p.goto('http://localhost:5193/#/relatorios/leituras-para-corrigir');await p.reload();await p.waitForTimeout(2500);
await p.evaluate(()=>window.scrollTo(0,500));await p.waitForTimeout(300);
await p.screenshot({path:'/tmp/claude-0/s/106239091815/scratchpad/shots/rm-fix-ana-390-detail.png'});
await b.close();})();
