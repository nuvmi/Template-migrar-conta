const {chromium}=require('playwright');
const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
const B='http://localhost:5192/#';
async function check(p,errs,label){const info=await p.evaluate(()=>({h1:document.querySelectorAll('h1').length,sx:document.documentElement.scrollWidth>innerWidth,sw:document.documentElement.scrollWidth}));console.log(label,JSON.stringify(info),errs.length?errs:'');}
(async()=>{const b=await chromium.launch();
for(const [tag,vp] of [['d',{width:1440,height:900}],['m',{width:390,height:844}]]){
 const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(B+'/relatorios/andaram-juntos');await p.waitForTimeout(1500);
 const co=await p.$('#ri-company'); if(co){await p.selectOption('#ri-company','emp-01');await p.waitForTimeout(800);}
 await p.fill('#ri-plate','abc1d23');
 await p.getByRole('button',{name:'Pesquisar',exact:true}).click();await p.waitForTimeout(400);
 console.log('err-sem-motivo',await p.textContent('#ri-reason-error').catch(()=>null));
 await p.screenshot({path:S+`ri-convoy-form-${tag}.png`,fullPage:true});
 await p.selectOption('#ri-reason-kind','authority');await p.fill('#ri-reason-text','Ofício da Polícia Civil nº 123/2026 (furto do SUV)');
 await p.getByRole('button',{name:'Pesquisar',exact:true}).click();await p.waitForTimeout(1200);
 await check(p,errs,tag+' convoy');
 await p.screenshot({path:S+`ri-convoy-${tag}.png`,fullPage:true});
 const rows=await p.$$eval('.ri-table tbody tr',trs=>trs.map(t=>t.innerText.replace(/\s+/g,' ').slice(0,120)));console.log(rows);
 await p.click('.ri-table tbody tr:first-child .ri-plate-btn');await p.waitForTimeout(500);
 await p.screenshot({path:S+`ri-convoy-detail-${tag}.png`});
 if(tag==='d'){const btn=p.getByRole('button',{name:/Ver os \d+ vídeos/});console.log('btn',await btn.textContent());await btn.click();await p.waitForTimeout(1500);
   const toast=await p.$$eval('.toast',t=>t.map(x=>x.innerText));console.log('toast',toast);
   const n=await p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.clips.filter(c=>c.name.startsWith('Andaram')).map(c=>c.name+' '+c.start+' '+c.end));console.log(n.length,n.slice(0,2));
   await p.screenshot({path:S+`ri-convoy-detail-after-${tag}.png`});
   await p.keyboard.press('Escape');await p.waitForTimeout(300);
   await p.click('.ri-switch input');await p.waitForTimeout(1000);
   console.log('hide',await p.$$eval('.ri-table tbody tr',trs=>trs.length));
   const audit=await p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.audit.filter(a=>a.action==='report.search').map(a=>a.text+' | '+a.reason));console.log(audit.slice(0,3));
 }
 // mesmos pontos
 await p.goto(B+'/relatorios/mesmos-pontos');await p.waitForTimeout(1200);
 if(await p.$('#ri-company')){await p.selectOption('#ri-company','emp-01');await p.waitForTimeout(800);}
 await p.getByRole('button',{name:'Adicionar trecho'}).click();
 const keys=await p.$$eval('.ri-segment select',s=>s.map(x=>x.id.replace('ri-seg-cam-','')));
 const segs=[['cam-01','14:45','14:55'],['cam-02','15:00','15:10'],['cam-05','15:30','15:40']];
 for(let i=0;i<3;i++){await p.selectOption('#ri-seg-cam-'+keys[i],segs[i][0]);await p.fill('#ri-seg-day-'+keys[i],'2026-12-01');await p.fill('#ri-seg-start-'+keys[i],segs[i][1]);await p.fill('#ri-seg-end-'+keys[i],segs[i][2]);}
 await p.selectOption('#ri-reason-kind','event');await p.waitForTimeout(200);
 const evs=await p.$$eval('#ri-reason-event option',o=>o.map(x=>x.value).filter(Boolean));
 if(evs[0]) await p.selectOption('#ri-reason-event',evs[0]); else await p.fill('#ri-reason-text','Furto na garagem');
 await p.getByRole('button',{name:'Pesquisar',exact:true}).click();await p.waitForTimeout(1200);
 await check(p,errs,tag+' same');
 console.log(await p.$$eval('.ri-sp-table tbody tr',trs=>trs.slice(0,4).map(t=>t.innerText.replace(/\s+/g,' '))));
 await p.screenshot({path:S+`ri-same-${tag}.png`,fullPage:true});
 await p.selectOption('#ri-min-seg','2');await p.getByRole('button',{name:'Pesquisar',exact:true}).click();await p.waitForTimeout(1000);
 console.log('2de3',await p.$$eval('.ri-sp-table tbody tr',trs=>trs.length));
 // Ana sem permissão
 await p.evaluate(()=>{const k='nuvmi-vision-app-v3';const s=JSON.parse(localStorage.getItem(k));s.impersonation={userId:'usr-02',reason:'Conferir permissões',startedAt:new Date().toISOString()};localStorage.setItem(k,JSON.stringify(s));});
 await p.goto(B+'/relatorios/andaram-juntos');await p.reload();await p.waitForTimeout(1500);
 await check(p,errs,tag+' ana');
 await p.screenshot({path:S+`ri-ana-${tag}.png`,fullPage:true});
 await ctx.close();}
await b.close();})();
