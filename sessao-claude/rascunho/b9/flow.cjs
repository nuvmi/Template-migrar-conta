const {chromium}=require('playwright');
const base='http://localhost:4192/#';const S='/tmp/claude-0/s/106239091815/scratchpad/shots/';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});
await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'http://localhost:4192'});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const log=(...a)=>console.log(...a);
await p.goto(base+'/integracoes/webhooks/novo?empresa=emp-01');await p.waitForTimeout(1200);
// validation: empty save
await p.getByRole('button',{name:'Salvar e ligar'}).click();await p.waitForTimeout(300);
log('focus after empty save:',await p.evaluate(()=>document.activeElement?.id));
// n8n preset
await p.getByRole('radio',{name:/n8n da NUVMI/}).click();await p.waitForTimeout(200);
log('n8n url:',await p.inputValue('#wh-url'),'name:',await p.inputValue('#wh-name'));
await p.locator('.ig-check').filter({hasText:'Regra disparou'}).click();await p.waitForTimeout(200);
log('n8n warn:',await p.locator('.callout-warning').filter({hasText:'caminhos diferentes'}).count());
await p.locator('.ig-check').filter({hasText:'Regra disparou'}).click();
// generic with https url
await p.getByRole('radio',{name:/Genérico/}).click();
await p.fill('#wh-name','Teste do agente B');
await p.fill('#wh-url','http://10.0.0.5/x');await p.waitForTimeout(200);
log('url problem:',await p.locator('#wh-url ~ .field-help').textContent());
await p.fill('#wh-url','https://destino.exemplo.test/hook');
// template with <b>
await p.getByRole('radio',{name:'Modelo próprio'}).click();
await p.fill('#wh-template','{"nome":"<b>{{camera.nome}}</b>"}');await p.waitForTimeout(200);
await p.getByRole('button',{name:'Salvar e ligar'}).click();await p.waitForTimeout(400);
log('html save blocked focus:',await p.evaluate(()=>document.activeElement?.id),'still on novo:',p.url().includes('novo'));
await p.fill('#wh-template','{"nome": {{camera.nome}}, ');await p.waitForTimeout(200);
log('broken json msg:',await p.locator('#wh-template ~ .field-help').textContent());
await p.getByRole('button',{name:'{{placa.texto}}'}).click();
await p.fill('#wh-template','{"camera":"{{camera.nome}}","placa":"{{placa.texto}}"}');
// header
await p.getByRole('button',{name:'Cabeçalho'}).click();
await p.fill('[aria-label="Nome do cabeçalho 1"]','X-Origem');await p.fill('[aria-label="Valor do cabeçalho 1"]','segredo-abc-1234');
// send sample before save
await p.getByRole('button',{name:'Enviar exemplo'}).click();await p.waitForTimeout(800);
log('sample result:',(await p.locator('.ig-result').textContent()).slice(0,120));
await p.screenshot({path:S+'b9-flow-form.png',fullPage:true});
await p.getByRole('button',{name:'Salvar e ligar'}).click();await p.waitForTimeout(800);
const secret=await p.inputValue('#ig-once-value').catch(()=>null);log('secret shown:',secret?.slice(0,8),secret?.length);
await p.screenshot({path:S+'b9-flow-secret.png'});
const ls=await p.evaluate(()=>JSON.stringify(localStorage));log('secret in localStorage:',ls.includes(secret),'header value in LS:',ls.includes('segredo-abc-1234'));
await p.getByRole('button',{name:'Copiar'}).click();await p.waitForTimeout(200);
await p.getByRole('button',{name:'Já guardei'}).click();await p.waitForTimeout(900);
log('after close url:',p.url());
log('secret visible after:',(await p.content()).includes(secret));
// detail: enviar exemplo
await p.getByRole('button',{name:'Enviar exemplo'}).click();await p.waitForTimeout(800);
log('detail sample:',(await p.locator('.ig-result').textContent()).slice(0,80));
// edit: header shows kept
await p.getByRole('button',{name:'Editar'}).click();await p.waitForTimeout(800);
log('kept header:',await p.locator('.ig-kept').textContent());
await p.screenshot({path:S+'b9-flow-edit.png',fullPage:true});
await p.fill('#wh-url','https://falha.exemplo.test/hook');await p.getByRole('button',{name:'Salvar alterações'}).click();await p.waitForTimeout(900);
log('back from edit:',p.url());
await p.getByRole('button',{name:'Simular evento',exact:true}).click();await p.waitForTimeout(900);
log('resend buttons:',await p.getByRole('button',{name:'Reenviar'}).count());
await p.getByRole('button',{name:'Reenviar'}).first().click();await p.waitForTimeout(800);
await p.getByRole('button',{name:'Ver'}).first().click();await p.waitForTimeout(400);
await p.screenshot({path:S+'b9-flow-delivery.png'});
await p.keyboard.press('Escape');
await p.getByRole('button',{name:'Simular 20 falhas'}).click();await p.waitForTimeout(1200);
log('paused callout:',await p.locator('.callout').filter({hasText:'Pausado por falhas'}).count(),'status:',await p.locator('.card-header .badge').first().textContent());
await p.screenshot({path:S+'b9-flow-paused.png',fullPage:true});
await p.getByRole('button',{name:'Retomar'}).first().click();await p.waitForTimeout(800);
log('after resume:',await p.locator('.card-header .badge').first().textContent());
// keys
await p.goto(base+'/integracoes/chaves?empresa=emp-01');await p.waitForTimeout(900);
await p.getByRole('button',{name:'Nova chave'}).first().click();await p.waitForTimeout(300);
await p.getByRole('button',{name:'Criar chave'}).click();await p.waitForTimeout(200);
log('key focus:',await p.evaluate(()=>document.activeElement?.id));
await p.fill('#ak-name','Agente B teste');await p.getByRole('button',{name:'Criar chave'}).click();await p.waitForTimeout(200);
log('key focus2:',await p.evaluate(()=>document.activeElement?.id));
await p.locator('.ig-check').filter({hasText:'Ler câmeras'}).click();await p.selectOption('#ak-days','never');
await p.getByRole('button',{name:'Criar chave'}).click();await p.waitForTimeout(700);
const tok=await p.inputValue('#ig-once-value');log('token:',tok.slice(0,12),tok.length);
await p.screenshot({path:S+'b9-flow-key.png'});
await p.getByRole('button',{name:'Já guardei'}).click();await p.waitForTimeout(500);
const html=await p.content();log('token after close in page:',html.includes(tok),'prefix shown:',html.includes(tok.slice(0,13)+'…'+tok.slice(-4)));
log('token in LS:',(await p.evaluate(()=>JSON.stringify(localStorage))).includes(tok));
await p.getByRole('button',{name:'Simular chamada'}).first().click();await p.waitForTimeout(500);
await p.getByRole('button',{name:'Renovar'}).first().click();await p.waitForTimeout(300);
await p.getByRole('button',{name:'Renovar chave'}).click();await p.waitForTimeout(600);
log('renew token shown:',(await p.inputValue('#ig-once-value')).length);
await p.getByRole('button',{name:'Já guardei'}).click();
await p.getByRole('button',{name:'Revogar'}).first().click();await p.waitForTimeout(300);
await p.locator('.modal-footer').getByRole('button',{name:'Revogar'}).click();await p.waitForTimeout(600);
await p.screenshot({path:S+'b9-flow-keys-after.png',fullPage:true});
// audit
const audit=await p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.audit.slice(0,30).map(a=>a.actorName+': '+a.text));
log(audit.filter(t=>/Integração|webhook|chave/i.test(t)).slice(0,8).join('\n'));
// centrais save
await p.goto(base+'/integracoes/centrais?empresa=emp-02');await p.waitForTimeout(900);
await p.fill('input[name=account]','0777');await p.getByRole('button',{name:'Salvar'}).click();await p.waitForTimeout(600);
log('emp-02 monitoring:',JSON.stringify(await p.evaluate(()=>JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.companies.find(c=>c.id==='emp-02').monitoring)));
log('errors',JSON.stringify(errs));
await b.close();})();
