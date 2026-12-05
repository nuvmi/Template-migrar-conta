const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const U='http://localhost:5301/#/auditoria';
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
  const ctx=await b.newContext({viewport:vp,acceptDownloads:true});const p=await ctx.newPage();const errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  const info=async()=>p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth,rows:document.querySelectorAll('.sv-row,.sv-card-item').length}));
  await p.goto(U);await p.waitForTimeout(1500);
  await p.screenshot({path:S+`sv-${tag}-lista.png`,fullPage:true});
  console.log(tag,'lista',JSON.stringify(await info()));
  await p.goto(U+'?registro=aud-33');await p.waitForTimeout(1500);
  await p.screenshot({path:S+`sv-${tag}-aud33.png`,fullPage:tag==='m'});
  const det=await p.locator('.sv-detail').innerText().catch(()=>'-');console.log(tag,'detail:',det.slice(0,400).replace(/\n/g,' | '));
  await p.getByRole('button',{name:'Desfazer alteração'}).click();await p.waitForTimeout(300);
  await p.locator('.modal-footer').getByRole('button',{name:'Desfazer'}).click();await p.waitForTimeout(1200);
  console.log(tag,'toast:',await p.locator('.toast').allInnerTexts(),'url',p.url());
  await p.screenshot({path:S+`sv-${tag}-undo.png`,fullPage:tag==='m'});
  // sessão
  await p.goto(U+'?registro=aud-33');await p.waitForTimeout(1000);
  await p.locator('.sv-detail .sv-linkish').click();await p.waitForTimeout(800);
  console.log(tag,'sessao url',p.url(),JSON.stringify(await info()));
  await p.screenshot({path:S+`sv-${tag}-sessao.png`,fullPage:tag==='m'});
  if(tag==='d'){
    await p.goto(U);await p.waitForTimeout(1000);
    await p.getByRole('button',{name:/Exportar/}).click();
    const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('menuitem',{name:/Planilha/}).click()]);
    console.log('download',dl.suggestedFilename());await p.waitForTimeout(500);
    console.log('toast:',await p.locator('.toast').allInnerTexts());
    // busca
    await p.fill('.sv-search input','ana');await p.waitForTimeout(500);
    await p.screenshot({path:S+`sv-d-sugest.png`});
    await p.locator('.sv-suggest li').first().click();await p.waitForTimeout(500);
    console.log('pick url',p.url());
  }
  // resolver aviso
  await p.goto(U);await p.waitForTimeout(1200);
  await p.screenshot({path:S+`sv-${tag}-top.png`});
  await p.locator('.sv-stat').nth(3).click();await p.waitForTimeout(800);
  await p.screenshot({path:S+`sv-${tag}-painel.png`});
  await p.locator('.sv-alert-open').first().getByRole('button',{name:'Resolver'}).click();await p.waitForTimeout(300);
  await p.screenshot({path:S+`sv-${tag}-resolver.png`});
  await p.fill('.modal textarea','Confirmado com a pessoa por telefone.');
  await p.locator('.modal-footer').getByRole('button',{name:'Resolver'}).click();await p.waitForTimeout(1000);
  const st=await p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.securityAlerts.map(a=>a.id+':'+a.status).join(','));
  console.log(tag,'alerts',st);
  await p.screenshot({path:S+`sv-${tag}-avisos.png`,fullPage:true});
  // Bruno
  await p.evaluate(()=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:'usr-06',reason:'Conferir',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));});
  await p.goto(U+'?periodo=30d');await p.reload();await p.waitForTimeout(1500);
  const actors=await p.evaluate(()=>[...new Set([...document.querySelectorAll('.sv-who strong,.sv-card-who strong')].map(x=>x.textContent))]);
  console.log(tag,'bruno actors',actors,JSON.stringify(await info()));
  await p.screenshot({path:S+`sv-${tag}-bruno.png`,fullPage:true});
  console.log(tag,'errs',errs);await ctx.close();}
await b.close();})();
