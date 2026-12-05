// node capture.js <dist> <saída>
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const [dist,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const targets={'index.html':{viewport:{width:1440,height:900},tag:'web'},'mobile.html':{viewport:{width:390,height:844},tag:'mobile',isMobile:true,hasTouch:true}};
(async()=>{const b=await chromium.launch();const manifest=[];
for(const [file,cfg] of Object.entries(targets)){
  const ctx=await b.newContext({viewport:cfg.viewport,deviceScaleFactor:1,isMobile:!!cfg.isMobile,hasTouch:!!cfg.hasTouch,reducedMotion:'reduce'});
  const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const url='file://'+path.join(dist,file);
  await p.goto(url+'#/dashboard');await p.waitForTimeout(600);
  const pages=await p.evaluate(()=>NV.pages.map(x=>({path:x.path,title:x.title,section:x.section||''})));
  let i=0;
  for(const pg of pages){
    let route=pg.path;
    if(route.includes(':id')){
      const base=route.split('/:id')[0];
      await p.goto(url+'#'+base);await p.waitForTimeout(400);
      let id=await p.evaluate(base=>{const re=new RegExp('^#'+base.replace(/[/]/g,'\\/')+'\\/([^/?#]+)$');
        for(const a of document.querySelectorAll('a[href^="#/"]')){const m=a.getAttribute('href').match(re);if(m&&!['nova','novo','perfis','pessoas','configuracao'].includes(m[1]))return m[1];}
        const ids=[];for(const el of document.querySelectorAll('[data-id],[data-href],[onclick]')){const h=el.getAttribute('data-href')||'';const m=h.match(re);if(m)return m[1];}
        return null;},route.startsWith('/ia-telefonica/chamadas')?'/ia-telefonica/chamadas':base);
      if(!id&&route.startsWith('/ia-telefonica/chamadas'))id='call-01';
      if(!id){console.log('sem id',file,route);manifest.push({...pg,tag:cfg.tag,missing:true});continue;}
      route=route.replace(':id',id);
    }
    await p.goto(url+'#'+route);await p.waitForTimeout(700);
    await p.evaluate(()=>window.scrollTo(0,0));
    const name=String(++i).padStart(2,'0')+'-'+(pg.path.replace(/^\//,'').replace(/[/:]+/g,'-')||'raiz')+'.jpg';
    await p.screenshot({path:path.join(out,cfg.tag,name),type:'jpeg',quality:80});
    const actual=await p.evaluate(()=>location.hash);
    manifest.push({...pg,tag:cfg.tag,route,actual,file:cfg.tag+'/'+name});
  }
  if(errors.length)console.log(file,'erros',errors.slice(0,5));
  await ctx.close();}
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,1));await b.close();})();
