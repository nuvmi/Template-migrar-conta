const {chromium}=require('playwright');
const B='http://localhost:4183/#';const D='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const routes=[['cam09','/cameras/cam-09'],['cam05','/cameras/cam-05'],['cam12','/cameras/cam-12'],['cam09-int','/cameras/cam-09?aba=inteligencia'],['cam09-hist','/cameras/cam-09?aba=historico'],['cam12-hist','/cameras/cam-12?aba=historico'],['empresa','/minha-empresa?empresa=emp-02'],['sol','/solicitacoes?pedido=req-09'],['cam09-cfg','/cameras/cam-09?aba=configuracao']];
const only=process.argv[2];
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
for(const [name,r] of routes){ if(only&&!name.startsWith(only))continue;
 await p.goto(B+r);await p.waitForTimeout(1200);
 const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth}));
 await p.screenshot({path:`${D}hc-${name}-${tag}.png`,fullPage:true});
 console.log(tag,name,JSON.stringify(info),errs.splice(0).join(' | '));}
await ctx.close();}
await b.close();})();
