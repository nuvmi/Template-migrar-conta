const { chromium } = require('playwright');
const BASE = 'http://localhost:5185/#';
const SHOTS = '/tmp/claude-0/s/106239091815/scratchpad/shots/pf-';
(async () => {
  const browser = await chromium.launch();
  const out = [];
  for (const [vw, vh, tag] of [[1440, 900, 'desk'], [390, 844, 'mob']]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text() + ' @' + (m.location()?.url || '')); });
    page.on('pageerror', e => errors.push(String(e)));
    const info = async name => {
      await page.waitForSelector('h1', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, sw: document.documentElement.scrollWidth, iw: window.innerWidth, t: document.body.innerText }));
      out.push(`[${tag}] ${name}: h1=${r.h1} overflow=${r.sw > r.iw} ip/host visível=${/192\.0\.2\.10|192\.0\.2\.13/.test(r.t)}`);
      return r.t;
    };
    for (const cam of ['cam-01', 'cam-04']) {
      await page.goto(BASE + `/cameras/${cam}`); await info(cam + ' saude');
      await page.screenshot({ path: `${SHOTS}${tag}-${cam}-saude.png`, fullPage: true });
      await page.goto(BASE + `/cameras/${cam}?aba=configuracao`); await info(cam + ' config');
      await page.screenshot({ path: `${SHOTS}${tag}-${cam}-config.png`, fullPage: true });
    }
    await page.goto(BASE + '/cameras/cam-01'); await info('again');
    await page.getByRole('button', { name: /Mostrar/ }).click(); await page.waitForTimeout(800);
    await info('cam-01 após Mostrar');
    await page.locator('.op-cd-access').screenshot({ path: `${SHOTS}${tag}-cam-shown.png` });
    await page.goto(BASE + '/cameras/cam-01?aba=historico'); await page.waitForTimeout(800);
    out.push(`[${tag}] histórico registra: ${(await page.evaluate(() => document.body.innerText)).includes('Viu as credenciais')}`);
    // plano
    await page.goto(BASE + '/planos/pl-01/editar'); await info('plano form');
    await page.selectOption('select[name=clipHours]', 'outro');
    await page.fill('input[name=clipHoursOther]', '30');
    await page.getByRole('button', { name: /Salvar plano/ }).click(); await page.waitForTimeout(400);
    out.push(`[${tag}] validação 30h: ${page.url().includes('editar')}`);
    await page.fill('input[name=clipHoursOther]', '6');
    await page.selectOption('select[name=clipDays]', 'manter');
    await page.locator('text=Cortes e timelapses').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}${tag}-plan-form.png` });
    await page.getByRole('button', { name: /Salvar plano/ }).click(); await page.waitForTimeout(800);
    const st = JSON.parse(await page.evaluate(() => localStorage.getItem('nuvmi-vision-app-v3')));
    out.push(`[${tag}] plano salvo clips: ${JSON.stringify(st.collections.plans.find(p => p.id === 'pl-01').clips)}`);
    await page.goto(BASE + '/planos'); await info('planos');
    await page.screenshot({ path: `${SHOTS}${tag}-plans.png`, fullPage: true });
    await page.goto(BASE + '/parceiros/rev-01?aba=centrais'); await info('centrais');
    await page.screenshot({ path: `${SHOTS}${tag}-partner-centrals.png`, fullPage: true });
    out.push(`[${tag}] erros: ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(out.join('\n'));
})();
