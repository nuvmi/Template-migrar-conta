'use strict';

const fs = require('node:fs');
const path = require('node:path');

const EXPECTED_PAGES = [
  'index.html', 'plataforma.html', 'solucoes.html',
  'solucoes/vms.html', 'solucoes/lpr-ocr.html',
  'solucoes/reconhecimento-facial.html', 'solucoes/analytics.html',
  'aplicativo.html', 'segmentos.html', 'contato.html', '404.html'
];
// A demonstração é publicada à parte (../NUVMI-Vision-Demo) e não faz parte desta saída.
const EXPECTED_DELIVERY_ASSETS = ['assets/apresentacao.mp4'];

function visibleMarkup(source) {
  return source.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

function attributes(tag) {
  const result = {};
  const pattern = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of tag.matchAll(pattern)) {
    result[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return result;
}

function tags(source, name) {
  return Array.from(visibleMarkup(source).matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi')), match => attributes(match[0]));
}

function inspectMarkup(source, file = 'documento.html', { document = true } = {}) {
  const errors = [];
  const html = visibleMarkup(source);
  const ids = Array.from(html.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi), match => match[1]);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  for (const id of new Set(duplicateIds)) errors.push(`${file}: id duplicado: ${id}`);
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  if (h1Count !== 1) errors.push(`${file}: esperado um h1, encontrados ${h1Count}`);
  if (document) {
    if (!/<html\b[^>]*\blang=["']pt-BR["']/i.test(html)) errors.push(`${file}: idioma pt-BR ausente`);
    const titles = Array.from(html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi));
    if (titles.length !== 1 || !titles[0][1].trim()) errors.push(`${file}: título único e preenchido ausente`);
    if (!/<meta\b[^>]*name=["']viewport["']/i.test(html)) errors.push(`${file}: viewport responsivo ausente`);
    if (!/<meta\b[^>]*name=["']description["'][^>]*content=["'][^"']+["']/i.test(html)
      && !/<meta\b[^>]*content=["'][^"']+["'][^>]*name=["']description["']/i.test(html)) {
      errors.push(`${file}: descrição da página ausente`);
    }
  }
  for (const image of tags(html, 'img')) if (!Object.hasOwn(image, 'alt')) errors.push(`${file}: imagem sem texto alternativo (${image.src || 'sem src'})`);
  const labels = new Set(tags(html, 'label').map(label => label.for).filter(Boolean));
  for (const control of [...tags(html, 'input'), ...tags(html, 'select'), ...tags(html, 'textarea')]) {
    if (['hidden', 'submit', 'button', 'reset'].includes(control.type)) continue;
    if (control['aria-label'] || control['aria-labelledby']) continue;
    if (!control.id || !labels.has(control.id)) errors.push(`${file}: campo sem label associado (${control.name || control.id || 'sem nome'})`);
  }
  for (const select of html.matchAll(/<select\b[^>]*>([\s\S]*?)<\/select>/gi)) {
    const open = (select[1].match(/<option\b/gi) || []).length;
    const close = (select[1].match(/<\/option>/gi) || []).length;
    if (open !== close) errors.push(`${file}: opções de select desequilibradas (${open} aberturas / ${close} fechamentos)`);
  }
  for (const control of tags(html, 'button')) {
    if (control['aria-controls'] && !ids.includes(control['aria-controls'])) errors.push(`${file}: aria-controls aponta para id inexistente: ${control['aria-controls']}`);
  }
  return errors;
}

function decodeEntities(value) {
  return value.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

function localReference(value, file, root) {
  value = decodeEntities(value.trim());
  if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) return null;
  const hashPosition = value.indexOf('#');
  const hash = hashPosition >= 0 ? value.slice(hashPosition + 1) : '';
  let target = (hashPosition >= 0 ? value.slice(0, hashPosition) : value).split('?')[0];
  try { target = decodeURIComponent(target); } catch (_) { return { error: `${file}: caminho com escape inválido: ${value}` }; }
  const resolved = target
    ? path.resolve(target.startsWith('/') ? root : path.dirname(file), target.startsWith('/') ? `.${target}` : target)
    : file;
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return { error: `${file}: link sai do diretório publicado: ${value}` };
  return { path: resolved, hash, original: value };
}

function walk(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(root, entry.name);
    return entry.isDirectory() ? walk(filename) : [filename];
  });
}

function validateDist(root) {
  root = path.resolve(root);
  const errors = [];
  if (!fs.existsSync(root)) return { errors: [`Saída ausente: ${root}. Execute npm run build antes de npm run check.`], pageCount: 0, assetCount: 0 };
  for (const required of [...EXPECTED_PAGES, ...EXPECTED_DELIVERY_ASSETS]) {
    if (!fs.existsSync(path.join(root, required))) errors.push(`Entrega incompleta: ${required}`);
  }
  const documents = new Map();
  const titles = new Map();
  for (const filename of EXPECTED_PAGES) {
    const absolute = path.join(root, filename);
    if (!fs.existsSync(absolute)) continue;
    const source = fs.readFileSync(absolute, 'utf8');
    documents.set(absolute, source);
    errors.push(...inspectMarkup(source, filename));
    if (/@(?:page|asset|demo):[^@]+@/.test(source)) errors.push(`${filename}: placeholder não substituído no build`);
    if (/\bdata-demo=|["'][^"']*demos\/[^"']*\.html/.test(visibleMarkup(source))) errors.push(`${filename}: a demonstração deve ser um link externo, não uma página do site`);
    const title = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    if (title && titles.has(title)) errors.push(`${filename}: título igual ao de ${titles.get(title)}`);
    if (title) titles.set(title, filename);
  }
  const resolveAndCheck = (value, filename, checkHash) => {
    const ref = localReference(value, filename, root);
    if (!ref) return;
    if (ref.error) { errors.push(ref.error); return; }
    let target = ref.path;
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    if (!fs.existsSync(target)) { errors.push(`${path.relative(root, filename)}: referência inexistente: ${ref.original}`); return; }
    if (checkHash && ref.hash && target.endsWith('.html')) {
      const markup = documents.get(target) || fs.readFileSync(target, 'utf8');
      let hash;
      try { hash = decodeURIComponent(ref.hash); } catch (_) { hash = ref.hash; }
      const ids = Array.from(visibleMarkup(markup).matchAll(/\bid\s*=\s*["']([^"']+)["']/gi), match => match[1]);
      if (!ids.includes(hash)) errors.push(`${path.relative(root, filename)}: âncora inexistente: ${ref.original}`);
    }
  };
  for (const [filename, source] of documents) {
    for (const match of visibleMarkup(source).matchAll(/\b(href|src|poster)\s*=\s*["']([^"']+)["']/gi)) resolveAndCheck(match[2], filename, match[1].toLowerCase() === 'href');
    // Include script sources without scanning the contents of inline scripts.
    for (const tag of source.matchAll(/<script\b[^>]*>/gi)) {
      const src = attributes(tag[0]).src;
      if (src) resolveAndCheck(src, filename, false);
    }
  }
  const allFiles = walk(root);
  for (const filename of allFiles.filter(file => file.endsWith('.css'))) {
    const source = fs.readFileSync(filename, 'utf8');
    for (const match of source.matchAll(/url\(\s*["']?([^\s"')]+)["']?\s*\)/gi)) resolveAndCheck(match[1], filename, false);
  }
  const contact = documents.get(path.join(root, 'contato.html')) || '';
  if (contact && !/<form\b[^>]*\bid=["']contact-form["']/.test(contact)) errors.push('contato.html: formulário de contato ausente');
  if (contact && !/id=["']contact-result["'][^>]*\bhidden\b/.test(contact)) errors.push('contato.html: revisão da mensagem deve iniciar oculta');
  return { errors: [...new Set(errors)], pageCount: documents.size, assetCount: allFiles.length - documents.size };
}

if (require.main === module) {
  const result = validateDist(process.argv[2] || path.join(__dirname, '..', 'dist'));
  if (result.errors.length) {
    process.stderr.write(`Verificação falhou (${result.errors.length}):\n${result.errors.map(error => `- ${error}`).join('\n')}\n`);
    process.exitCode = 1;
  } else process.stdout.write(`Site verificado: ${result.pageCount} páginas, ${result.assetCount} arquivos de suporte; links, âncoras, assets e formulários íntegros.\n`);
}

module.exports = { EXPECTED_PAGES, inspectMarkup, localReference, validateDist, visibleMarkup };
