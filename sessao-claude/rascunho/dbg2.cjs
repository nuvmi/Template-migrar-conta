const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto('http://127.0.0.1:5193/#/cameras/cam-01'); await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Reiniciar stream' }).click(); await page.waitForTimeout(400);
  await page.screenshot({ path: 'shots/dbg-modal.png' });
  console.log(await page.locator('.modal').innerText().catch(()=>'no modal'));
  await page.locator('.modal').getByRole('button', { name: 'Reiniciar' }).click(); await page.waitForTimeout(600);
  console.log(await page.locator('.toast-stack').innerText().catch(() => 'no toast'));
  await browser.close();
})();
