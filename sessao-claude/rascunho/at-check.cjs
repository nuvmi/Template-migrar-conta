const {chromium}=require('playwright');
const K='nuvmi-vision-app-v3', B='http://localhost:5303/#';
const routes=[
 ['usr02-atividade','/usuarios/usr-02?aba=atividade'],
 ['usr03-locked','/usuarios/usr-03',{lock:'usr-03'}],
 ['usr02-suporte','/usuarios/usr-02?aba=suporte'],
 ['cam09-hist','/cameras/cam-09?aba=historico'],
 ['cam01-saude','/cameras/cam-01'],
 ['perfil','/perfil'],
 ['empresa-sofia','/minha-empresa',{as:'usr-05'}],
 ['plano',process.argv[2]||'/planos/novo'],
 ['planos','/planos'],
];
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 for(const [name,route,opt={}] of routes){
  const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(B+'/');await p.waitForTimeout(700);
  if(opt.lock||opt.as){await p.evaluate(([o,K])=>{const s=JSON.parse(localStorage.getItem(K));
    if(o.lock){s.collections.users.find(u=>u.id===o.lock).lockedUntil='2026-12-01T19:15:00.000Z';}
    if(o.as){s.impersonation={userId:o.as,reason:'Conferir configurações da empresa',startedAt:new Date().toISOString()};}
    localStorage.setItem(K,JSON.stringify(s));},[opt,K]);}
  await p.goto(B+route);await p.reload();await p.waitForTimeout(1300);
  const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth,sw:document.documentElement.scrollWidth}));
  await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots/at-${tag}-${name}.png`,fullPage:true});
  console.log(tag,name,JSON.stringify(info),errs.length?JSON.stringify(errs):'');
  await ctx.close();
 }}
await b.close();})();
