// Perfil operador (sem share/schedule) e visualizador (sem export): botões somem.
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch();
  for (const role of ['operator', 'viewer']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
    await p.goto('http://localhost:5182/#/gravacoes/cortes'); await p.waitForTimeout(800);
    const keys = await p.evaluate(() => Object.keys(localStorage));
    const pk = keys.find(k => /pref/i.test(k));
    await p.evaluate(([k, role]) => { const v = JSON.parse(localStorage.getItem(k) || '{}'); v.role = role; localStorage.setItem(k, JSON.stringify(v)); }, [pk, role]);
    await p.reload(); await p.waitForTimeout(1200);
    console.log(role, pk, 'baixar', await p.getByRole('button', { name: /^Baixar CRT/ }).count(), 'link', await p.getByRole('button', { name: /^Criar link de/ }).count(), 'novo corte', await p.getByRole('link', { name: 'Novo corte' }).count());
    await p.goto('http://localhost:5182/#/gravacoes/timelapse/novo'); await p.waitForTimeout(1000);
    console.log(role, 'agendar disabled', await p.getByRole('radio', { name: /Agendar/ }).isDisabled().catch(() => 'n/a'), 'h1', await p.locator('h1').innerText());
    await ctx.close();
  }
  await b.close(); })();
