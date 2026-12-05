const {chromium}=require('playwright');
const base=process.argv[2];const shots='/tmp/claude-0/s/106239091815/scratchpad/p92/shots/';const tag=process.argv[3]||'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const st=async()=>p.evaluate(()=>{const m=document.querySelector('.nm-map');return {zoom:+m.dataset.zoom,real:m.classList.contains('nm-is-real'),markers:document.querySelectorAll('.nuvmi-marker').length,clusters:[...document.querySelectorAll('.nuvmi-cluster')].map(e=>e.textContent.trim().slice(0,2)).join(','),loaded:document.querySelector('.nm-loaded')?.textContent,panel:document.querySelector('.nm-panel-title')?.textContent||null,credit:document.querySelector('.nm-credit')?.textContent||null,imgTiles:document.querySelectorAll('img.leaflet-tile-loaded').length,canvasTiles:document.querySelectorAll('canvas.leaflet-tile').length}});
// link
await p.goto(base+'/#/mapa?camera=cam-02');await sleep(3000);console.log(tag,'link:',JSON.stringify(await st()));
await p.screenshot({path:shots+tag+'link.png'});
// 3: zoom 16 já; arrastar bastante e ver contagem mudar
const box=await p.locator('.nm-leaflet').boundingBox();
const before=(await st()).loaded;
await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2-600,box.y+box.height/2-300,{steps:10});await p.mouse.up();
await sleep(200);const mid=(await st()).loaded;await sleep(700);const after=(await st()).loaded;
console.log(tag,'3 antes',before,'| 200ms',mid,'| 900ms',after);
// 4: duas câmeras no mesmo lugar
await p.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('nuvmi-vision-app'));const s=JSON.parse(localStorage.getItem(k));const a=s.collections.cameras.find(c=>c.id==='cam-01');for(const id of ['cam-05','cam-06']){const c=s.collections.cameras.find(c=>c.id===id);c.lat=a.lat;c.lng=a.lng;}localStorage.setItem(k,JSON.stringify(s));});
await p.goto(base+'/#/mapa');await p.reload();await sleep(2000);
for(let i=0;i<8;i++){const c=p.locator('.nuvmi-cluster').first();if(!(await c.count()))break;await c.click();await sleep(1000);}
const s4=await st();const legs=await p.locator('.leaflet-cluster-spider-leg').count();
console.log(tag,'4 zoom',s4.zoom,'pinos',s4.markers,'grupos',s4.clusters,'pernas do leque',legs);
await p.screenshot({path:shots+tag+'spider.png'});
console.log(tag,'erros:',errs.join('\n'));await b.close();})();
