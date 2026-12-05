const { chromium } = require('playwright');
const BASE = 'http://localhost:4181/#';
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/shots';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); });
  const toast = async () => (await p.locator('.toast').allTextContents()).join(' | ');
  await p.goto(BASE + '/saude'); await p.waitForTimeout(1500);

  // 1. Abrir chamado para "Recepção · Torre 1" (relógio errado)
  const row = p.locator('tr', { hasText: 'Relógio errado' });
  await row.getByRole('button', { name: 'Abrir chamado' }).click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/hl-flow-1-abrir.png` });
  await p.locator('.modal').getByRole('button', { name: 'Abrir chamado' }).click();
  await p.waitForTimeout(700);
  console.log('abrir:', await toast());
  const tkText = await row.locator('.hl-ticket-link strong').textContent().catch(() => 'sem link');
  console.log('linha agora:', tkText);

  // 2. Abrir detalhe e mudar status
  await row.locator('.hl-ticket-link').click();
  await p.waitForTimeout(500);
  console.log('url:', p.url());
  await p.selectOption('#hl-tk-status', 'on_way');
  await p.fill('#hl-tk-note', 'Técnico sai às 16:30.');
  await p.getByRole('button', { name: 'Salvar' }).click();
  await p.waitForTimeout(600);
  console.log('status1:', await toast());
  await p.selectOption('#hl-tk-status', 'resolved');
  await p.getByRole('button', { name: 'Salvar' }).click();
  await p.waitForTimeout(700);
  console.log('status2:', await toast(), '| badge:', await p.locator('.hl-tk-head .badge').textContent());
  await p.screenshot({ path: `${OUT}/hl-flow-2-chamado.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  console.log('url apos fechar:', p.url());

  // 3. Pôr em manutenção e tirar
  const row2 = p.locator('tr', { hasText: 'Gravação picotada' });
  await row2.getByRole('button', { name: 'Pôr em manutenção' }).click();
  await p.waitForTimeout(300);
  await p.selectOption('#mt-reason', 'adjust');
  await p.locator('.modal').getByRole('button', { name: 'Pôr em manutenção' }).click();
  await p.waitForTimeout(800);
  console.log('manut:', await toast());
  const mrow = p.locator('tr.hl-muted', { hasText: 'Recepção · Torre 2' });
  console.log('linha cinza:', await mrow.count());
  await p.screenshot({ path: `${OUT}/hl-flow-3-manutencao.png`, fullPage: true });
  await mrow.getByRole('button', { name: 'Tirar da manutenção' }).click();
  await p.waitForTimeout(300);
  await p.locator('.modal').getByRole('button', { name: 'Tirar da manutenção' }).click();
  await p.waitForTimeout(800);
  console.log('tirar:', await toast(), '| cinza agora:', await p.locator('tr.hl-muted', { hasText: 'Recepção · Torre 2' }).count());

  // 4. Simular queda do local (câmera da emp-01)
  await p.getByRole('button', { name: 'Simular' }).click();
  await p.waitForTimeout(300);
  const opts = await p.locator('#hl-sim-cam option').allTextContents();
  const idx = opts.findIndex(o => o.includes('Residencial Aurora'));
  await p.selectOption('#hl-sim-cam', { index: idx });
  await p.getByRole('button', { name: 'Queda do local inteiro' }).click();
  await p.waitForTimeout(1200);
  console.log('sim:', await toast());
  const site = p.locator('.hl-site-toggle');
  console.log('linhas de local:', await site.count(), await site.allTextContents());
  await site.first().click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/hl-flow-4-local.png`, fullPage: true });
  const siteRow = p.locator('tr', { has: p.locator('.hl-site-toggle') }).first();
  const btn = siteRow.getByRole('button', { name: /Abrir chamado/ });
  if (await btn.count()) {
    await btn.click(); await p.waitForTimeout(300);
    await p.locator('.modal').getByRole('button', { name: 'Abrir chamado' }).click();
    await p.waitForTimeout(800);
    console.log('chamado local:', await toast());
  }
  // Chamados tab
  await p.getByRole('link', { name: /Chamados/ }).click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${OUT}/hl-flow-5-chamados.png`, fullPage: true });

  // Unidade filtro + barra do dia
  await p.goto(BASE + '/saude'); await p.waitForTimeout(800);
  await p.locator('.hl-bar').nth(14).click();
  await p.locator('.hl-unit').first().click();
  await p.waitForTimeout(400);
  console.log('url unidade:', p.url());
  await p.screenshot({ path: `${OUT}/hl-flow-6-unidade.png`, fullPage: true });

  // 5. Relatório
  await p.goto(BASE + '/saude/relatorio'); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Gerar relatório' }).click();
  await p.waitForTimeout(900);
  console.log('rel:', await toast());
  await p.screenshot({ path: `${OUT}/hl-relatorio-carlos-d.png`, fullPage: true });
  await p.emulateMedia({ media: 'print' });
  await p.screenshot({ path: `${OUT}/hl-relatorio-print.png`, fullPage: true });
  await p.emulateMedia({ media: 'screen' });
  const audit = await p.evaluate(() => JSON.parse(localStorage.getItem('nuvmi-vision-app-v3')).collections.audit.slice(0, 8).map(a => a.action + ' ' + a.text));
  console.log('audit:', audit);
  console.log('ERRS', JSON.stringify(errs));
  await b.close();
})();
