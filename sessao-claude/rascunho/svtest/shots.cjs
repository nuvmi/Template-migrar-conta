const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';const B='http://localhost:4182/#';
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const check=async(name)=>{const i=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth,url:location.hash}));console.log(tag,name,JSON.stringify(i));await p.screenshot({path:`${S}sv-${tag}-${name}.png`,fullPage:true});};
 const go=async(r,name)=>{await p.goto(B+r);await p.waitForTimeout(1000);await check(name);};
 await go('/servidores','lista');
 const txt=await p.evaluate(()=>document.querySelector('.sv-grid').innerText);console.log(tag,'zero%?',/\b0%/.test(txt), txt.includes('Sem dados há'), txt.includes('Disco cheio em ~'));
 await go('/servidores/srv-go-01','go01-geral');
 await go('/servidores/srv-go-01?aba=disco','go01-disco');
 await go('/servidores/srv-go-01?aba=cameras','go01-cameras');
 await go('/servidores/srv-sp-01','sp01-geral');
 await go('/servidores/srv-sp-02?aba=servicos','sp02-servicos');
 if(tag==='d'){
  // mover câmera
  await p.goto(B+'/servidores/srv-go-01?aba=cameras');await p.waitForTimeout(900);
  const btn=p.getByRole('button',{name:/para outro servidor/}).first();
  if(await btn.count()){await btn.click();await p.waitForTimeout(400);await p.screenshot({path:`${S}sv-d-mover.png`});await p.getByRole('button',{name:'Mover câmera'}).click();await p.waitForTimeout(700);console.log('toast',await p.evaluate(()=>document.querySelector('.toast-stack')?.innerText));}
  // simular
  await p.goto(B+'/servidores/srv-go-02');await p.waitForTimeout(800);
  await p.getByRole('button',{name:/Simular: servidor sem dados/}).click();await p.waitForTimeout(800);await check('go02-simulado');
  await p.getByRole('button',{name:/voltar/}).click();await p.waitForTimeout(800);console.log('back',await p.evaluate(()=>document.querySelector('.eyebrow')?.innerText));
 }
 await go('/servidor','legacy-servidor');await go('/armazenamento','legacy-arm');
 // parceiro rev-02
 await p.evaluate(()=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));const u=s.collections.users.find(x=>x.id==='usr-07');u.resellerId='rev-02';s.impersonation={userId:'usr-07',reason:'Conferir servidores do parceiro',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));});
 await p.reload();await p.waitForTimeout(600);await go('/servidores','parceiro-lista');
 console.log(tag,'parceiro cards',await p.evaluate(()=>[...document.querySelectorAll('.sv-card h2')].map(h=>h.innerText)));
 await go('/servidores/srv-go-01','parceiro-go01');
 await go('/servidores/srv-sp-02?aba=cameras','parceiro-sp02-cameras');
 console.log(tag,'move btn',await p.getByRole('button',{name:/para outro servidor/}).count());
 await go('/servidores/srv-sp-02?aba=disco','parceiro-sp02-disco');
 await go('/armazenamento','parceiro-legacy');
 // cliente
 await p.evaluate(()=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:'usr-05',reason:'Conferir',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));});
 await p.reload();await p.waitForTimeout(600);await go('/armazenamento','cliente-legacy');
 console.log(tag,'errs',JSON.stringify(errs));await ctx.close();}
await b.close();})();
