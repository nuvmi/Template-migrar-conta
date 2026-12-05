const {chromium}=require('playwright');const out=process.argv[2];const B='http://127.0.0.1:5195/';
(async()=>{const b=await chromium.launch();const errs=[];
 const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(B+'#/dashboard');await p.waitForTimeout(800);await p.screenshot({path:out+'/1-dashboard.png'});
 // abrir Inteligência e Plataforma
 await p.click('button.nav-group-toggle:has-text("Inteligência")');await p.click('button.nav-group-toggle:has-text("Plataforma")');
 await p.waitForTimeout(300);await p.screenshot({path:out+'/2-abertos.png'});
 // fechar Ocorrências -> contador no título
 await p.click('button.nav-group-toggle:has-text("Ocorrências")');await p.waitForTimeout(200);
 console.log('contador no grupo fechado:',await p.locator('button.nav-group-toggle:has-text("Ocorrências") .nav-count').count());
 // ir para integradores
 await p.click('a.nav-item:has-text("Integradores")');await p.waitForTimeout(600);await p.screenshot({path:out+'/3-integradores.png'});
 console.log('h1:',await p.locator('h1').innerText());
 // perfis: item ativo correto
 await p.goto(B+'#/usuarios/perfis');await p.waitForTimeout(600);
 console.log('ativo em /usuarios/perfis:',await p.locator('.nav-item.active').allInnerTexts());
 await p.goto(B+'#/facial/pessoas');await p.waitForTimeout(600);
 console.log('ativo em /facial/pessoas:',await p.locator('.nav-item.active').allInnerTexts());
 await p.goto(B+'#/alertas/evt-001');await p.waitForTimeout(600);
 console.log('ativo em /alertas/evt-001:',await p.locator('.nav-item.active').allInnerTexts());
 // recarregar: grupos lembrados
 await p.reload();await p.waitForTimeout(600);
 console.log('abertos após recarregar:',await p.locator('.nav-collapsible.is-open .nav-group-text').allInnerTexts());
 // menu da conta
 await p.click('.topbar-profile');await p.waitForTimeout(200);await p.screenshot({path:out+'/4-conta.png'});
 await p.keyboard.press('Escape');console.log('popover após Esc:',await p.locator('.account-popover').count());
 // celular
 const m=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const q=await m.newPage();
 q.on('pageerror',e=>errs.push(e.message));
 await q.goto(B+'#/mais');await q.waitForTimeout(800);await q.screenshot({path:out+'/5-mais.png',fullPage:true});
 console.log('erros:',errs);await b.close();})();
