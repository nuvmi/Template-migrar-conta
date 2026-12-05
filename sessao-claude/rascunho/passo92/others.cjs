const {chromium}=require('playwright');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const base=process.argv[2];const routes=process.argv[3].split(',');const shots='/tmp/claude-0/s/106239091815/scratchpad/p92/shots/';
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){const p=await (await b.newContext({viewport:vp})).newPage();
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
for(const r of routes){await p.goto(base+'/#'+r);await sleep(2200);
 const i=await p.evaluate(()=>({maps:document.querySelectorAll('.nm-map').length,markers:document.querySelectorAll('.nuvmi-marker').length,clusters:document.querySelectorAll('.nuvmi-cluster').length,sx:document.documentElement.scrollWidth>innerWidth+1}));
 console.log(tag,r,JSON.stringify(i));
 const m=p.locator('.nm-map').first();if(await m.count()){await m.scrollIntoViewIfNeeded();await sleep(300);await p.screenshot({path:shots+'o-'+tag+'-'+r.replace(/[^a-z0-9]+/gi,'_')+'.png'});}}
console.log(tag,'erros:',errs.join(' | '));}
await b.close();})();
