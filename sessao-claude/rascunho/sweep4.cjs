const {chromium}=require('playwright');const fs=require('fs');
const routes=fs.readFileSync(process.argv[2],'utf8').trim().split('\n');
(async()=>{const b=await chromium.launch();const bad=[];
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();let errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 for(const r of routes){errs=[];await p.goto('http://localhost:4180/#'+r);await p.waitForTimeout(450);
  const i=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth+1}));
  if(i.h1!==1||i.sx||errs.length) bad.push([tag,r,JSON.stringify(i),errs.slice(0,2).join(' | ')].join(' '));}
 await ctx.close();}
console.log(bad.length?bad.join('\n'):'tudo ok');await b.close();})();
