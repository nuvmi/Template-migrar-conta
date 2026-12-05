'use strict';

// Captura todas as telas da demonstração (web 1440×900 e celular 390×844) a partir de index.html e mobile.html.
// Uso: npm run build && node scripts/capturar-telas.cjs [pasta-de-saída]
// Precisa do Playwright com Chromium instalado. As imagens servem para atualizar o canvas "Mapa de telas".
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = ROOT;
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'capturas'));
const TARGETS = {
  'index.html': { tag: 'web', viewport: { width: 1440, height: 900 } },
  'mobile.html': { tag: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
};
// Telas de detalhe sem link na listagem precisam de um id de exemplo.
const FIXED_IDS = { '/ia-telefonica/chamadas/:id': 'call-01' };
const SKIP_IDS = ['nova', 'novo', 'perfis', 'pessoas', 'configuracao'];

async function firstId(page, base) {
  return page.evaluate(({ base, skip }) => {
    const re = new RegExp(`^#${base.replace(/\//g, '\\/')}\\/([^/?#]+)$`);
    for (const a of document.querySelectorAll('a[href^="#/"]')) {
      const match = a.getAttribute('href').match(re);
      if (match && !skip.includes(match[1])) return match[1];
    }
    return null;
  }, { base, skip: SKIP_IDS });
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('index.html não existe: rode npm run build');
  const browser = await chromium.launch();
  const manifest = [];
  for (const [file, cfg] of Object.entries(TARGETS)) {
    fs.mkdirSync(path.join(OUT, cfg.tag), { recursive: true });
    const context = await browser.newContext({ viewport: cfg.viewport, deviceScaleFactor: 1, isMobile: !!cfg.isMobile, hasTouch: !!cfg.hasTouch, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const url = `file://${path.join(DIST, file)}`;
    await page.goto(`${url}#/dashboard`);
    await page.waitForTimeout(600);
    const routes = await page.evaluate(() => NV.pages.map(p => ({ path: p.path, title: p.title, section: p.section || '' })));
    let index = 0;
    for (const route of routes) {
      let target = route.path;
      if (target.includes(':id')) {
        const base = target.split('/:id')[0];
        await page.goto(`${url}#${base}`);
        await page.waitForTimeout(400);
        const id = FIXED_IDS[route.path] || await firstId(page, base);
        if (!id) { console.warn(`sem id de exemplo: ${file} ${route.path}`); continue; }
        target = target.replace(':id', id);
      }
      await page.goto(`${url}#${target}`);
      await page.waitForTimeout(700);
      const name = `${String(++index).padStart(2, '0')}-${route.path.replace(/^\//, '').replace(/[/:]+/g, '-')}.jpg`;
      await page.screenshot({ path: path.join(OUT, cfg.tag, name), type: 'jpeg', quality: 80 });
      manifest.push({ ...route, tag: cfg.tag, route: target, file: `${cfg.tag}/${name}` });
    }
    await context.close();
  }
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
  await browser.close();
  console.log(`${manifest.length} telas em ${OUT}`);
})().catch(error => { console.error(error.message); process.exit(1); });
