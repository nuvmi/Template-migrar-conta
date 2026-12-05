const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext();const p=await ctx.newPage();
await p.goto('http://localhost:5193/#/relatorios');await p.waitForTimeout(2500);
const r=await p.evaluate(async(user)=>{
 const out={};
 const s=JSON.parse(localStorage.getItem('nuvmi-vision-app-v3'));
 out.cams=s.collections.cameras.filter(c=>(c.algorithms||[]).some(a=>a.key==='plates'&&a.enabled)).map(c=>[c.id,c.companyId,c.name,c.lat,c.lng,c.status]);
 return out;});
console.log(JSON.stringify(r));await b.close();})();
