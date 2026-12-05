const { chromium } = require('playwright');
const BASE = 'http://localhost:5183/#';
const SHOTS = '/tmp/claude-0/s/106239091815/scratchpad/shots/av-';
const wait = ms => new Promise(r => setTimeout(r, ms));
async function audit(page, name) {
  const r = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, sw: document.documentElement.scrollWidth, w: innerWidth }));
  console.log(name, JSON.stringify(r), r.h1 === 1 && r.sw <= r.w ? 'OK' : 'PROBLEMA');
}
(async () => {
  const browser = await chromium.launch();
  for (const [vw, vh, tag] of [[1440, 900, 'd'], [390, 844, 'm']]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(BASE + '/preferencias/avisos'); await page.waitForSelector('h1'); await wait(800);
    await audit(page, tag + ' prefs');
    await page.screenshot({ path: SHOTS + tag + '-prefs.png', fullPage: true });
    // muda uma célula, silêncio, salva
    const cell = page.getByRole('switch', { name: tag === 'd' ? 'Ocorrências de atenção: E-mail' : undefined }).first();
    if (tag === 'd') await cell.click();
    else await page.locator('.av-kind').nth(1).locator('.av-cell-row', { hasText: 'E-mail' }).locator('input').click();
    await page.getByRole('switch', { name: /Silenciar celular/ }).click();
    await page.locator('.av-savebar.is-dirty').waitFor();
    await page.screenshot({ path: SHOTS + tag + '-prefs-dirty.png' });
    await page.getByRole('button', { name: /Ouvir o som da prioridade crítica/ }).click();
    await page.getByRole('button', { name: /^Salvar$/ }).click();
    await wait(500);
    await page.reload(); await page.waitForSelector('h1'); await wait(800);
    const persisted = await page.evaluate(() => {
      const kind = document.querySelectorAll('.av-matrix tbody tr, .av-kind')[1];
      const inputs = [...kind.querySelectorAll('input')];
      return { emailOn: inputs[3]?.checked, quiet: [...document.querySelectorAll('input[role=switch]')].find(i => i.closest('label')?.textContent.includes('Silenciar'))?.checked };
    });
    console.log(tag, 'persistiu', JSON.stringify(persisted));
    // teste do pop-up
    await page.getByRole('button', { name: 'Testar com uma ocorrência crítica' }).click();
    await page.getByRole('alertdialog').waitFor({ timeout: 4000 });
    await wait(600);
    await page.screenshot({ path: SHOTS + tag + '-popup.png' });
    await page.getByRole('button', { name: 'Falso positivo' }).click();
    await wait(200);
    await page.screenshot({ path: SHOTS + tag + '-popup-reason.png' });
    await page.keyboard.press('Escape');
    await wait(300);
    console.log(tag, 'popup fechou com Esc:', await page.getByRole('alertdialog').count() === 0);
    // dois disparos
    await page.getByRole('button', { name: 'Testar com uma ocorrência crítica' }).click();
    await page.getByRole('alertdialog').waitFor();
    await page.evaluate(() => document.querySelector('.av-critical'));
    // segundo disparo: fecha o primeiro? usa Esc depois de criar o segundo via botão escondido atrás do backdrop -> usa api via botão não acessível; simulamos com evaluate de clique
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Testar com uma'))?.click());
    await wait(600);
    console.log(tag, 'mais:', await page.locator('.av-critical-more').textContent().catch(() => 'nenhum'));
    await page.screenshot({ path: SHOTS + tag + '-popup-2.png' });
    await page.getByRole('button', { name: 'Falso positivo' }).click();
    await page.getByLabel('Sombra').check();
    await page.getByRole('button', { name: 'Marcar como falso positivo' }).click();
    await wait(600);
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await wait(600);
    console.log(tag, 'popup após classificar:', await page.getByRole('alertdialog').count());
    // Não perturbe
    if (tag === 'd') {
      await page.locator('.av-dnd-trigger').click();
      await page.screenshot({ path: SHOTS + tag + '-dnd-menu.png' });
      await page.getByRole('menuitem', { name: 'Por 30 minutos' }).click();
      await wait(500);
      console.log(tag, 'sino silenciado:', await page.locator('.av-bell.is-muted').count());
      await page.getByRole('button', { name: /Abrir notificações/ }).click();
    } else {
      await page.getByRole('button', { name: /Abrir notificações/ }).click();
      await page.getByRole('button', { name: '30 min' }).click();
      await wait(500);
      console.log(tag, 'sino silenciado:', await page.locator('.av-bell.is-muted').count());
    }
    await wait(400);
    await page.screenshot({ path: SHOTS + tag + '-bell-dnd.png' });
    await page.keyboard.press('Escape');
    // com DND, teste não abre pop-up
    await page.getByRole('button', { name: 'Testar com uma ocorrência crítica' }).click();
    await wait(800);
    console.log(tag, 'pop-up com DND (esperado 0):', await page.getByRole('alertdialog').count());
    await page.getByRole('button', { name: /Abrir notificações/ }).click();
    await page.getByRole('button', { name: 'Desligar' }).click();
    await wait(400);
    console.log(tag, 'sino após desligar:', await page.locator('.av-bell.is-muted').count());
    await page.keyboard.press('Escape');
    // Padrões
    await page.goto(BASE + '/avisos/padroes'); await page.waitForSelector('h1'); await wait(600);
    await audit(page, tag + ' padroes');
    await page.screenshot({ path: SHOTS + tag + '-padroes.png', fullPage: true });
    await page.goto(BASE + '/preferencias'); await page.waitForSelector('h1'); await wait(400);
    await audit(page, tag + ' preferencias');
    console.log(tag, 'erros:', errors);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
