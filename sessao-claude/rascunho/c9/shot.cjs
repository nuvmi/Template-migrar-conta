// uso: node shot.cjs <porta> <prefixo> <rota> [acoes-js]
const {chromium}=require('playwright');
const [port,prefix,route,action,who]=process.argv.slice(2);
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.type()+' '+m.text().slice(0,300))});
await p.goto(`http://localhost:${port}/#/`);await p.waitForTimeout(600);
if(who){await p.evaluate((u)=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir mapa',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},who);}
await p.goto(`http://localhost:${port}/#${route}`);await p.waitForTimeout(2500);
if(action){ const fn=eval(action); await fn(p,tag); await p.waitForTimeout(900);}
await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/c9-${prefix}-${tag}.png`,fullPage:true});
const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth,sw:document.documentElement.scrollWidth,mode:[...document.querySelectorAll('.nm-map')].map(m=>m.className),pins:document.querySelectorAll('.nm-pin').length,clusters:[...document.querySelectorAll('.nm-cluster')].map(c=>c.textContent),label:document.querySelector('.nm-sketch-label')?.textContent||'',credit:document.querySelector('.nm-credit')?.textContent||''}));
console.log(tag,JSON.stringify(info),JSON.stringify(errs));await ctx.close();}
await b.close();})();
