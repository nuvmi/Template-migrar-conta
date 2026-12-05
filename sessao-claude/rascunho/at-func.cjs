const {chromium}=require('playwright');
const K='nuvmi-vision-app-v3', B='http://localhost:5303/#';
const st=p=>p.evaluate(K=>JSON.parse(localStorage.getItem(K)),K);
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(B+'/');await p.waitForTimeout(700);
// RTSP
await p.goto(B+'/cameras/cam-01');await p.waitForTimeout(900);
await p.getByRole('button',{name:/Mostrar/}).click();await p.waitForTimeout(600);
await p.getByRole('button',{name:'Ocultar'}).click();await p.getByRole('button',{name:/Mostrar/}).click();await p.waitForTimeout(600);
let s=await st(p);console.log('rtsp entries',s.collections.audit.filter(e=>e.action==='camera.rtsp.view').length,'cred',s.collections.audit.filter(e=>e.action==='camera.credentials.view'&&e.targetId==='cam-01').length);
await p.goto(B+'/cameras/cam-01?aba=historico');await p.waitForTimeout(900);
console.log('hist has rtsp', await p.locator('.at-text',{hasText:'RTSP'}).count());
// revoke req-04
await p.goto(B+'/cameras/cam-09?aba=historico');await p.waitForTimeout(900);
await p.getByRole('button',{name:'Revogar'}).click();await p.waitForTimeout(300);
await p.locator('.modal').getByRole('button',{name:'Revogar'}).click();await p.waitForTimeout(800);
s=await st(p);console.log('req-04',s.collections.accessRequests.find(r=>r.id==='req-04').status, 'badge', await p.locator('.at-grant .badge').first().textContent());
await p.screenshot({path:'/tmp/claude-0/s/106239091815/scratchpad/shots/at-d-cam09-revogado.png',fullPage:true});
// unlock usr-03
await p.evaluate(K=>{const s=JSON.parse(localStorage.getItem(K));s.collections.users.find(u=>u.id==='usr-03').lockedUntil='2026-12-01T19:15:00.000Z';localStorage.setItem(K,JSON.stringify(s));},K);
await p.goto(B+'/usuarios/usr-03');await p.reload();await p.waitForTimeout(1000);
await p.getByRole('button',{name:'Destravar conta'}).click();await p.fill('#at-unlock-reason','Confirmei por telefone.');
await p.screenshot({path:'/tmp/claude-0/s/106239091815/scratchpad/shots/at-d-unlock-modal.png'});
await p.locator('.modal').getByRole('button',{name:'Destravar conta'}).click();await p.waitForTimeout(800);
s=await st(p);console.log('locked',s.collections.users.find(u=>u.id==='usr-03').lockedUntil,'notice',await p.locator('.at-locked').count());
// plan
await p.goto(B+'/planos/pl-01/editar');await p.waitForTimeout(900);
await p.selectOption('select[name=auditDays]','1825');await p.getByRole('button',{name:'Salvar plano'}).click();await p.waitForTimeout(800);
s=await st(p);console.log('plan auditDays',s.collections.plans.find(x=>x.id==='pl-01').auditDays);
// sofia
await p.evaluate(K=>{const s=JSON.parse(localStorage.getItem(K));s.impersonation={userId:'usr-05',reason:'Conferir configurações da empresa',startedAt:new Date().toISOString()};localStorage.setItem(K,JSON.stringify(s));},K);
await p.goto(B+'/minha-empresa');await p.reload();await p.waitForTimeout(1200);
await p.fill('#sv-code','ab');await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(300);
console.log('focus after bad code',await p.evaluate(()=>document.activeElement.id));
await p.fill('#sv-code','centro-2027');await p.fill('#sv-hours','80');await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(300);
console.log('focus after bad hours',await p.evaluate(()=>document.activeElement.id));
await p.fill('#sv-hours','12');await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(800);
s=await st(p);let c=s.collections.companies.find(c=>c.id==='emp-02');console.log('saved',c.accessCode,JSON.stringify(c.supervision));
await p.getByRole('button',{name:'Usar o padrão da NUVMI'}).click();await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(800);
s=await st(p);c=s.collections.companies.find(c=>c.id==='emp-02');console.log('default',c.accessCode,JSON.stringify(c.supervision));
console.log('errs',JSON.stringify(errs));await b.close();})();
