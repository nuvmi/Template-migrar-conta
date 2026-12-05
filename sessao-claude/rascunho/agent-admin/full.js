const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await c.newPage();
for(const r of process.argv.slice(2)){await p.goto('http://127.0.0.1:5194/#'+r);await p.waitForTimeout(800);
 await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));
 await p.screenshot({path:'agent-admin/full-'+r.replace(/[^a-z0-9]+/gi,'-')+'.png',fullPage:true});}
await b.close();})();
