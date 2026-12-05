const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
await p.goto('http://localhost:4193/#'+process.argv[2]);await p.waitForTimeout(3000);
console.log(await p.evaluate(()=>{const m=document.querySelector('.nm-map');const c=m.querySelector('canvas');return {w:m.clientWidth,h:m.clientHeight,cw:c&&c.clientWidth,ch:c&&c.clientHeight,nums:[...m.querySelectorAll('.nm-route-num,.nm-heat-spot,.nm-pin,.nm-cluster')].map(e=>e.parentElement.style.left+'|'+e.style.left)}}));
await b.close();})();
