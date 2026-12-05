const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await c.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:5192/#/gravacoes?camera=cam-01');await p.waitForTimeout(800);await p.screenshot({path:'/tmp/claude-0/s/106239091815/scratchpad/agent-operacao/mfull-grav.png',fullPage:true});
await p.goto('http://127.0.0.1:5192/#/cameras?status=online');await p.waitForTimeout(800);await p.screenshot({path:'/tmp/claude-0/s/106239091815/scratchpad/agent-operacao/mfull-cam.png'});
console.log(errs);await b.close();})();
