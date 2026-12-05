const {chromium}=require('playwright');const B='http://localhost:5191/#';const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
(async()=>{const b=await chromium.launch();
for(const [uid,tag] of [['usr-06','bruno'],['usr-05','sofia']]){const c=await b.newContext({viewport:{width:1440,height:900}});const p=await c.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',x=>{if(x.type()==='error')errs.push(x.text())});
await p.goto(B+'/busca');await p.waitForTimeout(800);
await p.evaluate(u=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir a busca',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},uid);
await p.goto(B+'/busca?q=SUV%20escuro');await p.reload();await p.waitForTimeout(1600);
console.log(tag,await p.textContent('h1'),'|',(await p.textContent('.empty-state').catch(()=>'')).slice(0,80),'| corte:',await p.locator('.bu-detail a:has-text("Gerar corte")').count(),'| cards',await p.locator('.bu-card').count(),'| company sel',await p.locator('.bu-company').count(),errs);
await p.screenshot({path:S+`bu-d-${tag}.png`});await c.close();}
await b.close();})();
