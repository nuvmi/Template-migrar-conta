'use strict';

// Monta os dois arquivos da demonstração (web e mobile) a partir de src/ e assets/.
// Cada arquivo gerado é autocontido: CSS, JS, fontes e imagens vão embutidos.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const ASSETS = path.join(ROOT, 'assets');
const PAGES = ['index.html', 'mobile.html'];
const MIME = { '.png': 'image/png', '.ttf': 'font/ttf' };

function readSource(rel) {
  const file = path.join(SRC, rel);
  if (!fs.existsSync(file)) throw new Error(`Arquivo de origem não encontrado: src/${rel}`);
  return fs.readFileSync(file, 'utf8');
}

function assetDataUri(rel) {
  const file = path.join(ASSETS, rel);
  const mime = MIME[path.extname(rel)];
  if (!mime) throw new Error(`Tipo de asset não suportado: assets/${rel}`);
  if (!fs.existsSync(file)) throw new Error(`Asset não encontrado: assets/${rel}`);
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

function render(page) {
  const cache = new Map();
  const uri = rel => {
    if (!cache.has(rel)) cache.set(rel, assetDataUri(rel));
    return cache.get(rel);
  };
  return readSource(`pages/${page}`)
    .replace(/@include:([^@]+)@/g, (_, rel) => readSource(rel))
    .replace(/@asset:([^@]+)@/g, (_, rel) => uri(rel));
}

function build(outDir = ROOT) {
  fs.mkdirSync(outDir, { recursive: true });
  const results = PAGES.map(page => {
    const html = render(page);
    fs.writeFileSync(path.join(outDir, page), html);
    return { page, bytes: Buffer.byteLength(html) };
  });
  return results;
}

module.exports = { PAGES, render, build };

if (require.main === module) {
  for (const { page, bytes } of build()) console.log(`${page}  ${(bytes / 1024).toFixed(0)} KB`);
}
