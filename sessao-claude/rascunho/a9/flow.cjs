const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/a9-';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const st=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections);
await p.goto('http://localhost:4191/#/organizacao/pontos/novo');await p.waitForTimeout(1500);
// salvar vazio -> erro no nome
await p.getByRole('button',{name:'Criar ponto'}).click();await p.waitForTimeout(300);
console.log('focus after empty save:',await p.evaluate(()=>document.activeElement?.id));
await p.fill('#pt-name','Portão principal');
await p.selectOption('#pt-company','emp-01');await p.selectOption('#pt-unit','un-01');
await p.fill('#pt-cep','74000101');await p.waitForTimeout(800);
console.log('street after cep:',await p.inputValue('#pt-street'),'|',await p.inputValue('#pt-city'),'|',await p.inputValue('#pt-position'));
await p.fill('#pt-number','1250');
await p.screenshot({path:S+'novo-preenchido-d.png',fullPage:true});
await p.getByRole('button',{name:'Criar ponto'}).click();await p.waitForTimeout(1200);
console.log('url after save:',p.url());
let c=await st();const pt=c.points.find(x=>x.name==='Portão principal');console.log('point:',JSON.stringify(pt));
// arrastar Portaria · Entrada para o ponto novo
const src=p.locator('li.og-cam',{hasText:'Portaria · Entrada'}).first();
const dst=p.locator('.og-point-row',{hasText:'Portão principal'}).first();
await src.dragTo(dst);await p.waitForTimeout(1000);
console.log('undo bar:',await p.locator('.og-undo').textContent().catch(()=>null));
// mover Portaria · Saída pelo menu
await p.getByRole('button',{name:'Mover Portaria · Saída para…'}).first().click();await p.waitForTimeout(300);
await p.screenshot({path:S+'mover-modal-d.png'});
await p.locator('.og-move-opt',{hasText:'Portão principal'}).click();
await p.getByRole('button',{name:'Mover',exact:true}).click();await p.waitForTimeout(1000);
c=await st();
for(const id of ['cam-01','cam-05']){const x=c.cameras.find(y=>y.id===id);console.log(id,x.pointId,JSON.stringify(x.address),x.lat,x.lng,x.point);}
await p.screenshot({path:S+'portao-d.png',fullPage:true});
// cam-09 e cam-10 juntas
await p.locator('.og-checkall input').check();await p.waitForTimeout(200);
await p.locator('.og-np-actions').getByRole('button',{name:'Mover para…'}).click();await p.waitForTimeout(300);
await p.locator('.og-move-opt',{hasText:'Hall de entrada'}).click();
await p.getByRole('button',{name:'Mover',exact:true}).click();await p.waitForTimeout(1000);
c=await st();console.log('cam-09/10:',c.cameras.find(y=>y.id==='cam-09').pointId,c.cameras.find(y=>y.id==='cam-10').pointId);
await p.screenshot({path:S+'semponto-movidas-d.png',fullPage:true});
// desfazer
await p.locator('.og-undo').getByRole('button',{name:'Desfazer'}).click();await p.waitForTimeout(1000);
c=await st();console.log('after undo cam-09/10:',c.cameras.find(y=>y.id==='cam-09').pointId,c.cameras.find(y=>y.id==='cam-10').pointId);
// etiqueta em lote
await p.locator('li.og-cam',{hasText:'Garagem · Bloco A'}).locator('input').check();
await p.locator('li.og-cam',{hasText:'Garagem · Bloco B'}).locator('input').check();
await p.locator('.og-batch').getByRole('button',{name:'Etiqueta'}).click();await p.waitForTimeout(300);
await p.locator('.og-tag-chips').getByRole('button',{name:'24 h'}).click();
await p.screenshot({path:S+'etiqueta-modal-d.png'});
await p.getByRole('button',{name:'Colocar',exact:true}).click();await p.waitForTimeout(800);
c=await st();console.log('tags cam-02:',c.cameras.find(y=>y.id==='cam-02').tags);
// regiao
await p.getByRole('button',{name:'Região',exact:true}).click();await p.waitForTimeout(300);
await p.fill('#og-region-name','Goiânia · Centro');
await p.locator('.og-region-co',{hasText:'Centro Empresarial'}).locator('label',{hasText:'Hall de entrada'}).locator('input').check();
await p.screenshot({path:S+'regiao-modal-d.png'});
await p.getByRole('button',{name:'Criar região'}).click();await p.waitForTimeout(800);
c=await st();console.log('regions:',c.regions.map(r=>r.name+':'+r.pointIds.join(',')).join(' | '));
await p.goto('http://localhost:4191/#/organizacao?visao=regiao');await p.waitForTimeout(1000);
await p.screenshot({path:S+'visao-regiao-d.png',fullPage:true});
await p.goto('http://localhost:4191/#/organizacao?visao=etiqueta');await p.waitForTimeout(1000);
await p.screenshot({path:S+'visao-etiqueta-d.png',fullPage:true});
await p.goto('http://localhost:4191/#/auditoria');await p.waitForTimeout(1500);
const txt=await p.evaluate(()=>document.body.innerText);
console.log('audit has move:',/Portaria · Entrada (colocada|movida)/.test(txt), (txt.match(/Portaria · (Entrada|Saída) movida de [^\n]*/g)||[]).slice(0,3));
await p.screenshot({path:S+'auditoria-d.png'});
// editar ponto do Portão principal e ver câmeras
await p.goto('http://localhost:4191/#/organizacao/pontos/'+pt.id);await p.waitForTimeout(1200);
await p.screenshot({path:S+'ponto-edit-d.png',fullPage:true});
console.log('errs',errs);await b.close();})();
