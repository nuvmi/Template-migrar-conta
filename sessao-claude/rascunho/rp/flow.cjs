const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:5191/#/relatorios');await p.waitForTimeout(800);
await p.evaluate(()=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:'usr-06',reason:'Conferir',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));});
// movimento: 30 dias -> escala 1 dia
await p.goto('http://localhost:5191/#/relatorios/movimento');await p.reload();await p.waitForTimeout(2000);
await p.getByRole('button',{name:/Período:/}).click();await p.screenshot({path:S+'rp-pop-periodo.png'});
await p.getByRole('button',{name:'30 dias'}).click();await p.waitForTimeout(2500);
console.log('escala', await p.getByRole('button',{name:/Escala:/}).innerText());
await p.screenshot({path:S+'rp-bruno-d-movimento-30d.png',fullPage:true});
// hoje, clicar 07h
await p.getByRole('button',{name:/Período:/}).click();await p.getByRole('button',{name:'Hoje'}).click();await p.waitForTimeout(2000);
await p.locator('rect.rp-hit').nth(7).hover();await p.waitForTimeout(200);await p.screenshot({path:S+'rp-tooltip.png'});
await p.locator('rect.rp-hit').nth(7).click();await p.waitForTimeout(800);console.log('url', decodeURIComponent(p.url()));
// frequentes nao cadastrados
await p.goto('http://localhost:5191/#/relatorios/frequentes?nao-cadastrados=1');await p.waitForTimeout(2500);
const first=await p.locator('.rp-freq-table tbody tr').first().innerText();console.log('first', first.replace(/\n/g,' '));
const n0=await p.locator('.rp-freq-table tbody tr').count();
await p.getByRole('button',{name:/Cadastrar .* na portaria/}).first().click();await p.waitForTimeout(400);
await p.getByRole('button',{name:'Cadastrar na portaria'}).last().click();await p.waitForTimeout(300);
console.log('err', await p.locator('.modal [role=alert]').innerText().catch(()=>'-'), await p.evaluate(()=>document.activeElement.id));
await p.fill('#rv-label','Prestador · jardinagem');await p.screenshot({path:S+'rp-modal-cadastro.png'});
await p.getByRole('button',{name:'Cadastrar na portaria'}).last().click();await p.waitForTimeout(1500);
console.log('rows', n0, '->', await p.locator('.rp-freq-table tbody tr').count(), (await p.locator('.rp-freq-table tbody tr').first().innerText()).slice(0,30));
// agendar
await p.getByRole('button',{name:'Agendar envio'}).click();await p.waitForTimeout(500);
await p.screenshot({path:S+'rp-modal-agendar.png'});
await p.locator('#rs-recipients input[type=checkbox]').first().uncheck().catch(()=>{});
await p.locator('.modal button[type=submit]').click();await p.waitForTimeout(300);
console.log('sched err', await p.locator('.modal [role=alert]').innerText().catch(()=>'-'), await p.evaluate(()=>document.activeElement.id));
await p.locator('#rs-recipients input[type=checkbox]').nth(1).check();
await p.locator('.modal button[type=submit]').click();await p.waitForTimeout(1200);
await p.goto('http://localhost:5191/#/relatorios');await p.waitForTimeout(1500);
console.log('sends', await p.locator('.rp-send').count());
await p.getByRole('button',{name:'Pausar'}).first().click();await p.waitForTimeout(800);
await p.getByRole('button',{name:'Enviar agora'}).nth(1).click();await p.waitForTimeout(800);
await p.screenshot({path:S+'rp-bruno-d-central-depois.png',fullPage:true});
console.log('errs',errs.join(' | '));await b.close();})();
