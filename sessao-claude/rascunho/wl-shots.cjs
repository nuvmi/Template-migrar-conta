const {chromium}=require('playwright');
const users={nuvmi:null,bruno:'usr-06',ana:'usr-02'};
const routes=process.argv[2]?process.argv[2].split(','):['listas-alerta?aba=placas','listas-alerta?aba=caracteristicas','listas-alerta?aba=comportamento','listas-alerta?aba=pessoas','listas-alerta?aba=clones','listas-alerta/novo','listas-alerta/wl-01','listas-alerta/wl-05','listas-alerta/wl-06','listas-alerta/wl-07','listas-alerta/wl-01/editar'];
const who=process.argv[3]?process.argv[3].split(','):Object.keys(users);
(async()=>{const b=await chromium.launch();
for(const u of who) for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();let errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto('http://localhost:4191/#/');await p.waitForTimeout(800);
 if(users[u]){await p.evaluate(id=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:id,reason:'Conferir listas de alerta',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},users[u]);}
 for(const r of routes){errs=[];
  await p.goto('http://localhost:4191/#/'+r);await p.reload();await p.waitForTimeout(1300);
  const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,t:document.querySelector('h1')?.textContent,sx:document.documentElement.scrollWidth-innerWidth}));
  const name=r.replace(/[\/?=]/g,'_');
  await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/wl-${u}-${tag}-${name}.png`,fullPage:true});
  console.log(u,tag,r,JSON.stringify(info),errs.length?errs.join(' | ').slice(0,300):'');
 }
 await ctx.close();}
await b.close();})();
