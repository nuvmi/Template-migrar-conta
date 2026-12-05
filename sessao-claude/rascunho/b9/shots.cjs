const {chromium}=require('playwright');
const base='http://localhost:4192/#';
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const who=process.argv[2]||'nuvmi';
const routes=(process.argv[3]||'/integracoes,/integracoes/centrais,/integracoes/webhooks,/integracoes/webhooks/novo,/integracoes/webhooks/wh-portaria,/integracoes/chaves,/minha-empresa').split(',');
const users={sofia:'usr-05',bruno:'usr-06'};
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(base+'/');await p.waitForTimeout(800);
 if(users[who]){await p.evaluate(u=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir integrações',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},users[who]);}
 for(const r of routes){
  await p.goto(base+r);await p.reload();await p.waitForTimeout(1300);
  const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,h1t:document.querySelector('h1')?.textContent,sx:document.documentElement.scrollWidth-innerWidth}));
  const name=r.replace(/[\/?=]/g,'_').replace(/^_/,'')||'root';
  await p.screenshot({path:`${S}b9-${who}-${tag}-${name}.png`,fullPage:true});
  console.log(tag,r,JSON.stringify(info));
 }
 console.log(tag,'errors',JSON.stringify(errs.slice(0,8)));
 await ctx.close();}
await b.close();})();
