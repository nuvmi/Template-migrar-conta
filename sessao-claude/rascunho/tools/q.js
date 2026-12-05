const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto('http://localhost:4173/#/inicio');await p.evaluate(()=>{localStorage.clear()});
await p.goto('http://localhost:4173/#/usuarios/usr-02');await p.waitForTimeout(800);
await p.getByRole('button',{name:/Entrar como este usuário/}).click();await p.fill('#imp-reason','Conferir a tela de usuários da Ana.');await p.getByRole('button',{name:/Entrar como Ana/}).click();await p.waitForTimeout(800);
for(const r of ['/usuarios','/painel','/mosaicos','/gravacoes','/alertas']){await p.goto('http://localhost:4173/#'+r);await p.waitForTimeout(800);console.log(r,(await p.locator('main').innerText()).slice(0,160).replace(/\n/g,' | '));}
await p.screenshot({path:'shots-imp/web-imp-alertas.png'});
await b.close();})();
