const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:4174/#/minha-empresa');await p.waitForTimeout(900);
await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/me-${tag}-carlos.png`,fullPage:true});
await p.evaluate(()=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:'usr-05',reason:'Conferir configurações da empresa',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));});
await p.reload();await p.waitForTimeout(1200);
const nav=await p.evaluate(()=>[...document.querySelectorAll('a')].some(a=>a.getAttribute('href')==='#/minha-empresa'));
// mudar conta e salvar
await p.fill('input[name=account]','0555');await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(500);
const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.companies.find(c=>c.id==='emp-02').monitoring);
await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/me-${tag}-sofia.png`,fullPage:true});
const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth}));
console.log(tag,JSON.stringify({nav,saved,info,errs}));await ctx.close();}
await b.close();})();
