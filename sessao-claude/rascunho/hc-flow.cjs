const {chromium}=require('playwright');
const B='http://localhost:4183/#';const K='nuvmi-vision-app-v3';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const st=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),K);
// 1 desligar verificação
await p.goto(B+'/cameras/cam-09?aba=inteligencia');await p.waitForTimeout(1200);
const rows=p.locator('.hc-check');await rows.filter({hasText:'Imagem escura'}).getByRole('button',{name:'Desligar'}).click();
await p.getByRole('button',{name:'Desligar verificação'}).click();await p.waitForTimeout(300);
console.log('err short:',await p.locator('#hc-off-error').textContent());
await p.fill('#hc-off-reason','Câmera sem luz à noite');await p.getByRole('button',{name:'Desligar verificação'}).click();await p.waitForTimeout(800);
console.log('off:',JSON.stringify((await st()).collections.cameras.find(c=>c.id==='cam-09').checksOff));
console.log('ui:',await rows.filter({hasText:'Imagem escura'}).locator('.hc-check-off').textContent());
await p.screenshot({path:'shots/hc-flow-checkoff.png'});
await rows.filter({hasText:'Imagem escura'}).getByRole('button',{name:'Ligar'}).click();await p.waitForTimeout(800);
console.log('on again:',(await st()).collections.cameras.find(c=>c.id==='cam-09').checksOff.length);
// 2 referência cam-05
await p.goto(B+'/cameras/cam-05');await p.waitForTimeout(1200);
await p.locator('.hc-problem').getByRole('button',{name:'Usar imagem atual como referência'}).click();
await p.locator('.modal').getByRole('button',{name:'Usar como referência'}).click();await p.waitForTimeout(1200);
console.log('problems cam-05 open:',(await p.locator('.hc-problem').count()), await p.locator('.hc-ref-text').textContent());
// 3 limites
await p.goto(B+'/minha-empresa?empresa=emp-02');await p.waitForTimeout(1200);
await p.fill('#hc-limit-noSignalSec','10');await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(500);
console.log('focused:',await p.evaluate(()=>document.activeElement.id));
await p.fill('#hc-limit-noSignalSec','90');await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(800);
console.log('saved:',JSON.stringify((await st()).collections.companies.find(c=>c.id==='emp-02').healthLimits));
await p.getByRole('button',{name:'Voltar ao padrão da NUVMI'}).click();await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(800);
console.log('reset:',JSON.stringify((await st()).collections.companies.find(c=>c.id==='emp-02').healthLimits));
// 4 aprovar retenção
await p.goto(B+'/solicitacoes?pedido=req-09');await p.waitForTimeout(1200);
await p.getByRole('button',{name:'Aprovar 90 dias'}).click();await p.waitForTimeout(1000);
const c9=(await st()).collections.cameras.find(c=>c.id==='cam-09');console.log('cam-09 retention:',c9.retention,c9.retentionRequested);
await p.screenshot({path:'shots/hc-flow-approved.png'});
console.log('errs',errs);await b.close();})();
