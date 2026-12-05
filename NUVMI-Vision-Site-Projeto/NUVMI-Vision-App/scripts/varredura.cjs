// Varredura das telas: abre cada endereço de scripts/varredura-rotas.txt no build (dist/) e confere
// erro no console, um único título (h1), tela vazia e rolagem lateral.
//
//   npm run build && npm run varredura            dono da demonstração, no computador (1440 px) e no celular (390 px)
//   npm run build && npm run varredura:perfis     os outros perfis (gerente, coordenador, operadora, visualizadora, técnico, parceiro, moradora)
//
// Precisa do Playwright com o Chromium (não é dependência do projeto: `npm i -D playwright && npx playwright install chromium`).
// Antes de abrir o navegador, confere se toda rota declarada em src/pages/*/index.tsx tem um endereço de exemplo na lista.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const PORT = Number(process.env.VARREDURA_PORT || 4180);
const BASE = `http://127.0.0.1:${PORT}/#`;
const STORAGE_KEY = 'nuvmi-vision-app-v3';
const PROFILES = ['usr-05', 'usr-06', 'usr-02', 'usr-04', 'usr-09', 'usr-07', 'usr-08'];
const byProfile = process.argv.includes('--perfis');

const routes = fs.readFileSync(path.join(__dirname, 'varredura-rotas.txt'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

/** Rotas declaradas no código que não têm endereço de exemplo na lista. */
function missingRoutes() {
  const files = [];
  (function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name);
      if (fs.statSync(file).isDirectory()) walk(file); else if (name === 'index.tsx') files.push(file);
    }
  })(path.join(root, 'src', 'pages'));
  const patterns = new Set(['/dashboard', '/revendas', '/revendas/nova', '/integradores', '/integradores/novo']);
  for (const file of files) for (const m of fs.readFileSync(file, 'utf8').matchAll(/path:\s*'(\/[^']*)'/g)) patterns.add(m[1]);
  const plain = routes.map(r => r.split('?')[0]);
  return [...patterns].filter(pattern => {
    const source = pattern.split('/').map(seg => seg.endsWith('?') ? '\u0000' : seg.startsWith(':') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('/').replace(/\/\u0000/g, '(/[^/]+)?');
    const re = new RegExp(`^${source}$`);
    return !plain.some(r => re.test(r));
  }).sort();
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(`http://127.0.0.1:${PORT}/`); if (res.ok) return; } catch { /* ainda subindo */ }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error(`O servidor de conferência não respondeu na porta ${PORT}.`);
}

/** Abre os endereços numa página e devolve os problemas. */
async function sweep(page, errors) {
  const bad = [];
  let denied = 0;
  for (const route of routes) {
    errors.length = 0;
    await page.goto(BASE + route);
    await page.waitForTimeout(450);
    const info = await page.evaluate(() => ({
      h1: document.querySelectorAll('h1').length,
      title: (document.querySelector('h1') || {}).textContent || '',
      scroll: document.documentElement.scrollWidth > innerWidth + 1,
      blank: document.body.innerText.trim().length < 40
    }));
    if (/^Sem permiss/i.test(info.title)) denied++;
    const why = [info.h1 !== 1 && `${info.h1} títulos h1`, info.scroll && 'rolagem lateral', info.blank && 'tela vazia', ...errors.slice(0, 2)].filter(Boolean);
    if (why.length) bad.push(`${route}  →  ${why.join(' | ')}`);
  }
  return { bad, denied };
}

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

(async () => {
  const missing = missingRoutes();
  if (missing.length) { console.error(`Rotas sem endereço de exemplo em scripts/varredura-rotas.txt:\n  ${missing.join('\n  ')}`); process.exit(1); }
  if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) { console.error('Falta o build. Rode "npm run build" antes.'); process.exit(1); }
  let chromium;
  try { ({ chromium } = require('playwright')); } catch { console.error('Falta o Playwright. Veja o começo de scripts/varredura.cjs.'); process.exit(1); }

  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
  let failed = 0;
  try {
    await waitForServer();
    const browser = await chromium.launch();
    if (!byProfile) {
      for (const [label, viewport] of [['computador (1440 px)', { width: 1440, height: 900 }], ['celular (390 px)', { width: 390, height: 844 }]]) {
        const context = await browser.newContext({ viewport });
        const page = await context.newPage();
        const { bad } = await sweep(page, watch(page));
        console.log(`${label}: ${routes.length} endereços, ${bad.length} com problema`);
        bad.forEach(line => console.log(`  ${line}`));
        failed += bad.length;
        await context.close();
      }
    } else {
      const results = await Promise.all(PROFILES.map(async userId => {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        // Primeira visita grava os dados de exemplo; depois a troca de perfil entra direto nesses dados, antes de o app abrir.
        const first = await context.newPage();
        await first.goto(`${BASE}/inicio`);
        await first.waitForFunction(key => !!localStorage.getItem(key), STORAGE_KEY);
        const who = await first.evaluate(([key, id]) => { const u = JSON.parse(localStorage.getItem(key)).collections.users.find(x => x.id === id); return u ? `${u.name} (${u.role}, ${u.tier})` : id; }, [STORAGE_KEY, userId]);
        await first.close();
        await context.addInitScript(([key, id]) => {
          try {
            const state = JSON.parse(localStorage.getItem(key));
            if (state) { state.impersonation = { userId: id, reason: 'Varredura das telas por perfil', startedAt: new Date().toISOString() }; localStorage.setItem(key, JSON.stringify(state)); }
          } catch { /* sem dados: a primeira visita falhou */ }
        }, [STORAGE_KEY, userId]);
        const page = await context.newPage();
        const result = await sweep(page, watch(page));
        await context.close();
        return { who, ...result };
      }));
      for (const r of results) {
        console.log(`${r.who}: abre ${routes.length - r.denied}, barrado em ${r.denied}, ${r.bad.length} com problema`);
        r.bad.forEach(line => console.log(`  ${line}`));
        failed += r.bad.length;
      }
    }
    await browser.close();
  } finally {
    server.kill();
  }
  console.log(failed ? `\n${failed} problema(s).` : '\nTudo certo.');
  process.exit(failed ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
