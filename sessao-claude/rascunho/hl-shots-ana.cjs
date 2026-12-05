const { chromium } = require('playwright');
const BASE = 'http://localhost:4181/#';
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/shots';
const who = process.argv[2] || 'carlos';
const route = process.argv[3] || '/saude';
const tag = process.argv[4] || 'saude';
const users = { carlos: null, sofia: 'usr-05', ana: 'usr-02', bruno: 'usr-06' };
(async () => {
  const b = await chromium.launch();
  for (const [vt, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); });
    await p.goto(BASE + '/inicio'); await p.waitForTimeout(800);
    if (users[who]) {
      await p.evaluate(id => { const k = 'nuvmi-vision-app-v3'; const s = JSON.parse(localStorage.getItem(k)); if (id === 'usr-02') { const u = s.collections.users.find(x => x.id === id); if (!u.permissions.includes('health.view')) u.permissions.push('health.view'); } s.impersonation = { userId: id, reason: 'Conferir a saúde das câmeras', startedAt: new Date().toISOString() }; localStorage.setItem(k, JSON.stringify(s)); }, users[who]);
    }
    await p.goto(BASE + route); await p.reload(); await p.waitForTimeout(1600);
    await p.screenshot({ path: `${OUT}/hl-${tag}-${who}-${vt}.png`, fullPage: true });
    const info = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, sx: document.documentElement.scrollWidth > innerWidth, sw: document.documentElement.scrollWidth }));
    console.log(vt, who, JSON.stringify(info), JSON.stringify(errs));
    await ctx.close();
  }
  await b.close();
})();
