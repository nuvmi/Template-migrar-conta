const {chromium}=require('playwright');
const B='http://localhost:5302/#';const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
async function ctxFor(b,vp,user){const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(B+'/inicio');await p.waitForTimeout(800);
if(user){await p.evaluate(u=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:u,reason:'Conferir solicitações',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));},user);await p.reload();await p.waitForTimeout(900);}
return {ctx,p,errs};}
const req=(p,id)=>p.evaluate(id=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.accessRequests.find(r=>r.id===id),id);
const toasts=p=>p.evaluate(()=>[...document.querySelectorAll('.toast span')].map(x=>x.textContent));
const info=p=>p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth}));
(async()=>{const b=await chromium.launch();const vps=[['d',{width:1440,height:900}],['m',{width:390,height:844}]];
for(const [tag,vp] of vps){
 // 1. Carlos aprova req-01 (só período, 7 dias) e revoga
 {const {ctx,p,errs}=await ctxFor(b,vp);
  await p.goto(B+'/solicitacoes?pedido=req-01');await p.waitForTimeout(700);
  // recusar sem motivo
  await p.getByRole('button',{name:'Recusar com motivo'}).click();await p.waitForTimeout(300);
  await p.getByRole('button',{name:'Recusar pedido'}).click();await p.waitForTimeout(400);
  const errTxt=await p.textContent('#sl-reject-err');const focused=await p.evaluate(()=>document.activeElement?.id);
  await p.screenshot({path:`${S}sl-${tag}-recusa-vazia.png`});
  console.log(tag,'recusa vazia:',errTxt,focused,(await req(p,'req-01')).status);
  await p.keyboard.press('Escape');await p.waitForTimeout(300);
  const pressed=await p.$$eval('.sl-toggle',bs=>bs.map(b=>b.textContent+':'+b.getAttribute('aria-pressed')));console.log(tag,pressed.join(' | '));
  await p.getByRole('button',{name:'Aprovar com estas condições'}).click();await p.waitForTimeout(800);
  let r=await req(p,'req-01');console.log(tag,'aprovado',r.status,r.decision.granted,r.decision.accessUntil,await toasts(p));
  await p.screenshot({path:`${S}sl-${tag}-aprovado.png`,fullPage:true});
  await p.getByRole('button',{name:'Revogar'}).click();await p.waitForTimeout(300);
  await p.getByRole('button',{name:'Revogar agora'}).click();await p.waitForTimeout(800);
  r=await req(p,'req-01');console.log(tag,'revogado',r.status,!!r.revoked);
  await p.screenshot({path:`${S}sl-${tag}-revogado.png`,fullPage:true});
  console.log(tag,'errs1',JSON.stringify(errs),JSON.stringify(await info(p)));await ctx.close();}
 // 2. só corte
 {const {ctx,p,errs}=await ctxFor(b,vp);
  await p.goto(B+'/solicitacoes?pedido=req-01');await p.waitForTimeout(700);
  await p.getByRole('button',{name:'Enviar só um corte'}).click();await p.waitForTimeout(300);
  await p.getByRole('button',{name:'Gerar e enviar corte'}).click();await p.waitForTimeout(900);
  const r=await req(p,'req-01');console.log(tag,'corte',r.status,r.decision.outcome,r.decision.clipId,await toasts(p));
  await p.screenshot({path:`${S}sl-${tag}-corte.png`,fullPage:true});
  const href=await p.getAttribute('.sl-decision a.link','href');console.log(tag,'link corte',href);
  console.log(tag,'errs2',JSON.stringify(errs));await ctx.close();}
 // 3. Ana
 {const {ctx,p,errs}=await ctxFor(b,vp,'usr-02');
  await p.goto(B+'/solicitacoes');await p.waitForTimeout(900);
  const tabs=await p.$$eval('.sl-tabs .tab',t=>t.map(x=>x.textContent));console.log(tag,'Ana abas',tabs, await p.url());
  await p.goto(B+'/solicitacoes?aba=mine&pedido=req-02');await p.waitForTimeout(700);
  await p.screenshot({path:`${S}sl-${tag}-ana-req02.png`,fullPage:true});
  await p.getByRole('button',{name:'Pedir acesso'}).first().click();await p.waitForTimeout(800);
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(300);
  console.log(tag,'vazio foco',await p.evaluate(()=>document.activeElement?.id),await p.$$eval('.sl-error',e=>e.map(x=>x.textContent)));
  const opts=await p.$$eval('#rq-company option',o=>o.map(x=>x.value+':'+x.textContent));console.log(tag,'empresas',opts.join(', '));
  const target=opts.map(o=>o.split(':')[0]).find(v=>v && v!=='emp-01');
  await p.selectOption('#rq-company',target);await p.waitForTimeout(200);
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(300);
  console.log(tag,'sem câmera foco',await p.evaluate(()=>document.activeElement?.outerHTML.slice(0,80)));
  await p.locator('.sl-camera-pick input').first().check();
  await p.fill('#rq-start','2026-11-30T18:00');await p.fill('#rq-end','2026-11-30T17:00');
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(300);
  console.log(tag,'fim antes',await p.evaluate(()=>document.activeElement?.id),await p.$$eval('.sl-error',e=>e.map(x=>x.textContent)));
  await p.fill('#rq-end','2026-11-30T21:00');
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(300);
  console.log(tag,'motivo',await p.evaluate(()=>document.activeElement?.id));
  await p.fill('#rq-reason','Ocorrência nº 2026/50000, dano ao carro.');
  await p.setInputFiles('#rq-file',{name:'oficio.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(2048)});
  await p.screenshot({path:`${S}sl-${tag}-ana-novo.png`,fullPage:false});
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(900);
  console.log(tag,'enviado',await toasts(p),p.url());
  await p.screenshot({path:`${S}sl-${tag}-ana-enviado.png`,fullPage:true});
  console.log(tag,'errs3',JSON.stringify(errs),JSON.stringify(await info(p)));await ctx.close();}
 // 4. pedir acesso
 {const {ctx,p,errs}=await ctxFor(b,vp);
  await p.goto(B+'/login');await p.waitForTimeout(700);
  await p.screenshot({path:`${S}sl-${tag}-login.png`,fullPage:true});
  console.log(tag,'login link',await p.$$eval('a',a=>a.filter(x=>x.textContent.includes('Pedir acesso')).map(x=>x.getAttribute('href'))));
  await p.fill('input[name=password]','errada');await p.locator('form button[type=submit]').click();await p.waitForTimeout(800);
  console.log(tag,'erro login:',await p.textContent('#login-error'));
  await p.goto(B+'/pedir-acesso');await p.waitForTimeout(700);
  console.log(tag,'pedir',JSON.stringify(await info(p)));
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(200);
  console.log(tag,'vazio',await p.evaluate(()=>document.activeElement?.id),await p.textContent('#ar-error'));
  await p.fill('#ar-name','Teresa Campos');await p.fill('#ar-email','teresa@exemplo.test');await p.fill('#ar-phone','(62) 99999-1234');
  await p.fill('#ar-code','ERRADO-1');await p.fill('#ar-role','Síndica do Bloco C');
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(700);
  console.log(tag,'código errado',await p.textContent('#ar-error'));
  await p.screenshot({path:`${S}sl-${tag}-pedir-erro.png`,fullPage:true});
  await p.fill('#ar-code','oliveiras-2026');
  await p.getByRole('button',{name:'Enviar pedido'}).click();await p.waitForTimeout(700);
  console.log(tag,'ok',await p.textContent('.auth-panel-inner'));
  await p.screenshot({path:`${S}sl-${tag}-pedir-ok.png`,fullPage:true});
  console.log(tag,'errs4',JSON.stringify(errs),JSON.stringify(await info(p)));await ctx.close();}
}
await b.close();})();
