const {chromium}=require('playwright');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1280,height:800}})).newPage();
const warns=[];p.on('console',m=>{if(m.type()==='warning')warns.push(m.text())});
await p.route('http://localhost:5199/**',r=>r.abort());
await p.goto('http://localhost:5196/#/mapa');
for(const t of [500,2000]){await sleep(t);console.log(t,await p.evaluate(()=>({real:document.querySelector('.nm-map').classList.contains('nm-is-real'),canvas:document.querySelectorAll('canvas.leaflet-tile').length,label:!!document.querySelector('.nm-sketch-label')})));}
console.log(warns.filter(w=>w.includes('[mapa]')).join('\n'));
// tema escuro com azulejos
await p.unroute('http://localhost:5199/**');
await b.close();})();
