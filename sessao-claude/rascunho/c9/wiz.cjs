const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:4193/#/cameras/cam-09/editar?etapa=localizacao');await p.waitForTimeout(2000);
const val=async()=>p.evaluate(()=>({lat:document.getElementById('cw-lat').value,lng:document.getElementById('cw-lng').value,street:document.getElementById('cw-street').value,head:document.getElementById('cw-heading').value,found:document.querySelector('.nm-found')?.textContent}));
console.log('start',await val());
const pin=p.locator('.nm-drop');const bb=await pin.boundingBox();
await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height-2);await p.mouse.down();await p.mouse.move(bb.x+80,bb.y+60,{steps:8});await p.mouse.up();await p.waitForTimeout(600);
console.log('drag',await val());
const h=p.locator('.nm-cone-handle');const hb=await h.boundingBox();const pb=await pin.boundingBox();
await p.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await p.mouse.down();await p.mouse.move(pb.x+pb.width/2,pb.y+pb.height+120,{steps:6});await p.mouse.up();await p.waitForTimeout(300);
console.log('rotate',await val());
await pin.focus();await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowUp');await p.waitForTimeout(1200);
console.log('keys',await val());
await h.focus();await p.keyboard.press('ArrowRight');console.log('hkey',await val());
// CEP
await p.fill('#cw-cep','74000-101');await p.getByRole('button',{name:'Buscar endereço'}).click();await p.waitForTimeout(500);
console.log('cep',await val(), await p.locator('.nm-loc-cepmsg').textContent());
// criar ponto
await p.getByRole('button',{name:'Criar ponto'}).click();await p.waitForTimeout(300);
await p.locator('.nm-quick button[type=submit]').click();await p.waitForTimeout(200);
console.log('empty name err', await p.locator('.nm-quick .field-help').first().textContent());
await p.fill('#pt-name','Portão de serviço');await p.locator('.nm-quick button[type=submit]').click();await p.waitForTimeout(600);
console.log('ponto', await p.locator('#cw-pointId').inputValue(), await p.locator('#cw-pointId option:checked').textContent());
await p.screenshot({path:'/tmp/claude-0/s/106239091815/scratchpad/shots/c9-wiz-flow.png',fullPage:true});
await p.getByRole('button',{name:'Salvar alterações'}).first().click();await p.waitForTimeout(800);
const cam=await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('nuvmi-vision-app-v3'));const c=s.collections.cameras.find(c=>c.id==='cam-09');return {pointId:c.pointId,fineTune:c.fineTune,sense:c.sense,point:c.point,region:c.region,lat:c.lat,lng:c.lng,heading:c.address.heading,street:c.address.street}});
console.log('saved',JSON.stringify(cam));
// escolher outro ponto
await p.selectOption('#cw-pointId',{label:'Hall de entrada'}).catch(e=>console.log('sel',e.message.slice(0,80)));await p.waitForTimeout(300);
console.log('pt chosen',await val());
console.log('errs',errs);await b.close();})();
