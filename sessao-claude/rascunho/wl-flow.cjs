const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const go=async r=>{await p.goto('http://localhost:4191/#/'+r);await p.waitForTimeout(1000);};
// 1. empty submit -> focus category? (plate first)
await go('listas-alerta/novo');
await p.getByRole('button',{name:'Criar alerta'}).click();await p.waitForTimeout(400);
console.log('focus1',await p.evaluate(()=>document.activeElement?.id), await p.locator('.wl-error').first().textContent());
await p.fill('#wl-plate','abc1d23');
console.log('hint',await p.locator('.wl-plate-field .field-help').textContent());
await p.getByRole('button',{name:'Criar alerta'}).click();await p.waitForTimeout(300);
console.log('focus2',await p.evaluate(()=>document.activeElement?.id));
await p.selectOption('#wl-category','theft');
await p.getByRole('button',{name:'Criar alerta'}).click();await p.waitForTimeout(300);
console.log('focus3',await p.evaluate(()=>document.activeElement?.id));
await p.fill('#wl-reason','B.O. 9999/2026 furto teste');
await p.getByRole('button',{name:'Criar alerta'}).click();await p.waitForTimeout(1200);
console.log('url',p.url(), await p.locator('h1').textContent());
// 2. person with bad photo
await go('listas-alerta/novo?tipo=person');
console.log('ref',await p.inputValue('#wl-reference'));
await p.getByRole('button',{name:'Foto tremida'}).click();await p.getByRole('button',{name:'Figura 2'}).click();await p.waitForTimeout(800);
await p.selectOption('#wl-category','missing');await p.fill('#wl-reason','Pessoa desaparecida teste');await p.fill('#wl-basis','Pedido da família');
await p.getByRole('button',{name:'Criar alerta'}).click();await p.waitForTimeout(400);
console.log('focusP',await p.evaluate(()=>document.activeElement?.id), await p.locator('.wl-error').first().textContent());
await p.screenshot({path:S+'wl-flow-person.png',fullPage:true});
await p.getByRole('button',{name:'Tirar a foto 1'}).click();
await p.getByRole('button',{name:'Criar alerta'}).click();await p.waitForTimeout(1200);
console.log('urlP',p.url(), await p.locator('h1').textContent());
await p.getByRole('button',{name:'Ver fotos'}).click();await p.waitForTimeout(300);
await p.locator('.modal').getByRole('button',{name:'Ver fotos'}).click();await p.waitForTimeout(800);
console.log('gallery',await p.locator('.wl-gallery li').count());
// 3. renew wl-02
await go('listas-alerta/wl-02');
await p.getByRole('button',{name:'Renovar'}).first().click();await p.waitForTimeout(300);
await p.locator('.modal textarea').fill('Relato continua valendo');
await p.locator('.modal').getByRole('button',{name:'Renovar'}).click();await p.waitForTimeout(900);
console.log('renew',await p.locator('.wl-detail-side').textContent().then(t=>t.match(/Vale até.{0,40}/)?.[0]));
// 4. import
await go('listas-alerta');
await p.getByRole('button',{name:'Importar planilha'}).click();await p.waitForTimeout(300);
await p.locator('.modal textarea').fill('placa;categoria;motivo;validade;prioridade\nZZZ1A23;Furto ou roubo;B.O. 1/2026 teste;2027-03-01;critica\nXX1;Furto;x;2020-01-01;\nKKK-1234;Suspeito no local;Rondando a portaria;01/02/2027;atencao');
await p.waitForTimeout(300);await p.screenshot({path:S+'wl-flow-import.png'});
await p.locator('.modal').getByRole('button',{name:/Importar 2/}).click();await p.waitForTimeout(900);
console.log('placas tab',await p.locator('.tab.active').textContent());
// 5. close wl-09
await go('listas-alerta/wl-09');
await p.getByRole('button',{name:'Encerrar'}).click();await p.locator('.modal textarea').fill('Contrato resolvido');
await p.locator('.modal').getByRole('button',{name:'Encerrar alerta'}).click();await p.waitForTimeout(800);
console.log('closed',await p.locator('.wl-head-badges').textContent());
// 6. soon filter
await go('listas-alerta?aba=caracteristicas');await p.locator('.wl-tabs-row').click();await p.waitForTimeout(500);console.log('soonurl',p.url());
// edit wl-05 person
await go('listas-alerta/wl-05/editar');await p.screenshot({path:S+'wl-flow-edit5.png',fullPage:true});
await p.getByRole('button',{name:'Salvar alterações'}).click();await p.waitForTimeout(1000);console.log('edit5',p.url());
console.log('errs',errs);await b.close();})();
