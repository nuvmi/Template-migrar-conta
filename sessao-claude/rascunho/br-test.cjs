const {chromium}=require('playwright');
const B='http://localhost:5193/#';
const SH='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHUlEQVR4nGNgGAWjYBSMglEwCkbBKBgFo2AUDAMAAhAAAeb2Sx8AAAAASUVORK5CYII=','base64');
const only=process.argv[2];
async function as(p,uid){ if(!uid) return; await p.evaluate(u=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir telas do passo 8',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},uid); await p.reload(); await p.waitForTimeout(900);}
const cases=[
 ['rosto-pessoa',null,'/busca/rosto?pessoa=wl-05',async p=>{await p.fill('#fs-reason','Família pediu ajuda: saber por onde a pessoa passou');await p.getByRole('button',{name:/Buscar nos últimos/}).click();await p.waitForTimeout(900);}],
 ['rosto-pessoa-erro',null,'/busca/rosto?pessoa=wl-05',async p=>{await p.getByRole('button',{name:/Buscar nos últimos/}).click();await p.waitForTimeout(400);}],
 ['rosto-pedido','usr-05','/busca/rosto?pedido=req-04',async p=>{await p.fill('#fs-reason','Pedido da GCM, registro 0815/2026');await p.getByRole('button',{name:/Buscar nos últimos/}).click();await p.waitForTimeout(300);await p.setInputFiles('#fs-photo',{name:'pessoa.png',mimeType:'image/png',buffer:png});await p.waitForTimeout(300);await p.getByRole('button',{name:/Buscar nos últimos/}).click();await p.waitForTimeout(900);}],
 ['rosto-vazio',null,'/busca/rosto',null],
 ['rosto-bruno','usr-06','/busca/rosto?pessoa=wl-05',null],
 ['lista-bruno','usr-06','/listas-alerta/wl-05',null],
 ['lista-dono',null,'/listas-alerta/wl-05',null],
 ['pedido-sofia','usr-05','/solicitacoes?pedido=req-04',null],
 ['pedido-bruno','usr-06','/solicitacoes?pedido=req-04',null],
 ['contagem',null,'/relatorios/contagem?camera=cam-01&linha=per-02',null],
 ['contagem-ana','usr-02','/relatorios/contagem?camera=cam-01',null],
 ['central-helena','usr-08','/relatorios',null],
 ['central-sofia','usr-05','/relatorios',null],
 ['cam04-mov',null,'/cameras/cam-04?aba=movimento',null],
 ['cam03-veic',null,'/cameras/cam-03?aba=movimento',async p=>{await p.getByRole('button',{name:'Veículos'}).click();await p.waitForTimeout(500);}],
 ['cam01-parados',null,'/cameras/cam-01?aba=movimento',async p=>{await p.getByRole('button',{name:'Onde ficam parados'}).click();await p.waitForTimeout(500);}],
 ['empresa-sofia','usr-05','/minha-empresa',async p=>{await p.locator('.br-sensitive-row input').click();await p.waitForTimeout(300);await p.getByRole('button',{name:'Permitir',exact:true}).click();await p.waitForTimeout(700);}],
 ['empresa-bruno','usr-06','/minha-empresa',null],
];
(async()=>{const b=await chromium.launch();
for(const [name,uid,route,act] of cases){ if(only&&!name.startsWith(only)) continue;
 for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
  const ctx=await b.newContext({viewport:vp,acceptDownloads:true});const p=await ctx.newPage();const errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(B+'/');await p.waitForTimeout(700);await as(p,uid);
  await p.goto(B+route);await p.waitForTimeout(1300);
  if(act) { try{await act(p);}catch(e){errs.push('ACT: '+e.message.split('\n')[0]);} }
  await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(150);
  await p.screenshot({path:`${SH}br-${name}-${tag}.png`,fullPage:true});
  const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,h1t:document.querySelector('h1')?.textContent,sx:document.documentElement.scrollWidth>innerWidth,
    face:[...document.querySelectorAll('a,button')].filter(a=>/Onde esta pessoa apareceu|Buscar pessoa por foto/.test(a.textContent)).map(a=>a.textContent),
    err:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent).slice(0,3), cpf:/J\. S\.|nome fict/.test(document.querySelector('main')?.innerText||document.body.innerText)}));
  console.log(name,tag,JSON.stringify(info),errs.length?'ERRS:'+JSON.stringify(errs):'');
  await ctx.close();}}
await b.close();})();
