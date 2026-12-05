const {chromium}=require('playwright');
const base=process.argv[2]||'http://localhost:5195';
const routes=(process.argv[3]||'/mapa').split(',');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.type()+' '+m.text())});
for(const r of routes){await p.goto(base+'/#'+r);await p.waitForTimeout(2500);
 const info=await p.evaluate(()=>({markers:document.querySelectorAll('.nuvmi-marker').length,clusters:[...document.querySelectorAll('.nuvmi-cluster')].map(e=>e.className+':'+e.textContent.trim().slice(0,30)),tiles:document.querySelectorAll('.leaflet-tile').length,h1:document.querySelectorAll('h1').length}));
 console.log(r,JSON.stringify(info));
 await p.screenshot({path:'/tmp/claude-0/s/106239091815/scratchpad/p92/shots/'+r.replace(/[^a-z0-9]+/gi,'_')+'.png'});}
console.log(errs.join('\n'));await b.close();})();
