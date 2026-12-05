// Teste de cliques: revenda -> plano -> empresa com plano e unidade -> suspender/reativar -> excluir plano em uso (bloqueado).
const {chromium}=require('playwright');
const base=process.argv[2]||'http://127.0.0.1:5196/';
const ok=(c,m)=>{if(!c)throw new Error('FALHOU: '+m);console.log('ok -',m);};
(async()=>{
 const b=await chromium.launch();
 for (const [w,h] of [[1440,900],[390,844]]) {
 const ctx=await b.newContext({viewport:{width:w,height:h},isMobile:w<768,hasTouch:w<768});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 console.log('== largura',w);
 await p.goto(base+'#/revendas/nova');
 await p.fill('[name=name]','Revenda Teste Norte');
 await p.fill('[name=legalName]','Revenda Teste Norte Ltda. (exemplo)');
 await p.fill('[name=document]','00.000.000/0999-00');
 await p.fill('[name=contact]','Contato Teste');
 await p.fill('[name=email]','email-invalido');
 await p.click('button:has-text("Criar revenda")');
 ok(await p.locator('.toast:has-text("e-mail válido")').count()>0,'valida e-mail');
 await p.fill('[name=email]','norte@exemplo.test');
 await p.fill('[name=document]','00.000.000/0101-00');
 await p.click('button:has-text("Criar revenda")');
 ok(await p.locator('.toast:has-text("CNPJ")').count()>0,'CNPJ repetido recusado');
 await p.fill('[name=document]','00.000.000/0999-00');
 await p.fill('[name=watermark]','{nome} · {email}');
 ok((await p.textContent('.pl-watermark-preview')).includes('usuario@exemplo.test'),'prévia da marca d\'água');
 await p.fill('[name=limitCameras]','30');
 await p.click('button:has-text("Criar revenda")');
 await p.waitForURL(/#\/revendas\/rev-/);
 const revUrl=p.url(); const revId=revUrl.split('/revendas/')[1].split('?')[0];
 ok(await p.locator('h1:has-text("Revenda Teste Norte")').waitFor().then(()=>true),'revenda criada '+revId);

 await p.goto(base+'#/revendas/'+revId+'?aba=planos');
 await p.locator('a:has-text("Novo plano")').first().click();
 await p.fill('[name=name]','Básico Norte');
 await p.fill('[name=price]','129,90');
 await p.fill('[name=maxCameras]','50');
 await p.click('button:has-text("Criar plano")');
 ok(await p.locator('.toast:has-text("limite contratado")').count()>0,'plano não passa do limite da revenda');
 await p.fill('[name=maxCameras]','10');
 await p.click('button:has-text("Criar plano")');
 await p.waitForURL(/aba=planos/);
 ok(await p.locator('text=Básico Norte').first().waitFor().then(()=>true),'plano criado e listado na revenda');

 await p.goto(base+'#/revendas/'+revId+'?aba=carteira');
 await p.click('a:has-text("Nova empresa")');
 await p.waitForURL(/empresas\/nova\?revenda=/);
 await p.locator('[name=resellerId]').waitFor();ok(await p.locator('[name=resellerId]').inputValue()===revId,'revenda pré-preenchida');
 const planOptions=await p.locator('[name=planId] option').allTextContents();
 ok(planOptions.length===2 && planOptions[1].includes('Básico Norte'),'plano filtrado pela revenda: '+planOptions.join(' | '));
 await p.selectOption('[name=type]','residencial');
 ok((await p.textContent('label[for=f-document]')).includes('CPF'),'rótulo CPF para residencial');
 await p.selectOption('[name=type]','condominio');
 await p.fill('[name=name]','Condomínio Teste Norte');
 await p.fill('[name=document]','00.000.000/0001-00');
 await p.fill('[name=contact]','Síndico Teste');
 await p.fill('[name=email]','condominio@exemplo.test');
 await p.selectOption('[name=planId]',{index:1});
 await p.fill('[name=newUnit]','Portaria');
 await p.click('button:has-text("Adicionar unidade")');
 ok(await p.locator('.pl-unit-row').count()===2,'unidade adicionada');
 await p.click('button:has-text("Criar empresa")');
 ok(await p.locator('.toast:has-text("Já existe uma empresa")').count()>0,'documento repetido recusado');
 await p.fill('[name=document]','00.000.000/0998-00');
 await p.click('button:has-text("Criar empresa")');
 await p.waitForURL(/#\/empresas\/emp-/);
 const empId=p.url().split('/empresas/')[1].split('?')[0];
 ok(await p.locator('h1:has-text("Condomínio Teste Norte")').waitFor().then(()=>true),'empresa criada '+empId);
 ok(await p.locator('text=0 de 10 câmeras do plano').first().waitFor().then(()=>true),'uso do plano calculado');

 await p.click('button:has-text("Suspender empresa")');
 await p.click('.modal-footer button:has-text("Suspender empresa")');
 await p.waitForSelector('.page-header .badge:has-text("Suspensa")');
 ok(true,'empresa suspensa');
 await p.click('button:has-text("Reativar empresa")');
 await p.click('.modal-footer button:has-text("Reativar empresa")');
 await p.waitForSelector('.page-header .badge:has-text("Em avaliação")');
 ok(true,'reativada no status anterior (Em avaliação)');

 await p.goto(base+'#/empresas/'+empId+'?aba=unidades');
 ok(await p.locator('td:has-text("Portaria")').first().waitFor().then(()=>true),'unidade aparece na ficha');
 await p.goto(base+'#/revendas/'+revId+'?aba=carteira');
 ok(await p.locator('text=Condomínio Teste Norte').first().waitFor().then(()=>true),'empresa na carteira da revenda');

 await p.goto(base+'#/empresas/'+empId);
 await p.click('a:has-text("Ver plano")');
 await p.click('button:has-text("Excluir plano")');
 await p.waitForTimeout(200);ok(await p.locator('.modal h2:has-text("Este plano está em uso")').count()===1,'exclusão de plano em uso bloqueada');
 await p.click('.modal-footer button:has-text("Entendi")');
 await p.locator('.pl-switch input').uncheck();
 await p.click('button:has-text("Salvar plano")');
 await p.waitForTimeout(200);ok(await p.locator('.modal h2:has-text("Desativar plano em uso")').count()===1,'aviso ao desativar plano em uso');
 await p.click('.modal-footer button:has-text("Cancelar")');

 await p.goto(base+'#/planos/novo?revenda='+revId);
 await p.fill('[name=name]','Plano Descartável');
 await p.fill('[name=price]','10');
 await p.click('button:has-text("Criar plano")');
 await p.waitForURL(/#\/planos\?revenda=/);
 await p.click('a[aria-label="Editar plano Plano Descartável"]');
 await p.click('button:has-text("Excluir plano")');
 await p.click('.modal-footer button:has-text("Excluir plano")');
 await p.waitForURL(/#\/planos$/);await p.waitForTimeout(300);
 ok(await p.locator('text=Plano Descartável').count()===0,'plano sem uso excluído');
 const scroll=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 ok(!scroll,'sem rolagem horizontal');
 ok(errs.length===0,'sem erros no console '+errs.join(';'));
 await ctx.close();}
 await b.close();console.log('TUDO OK');
})().catch(e=>{console.error(e.message);process.exit(1);});
