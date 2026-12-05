const { chromium } = require('playwright');
const BASE = 'http://localhost:5185/#';
const SHOTS = '/tmp/claude-0/s/106239091815/scratchpad/shots/pf-';
const TOKEN = 'SEGREDO-TESTE-9f8e7d';
(async () => {
  const browser = await chromium.launch();
  const out = [];
  const check = async (page, name) => {
    const r = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    out.push(`${name}: h1=${r.h1} overflow=${r.sw > r.iw ? 'SIM ' + r.sw : 'não'}`);
  };
  for (const [vw, vh, tag] of [[1440, 900, 'desk'], [390, 844, 'mob']]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    // Câmera
    await page.goto(BASE + '/cameras/cam-01'); await page.waitForTimeout(1500);
    let txt = await page.evaluate(() => document.body.innerText);
    out.push(`[${tag}] cam saude IP visível? ${txt.includes('192.0.2.10')}`);
    await check(page, `[${tag}] cam-01 saude`);
    await page.screenshot({ path: SHOTS + tag + '-cam-saude.png', fullPage: true });
    await page.goto(BASE + '/cameras/cam-01?aba=configuracao'); await page.waitForTimeout(1000);
    txt = await page.evaluate(() => document.body.innerText);
    out.push(`[${tag}] cam config IP visível? ${txt.includes('192.0.2.10')}`);
    await page.screenshot({ path: SHOTS + tag + '-cam-config.png', fullPage: true });
    await page.goto(BASE + '/cameras/cam-01'); await page.waitForTimeout(1000);
    await page.getByRole('button', { name: /Mostrar/ }).click(); await page.waitForTimeout(800);
    txt = await page.evaluate(() => document.body.innerText);
    out.push(`[${tag}] após Mostrar IP visível? ${txt.includes('192.0.2.10')}`);
    // Parceiro
    await page.goto(BASE + '/parceiros/rev-01?aba=centrais'); await page.waitForTimeout(1500);
    await check(page, `[${tag}] parceiro centrais`);
    await page.screenshot({ path: SHOTS + tag + '-partner-centrals.png', fullPage: true });
    if (tag === 'desk') {
      await page.getByRole('button', { name: 'Testar envio' }).first().click(); await page.waitForTimeout(900);
      out.push('teste ok: ' + await page.locator('.pl-ctr-result').first().innerText());
      // nova central com host falha
      await page.getByRole('button', { name: 'Nova central' }).first().click(); await page.waitForTimeout(400);
      await page.screenshot({ path: SHOTS + tag + '-central-form.png' });
      await page.fill('input[name=ctrName]', 'Central Teste');
      await page.fill('input[name=ctrHost]', 'https://x.exemplo.test');
      await page.getByRole('button', { name: 'Cadastrar central' }).click(); await page.waitForTimeout(300);
      out.push('valida host: ' + await page.locator('.modal, [role=dialog]').first().innerText().then(t => t.includes('sem http')));
      await page.fill('input[name=ctrHost]', 'falha.exemplo.test');
      await page.fill('#ctr-token', TOKEN);
      await page.getByRole('button', { name: 'Cadastrar central' }).click(); await page.waitForTimeout(800);
      const html = await page.content();
      const ls = await page.evaluate(() => localStorage.getItem('nuvmi-vision-app-v3'));
      const st = JSON.parse(ls);
      out.push('token no DOM? ' + html.includes(TOKEN) + ' | em collections.centrals? ' + JSON.stringify(st.collections.centrals).includes(TOKEN));
      out.push('nova central tokenSet: ' + JSON.stringify(st.collections.centrals.find(c => c.name === 'Central Teste')));
      const item = page.locator('.pl-ctr-item', { hasText: 'Central Teste' });
      await item.getByRole('button', { name: 'Testar envio' }).click(); await page.waitForTimeout(900);
      out.push('teste falha: ' + await item.locator('.pl-ctr-result').innerText());
      // editar: token não aparece
      await item.getByRole('button', { name: /Editar/ }).click(); await page.waitForTimeout(400);
      out.push('campo token vazio ao editar: ' + JSON.stringify(await page.inputValue('#ctr-token')));
      await page.screenshot({ path: SHOTS + tag + '-central-edit.png' });
      await page.getByRole('button', { name: 'Apagar token' }).click();
      await page.getByRole('button', { name: 'Salvar central' }).click(); await page.waitForTimeout(800);
      const st2 = JSON.parse(await page.evaluate(() => localStorage.getItem('nuvmi-vision-app-v3')));
      out.push('após apagar tokenSet: ' + st2.collections.centrals.find(c => c.name === 'Central Teste').tokenSet);
      // excluir em uso
      await page.locator('.pl-ctr-item', { hasText: 'Central Centro-Oeste' }).getByRole('button', { name: /Excluir/ }).click(); await page.waitForTimeout(300);
      out.push('excluir em uso: ' + (await page.evaluate(() => document.body.innerText)).includes('Esta central está em uso'));
      await page.getByRole('button', { name: 'Entendi' }).click();
      // empresa
      await page.goto(BASE + '/empresas/emp-01/editar'); await page.waitForTimeout(1200);
      await page.screenshot({ path: SHOTS + tag + '-company-form.png', fullPage: true });
      await page.fill('input[name=account]', '0999');
      await page.getByRole('button', { name: 'Adicionar horário' }).click();
      await page.getByRole('button', { name: /Salvar alterações/ }).click(); await page.waitForTimeout(1000);
      out.push('url após salvar empresa: ' + page.url());
      await page.goto(BASE + '/empresas/emp-01?aba=monitoramento'); await page.waitForTimeout(1000);
      txt = await page.evaluate(() => document.body.innerText);
      out.push('empresa mostra central/conta/horário: ' + txt.includes('Central Centro-Oeste') + ' ' + txt.includes('0999') + ' ' + txt.includes('Seg a sex'));
      // plano
      await page.goto(BASE + '/planos/' + 'pln-01' + '/editar'); await page.waitForTimeout(1000);
    }
    await page.goto(BASE + '/empresas/emp-01?aba=monitoramento'); await page.waitForTimeout(1000);
    await check(page, `[${tag}] empresa monitoramento`);
    await page.screenshot({ path: SHOTS + tag + '-company-mon.png', fullPage: true });
    await page.goto(BASE + '/empresas/emp-01/editar'); await page.waitForTimeout(1000);
    await check(page, `[${tag}] empresa form`);
    await page.locator('text=Central de monitoramento').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + tag + '-company-form-mon.png' });
    await page.goto(BASE + '/planos'); await page.waitForTimeout(1000);
    await check(page, `[${tag}] planos`);
    await page.screenshot({ path: SHOTS + tag + '-plans.png', fullPage: true });
    out.push(`[${tag}] erros console: ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(out.join('\n'));
})();
