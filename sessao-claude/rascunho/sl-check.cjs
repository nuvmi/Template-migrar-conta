const {chromium}=require('playwright');
const B='http://localhost:5302/#';const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const scen=process.argv[2]||'basic';
async function ctxFor(b,vp,user){const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(B+'/inicio');await p.waitForTimeout(800);
if(user){await p.evaluate(u=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir solicitações',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},user);}
return {ctx,p,errs};}
const info=p=>p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth}));
const st=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.accessRequests);
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 if(scen==='basic'){
  const {ctx,p,errs}=await ctxFor(b,vp);
  for(const [name,route] of [['lista','/solicitacoes'],['req01','/solicitacoes?pedido=req-01'],['req02','/solicitacoes?pedido=req-02'],['req03','/solicitacoes?pedido=req-03'],['aprov','/solicitacoes?aba=approved&pedido=req-04'],['req05','/solicitacoes?aba=approved&pedido=req-05'],['req08','/solicitacoes?aba=approved&pedido=req-08'],['grant04','/acesso-liberado/req-04'],['grant08','/acesso-liberado/req-08']]){
   await p.goto(B+route);await p.waitForTimeout(700);
   await p.screenshot({path:`${S}sl-${tag}-${name}.png`,fullPage:true});console.log(tag,name,JSON.stringify(await info(p)));}
  await p.goto(B+'/solicitacoes');await p.waitForTimeout(500);
  await p.getByRole('button',{name:'Pedir acesso'}).first().click();await p.waitForTimeout(700);
  await p.screenshot({path:`${S}sl-${tag}-novo.png`,fullPage:false});
  console.log(tag,'errs',JSON.stringify(errs));await ctx.close();
 }
}
await b.close();})();
