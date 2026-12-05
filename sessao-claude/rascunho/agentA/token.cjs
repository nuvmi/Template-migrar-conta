const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type()==='error' && errs.push(m.text()));
  await p.goto('http://127.0.0.1:5281/#/parceiros/rev-02?aba=avisos'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Gerar novo token' }).click();
  await p.getByRole('button', { name: 'Gerar token' }).click(); await p.waitForTimeout(500);
  console.log('token:', await p.locator('.pl-token').textContent());
  await p.screenshot({ path: '/tmp/claude-0/s/106239091815/scratchpad/agentA/m-token-modal.png' });
  await p.getByRole('button', { name: 'Já guardei o token' }).click(); await p.waitForTimeout(300);
  console.log(await p.locator('.ad-facts').first().textContent());
  // form: integrador hides limits
  await p.goto('http://127.0.0.1:5281/#/parceiros/novo'); await p.waitForTimeout(800);
  await p.getByLabel('Integrador', { exact: false }).first().check().catch(()=>{});
  await p.locator('input[name=kind][value=integrador]').check();
  console.log('limites visíveis:', await p.locator('input[name=limitCameras]').count());
  await p.screenshot({ path: '/tmp/claude-0/s/106239091815/scratchpad/agentA/m-novo-integrador.png', fullPage: true });
  // company form suggestion
  await p.goto('http://127.0.0.1:5281/#/empresas/nova'); await p.waitForTimeout(800);
  await p.selectOption('select[name=resellerId]', 'rev-01');
  console.log('integrador sugerido:', await p.inputValue('select[name=integratorId]'));
  console.log('errors', errs);
  await b.close();
})();
