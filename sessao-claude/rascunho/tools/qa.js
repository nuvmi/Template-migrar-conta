const {chromium}=require('playwright');
const pages=['index.html','plataforma.html','solucoes.html','solucoes/vms.html','solucoes/lpr-ocr.html','solucoes/reconhecimento-facial.html','solucoes/analytics.html','aplicativo.html','segmentos.html','contato.html','404.html'];
const widths=[1440,768,390];
const out='/tmp/claude-0/s/106239091815/scratchpad/qa';
(async()=>{
 const b=await chromium.launch();
 const report=[];
 for(const w of widths){
  const ctx=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:1});
  for(const p of pages){
   const pg=await ctx.newPage(); const errs=[];
   pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
   pg.on('pageerror',e=>errs.push('pageerror '+e.message));
   pg.on('requestfailed',r=>errs.push('reqfail '+r.url()));
   pg.on('response',r=>{if(r.status()>=400)errs.push(r.status()+' '+r.url())});
   await pg.goto('http://127.0.0.1:5179/'+p,{waitUntil:'networkidle'});
   await pg.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=600){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,30))}window.scrollTo(0,0)});
   await pg.waitForTimeout(300);
   const m=await pg.evaluate((vw)=>{
     const de=document.documentElement;
     const over=[];
     for(const el of document.querySelectorAll('body *')){
       const r=el.getBoundingClientRect(); if(!r.width) continue;
       const cs=getComputedStyle(el); if(cs.visibility==='hidden'||cs.display==='none') continue;
       if(r.right>vw+1||r.left<-1){ if(!el.closest('[aria-hidden=true],.sr-only,.skip-link,dialog')) over.push(el.tagName+'.'+[...el.classList].join('.')+' '+Math.round(r.left)+'..'+Math.round(r.right)); }
     }
     const imgs=[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src);
     const small=[];
     for(const el of document.querySelectorAll('body *')){
       if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())) continue;
       if(el.closest('[aria-hidden=true],.sr-only,.phone-frame,.product-window,.camera-scene,.mosaic,.connection-diagram,.platform-frame,.technical-visual,.event-stack,.timeline,.solution-network')) continue;
       const fs=parseFloat(getComputedStyle(el).fontSize); const r=el.getBoundingClientRect();
       if(fs<12&&r.width) small.push(el.tagName+'.'+el.className+' '+fs+'px "'+el.textContent.trim().slice(0,30)+'"');
     }
     return {sw:de.scrollWidth,cw:de.clientWidth,h:de.scrollHeight,over:[...new Set(over)].slice(0,8),imgs,small:[...new Set(small)].slice(0,8),title:document.title,h1:[...document.querySelectorAll('h1')].map(h=>h.textContent)};
   },w);
   report.push({w,p,...m,errs});
   await pg.screenshot({path:`${out}/${w}-${p.replace('/','_')}.png`,fullPage:true});
   await pg.close();
  }
  await ctx.close();
 }
 await b.close();
 for(const r of report){
  const issues=[];
  if(r.sw>r.cw)issues.push(`ROLAGEM LATERAL ${r.sw}>${r.cw}`);
  if(r.over.length)issues.push('fora da tela: '+r.over.join(' | '));
  if(r.imgs.length)issues.push('img quebrada: '+r.imgs.join(','));
  if(r.small.length)issues.push('texto<12px: '+r.small.join(' | '));
  if(r.errs.length)issues.push('erros: '+r.errs.join(' | '));
  if(r.h1.length!==1)issues.push('h1 count '+r.h1.length);
  console.log(`${r.w} ${r.p} h=${r.h} ${issues.length?'\n   '+issues.join('\n   '):'OK'}`);
 }
})();
