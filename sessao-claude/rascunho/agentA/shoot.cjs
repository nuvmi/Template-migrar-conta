const { chromium } = require(process.env.PW || 'playwright');
const out = '/tmp/claude-0/s/106239091815/scratchpad/agentA/';
const base = 'http://127.0.0.1:5281/#';
const tabs = ['visao','carteira','atendidas','planos','marca','avisos','equipe'];
const pages = [
  ['parceiros','/parceiros'], ['parceiros-integrador','/parceiros?tipo=integrador'],
  ...tabs.map(t => [`rev01-${t}`, `/parceiros/rev-01?aba=${t}`]),
  ['rev03','/parceiros/rev-03'], ['rev03-atendidas','/parceiros/rev-03?aba=atendidas'], ['rev03-avisos','/parceiros/rev-03?aba=avisos'],
  ['novo','/parceiros/novo'], ['rev01-editar','/parceiros/rev-01/editar'],
  ['emp01','/empresas/emp-01'], ['emp01-editar','/empresas/emp-01/editar'], ['empresas','/empresas?integrador=rev-03'],
];
(async () => {
  const browser = await chromium.launch();
  for (const [w, h, tag] of [[1440, 900, 'd'], [390, 844, 'm']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    for (const [name, path] of pages) {
      errors.length = 0;
      await page.goto(base + path);
      await page.waitForTimeout(900);
      const info = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, sw: document.documentElement.scrollWidth, iw: window.innerWidth,
        wide: [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest('.table-wrap, .tabs')).slice(0,3).map(e => e.className.toString().slice(0,60)) }));
      await page.screenshot({ path: `${out}${tag}-${name}.png`, fullPage: true });
      console.log(tag, name, 'h1=' + info.h1, info.sw > info.iw ? `HSCROLL ${info.sw}>${info.iw} ${info.wide}` : 'ok', errors.length ? 'ERR ' + errors.join(' | ').slice(0, 300) : '');
    }
    await ctx.close();
  }
  await browser.close();
})();
