const {chromium}=require('playwright');
const routes=[['org','/organizacao?ponto=pt-01'],['ponto','/organizacao/pontos/pt-01'],['integ','/integracoes'],['whnovo','/integracoes/webhooks/novo'],['whdet','/integracoes/webhooks/wh-portaria'],['chaves','/integracoes/chaves'],['mapa','/mapa'],['clone','/listas-alerta/clones/pc-01'],['calor','/relatorios/mapa-de-calor'],['saude','/saude'],['mov','/relatorios/movimento']];
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();
 for(const [n,r] of routes){ if(tag==='m'&&!['org','mapa','whnovo'].includes(n)) continue;
  await p.goto('http://localhost:4180/#'+r);await p.waitForTimeout(1200);
  await p.screenshot({path:`/tmp/claude-0/s/106239091815/scratchpad/shots9/${tag}-${n}.png`,fullPage:tag==='d'?false:true});}
 await ctx.close();}
await b.close();})();
