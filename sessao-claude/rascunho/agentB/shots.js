const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/s/106239091815/scratchpad/agentB/';
const URL = 'http://127.0.0.1:5282/';
const routes = [
  ['lista', '#/grupos'], ['ficha-visao', '#/grupos/grp-01'], ['ficha-usuarios', '#/grupos/grp-01?aba=usuarios'],
  ['ficha-cameras', '#/grupos/grp-01?aba=cameras'], ['novo', '#/grupos/novo'], ['editar', '#/grupos/grp-01/editar'],
  ['filtro', '#/grupos?visibilidade=public'], ['inexistente', '#/grupos/grp-99'],
];
(async () => {
  const browser = await chromium.launch();
  for (const [vw, vh, tag] of [[1440, 900, 'web'], [390, 844, 'mob']]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
    for (const [name, hash] of routes) {
      await page.goto(URL + hash); await page.waitForTimeout(900);
      const info = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, h1t: document.querySelector('h1')?.textContent, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      console.log(tag, name, JSON.stringify(info));
      await page.screenshot({ path: `${OUT}${tag}-${name}.png`, fullPage: true });
    }
    // Fluxo: editar grp-01, remover Ana Martins, incluir de volta, remover e salvar
    await page.goto(URL + '#/grupos/grp-01/editar'); await page.waitForTimeout(900);
    await page.click('button[aria-label="Remover Ana Martins"]');
    const focused1 = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName);
    let inGroup = await page.locator('.tl-selected').first().locator('.tl-item').count();
    console.log(tag, 'após remover, no grupo:', inGroup, 'foco:', focused1);
    await page.click('button[aria-label="Incluir Ana Martins"]');
    inGroup = await page.locator('.tl-selected').first().locator('.tl-item').count();
    console.log(tag, 'após incluir, no grupo:', inGroup);
    await page.fill('.tl-available input[type=search] >> nth=1', 'garagem');
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${OUT}${tag}-fluxo-busca.png`, fullPage: true });
    await page.click('button[aria-label="Remover Ana Martins"]');
    const summary = await page.locator('.gr-impact').innerText();
    console.log(tag, 'resumo:', summary.replace(/\n/g, ' | '));
    await page.screenshot({ path: `${OUT}${tag}-fluxo-antes-salvar.png`, fullPage: true });
    await page.click('button[type=submit]');
    await page.waitForTimeout(900);
    console.log(tag, 'depois de salvar:', page.url(), await page.locator('.toast').allInnerTexts());
    await page.goto(URL + '#/grupos/grp-01?aba=usuarios'); await page.waitForTimeout(700);
    console.log(tag, 'membros:', await page.locator('.data-table tbody tr').count());
    // Novo: validação sem nome
    await page.goto(URL + '#/grupos/novo'); await page.waitForTimeout(700);
    await page.selectOption('select[name=companyId]', 'emp-02');
    await page.click('button[type=submit]'); await page.waitForTimeout(300);
    console.log(tag, 'validação:', await page.locator('.toast').allInnerTexts(), 'foco:', await page.evaluate(() => document.activeElement?.getAttribute('name')));
    await page.fill('input[name=name]', 'Grupo de teste'); 
    await page.click('button[aria-label="Incluir Pedro Lima"]');
    await page.selectOption('select[name=companyId]', 'emp-01'); await page.waitForTimeout(200);
    console.log(tag, 'troca empresa:', await page.locator('.toast').allInnerTexts());
    await page.screenshot({ path: `${OUT}${tag}-novo-troca.png`, fullPage: true });
    // Excluir
    await page.goto(URL + '#/grupos/grp-02'); await page.waitForTimeout(700);
    await page.click('button:has-text("Excluir")'); await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}${tag}-excluir.png` });
    await page.click('.modal button:has-text("Excluir grupo")'); await page.waitForTimeout(800);
    console.log(tag, 'após excluir:', page.url(), await page.locator('.data-table tbody tr').count());
    console.log(tag, 'erros console:', errors.length ? errors.join('\n') : 'nenhum');
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
