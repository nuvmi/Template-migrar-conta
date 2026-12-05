import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const out = '/tmp/claude-0/s/106239091815/scratchpad/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const width of [390, 1280]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('http://127.0.0.1:5180/');
  
  await page.waitForTimeout(800);
  await page.goto('http://127.0.0.1:5180/#/empresas/emp-01?aba=blocos');
  await page.waitForTimeout(800);
  await page.locator('.pl-block summary').first().click();
  await page.waitForTimeout(200);
  const sw = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth, document.querySelectorAll('h1').length]);
  console.log(width, 'scroll/client/h1', sw);
  await page.screenshot({ path: `${out}blocos-${width}.png`, fullPage: true });
  await page.goto('http://127.0.0.1:5180/#/usuarios/usr-08/editar');
  await page.waitForTimeout(800);
  console.log(width, 'user form', await page.evaluate(() => [document.querySelector('#uf-blockId')?.value, document.querySelector('#uf-apartment')?.value, document.documentElement.scrollWidth]));
  await page.screenshot({ path: `${out}userform-${width}.png`, fullPage: true });
  await page.goto('http://127.0.0.1:5180/#/usuarios/usr-08');
  await page.waitForTimeout(600);
  console.log(width, 'detail', await page.locator('dt:has-text("Apartamento") + dd').textContent().catch(() => 'n/a'));
  await page.goto('http://127.0.0.1:5180/#/empresas');
  await page.waitForTimeout(600);
  console.log(width, 'list scroll', await page.evaluate(() => document.documentElement.scrollWidth));
  console.log('errors', errors);
  await page.close();
}
await browser.close();
