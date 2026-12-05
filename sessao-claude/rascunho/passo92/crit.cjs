const {chromium}=require('playwright');
const base=process.argv[2];const shots='/tmp/claude-0/s/106239091815/scratchpad/p92/shots/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const st=async()=>p.evaluate(()=>{const m=document.querySelector('.nm-map');return {zoom:+m.dataset.zoom,real:m.classList.contains('nm-is-real'),markers:[...document.querySelectorAll('.nuvmi-marker')].map(e=>e.className.match(/nuvmi-marker--(\w+)/g).join(' ')),clusters:[...document.querySelectorAll('.nuvmi-cluster')].map(e=>(e.className.match(/nuvmi-cluster--\w+/)||[''])[0]+':'+e.querySelector('[aria-hidden]').textContent),loaded:document.querySelector('.nm-loaded')?.textContent,url:location.hash,panel:document.querySelector('.nm-panel-title')?.textContent||null,credit:document.querySelector('.nm-credit')?.textContent||null,missing:document.querySelector('.nm-missing')?.textContent||null}});
await p.goto(base+'/#/mapa');await sleep(1800);
console.log('1/2 abrir:',JSON.stringify(await st()));
await p.screenshot({path:shots+'c-open.png'});
// 3: mexer no mapa
const box=await p.locator('.nm-leaflet').boundingBox();
await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+350,box.y+box.height/2,{steps:8});await p.mouse.up();
await sleep(150);console.log('3 logo depois:',(await st()).loaded);await sleep(700);console.log('3 após 400ms:',(await st()).loaded);
// Ver todas
await p.getByRole('button',{name:'Ver todas'}).click();await sleep(1200);console.log('ver todas:',JSON.stringify(await st()));
// 5: cartão Online
await p.locator('.nm-card',{hasText:'Online'}).click();await sleep(1500);console.log('5 online:',JSON.stringify(await st()));
await p.screenshot({path:shots+'c-online.png'});
await p.locator('.nm-card',{hasText:'Total'}).click();await sleep(1200);
// 4: clicar nos grupos até abrir em leque
for(let i=0;i<6;i++){const c=p.locator('.nuvmi-cluster').first();if(!(await c.count()))break;await c.click();await sleep(1100);const s=await st();console.log('4 clique grupo',i,'zoom',s.zoom,'grupos',s.clusters.join(','),'pinos',s.markers.length,'leque',await p.locator('.leaflet-cluster-spider-leg, .nuvmi-marker').count());}
await p.screenshot({path:shots+'c-spider.png'});
// 6: clicar num pino
const pin=p.locator('.nuvmi-marker').first();await pin.click();await sleep(1500);console.log('6 pino:',JSON.stringify(await st()));
await p.screenshot({path:shots+'c-pin.png'});
// 6b: link novo
const p2=await ctx.newPage();await p2.goto(base+'/#/mapa?camera=cam-02');await sleep(2500);
console.log('6b link:',JSON.stringify(await p2.evaluate(()=>({zoom:+document.querySelector('.nm-map').dataset.zoom,panel:document.querySelector('.nm-panel-title')?.textContent,sel:document.querySelectorAll('.nuvmi-marker--selected').length}))));
await p2.screenshot({path:shots+'c-link.png'});
await p2.goto(base+'/#/mapa?cameraId=cam-03');await sleep(2500);console.log('6c legado:',await p2.evaluate(()=>location.hash),await p2.evaluate(()=>document.querySelector('.nm-panel-title')?.textContent));
await p2.close();
// 7: mudar tamanho
await p.setViewportSize({width:1100,height:900});await sleep(800);await p.setViewportSize({width:1440,height:900});await sleep(800);
const gray=await p.evaluate(()=>{const m=document.querySelector('.nm-leaflet').getBoundingClientRect();const tiles=[...document.querySelectorAll('.leaflet-tile')].map(t=>t.getBoundingClientRect());const covered=(x,y)=>tiles.some(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom);return [[m.right-5,m.top+5],[m.right-5,m.bottom-5],[m.left+5,m.bottom-5]].map(([x,y])=>covered(x,y));});
console.log('7 cantos cobertos por azulejo:',gray.join(','));
// 8: aviso sem localização (tira a posição de uma câmera nos dados de exemplo)
await p.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('nuvmi-vision-app'));const s=JSON.parse(localStorage.getItem(k));const c=s.collections.cameras.find(c=>c.id==='cam-04');c.lat=null;c.lng=null;localStorage.setItem(k,JSON.stringify(s));});
await p.goto(base+'/#/mapa');await p.reload();await sleep(2000);
const s8=await st();console.log('8 aviso:',s8.missing);
const ov=await p.evaluate(()=>{const a=document.querySelector('.nm-missing')?.getBoundingClientRect();const z=document.querySelector('.nm-controls').getBoundingClientRect();return a?!(a.right<z.left||a.left>z.right||a.bottom<z.top||a.top>z.bottom):null;});
console.log('8 cobre o zoom?',ov);await p.screenshot({path:shots+'c-missing.png'});
await p.locator('.nm-missing a').click();await sleep(1000);console.log('8 corrigir ->',await p.evaluate(()=>location.hash),await p.locator('.op-missing-filter').count());
await p.screenshot({path:shots+'c-cameras-missing.png'});
console.log('erros:',errs.join('\n'));await b.close();})();
