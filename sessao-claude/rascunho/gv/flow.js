const { chromium } = require('playwright');
const S = '/tmp/claude-0/s/106239091815/scratchpad/shots/gv-';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:5181/#/gravacoes?camera=cam-01');
  await p.waitForTimeout(2000);
  // zoom 5 min
  await p.getByRole('radio', { name: '5 min' }).click();
  const ticks = await p.locator('.gv-ticks span').allTextContents();
  console.log('ticks 5min', ticks);
  await p.getByRole('radio', { name: '1 h' }).click();
  console.log('ticks 1h', await p.locator('.gv-ticks span').allTextContents());
  // drag end handle to right
  const end = p.getByRole('slider', { name: 'Fim do corte' });
  const box = await end.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + 150, box.y + box.height / 2, { steps: 5 });
  await p.mouse.up();
  console.log('end after drag', await end.getAttribute('aria-valuetext'));
  // keyboard on start
  const st = p.getByRole('slider', { name: 'Início do corte' });
  await st.focus(); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Shift+ArrowLeft');
  console.log('start after keys', await st.getAttribute('aria-valuetext'));
  console.log('summary', await p.locator('.gv-summary').textContent());
  // seek via +30 and mark end
  await p.getByRole('button', { name: '+30 s' }).click();
  await p.getByRole('button', { name: /Marcar fim/ }).click();
  console.log('end after mark', await end.getAttribute('aria-valuetext'), await p.locator('.op-playback-time').textContent());
  // type start in field
  const startInput = p.locator('.gv-range input').first();
  await startInput.fill('15:30:00');
  console.log('start after typing', await st.getAttribute('aria-valuetext'), await p.locator('.gv-summary').textContent());
  // gap test: 02:00 → 03:00
  await startInput.fill('02:00:00');
  await p.locator('.gv-range input').nth(1).fill('03:00:00');
  console.log('gap', await p.locator('.gv-callout').first().textContent().catch(() => 'none'));
  console.log('problems', await p.locator('.gv-problems').textContent().catch(() => 'none'));
  await p.locator('.gv-range input').nth(1).fill('02:05:00');
  await p.screenshot({ path: S + 'flow-before.png', fullPage: true });
  await p.getByRole('button', { name: 'Gerar corte' }).click();
  await p.waitForTimeout(800);
  console.log('toast', await p.locator('.toast').allTextContents());
  console.log('created', await p.locator('.gv-created').textContent());
  for (let i = 0; i < 8; i++) {
    console.log('t' + i * 2, (await p.locator('.gv-clip-row').first().textContent()));
    if (i === 3) await p.screenshot({ path: S + 'flow-processing.png', fullPage: true });
    await p.waitForTimeout(2000);
  }
  await p.screenshot({ path: S + 'flow-after.png', fullPage: true });
  console.log('errors', errs);
  await b.close();
})();
