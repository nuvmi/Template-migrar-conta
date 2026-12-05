const {chromium}=require('playwright');
const B='http://localhost:4192/#';
const routes=(process.env.ROUTES||'/alertas,/alertas/evt-020,/alertas/evt-021,/alertas/evt-022,/alertas/evt-023,/alertas/evt-024,/listas-alerta/clones/pc-01,/listas-alerta/clones/pc-02').split(',');
const who=process.env.WHO||'nuvmi';
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();let errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(B+'/alertas');await p.waitForTimeout(800);
if(who!=='nuvmi'){await p.evaluate((u)=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir alertas de lista',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},who);await p.reload();await p.waitForTimeout(800);}
for(const r of routes){errs=[];await p.goto(B+r);await p.waitForTimeout(1100);
const name=r.replace(/[^a-z0-9]+/gi,'_');
await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/cf-${who}-${tag}${name}.png`,fullPage:true});
const info=await p.evaluate(()=>({h1:[...document.querySelectorAll('h1')].map(h=>h.textContent),sx:document.documentElement.scrollWidth>innerWidth?document.documentElement.scrollWidth:0}));
console.log(tag,r,JSON.stringify(info),errs.join(' | '));}
await ctx.close();}
await b.close();})();
