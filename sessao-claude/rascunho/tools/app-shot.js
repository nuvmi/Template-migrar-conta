// node app-shot.js <url-base> <saída> <rota> [rota...]  -> captura 1440 e 390
const {chromium}=require('playwright');const path=require('path');
const [base,out,...routes]=process.argv.slice(2);
(async()=>{const b=await chromium.launch();
for(const [tag,vp,mobile] of [['web',{width:1440,height:900},false],['mobile',{width:390,height:844},true]]){
 const ctx=await b.newContext({viewport:vp,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 for(const r of routes){await p.goto(base+'#'+r);await p.waitForTimeout(900);
  const f=path.join(out,tag+'-'+(r.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')||'raiz')+'.png');await p.screenshot({path:f});
  const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,scrollX:document.documentElement.scrollWidth>innerWidth,title:document.title}));
  console.log(tag,r,JSON.stringify(info));}
 if(errs.length)console.log(tag,'ERROS:',[...new Set(errs)].slice(0,8));await ctx.close();}
await b.close();})();
