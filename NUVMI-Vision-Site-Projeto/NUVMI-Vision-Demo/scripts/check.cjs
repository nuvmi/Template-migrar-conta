'use strict';

// Confere os dois arquivos gerados pelo build (index.html e mobile.html, na raiz da pasta).
const fs = require('node:fs');
const path = require('node:path');
const { PAGES } = require('./build.cjs');

const ROOT = path.resolve(__dirname, '..');

function validateDist(dist = ROOT) {
  const errors = [];
  if (!fs.existsSync(dist)) return { errors: ['pasta não encontrada: rode npm run build'] };
  for (const page of PAGES) {
    const file = path.join(dist, page);
    if (!fs.existsSync(file)) { errors.push(`${page}: não gerado (rode npm run build)`); continue; }
    const html = fs.readFileSync(file, 'utf8');
    if (/@(include|asset):/.test(html)) errors.push(`${page}: marcador não substituído`);
    if (!/<div id="app">/.test(html)) errors.push(`${page}: falta div#app`);
    if (!/<html lang="pt-BR"/.test(html)) errors.push(`${page}: falta lang="pt-BR"`);
    const external = html.match(/\b(?:src|href)=["']https?:\/\/[^"']+/g);
    if (external) errors.push(`${page}: referência externa ${external[0]}`);
    if (/url\(\s*["']?https?:/.test(html)) errors.push(`${page}: url() externa no CSS`);
  }
  return { errors };
}

module.exports = { validateDist };

if (require.main === module) {
  const { errors } = validateDist();
  if (errors.length) {
    for (const error of errors) console.error(`✗ ${error}`);
    process.exit(1);
  }
  console.log(`✓ ok: ${PAGES.join(', ')}`);
}
