const {chromium}=require('playwright');
const B='http://127.0.0.1:5192/#';const O='/tmp/claude-0/s/106239091815/scratchpad/agent-operacao/';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const log=(...a)=>console.log(...a);
// full pages
for(const r of ['/gravacoes','/cameras/cam-01','/mosaicos/mos-01/editar']){await p.goto(B+r);await p.waitForTimeout(700);await p.screenshot({path:O+'full'+r.replace(/\W+/g,'-')+'.png',fullPage:true});}
// create camera
await p.goto(B+'/cameras/nova');await p.waitForTimeout(500);
await p.fill('#f-name','Teste Câmera');await p.fill('#f-unit','Unidade X');await p.fill('#f-location','Hall');
await p.fill('#f-ip','999.1.1.1');await p.fill('#f-model','M1');
await p.click('text=Salvar câmera');await p.waitForTimeout(300);
log('after invalid ip url',p.url(), await p.evaluate(()=>document.querySelector('#f-ip').validationMessage));
await p.fill('#f-ip','192.0.2.55');
await p.click('text=Testar configuração');await p.waitForTimeout(300);log('modal',await p.textContent('.modal-body'));await p.click('text=Concluir');
await p.fill('#f-lat','-16.7');await p.fill('#f-lng','-49.3');
await p.click('text=Salvar câmera');await p.waitForTimeout(800);
log('created url',p.url(),'h1',await p.textContent('h1'),'toast',await p.textContent('.toast-stack'));
const id=p.url().split('/cameras/')[1];
await p.click('text=Editar câmera');await p.waitForTimeout(500);log('edit url',p.url(),'name value',await p.inputValue('#f-name'));
await p.fill('#f-name','Teste Editada');await p.selectOption('#f-status','online');await p.click('text=Salvar câmera');await p.waitForTimeout(800);
log('after edit',p.url(),await p.textContent('h1'));
await p.goto(B+'/cameras?q=Editada');await p.waitForTimeout(800);log('list rows',await p.locator('.data-table tbody tr').count(),await p.textContent('.data-table tbody'));
await p.click('text=Grade');await p.waitForTimeout(400);log('cards',await p.locator('.op-camera-card').count(),p.url());
// map select
await p.goto(B+'/mapa');await p.waitForTimeout(500);await p.click('.op-map-list button:nth-child(3)');await p.waitForTimeout(300);log('map',p.url());
await p.click('[aria-label=Aproximar]');await p.waitForTimeout(300);log('zoom',p.url());
// ao vivo
await p.goto(B+'/ao-vivo');await p.waitForTimeout(500);await p.click('.op-layout-settings button:has-text("9")');await p.waitForTimeout(300);
log('slots',await p.locator('.op-view-slot').count());await p.click('.op-feed-open >> nth=0');await p.waitForTimeout(400);log('inspect modal',await p.textContent('#modal-title'));
await p.screenshot({path:O+'flow-inspect.png'});await p.click('.modal-footer >> text=Fechar');
await p.click('[aria-label="Alternar tela cheia"]');await p.waitForTimeout(400);log('fullscreen pressed',await p.getAttribute('[aria-label="Alternar tela cheia"]','aria-pressed'));
await p.keyboard.press('Escape');await p.waitForTimeout(300);
// gravacoes
await p.goto(B+'/gravacoes');await p.waitForTimeout(500);log('clock',await p.textContent('.op-playback-time'));
await p.click('.op-clip-list button >> nth=1');await p.waitForTimeout(200);log('seek',await p.textContent('.op-playback-time'));
await p.click('.op-play');await p.waitForTimeout(2200);log('playing',await p.textContent('.op-playback-time'));await p.click('.op-play');
await p.click('[aria-label="Próximo dia"]');await p.waitForTimeout(300);log('next day',p.url(),await p.textContent('.op-recording-gap strong'));
// mosaics
await p.goto(B+'/mosaicos/novo');await p.waitForTimeout(500);await p.fill('#f-name','Mosaico teste');
await p.click('text=Salvar mosaico');await p.waitForTimeout(300);log('no camera msg',await p.evaluate(()=>document.querySelector('[name=slot1]').validationMessage));
await p.selectOption('#f-layout','6');await p.selectOption('[name=slot1]','cam-02');await p.selectOption('[name=slot3]','cam-02');
await p.click('text=Salvar mosaico');await p.waitForTimeout(300);log('dup msg',await p.evaluate(()=>document.querySelector('[name=slot3]').validationMessage));
await p.selectOption('[name=slot3]','cam-05');await p.waitForTimeout(200);log('preview filled',await p.locator('#op-mosaic-preview .camera-tile').count(),'slots',await p.locator('#op-mosaic-preview .op-view-slot').count());
await p.click('text=Salvar mosaico');await p.waitForTimeout(800);log('mosaic',p.url(),await p.textContent('h1'));
await p.click('.page-actions .op-toggle');await p.waitForTimeout(500);log('fav',await p.textContent('.page-actions .op-toggle'));
await p.click('text=Editar mosaico');await p.waitForTimeout(500);await p.click('text=Excluir mosaico');await p.waitForTimeout(300);
log('confirm',await p.textContent('.modal-body'));await p.click('.modal-footer >> text=Excluir');await p.waitForTimeout(800);
log('after delete',p.url(),await p.locator('.op-mosaic-item').count());
await p.goto(B+'/cameras/nao-existe');await p.waitForTimeout(500);log('missing',await p.textContent('h1'));
await p.goto(B+'/mosaicos/nao-existe/editar');await p.waitForTimeout(500);log('missing2',await p.textContent('h1'));
log('ERRS',errs);await b.close();})();
