import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const page = await browser.newPage();
page.on('console', m => console.log('console', m.type(), m.text()));
await page.goto('http://127.0.0.1:5180/login');
await page.waitForTimeout(2000);
console.log(page.url(), (await page.content()).slice(0, 1500));
await browser.close();
