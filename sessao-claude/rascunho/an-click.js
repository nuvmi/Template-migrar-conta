const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const B='http://127.0.0.1:5193/#';
await p.goto(B+'/alertas');await p.waitForTimeout(800);
await p.selectOption('select:near(:text("Revisão"))', 'resolved').catch(async()=>{await p.locator('label.an-filter-field',{hasText:'Revisão'}).locator('select').selectOption('resolved')});
await p.waitForTimeout(300);console.log('url',p.url(),'count',await p.locator('.an-result-count').innerText());
await p.fill('.an-search input','jardim');await p.waitForTimeout(500);console.log('url',p.url(),'count',await p.locator('.an-result-count').innerText());
await p.click('text=Limpar filtros');await p.waitForTimeout(300);console.log('after clear',p.url(),await p.locator('.an-result-count').innerText());
// status
await p.goto(B+'/alertas/evt-001');await p.waitForTimeout(600);
await p.click('button:has-text("Iniciar revisão")');await p.waitForTimeout(500);
console.log('actions',await p.locator('.page-actions').innerText().then(t=>t.replace(/\n/g,' | ')),'toast',await p.locator('.toast').first().innerText().catch(()=>'-'));
await p.fill('textarea[name=note]','Verificado pelo operador');await p.click('button:has-text("Adicionar nota")');await p.waitForTimeout(500);
console.log('history',await p.locator('.an-history').innerText().then(t=>t.replace(/\n/g,' | ')));
// person create
await p.goto(B+'/facial/pessoas');await p.waitForTimeout(600);
await p.click('button:has-text("Nova referência")');await p.fill('#f-name','Pessoa exemplo 03');await p.fill('#f-reference','DEMO-03');await p.fill('#f-category','Visitantes');
await p.click('button:has-text("Salvar referência")');await p.waitForTimeout(500);console.log('people',await p.locator('.an-result-count').innerText());
await p.locator('tr',{hasText:'DEMO-03'}).locator('button:has-text("Remover")').click();await p.click('.modal button:has-text("Remover")');await p.waitForTimeout(400);console.log('people after rm',await p.locator('.an-result-count').innerText());
// perimeter create
await p.goto(B+'/perimetros/novo');await p.waitForTimeout(600);
await p.fill('#f-name','Teste portão');await p.fill('#f-width','90');await p.waitForTimeout(200);console.log('msg',await p.locator('#an-zone-message').innerText());
await p.fill('#f-width','40');await p.click('button:has-text("Salvar perímetro")');await p.waitForTimeout(700);console.log('after save',p.url(),await p.locator('h1').innerText());
await p.click('button:has-text("Simular ocorrência")');await p.waitForTimeout(300);await p.click('button:has-text("Executar simulação")');await p.waitForTimeout(700);
console.log('sim count',await p.locator('.an-result-count').last().innerText());
await p.click('button:has-text("Pausar regra")');await p.waitForTimeout(400);console.log('sim disabled',await p.locator('button:has-text("Simular ocorrência")').isDisabled());
await p.click('button:has-text("Excluir regra")');await p.click('.modal button:has-text("Excluir regra")');await p.waitForTimeout(600);console.log('after del',p.url());
// model
await p.goto(B+'/machine-learning/mod-03');await p.waitForTimeout(500);await p.click('button:has-text("Ativar na demonstração")');await p.click('.modal button:has-text("Ativar modelo")');await p.waitForTimeout(500);
console.log('model actions',await p.locator('.page-actions').innerText());
await p.click('button:has-text("Pausar modelo")');await p.waitForTimeout(300);
// mobile open filter
await p.setViewportSize({width:390,height:844});await p.goto(B+'/alertas?status=open');await p.waitForTimeout(800);console.log('mobile open',await p.locator('.an-result-count').innerText(),await p.locator('.an-disclosure-meta').allInnerTexts());
console.log('ERR',errs);await b.close();})();
