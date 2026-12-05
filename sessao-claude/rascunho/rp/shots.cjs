const {chromium}=require('playwright');
const base='http://localhost:5191/#';
const users={nuvmi:null,bruno:'usr-06',helena:'usr-08',ana:'usr-02'};
const routes=(process.argv[3]||'/relatorios,/relatorios/movimento,/relatorios/frequentes').split(',');
const who=(process.argv[2]||'nuvmi,bruno,helena').split(',');
(async()=>{const b=await chromium.launch();
for(const u of who){for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(base+'/relatorios');await p.waitForTimeout(800);
if(users[u]){await p.evaluate((id)=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:id,reason:'Conferir relatórios',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},users[u]);}
for(const r of routes){await p.goto(base+r);await p.reload();await p.waitForTimeout(2200);
const name=r.replace(/[\/?=&]/g,'_');
await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/rp-${u}-${tag}${name}.png`,fullPage:true});
const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,h1t:document.querySelector('h1')?.textContent,sx:document.documentElement.scrollWidth>innerWidth,plate:/[A-Z]{3}-?\d[A-Z0-9]\d\d/.test(document.querySelector('main')?.innerText||document.body.innerText)}));
console.log(u,tag,r,JSON.stringify(info),errs.splice(0).join(' | '));}
await ctx.close();}}
await b.close();})();
