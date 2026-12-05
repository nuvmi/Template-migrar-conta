'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PAGES, render } = require('../scripts/build.cjs');
const { validateDist } = require('../scripts/check.cjs');

const ROOT = path.resolve(__dirname, '..');
const listFiles = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? listFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
const rel = (base, file) => path.relative(base, file).split(path.sep).join('/');

function references(kind) {
  const used = new Set();
  const scan = text => {
    for (const match of text.matchAll(new RegExp(`@${kind}:([^@]+)@`, 'g'))) used.add(match[1]);
  };
  for (const file of listFiles(path.join(ROOT, 'src'))) scan(fs.readFileSync(file, 'utf8'));
  return used;
}

test('cada arquivo de src/ é usado por algum modelo', () => {
  const included = references('include');
  const sources = listFiles(path.join(ROOT, 'src')).map(file => rel(path.join(ROOT, 'src'), file))
    .filter(file => !file.startsWith('pages/'));
  assert.deepEqual(sources.filter(file => !included.has(file)), []);
  assert.deepEqual([...included].filter(file => !sources.includes(file)), []);
});

test('cada asset é usado e existe uma única vez', () => {
  const used = references('asset');
  const assets = listFiles(path.join(ROOT, 'assets')).map(file => rel(path.join(ROOT, 'assets'), file));
  assert.deepEqual(assets.filter(file => !used.has(file)).sort(), []);
  assert.deepEqual([...used].filter(file => !assets.includes(file)), []);
});

test('os dois arquivos gerados são autocontidos e sem marcadores', () => {
  for (const page of PAGES) {
    const html = render(page);
    assert.doesNotMatch(html, /@(include|asset):/, page);
    assert.doesNotMatch(html, /\b(?:src|href)=["']https?:/, page);
    assert.match(html, /<html lang="pt-BR"/, page);
  }
});

test('web e mobile usam as mesmas fontes e a mesma base visual', () => {
  for (const shared of ['shared/fonts.css', 'shared/base.css', 'shared/core.js', 'shared/acesso.js']) {
    for (const page of PAGES) {
      assert.ok(fs.readFileSync(path.join(ROOT, 'src/pages', page), 'utf8').includes(`@include:${shared}@`), `${page}: ${shared}`);
    }
  }
});

test('mobile tem as abas de navegação próprias', () => {
  const html = render('mobile.html');
  for (const route of ['/dashboard', '/cameras', '/alertas', '/gravacoes', '/mais']) assert.ok(html.includes(`'${route}'`), route);
});

test('check informa quando o build não foi gerado', () => {
  const result = validateDist(path.join(__dirname, 'dist-inexistente'));
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /npm run build/);
});
