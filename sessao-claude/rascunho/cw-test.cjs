const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5193';
const PASSWORD = 'SenhaSecreta-XYZ-987';
const HEADER = 'TokenCabecalho-QWE-555';
const shots = '/tmp/claude-0/s/106239091815/scratchpad/shots';
require('fs').mkdirSync(shots, { recursive: true });

async function check(page, label) {
  const r = await page.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }));
  const msg = `${label}: h1=${r.h1} scroll=${r.sw}/${r.cw}`;
  if (r.h1 !== 1 || r.sw > r.cw) console.log('PROBLEM', msg); else console.log(msg);
}

async function run(width) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(BASE + '/#/cameras/nova');
  await page.waitForSelector('#cw-name');
  await check(page, `${width} identificacao`);
  await page.screenshot({ path: `${shots}/${width}-1.png`, fullPage: true });
  await page.fill('#cw-name', 'Portaria teste ' + width);
  const companyDisabled = await page.locator('#cw-companyId').isDisabled();
  if (!companyDisabled) await page.selectOption('#cw-companyId', 'emp-01');
  await page.waitForSelector('#cw-unitId');
  await page.selectOption('#cw-unitId', { index: 1 });
  await page.fill('#cw-location', 'Entrada principal');
  // salvar rascunho
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await page.waitForURL(/\/editar/);
  console.log('after draft url', page.url());
  await page.waitForSelector('#cw-name');
  // conexão
  await page.getByRole('button', { name: /Próximo: Conexão/ }).click();
  await page.waitForSelector('#cw-host');
  await check(page, `${width} conexao`);
  await page.fill('#cw-host', '203.0.113.25');
  await page.fill('#cw-username', 'nuvmi');
  await page.fill('#cw-password', PASSWORD);
  await page.getByRole('button', { name: /Mostrar senha/ }).click();
  await page.getByRole('button', { name: /Testar conexão/ }).click();
  await page.waitForSelector('.cw-test-list', { timeout: 5000 });
  await page.screenshot({ path: `${shots}/${width}-2.png`, fullPage: true });
  await page.getByRole('button', { name: /Próximo: Gravação/ }).click();
  await page.waitForSelector('#cw-retention');
  await page.fill('#cw-retention', '45');
  await page.getByRole('button', { name: 'Adicionar faixa' }).click();
  await check(page, `${width} gravacao`);
  await page.screenshot({ path: `${shots}/${width}-3.png`, fullPage: true });
  await page.getByRole('button', { name: /Próximo: Inteligência/ }).click();
  await page.locator('#cw-alg-plates .cw-toggle').click();
  await page.locator('#cw-alg-facial .cw-toggle').click();
  await check(page, `${width} inteligencia`);
  await page.screenshot({ path: `${shots}/${width}-4.png`, fullPage: true });
  await page.getByRole('button', { name: /Próximo: Localização/ }).click();
  await page.fill('#cw-lat', '-16,6801');
  await page.fill('#cw-lng', '-49,2702');
  await page.fill('#cw-heading', '120');
  await page.fill('#cw-cep', '74000-000');
  await check(page, `${width} localizacao`);
  await page.screenshot({ path: `${shots}/${width}-5.png`, fullPage: true });
  await page.getByRole('button', { name: /Próximo: Acesso/ }).click();
  await page.locator('.cw-group').first().click();
  await check(page, `${width} acesso`);
  await page.screenshot({ path: `${shots}/${width}-6.png`, fullPage: true });
  await page.getByRole('button', { name: /Próximo: Integrações/ }).click();
  await page.getByRole('button', { name: 'Adicionar botão' }).click();
  await page.fill('#cw-action-0-name', 'Abrir portão');
  await page.fill('#cw-action-0-url', 'https://portao.exemplo.test/abrir');
  await page.getByRole('button', { name: 'Adicionar cabeçalho' }).click();
  await page.getByLabel('Nome do cabeçalho 1').fill('Authorization');
  await page.getByLabel('Valor do cabeçalho 1').fill(HEADER);
  await page.fill('#cw-action-0-body', '{"porta": 1}');
  await page.locator('#cw-action-0').getByRole('button', { name: 'Testar' }).click();
  await check(page, `${width} integracoes`);
  await page.screenshot({ path: `${shots}/${width}-7.png`, fullPage: true });
  await page.getByRole('button', { name: /Próximo: Revisão/ }).click();
  await page.waitForSelector('.cw-review');
  await check(page, `${width} revisao`);
  await page.screenshot({ path: `${shots}/${width}-8.png`, fullPage: true });
  // Volta livre para Identificação e confere que nada se perdeu
  await page.locator(width < 768 ? '.cw-dot-step >> nth=0' : '.cw-step >> nth=0').click();
  console.log('name kept:', await page.inputValue('#cw-name'));
  await page.locator(width < 768 ? '.cw-dot-step >> nth=7' : '.cw-step >> nth=7').click();
  const problems = await page.locator('.cw-problem-link').allTextContents();
  console.log('problems:', problems);
  const activate = page.getByRole('button', { name: 'Ativar câmera' });
  console.log('activate disabled:', await activate.isDisabled());
  await activate.click();
  await page.waitForURL(u => !u.pathname.endsWith('/editar'), { timeout: 5000 });
  console.log('after activate url', page.url());
  await page.waitForTimeout(500);
  const html = await page.evaluate(() => document.documentElement.outerHTML);
  const store = await page.evaluate(() => localStorage.getItem('nuvmi-vision-app-v3') || '');
  const data = JSON.parse(store);
  const camsJson = JSON.stringify(data.collections.cameras);
  const created = data.collections.cameras.find(c => c.name === 'Portaria teste ' + width);
  console.log('created:', created && { id: created.id, status: created.status, unit: created.unit, ip: created.ip, passwordSet: created.connection.passwordSet, actions: created.actions, server: created.videoServer });
  console.log('groups with cam:', data.collections.groups.filter(g => g.cameraIds.includes(created.id)).map(g => g.id));
  console.log('pwd in html:', html.includes(PASSWORD), 'pwd in cams:', camsJson.includes(PASSWORD), 'header in cams:', camsJson.includes(HEADER), 'header in html:', html.includes(HEADER));
  console.log('errors:', errors);
  await browser.close();
}

(async () => { for (const w of [1440, 390]) { console.log('=== ' + w); await run(w); } })().catch(e => { console.error(e); process.exit(1); });
