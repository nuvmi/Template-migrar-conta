// node full.js <base> <out> <w> <rota...> : captura página inteira
const {chromium}=require('playwright');const path=require('path');
const [base,out,w,...routes]=process.argv.slice(2);
(async()=>{const b=await chromium.launch();const mobile=Number(w)<768;
const ctx=await b.newContext({viewport:{width:Number(w),height:mobile?844:900},isMobile:mobile,hasTouch:mobile});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
for(const r of routes){await p.goto(base+'#'+r);await p.waitForTimeout(800);
const f=path.join(out,'full-'+w+'-'+r.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')+'.png');await p.screenshot({path:f,fullPage:true});
const info=await p.evaluate(()=>({scrollX:document.documentElement.scrollWidth>innerWidth,sw:document.documentElement.scrollWidth}));console.log(w,r,JSON.stringify(info));}
if(errs.length)console.log('ERROS',[...new Set(errs)]);await b.close();})();
