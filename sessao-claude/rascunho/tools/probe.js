const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
for(const [w,p,sels] of [[768,'index.html',['.segment-teasers span']],[390,'index.html',['.hero-float strong','.hero-float span','.flow-count']],[1440,'aplicativo.html',['.app-grid-label']],[390,'solucoes.html',['.comparison-wrap']]]){
 const pg=await b.newPage({viewport:{width:w,height:900}});await pg.goto('http://127.0.0.1:5179/'+p);
 for(const s of sels){const r=await pg.$eval(s,el=>{const c=getComputedStyle(el);return {fs:c.fontSize,ff:c.fontFamily.split(',')[0],ox:c.overflowX,hidden:!!el.closest('[aria-hidden=true]'),parent:el.parentElement.className}});console.log(w,p,s,JSON.stringify(r));}
 await pg.close();}
await b.close();})();
