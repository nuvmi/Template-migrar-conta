const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:900}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:5181/#/preferencias');await p.waitForTimeout(600);
await p.selectOption('select[name=demo-role]','operator');await p.waitForTimeout(300);
await p.goto('http://127.0.0.1:5181/#/usuarios/usr-02/editar');await p.waitForTimeout(800);
await p.getByRole('tab',{name:/Permiss/}).first().click().catch(async()=>{await p.locator('text=Permissões').first().click()});await p.waitForTimeout(400);
const dis=await p.locator('input[type=checkbox]:disabled').count();const all=await p.locator('input[type=checkbox]').count();
console.log('caixas:',all,'travadas:',dis);
await p.screenshot({path:'menu/lock.png',fullPage:false});
// trocar perfil para Administrador e salvar deve ser bloqueado
await p.locator('text=Dados').first().click();await p.waitForTimeout(200);
console.log('erros',errs);await b.close();})();
