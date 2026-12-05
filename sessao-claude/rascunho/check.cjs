const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5193/#';
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/shots';
(async () => {
  const browser = await chromium.launch();
  for (const width of (process.env.W ? [Number(process.env.W)] : [1440, 390])) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
    await page.goto(BASE + '/cameras'); await page.waitForTimeout(800);
    // adiciona um rascunho fictício
    await page.evaluate(async () => {
      const { api } = await import('/src/api/index.ts');
      const list = await api.list('cameras');
      if (!list.some(c => c.id === 'cam-rasc-01')) {
        const base = list.find(c => c.id === 'cam-01');
        await api.create('cameras', { ...base, id: 'cam-rasc-01', name: 'Garagem · Rampa', status: 'draft', videoServer: null, createdAt: '2026-11-30' });
      }
    });
    const urls = ['/cameras', '/cameras?status=draft', '/cameras/cam-01', '/cameras/cam-01?aba=configuracao', '/cameras/cam-01?aba=inteligencia', '/cameras/cam-01?aba=historico',
      '/cameras/cam-11', '/cameras/cam-12', '/cameras/cam-rasc-01', '/cameras/nao-existe', '/ao-vivo', '/mapa', '/parceiros/rev-01', '/parceiros/rev-01/editar'];
    for (const u of urls) {
      await page.goto(BASE + u); await page.reload(); await page.waitForTimeout(1000);
      const info = await page.evaluate(() => ({
        h1: document.querySelectorAll('h1').length,
        h1text: document.querySelector('h1')?.textContent,
        scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        sw: document.documentElement.scrollWidth,
        draftText: document.body.innerText.includes('Rascunho'),
      }));
      console.log(width, u, JSON.stringify(info));
      await page.screenshot({ path: `${OUT}/${width}-${u.replace(/[/?=]/g, '_')}.png`, fullPage: true });
    }
    // revelar senha
    await page.goto(BASE + '/cameras/cam-01'); await page.waitForTimeout(900);
    const btn = page.getByRole('button', { name: /Mostrar/ });
    console.log('mostrar visível', await btn.count());
    await btn.click(); await page.waitForTimeout(500);
    let html = await page.content();
    console.log('senha no DOM após mostrar:', html.includes('exemplo-01'));
    await page.getByRole('button', { name: 'Ocultar' }).click(); await page.waitForTimeout(200);
    html = await page.content();
    console.log('senha no DOM após ocultar:', html.includes('exemplo-01'));
    if (width === 1440) {
      await page.getByRole('button', { name: /Mostrar/ }).click(); await page.waitForTimeout(500);
      console.log('mostrar de novo:', (await page.content()).includes('exemplo-01'));
      await page.waitForTimeout(31000);
      console.log('após 31 s:', (await page.content()).includes('exemplo-01'));
      await page.goto(BASE + '/cameras/cam-01?aba=historico'); await page.waitForTimeout(800);
      console.log('histórico tem visualização:', (await page.content()).includes('Viu as credenciais'));
      // reiniciar
      await page.goto(BASE + '/cameras/cam-01'); await page.waitForTimeout(800);
      await page.getByRole('button', { name: 'Reiniciar stream' }).click(); await page.waitForTimeout(200);
      await page.getByRole('button', { name: 'Reiniciar', exact: true }).click(); await page.waitForTimeout(500);
      console.log('toast:', (await page.content()).includes('Transmissão reiniciada'));
    }
    console.log('errors', width, errors);
    await ctx.close();
  }
  await browser.close();
})();
