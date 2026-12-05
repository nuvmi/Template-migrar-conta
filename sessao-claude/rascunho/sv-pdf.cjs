const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
await p.goto('http://localhost:5301/#/auditoria');await p.waitForTimeout(1500);
await p.getByRole('button',{name:/Exportar/}).click();
const [pop]=await Promise.all([ctx.waitForEvent('page'),p.getByRole('menuitem',{name:/PDF/}).click()]);
await pop.waitForLoadState();console.log('popup title',await pop.title());await p.waitForTimeout(400);console.log(await p.locator('.toast').allInnerTexts());
// simulate failed_logins + unlock
await p.locator('.sv-alerts > summary').click();await p.getByRole('button',{name:'Simular acesso fora do padrão'}).click();
await p.locator('.sv-sim',{hasText:'5 senhas'}).click();await p.waitForTimeout(1000);
await p.getByRole('button',{name:'Destravar conta'}).first().click();await p.fill('.modal textarea','Confirmei por telefone.');
await p.locator('.modal-footer').getByRole('button',{name:'Destravar conta'}).click();await p.waitForTimeout(900);
console.log(await p.locator('.toast').allInnerTexts(), await p.getByRole('button',{name:'Destravar conta'}).count());
await b.close();})();
