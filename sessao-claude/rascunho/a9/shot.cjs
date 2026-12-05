// uso: node shot.cjs <rota> <nome> [userId]
const {chromium}=require('playwright');
const [route,name,user]=process.argv.slice(2);
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:4191/#/inicio');await p.waitForTimeout(800);
if(user){await p.evaluate(u=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir organização',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},user);}
await p.goto('http://localhost:4191/#'+route);await p.reload();await p.waitForTimeout(1500);
await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/a9-${name}-${tag}.png`,fullPage:true});
const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,h1t:document.querySelector('h1')?.textContent,sx:document.documentElement.scrollWidth-innerWidth}));
console.log(tag,JSON.stringify({info,errs}));await ctx.close();}
await b.close();})();
