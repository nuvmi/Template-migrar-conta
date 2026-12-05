// node imp-flow.js <base> <outdir>: fluxo "Entrar como" + contagem de câmeras
const {chromium}=require('playwright');
const [base,out]=process.argv.slice(2);
(async()=>{const b=await chromium.launch();
 for(const [tag,vp,mobile] of [['web',{width:1440,height:900},false],['mobile',{width:390,height:844},true]]){
 const ctx=await b.newContext({viewport:vp,isMobile:mobile,hasTouch:mobile});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(base+'#/inicio');await p.evaluate(()=>localStorage.clear());
 const count=async()=>{await p.goto(base+'#/cameras');await p.waitForTimeout(900);return p.evaluate(()=>document.body.innerText.match(/cam-\d+|CAM[- ]?\d+/gi)?.length??0)};
 const before=await p.goto(base+'#/ao-vivo').then(()=>p.waitForTimeout(900)).then(()=>p.locator('.camera-tile, [class*=camera-tile]').count());
 await p.goto(base+'#/usuarios/usr-02');await p.waitForTimeout(900);
 await p.getByRole('button',{name:/Entrar como este usuário/}).click();
 await p.getByRole('button',{name:/Entrar como Ana/}).click();await p.waitForTimeout(300);
 console.log(tag,'erro motivo curto:',await p.locator('#imp-reason-help').innerText());
 await p.fill('#imp-reason','Conferir as câmeras que a Ana vê no ao vivo.');
 await p.getByRole('button',{name:/Entrar como Ana/}).click();await p.waitForTimeout(900);
 console.log(tag,'url',p.url().split('#')[1],'banner:',await p.locator('.imp-banner').innerText().catch(()=>'SEM'));
 await p.screenshot({path:`${out}/${tag}-imp-inicio.png`});
 await p.goto(base+'#/ao-vivo');await p.waitForTimeout(900);
 const after=await p.locator('.camera-tile, [class*=camera-tile]').count();
 await p.screenshot({path:`${out}/${tag}-imp-aovivo.png`});
 console.log(tag,'tiles antes',before,'como Ana',after,'h1',await p.locator('h1').count(),'scrollX',await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 await p.goto(base+'#/usuarios');await p.waitForTimeout(700);console.log(tag,'usuarios como Ana:',(await p.locator('h1').innerText().catch(()=>'?')));
 await p.getByRole('button',{name:/Voltar para minha conta/}).click();await p.waitForTimeout(900);
 console.log(tag,'voltou url',p.url().split('#')[1],'banner?',await p.locator('.imp-banner').count());
 await p.screenshot({path:`${out}/${tag}-imp-historico.png`,fullPage:true});
 if(errs.length)console.log(tag,'ERROS',[...new Set(errs)].slice(0,6));await ctx.close();}
 await b.close();})();
