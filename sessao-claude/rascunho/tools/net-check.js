// Servidor estático + API falsa; registra os pedidos ao abrir #/inicio e depois #/painel.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); });
}).listen(5198);
const user = { id: 'usr-01', name: 'Carlos Mendes', email: 'carlos@exemplo.test', role: 'admin', tier: 'plataforma', platformAccess: true };
const api = {
  '/auth/session': { user }, '/me': { name: 'Carlos Mendes', email: 'carlos@exemplo.test', company: 'Empresa Exemplo' },
  '/events/summary': { open: 3, hasNew: true }, '/settings': {}
};
const apiCalls = [];
http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:5198', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const p = req.url.split('?')[0]; apiCalls.push(p);
  res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
  res.end(JSON.stringify(api[p] ?? []));
}).listen(5199);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const files = [];
  page.on('request', r => { if (r.url().includes(':5198')) files.push(r.url().replace('http://127.0.0.1:5198/', '')); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:5198/#/inicio'); await page.waitForTimeout(2500);
  console.log('H1:', await page.locator('h1').innerText());
  console.log('VISAO GERAL arquivos:', files.join(' | '));
  console.log('VISAO GERAL API:', apiCalls.join(' | '));
  files.length = 0; apiCalls.length = 0;
  await page.click('a.nav-item[href="#/painel"]'); await page.waitForTimeout(2000);
  console.log('PAINEL h1:', await page.locator('h1').innerText());
  console.log('PAINEL arquivos:', files.join(' | '));
  console.log('PAINEL API:', apiCalls.join(' | '));
  console.log('erros:', errors);
  await browser.close(); process.exit(0);
})();
