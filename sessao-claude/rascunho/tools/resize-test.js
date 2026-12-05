const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
for (const [route, sel] of [['/usuarios/novo','#name, input[id$=name]'],['/empresas/nova','input[name=name]'],['/revendas/nova','input[name=name]']]) {
 await p.setViewportSize({width:1440,height:900});await p.goto('http://127.0.0.1:5181/#'+route);await p.waitForTimeout(700);
 const f=p.locator(sel).first(); if(!await f.count()){console.log(route,'campo não encontrado');continue}
 await f.fill('Teste de rotação');
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(500);
 const v1=await p.locator(sel).first().inputValue().catch(()=>'(sem campo)');
 await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(500);
 const v2=await p.locator(sel).first().inputValue().catch(()=>'(sem campo)');
 console.log(route,'celular:',v1,'| computador de novo:',v2);
}
console.log('erros',errs);await b.close();})();
