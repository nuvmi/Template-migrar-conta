const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1400 } });
  page.on('console', m => console.log('console', m.type(), m.text()));
  await page.goto('http://127.0.0.1:5193/#/cameras/cam-01'); await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /Mostrar/ }).click(); await page.waitForTimeout(800);
  await page.screenshot({ path: 'shots/dbg.png' });
  console.log(await page.locator('.op-cd-access').innerText());
  console.log(await page.locator('.toast-stack').innerText().catch(() => 'no toast'));
  await browser.close();
})();
