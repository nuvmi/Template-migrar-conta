const { chromium } = require('playwright');
const BASE = 'http://localhost:5183/#';
const SHOTS = '/tmp/claude-0/s/106239091815/scratchpad/shots/av-';
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  for (const [vw, vh, tag] of [[1440, 900, 'd'], [390, 844, 'm']]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(BASE + '/avisos/padroes'); await page.waitForSelector('h1'); await wait(600);
    await page.getByLabel('Empresa').selectOption('emp-01'); await wait(400);
    if (tag === 'm') await page.getByLabel('Perfil de acesso').selectOption('operator');
    await page.screenshot({ path: SHOTS + tag + '-padroes-emp.png', fullPage: true });
    // muda o coordenador: liga WhatsApp em atenção e trava
    if (tag === 'd') {
      await page.getByRole('button', { name: /Coordenador/ }).click();
      await page.getByRole('switch', { name: 'Ocorrências de atenção: WhatsApp' }).click();
      await page.getByRole('switch', { name: /Bloquear/ }).click();
      await page.getByRole('button', { name: 'Salvar padrões' }).click(); await wait(500);
      await page.reload(); await page.waitForSelector('h1'); await wait(500);
      await page.getByLabel('Empresa').selectOption('emp-01'); await wait(300);
      await page.getByRole('button', { name: /Coordenador/ }).click();
      console.log('coord persistiu:', await page.getByRole('switch', { name: 'Ocorrências de atenção: WhatsApp' }).isChecked(), await page.getByRole('switch', { name: /Bloquear/ }).isChecked());
      const sw = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
      console.log('padroes sw', JSON.stringify(sw));
    }
    // entrar como Ana
    await page.goto(BASE + '/usuarios/usr-02?tab=suporte'); await page.waitForSelector('h1'); await wait(600);
    const sup = page.getByRole('link', { name: 'Suporte' }).or(page.getByRole('tab', { name: 'Suporte' }));
    if (await sup.count()) await sup.first().click();
    await wait(400);
    await page.getByRole('button', { name: 'Entrar como este usuário' }).click();
    await page.locator('#imp-reason').fill('Conferir os avisos críticos travados da operadora.');
    await page.getByRole('button', { name: /^Entrar como Ana/ }).click();
    await wait(800);
    await page.goto(BASE + '/preferencias/avisos'); await page.waitForSelector('h1'); await page.waitForSelector('.av-page', {timeout: 8000}); await wait(800);
    const lockInfo = await page.evaluate(() => [...document.querySelectorAll('.av-cell.is-locked input')].map(i => ({ checked: i.checked, disabled: i.disabled })));
    console.log(tag, 'Ana travadas:', JSON.stringify(lockInfo));
    const r = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, sw: document.documentElement.scrollWidth, w: innerWidth, banner: !!document.body.textContent.match(/vendo o sistema como|Entrando como|como Ana/i) }));
    console.log(tag, 'Ana página', JSON.stringify(r));
    await page.screenshot({ path: SHOTS + tag + '-ana-prefs.png', fullPage: tag === 'd' });
    // Ana: Não perturbe + crítica travada => pop-up abre mesmo assim
    await page.getByRole('button', { name: /Abrir notificações/ }).click();
    await page.getByRole('button', { name: /30 min/ }).first().click(); await wait(400);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Testar com uma ocorrência crítica' }).click(); await wait(800);
    console.log(tag, 'Ana pop-up com DND (travada, esperado 1):', await page.getByRole('alertdialog').count());
    await page.screenshot({ path: SHOTS + tag + '-ana-popup.png' });
    console.log(tag, 'erros:', errors);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
