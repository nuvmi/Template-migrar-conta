const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/agentC/';
const BASE = 'http://127.0.0.1:5283/#';
const routes = ['/oportunidades', '/oportunidades/nova', '/cobranca', '/cobranca?parceiro=rev-02', '/cobranca?parceiro=rev-03'];
(async () => {
  const browser = await chromium.launch();
  for (const [w, h, tag] of [[1440, 900, 'desk'], [390, 844, 'mob']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    for (const r of routes) {
      await page.goto(BASE + r); await page.waitForTimeout(1200);
      const info = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, title: document.querySelector('h1')?.textContent, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, url: location.hash }));
      console.log(tag, r, JSON.stringify(info));
      await page.screenshot({ path: OUT + `${tag}-${r.replace(/[^a-z0-9]+/gi, '_')}.png`, fullPage: true });
    }
    if (tag === 'desk') {
      // aprovar opo-01
      await page.goto(BASE + '/oportunidades'); await page.waitForTimeout(800);
      await page.getByRole('button', { name: 'Aprovar Condomínio Exemplo Norte' }).click();
      console.log('approve modal:', await page.locator('.modal-body').innerText());
      await page.screenshot({ path: OUT + 'desk-approve-modal.png' });
      await page.locator('.modal-footer').getByRole('button', { name: 'Aprovar reserva' }).click();
      await page.waitForTimeout(600);
      console.log('toast:', await page.locator('.toast').allInnerTexts());
      console.log('row:', await page.locator('tr', { hasText: 'Condomínio Exemplo Norte' }).first().innerText());
      // novo pendente para recusar: criar com doc livre
      await page.goto(BASE + '/oportunidades/nova'); await page.waitForTimeout(800);
      await page.selectOption('select[name=partnerId]', 'rev-02');
      await page.fill('input[name=document]', '00.000.000/0201-00');
      await page.waitForTimeout(200);
      console.log('conflict msg:', await page.locator('#cm-doc-check').innerText());
      await page.screenshot({ path: OUT + 'desk-form-conflict.png', fullPage: true });
      await page.getByRole('button', { name: 'Registrar oportunidade' }).click();
      await page.waitForTimeout(300);
      console.log('toast on conflict:', await page.locator('.toast').allInnerTexts(), page.url());
      await page.fill('input[name=document]', '00.000.000/0299-00');
      await page.fill('input[name=name]', 'Clínica Exemplo Sul');
      await page.fill('input[name=city]', 'Campinas · SP');
      await page.fill('input[name=cameras]', '16');
      await page.getByLabel('Leitura de placas').check();
      await page.fill('textarea[name=notes]', '16 câmeras em recepção e estacionamento, contrato de 12 meses.');
      await page.getByRole('button', { name: 'Registrar oportunidade' }).click();
      await page.waitForTimeout(800);
      console.log('after create:', page.url(), await page.locator('.toast').allInnerTexts());
      // recusar a nova
      await page.getByRole('button', { name: 'Recusar Clínica Exemplo Sul' }).click();
      await page.locator('.modal-footer').getByRole('button', { name: 'Recusar' }).click();
      await page.waitForTimeout(200);
      console.log('reject empty error:', await page.locator('.cm-error').allInnerTexts());
      await page.screenshot({ path: OUT + 'desk-reject-modal.png' });
      await page.fill('textarea[name=decisionNote]', 'Cliente já atendido diretamente pela NUVMI.');
      await page.locator('.modal-footer').getByRole('button', { name: 'Recusar' }).click();
      await page.waitForTimeout(600);
      console.log('row after reject:', await page.locator('tr', { hasText: 'Clínica Exemplo Sul' }).first().innerText());
      // marcar como fechada opo-01 (agora aprovada)
      await page.getByRole('button', { name: 'Marcar Condomínio Exemplo Norte como fechada' }).click();
      await page.locator('.modal-footer').getByRole('button', { name: 'Marcar como fechada' }).click();
      await page.waitForTimeout(600);
      console.log('row after won:', await page.locator('tr', { hasText: 'Condomínio Exemplo Norte' }).first().innerText());
      await page.screenshot({ path: OUT + 'desk-after-actions.png', fullPage: true });
      // filtros
      await page.goto(BASE + '/oportunidades?status=rejected&parceiro=rev-02'); await page.waitForTimeout(800);
      console.log('filtered count:', await page.locator('.ad-count').innerText());
      // downloads
      await page.goto(BASE + '/cobranca'); await page.waitForTimeout(800);
      const [d1] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar estimativa (CSV)' }).click()]);
      console.log('download:', d1.suggestedFilename());
      const [d2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar fatura de nov/2026' }).click()]);
      const p2 = OUT + d2.suggestedFilename(); await d2.saveAs(p2);
      console.log('download:', d2.suggestedFilename(), require('fs').readFileSync(p2, 'utf8'));
    }
    console.log(tag, 'errors:', errors);
    await ctx.close();
  }
  await browser.close();
})();
