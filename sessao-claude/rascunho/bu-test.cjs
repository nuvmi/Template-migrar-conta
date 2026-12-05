const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const B='http://localhost:5191/#';
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];
p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const check=async(tag)=>{const i=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth}));console.log(tag,JSON.stringify(i));};
await p.goto(B+'/busca');await p.waitForTimeout(1200);
await p.screenshot({path:S+'bu-d-empty.png'});await check('empty');
await p.fill('.bu-search-input','SUV escuro');await p.waitForTimeout(700);
await p.click('button[type=submit]:has-text("Buscar")');await p.waitForTimeout(1200);
console.log('strip:',await p.textContent('.bu-understood'));
console.log('head:',await p.textContent('.bu-results-head'));
const n1=await p.locator('.bu-card').count();
await p.screenshot({path:S+'bu-d-suv.png'});await check('suv');
// tirar SUV
await p.click('.bu-chip-menu button[aria-label*="tipo SUV"]');await p.waitForTimeout(200);
await p.screenshot({path:S+'bu-d-suv-menu.png'});
await p.click('.bu-pop button:has-text("Tirar")');await p.waitForTimeout(1200);
console.log('strip after:',await p.textContent('.bu-understood'));
console.log('head after:',await p.textContent('.bu-results-head'), 'cards',n1,'->',await p.locator('.bu-card').count());
// detalhe
await p.locator('.bu-card').nth(1).click();await p.waitForTimeout(400);
await p.screenshot({path:S+'bu-d-detail.png'});
// por onde passou
await p.click('button:has-text("Por onde passou")');await p.waitForTimeout(800);
console.log('after trail url',p.url());
await p.screenshot({path:S+'bu-d-trail.png'});
if(p.url().includes('ocr-lpr')){await p.goBack();await p.waitForTimeout(1000);}
// carro vermelho via ?q
await p.goto(B+'/busca?q=carro%20vermelho');await p.waitForTimeout(1500);
console.log('q head:',await p.textContent('.bu-results-head').catch(()=>null));
const labels=await p.$$eval('.bu-card',els=>els.map(e=>e.getAttribute('aria-label')));console.log('red cards',labels.slice(0,5));
await p.screenshot({path:S+'bu-d-red.png'});
await p.click('button:has-text("Mais como este")');await p.waitForTimeout(500);
await p.screenshot({path:S+'bu-d-more-modal.png'});
console.log('keep checked',await p.isChecked('.bu-photo-opts input >> nth=0'));
await p.click('.modal button:has-text("Buscar")');await p.waitForTimeout(1500);
const l2=await p.$$eval('.bu-card',els=>els.map(e=>e.getAttribute('aria-label')));console.log('more like',l2.length,l2.slice(0,6));
console.log('photo strip',await p.textContent('.bu-photo-strip').catch(()=>null));
await p.screenshot({path:S+'bu-d-more.png'});await check('more');
// Ver video / corte
await p.goto(B+'/busca?q=SUV%20escuro');await p.waitForTimeout(1500);
const hrefV=await p.getAttribute('.bu-detail a:has-text("Ver vídeo")','href');const hrefC=await p.getAttribute('.bu-detail a:has-text("Gerar corte")','href');console.log('links',hrefV,hrefC);
await p.click('.bu-detail a:has-text("Gerar corte")');await p.waitForTimeout(1500);
console.log('grav url',p.url());
const times=await p.$$eval('.gv-panel input[type=time]',els=>els.map(e=>e.value));console.log('cut times',times);
await p.screenshot({path:S+'bu-d-gravacoes-corte.png'});await check('grav');
console.log('btn busca',await p.getAttribute('a:has-text("Buscar por descrição")','href'));
// salvar com avisar
await p.goto(B+'/busca?q=SUV%20escuro');await p.waitForTimeout(1500);
await p.click('button:has-text("Salvar busca")');await p.waitForTimeout(300);
await p.click('.bu-notify .bu-switch');await p.waitForTimeout(200);
await p.fill('#bu-save-reason','Veículo visto rondando a portaria à noite');
await p.screenshot({path:S+'bu-d-save.png'});
await p.click('.modal button[type=submit]');await p.waitForTimeout(1200);
console.log('saved callout',await p.textContent('.bu-saved-callout').catch(()=>null));
console.log('link',await p.getAttribute('.bu-saved-callout a','href').catch(()=>null));
await p.screenshot({path:S+'bu-d-saved.png'});
await p.click('button:has-text("Minhas buscas salvas")');await p.waitForTimeout(500);
await p.screenshot({path:S+'bu-d-saved-list.png'});
await p.keyboard.press('Escape');
await p.click('button:has-text("O que a busca entende")');await p.waitForTimeout(300);
await p.screenshot({path:S+'bu-d-help.png'});await p.keyboard.press('Escape');
// recorte pessoa emp-03
await p.goto(B+'/busca');await p.waitForTimeout(1200);
await p.selectOption('.bu-company select','emp-03');await p.waitForTimeout(800);
await p.click('button:has-text("Buscar por foto")');await p.waitForTimeout(300);
await p.click('.bu-seg button:has-text("Recortar")');await p.waitForTimeout(300);
const opts=await p.$$eval('.modal select option',o=>o.map(x=>x.value+':'+x.textContent));console.log('cams',opts);
await p.selectOption('.modal select','cam-04');await p.waitForTimeout(300);
const bb=await p.locator('.modal .bu-draw').boundingBox();
await p.mouse.move(bb.x+bb.width*0.735,bb.y+bb.height*0.38);await p.mouse.down();await p.mouse.move(bb.x+bb.width*0.8,bb.y+bb.height*0.5,{steps:5});await p.mouse.move(bb.x+bb.width*0.805,bb.y+bb.height*0.56,{steps:3});await p.mouse.up();
await p.screenshot({path:S+'bu-d-crop.png'});
await p.click('.modal button:has-text("Buscar")');await p.waitForTimeout(1000);
console.log('modal title',await p.textContent('#modal-title').catch(()=>null));
await p.screenshot({path:S+'bu-d-reason.png'});
await p.fill('#bu-reason','Morador relatou objeto levado do jardim');await p.click('.modal button[type=submit]');await p.waitForTimeout(1500);
console.log('after reason modal?',await p.locator('.modal').count(),'strip',await p.textContent('.bu-photo-strip').catch(()=>null));
console.log('head',await p.textContent('.bu-results-head').catch(()=>null));
await p.screenshot({path:S+'bu-d-crop-result.png'});await check('crop');
const body=await p.textContent('body');console.log('rosto mention:',/rosto/i.test(body));
// jardim na emp-01
await p.goto(B+'/busca');await p.waitForTimeout(1000);
await p.fill('.bu-search-input','pessoa de camisa branca no jardim');await p.waitForTimeout(900);
console.log('jardim strip',await p.textContent('.bu-understood'));
console.log('errors',errs);
await ctx.close();
// mobile
const m=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const q=await m.newPage();const errs2=[];
q.on('pageerror',e=>errs2.push('PE '+e.message));q.on('console',x=>{if(x.type()==='error')errs2.push(x.text())});
await q.goto(B+'/busca');await q.waitForTimeout(1200);await q.screenshot({path:S+'bu-m-empty.png',fullPage:true});
await q.goto(B+'/busca?q=SUV%20escuro');await q.waitForTimeout(1500);
await q.screenshot({path:S+'bu-m-suv.png',fullPage:true});
console.log('m',JSON.stringify(await q.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth,sw:document.documentElement.scrollWidth}))));
await q.locator('.bu-card').first().tap();await q.waitForTimeout(500);
await q.screenshot({path:S+'bu-m-sheet.png'});
await q.click('.bu-detail-close');await q.waitForTimeout(200);
await q.click('button:has-text("Período")');await q.waitForTimeout(300);await q.screenshot({path:S+'bu-m-period.png'});await q.keyboard.press('Escape');
await q.click('button:has-text("Buscar por foto")');await q.waitForTimeout(300);
await q.click('.bu-seg button:has-text("Recortar")');await q.waitForTimeout(300);
const bm=await q.locator('.modal .bu-draw').boundingBox();
// touch drag via dispatch pointer
await q.screenshot({path:S+'bu-m-photo.png'});
await q.goto(B+'/gravacoes?camera=cam-01&date=2026-12-01&time=15:37:30&ate=15:38:30&corte=1');await q.waitForTimeout(1800);
await q.screenshot({path:S+'bu-m-gravacoes.png'});
console.log('m grav',JSON.stringify(await q.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth}))));
console.log('errors m',errs2);
await b.close();})();
