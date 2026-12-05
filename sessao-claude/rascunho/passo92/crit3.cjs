const {chromium}=require('playwright');
const base=process.argv[2];const shots='/tmp/claude-0/s/106239091815/scratchpad/p92/shots/';const tag=process.argv[3]||'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const st=async()=>p.evaluate(()=>({zoom:+document.querySelector('.nm-map').dataset.zoom,markers:[...document.querySelectorAll('.nuvmi-marker')].map(e=>{const r=e.getBoundingClientRect();return Math.round(r.x)+','+Math.round(r.y)}),clusters:[...document.querySelectorAll('.nuvmi-cluster')].map(e=>e.querySelector('[aria-hidden]').textContent).join(','),loaded:document.querySelector('.nm-loaded')?.textContent,pane:document.querySelector('.leaflet-map-pane').style.transform}));
await p.goto(base+'/#/mapa?camera=cam-02');await sleep(2500);await p.locator('.nm-panel .nm-popup-close').click();await sleep(900);const a=await st();
const box=await p.locator('.nm-leaflet').boundingBox();
await p.mouse.move(box.x+100,box.y+box.height-60);await p.mouse.down();await p.mouse.move(box.x+box.width-60,box.y+60,{steps:12});await p.mouse.up();
await sleep(150);const m=await st();await sleep(800);const z=await st();
console.log(tag,'3 zoom',a.zoom,'antes:',a.loaded,'| 150ms:',m.loaded,'| 950ms:',z.loaded,'| pane',a.pane,'->',z.pane);
// 4: 3 câmeras no mesmo lugar
await p.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('nuvmi-vision-app'));const s=JSON.parse(localStorage.getItem(k));const a=s.collections.cameras.find(c=>c.id==='cam-07');for(const id of ['cam-05','cam-06']){const c=s.collections.cameras.find(c=>c.id===id);c.lat=a.lat;c.lng=a.lng;}localStorage.setItem(k,JSON.stringify(s));});
await p.goto(base+'/#/mapa?camera=cam-07');await p.reload();await sleep(2500);
await p.locator('.nm-panel .nm-popup-close').click();await sleep(1200);
let s=await st();console.log(tag,'4 antes: zoom',s.zoom,'grupos',s.clusters,'pinos',s.markers.length);
for(let i=0;i<5;i++){
  const near=p.locator('.nuvmi-cluster');if(!(await near.count()))break;await near.first().click();await sleep(1200);s=await st();console.log(tag,'4 clique',i,'zoom',s.zoom,'grupos',s.clusters,'pinos',s.markers.join(' '));}
await p.screenshot({path:shots+tag+'spider.png'});
console.log(tag,'erros:',errs.join('\n'));await b.close();})();
