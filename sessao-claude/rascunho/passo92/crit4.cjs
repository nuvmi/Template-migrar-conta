const {chromium}=require('playwright');const base=process.argv[2];const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
const loaded=()=>p.evaluate(()=>document.querySelector('.nm-loaded')?.textContent);
await p.goto(base+'/#/mapa?camera=cam-02');await sleep(2500);await p.locator('.nm-panel .nm-popup-close').click();await sleep(900);
const box=await p.locator('.nm-leaflet').boundingBox();
await p.mouse.move(box.x+100,box.y+box.height-60);await p.mouse.down();await p.mouse.move(box.x+box.width-60,box.y+60,{steps:12});await p.mouse.up();
const t0=Date.now();for(let i=0;i<12;i++){await sleep(250);console.log(Date.now()-t0,'ms',await loaded());}
await b.close();})();
