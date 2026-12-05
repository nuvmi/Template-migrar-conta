const {chromium}=require('playwright');
const [,,route,sel,out,w]=process.argv;
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:+(w||390),height:844}});const p=await ctx.newPage();
await p.goto('http://localhost:4183/#'+route);await p.waitForTimeout(1200);
const el=await p.$(sel);await el.screenshot({path:'shots/'+out});await b.close();})();
