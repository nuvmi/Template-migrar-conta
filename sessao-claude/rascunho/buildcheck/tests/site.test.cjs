'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pages } = require('../src/pages.cjs');
const { header, footer, videoDialog } = require('../src/components.cjs');
const { EXPECTED_PAGES, inspectMarkup, localReference, validateDist } = require('../scripts/check.cjs');

test('páginas esperadas têm conteúdo próprio, título e descrição', () => {
  assert.deepEqual(pages.map(page => page.file).sort(), [...EXPECTED_PAGES].sort());
  assert.equal(new Set(pages.map(page => page.title)).size, pages.length);
  for (const page of pages) {
    assert.ok(page.title.trim(), page.file);
    assert.ok(page.description.trim(), page.file);
    assert.ok(page.render().length > 100, page.file);
  }
});

test('cada página renderiza uma hierarquia e controles acessíveis sem IDs duplicados', () => {
  const problems = pages.flatMap(page => inspectMarkup(
    `${header(page.active)}<main id="conteudo">${page.render()}</main>${footer()}${videoDialog()}`,
    page.file,
    { document: false }
  ));
  assert.deepEqual(problems, []);
});

test('links de páginas e âncoras geradas apontam para destinos existentes', () => {
  const files = new Map(pages.map(page => [page.file, page.render()]));
  for (const page of pages) {
    const html = `${header(page.active)}<main id="conteudo">${page.render()}</main>${footer()}`;
    for (const match of html.matchAll(/href=["']@page:([^@]+)@(?:#([^"']+))?["']/g)) {
      assert.ok(files.has(match[1]), `${page.file}: ${match[1]}`);
      if (match[2]) assert.match(files.get(match[1]), new RegExp(`id=["']${match[2]}["']`), `${page.file}: ${match[2]}`);
    }
  }
});

test('links da demonstração abrem o projeto separado em nova aba', () => {
  const { demoUrls } = require('../site.config.cjs');
  for (const url of Object.values(demoUrls)) assert.match(url, /^https:\/\//);
  let count = 0;
  for (const page of pages) {
    const html = `${header(page.active)}<main id="conteudo">${page.render()}</main>${footer()}`;
    assert.doesNotMatch(html, /data-demo=/, page.file);
    for (const match of html.matchAll(/<a\b[^>]*href=["']@demo:([^@]+)@["'][^>]*>/g)) {
      count++;
      assert.ok(demoUrls[match[1]], `${page.file}: demonstração "${match[1]}" sem endereço em site.config.cjs`);
      assert.match(match[0], /target="_blank"/, page.file);
      assert.match(match[0], /rel="noopener"/, page.file);
    }
  }
  assert.ok(count > 0);
});

test('abas têm associações completas e um único painel inicial', () => {
  for (const page of pages) {
    const html = page.render();
    if (!html.includes('data-showcase-tabs')) continue;
    const tabs = Array.from(html.matchAll(/<button\b([^>]*data-showcase-tab[^>]*)>/g), match => match[1]);
    assert.equal(tabs.length, 3, page.file);
    assert.equal(tabs.filter(tab => tab.includes('aria-selected="true"')).length, 1, page.file);
    assert.equal((html.match(/data-showcase-panel="[^"]+" hidden/g) || []).length, 2, page.file);
    for (const tab of tabs) {
      const id = tab.match(/aria-controls="([^"]+)"/)[1];
      assert.ok(html.includes(`id="${id}"`), `${page.file}: ${id}`);
    }
  }
});

test('contato começa sem envio externo e oferece revisão explícita', () => {
  const html = pages.find(page => page.file === 'contato.html').render();
  const form = html.match(/<form\b[^>]*>/)[0];
  assert.doesNotMatch(form, /\baction\s*=/);
  assert.match(html, /id="contact-result"[^>]*\bhidden\b/);
  assert.match(html, /id="contact-preview"[^>]*\breadonly\b/);
  assert.match(html, /Continuar no WhatsApp/);
  assert.match(html, /https:\/\/wa\.me\/5562993099719/);
  assert.match(html, /name="nome"[^>]*\brequired\b/);
});

test('validador detecta opção quebrada e campo sem label', () => {
  const bad = '<h1>Contato</h1><select name="cameras"><option>Uma</option>Duas</option></select>';
  const errors = inspectMarkup(bad, 'fragmento', { document: false });
  assert.ok(errors.some(error => error.includes('desequilibradas')));
  assert.ok(errors.some(error => error.includes('sem label')));
});

test('referências locais resolvem pastas, âncoras, query strings e caminhos absolutos', () => {
  const root = path.resolve('/tmp/nuvmi-check');
  const file = path.join(root, 'solucoes', 'vms.html');
  assert.equal(localReference('../contato.html?origem=vms#contact-form', file, root).path, path.join(root, 'contato.html'));
  assert.equal(localReference('../contato.html?origem=vms#contact-form', file, root).hash, 'contact-form');
  assert.equal(localReference('/assets/font.ttf', file, root).path, path.join(root, 'assets', 'font.ttf'));
  assert.equal(localReference('data:image/png;base64,AAAA', file, root), null);
  assert.equal(localReference('https://nuvmi.vision/privacidade', file, root), null);
  assert.ok(localReference('../../../fora.html', file, root).error);
});

test('check informa claramente quando o build não foi gerado', () => {
  const result = validateDist(path.join(__dirname, 'dist-inexistente-validacao'));
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /npm run build/);
});
