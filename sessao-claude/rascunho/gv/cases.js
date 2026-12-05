const { chromium } = require('playwright');
const S = '/tmp/claude-0/s/106239091815/scratchpad/shots/gv-';
async function open(b, route, vw, vh, role, name) {
  const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', hasTouch: vw < 500, isMobile: vw < 500 });
  if (role) await ctx.addInitScript(r => { const k = 'nuvmi-vision-prefs'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.role = r; localStorage.setItem(k, JSON.stringify(v)); }, role);
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:5181/#' + route);
  await p.waitForTimeout(2500);
  const info = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, sw: document.documentElement.scrollWidth, iw: innerWidth,
    handles: document.querySelectorAll('.gv-handle').length, panel: !!document.querySelector('.gv-panel'), my: !!document.querySelector('.gv-myclips'),
    mark: !!document.querySelector('.gv-mark'), dl: document.querySelectorAll('.gv-clip-actions').length,
    files: [...document.querySelectorAll('.page-actions a, .page-actions button')].map(x => x.textContent),
    ev: document.querySelector('#gv-event')?.value, range: [...document.querySelectorAll('.gv-range input')].map(i => i.value), pos: document.querySelector('.op-playback-time')?.textContent }));
  console.log(name, JSON.stringify(info), errs);
  await p.screenshot({ path: S + name + '.png', fullPage: true });
  return { p, ctx };
}
(async () => {
  const b = await chromium.launch();
  await open(b, '/gravacoes?camera=cam-01&date=2026-12-01&time=13:22&event=evt-012', 1440, 900, null, 'event');
  await open(b, '/gravacoes?camera=cam-04&date=2026-11-29&time=22:14:00&event=evt-013', 1440, 900, null, 'event2');
  await open(b, '/gravacoes?camera=cam-01', 1440, 900, 'viewer', 'viewer');
  const { p } = await open(b, '/gravacoes?camera=cam-01', 390, 844, null, 'mobile');
  // touch drag on mobile
  const end = p.getByRole('slider', { name: 'Fim do corte' });
  await p.getByRole('radio', { name: '30 min' }).click();
  const bx = await end.boundingBox();
  console.log('mobile handle box', bx);
  await open(b, '/gravacoes?camera=cam-01', 390, 844, 'viewer', 'mobile-viewer');
  await b.close();
})();
