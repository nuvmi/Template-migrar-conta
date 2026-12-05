const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const f of ['index.html','mobile.html']){const p=await b.newPage();await p.goto('file://'+process.argv[2]+'/'+f);await p.waitForTimeout(800);
const r=await p.evaluate(()=>{const N=window.NV;return N?N.pages.map(x=>[x.path,x.title||x.name||'',x.public?'pub':'',Object.keys(x).join(',')]):Object.keys(window).filter(k=>k.length<4)});
console.log(f,r.length);console.log(JSON.stringify(r));await p.close();}
await b.close();})();
