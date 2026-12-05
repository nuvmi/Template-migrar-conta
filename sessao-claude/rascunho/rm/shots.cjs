const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const KEY='nuvmi-vision-app-v3';
const pages=[
 ['heat-nuvmi','/relatorios/mapa-de-calor',null],
 ['heat-bruno','/relatorios/mapa-de-calor','usr-06'],
 ['heat-sofia','/relatorios/mapa-de-calor','usr-05'],
 ['fix-nuvmi','/relatorios/leituras-para-corrigir',null],
 ['fix-ana','/relatorios/leituras-para-corrigir','usr-02'],
 ['ocr','/ocr-lpr?de=2026-12-01T17:00:00.000Z&ate=2026-12-01T18:00:00.000Z&cameras=cam-01,cam-05',null],
];
const only=process.argv[2];
(async()=>{const b=await chromium.launch();
for(const [name,route,user] of pages){ if(only&&!name.startsWith(only))continue;
for(const [tag,vp] of [['1440',{width:1440,height:900}],['390',{width:390,height:844}]]){
const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:5193/#/');await p.waitForTimeout(1200);
if(user){await p.evaluate(([k,u])=>{const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir relatórios de placas',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},[KEY,user]);}
await p.goto('http://localhost:5193/#'+route);await p.reload();await p.waitForTimeout(2500);
await p.screenshot({path:`${S}rm-${name}-${tag}.png`,fullPage:true});
const info=await p.evaluate(()=>({h1:[...document.querySelectorAll('h1')].map(h=>h.textContent),sx:document.documentElement.scrollWidth-innerWidth}));
console.log(name,tag,JSON.stringify(info),errs.slice(0,5).join(' | '));await ctx.close();}}
await b.close();})();
