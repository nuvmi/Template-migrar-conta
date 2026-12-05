const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {
  normalizeContact,
  validateContact,
  buildContactMessage,
  buildWhatsAppUrl,
  init,
} = require('../src/interactions.js');

test('nome é obrigatório e apenas espaços não permitem preparar o contato', () => {
  const result = validateContact({ nome: '  \n  ' });
  assert.equal(result.ok, false);
  assert.equal(result.errors.nome, 'Informe seu nome para preparar a mensagem.');
});

test('nome é o único campo de contato obrigatório', () => {
  const result = validateContact({ nome: '  João da Silva  ' });
  assert.equal(result.ok, true);
  assert.equal(result.data.nome, 'João da Silva');
  assert.equal(result.data.email, '');
});

test('e-mail opcional é validado quando preenchido', () => {
  for (const email of ['ana', 'ana@', '@empresa.com', 'ana @empresa.com', 'ana@empresa']) {
    assert.equal(validateContact({ nome: 'Ana', email }).ok, false, email);
  }
  assert.equal(validateContact({ nome: 'Ana', email: 'ana+vision@empresa.com.br' }).ok, true);
});

test('normalização preserva acentuação e parágrafos, removendo controles invisíveis', () => {
  const result = normalizeContact({
    nome: '  José\u0000 de\tOliveira  ',
    empresa: '  Portaria & Cia  ',
    mensagem: '  Olá!\r\nTenho 2 câmeras.\r\n\r\nPodem avaliar?  ',
  });
  assert.equal(result.nome, 'José de Oliveira');
  assert.equal(result.empresa, 'Portaria & Cia');
  assert.equal(result.mensagem, 'Olá!\nTenho 2 câmeras.\n\nPodem avaliar?');
});

test('honeypot preenchido impede a criação de um contato', () => {
  const result = validateContact({ nome: 'Ana', website: 'https://spam.invalid' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.website);
  assert.throws(() => buildContactMessage({ nome: 'Ana', website: 'bot' }), /Revise/);
});

test('campos excessivamente longos são rejeitados sem truncar a mensagem do visitante', () => {
  const name = 'Á'.repeat(101);
  const message = 'c'.repeat(1501);
  const result = validateContact({ nome: name, mensagem: message });
  assert.equal(result.ok, false);
  assert.ok(result.errors.nome);
  assert.ok(result.errors.mensagem);
  assert.equal(result.data.mensagem, message);
});

test('mensagem preparada contém somente os dados opcionais preenchidos', () => {
  const message = buildContactMessage({ nome: 'Luísa', interesse: 'VMS', mensagem: 'Quero avaliar 8 câmeras.' });
  assert.equal(message, 'Olá! Quero conhecer a NUVMI Vision.\n\nNome: Luísa\nInteresse: VMS\n\nMensagem:\nQuero avaliar 8 câmeras.');
  assert.ok(!message.includes('Empresa:'));
  assert.ok(!message.includes('E-mail:'));
});

test('URL do WhatsApp preserva acentos e separadores sem criar parâmetros extras', () => {
  const data = {
    nome: 'João & Maria',
    empresa: 'Câmeras + Ação',
    email: 'joao+nu@exemplo.com',
    cameras: '11–30 câmeras',
    interesse: 'LPR/OCR',
    mensagem: 'Tenho dúvidas: A&B? = sim #visão / segurança 100% + nuvem',
  };
  const message = buildContactMessage(data);
  const url = new URL(buildWhatsAppUrl(message));
  assert.equal(url.origin, 'https://wa.me');
  assert.equal(url.pathname, '/5562993099719');
  assert.deepEqual([...url.searchParams.keys()], ['text']);
  assert.equal(url.searchParams.get('text'), message);
  assert.equal(url.hash, '');
});

test('texto potencialmente interpretável como HTML permanece texto puro na mensagem', () => {
  const message = buildContactMessage({ nome: '<img src=x>', mensagem: '<script>alert(1)</script>' });
  const url = new URL(buildWhatsAppUrl(message));
  assert.equal(url.searchParams.get('text'), message);
  assert.ok(url.href.includes('%3Cscript%3E'));
});

test('URL vazia não é gerada e init não exige DOM no ambiente de testes', () => {
  assert.throws(() => buildWhatsAppUrl('   '), /mensagem/i);
  assert.doesNotThrow(() => init());
});

test('reinicialização após navegação portátil não duplica listeners de interação', () => {
  const listeners = new Map();
  const doc = {
    nodeType: 9,
    readyState: 'complete',
    querySelectorAll: () => [],
    querySelector: () => null,
    getElementById: () => null,
    addEventListener: (name, listener) => {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(listener);
    },
  };
  const browser = { document: doc };
  const source = fs.readFileSync(require.resolve('../src/interactions.js'), 'utf8');
  vm.runInNewContext(source, { window: browser });
  browser.NuvmiSite.init(doc);
  browser.NuvmiSite.init({ ownerDocument: doc, querySelectorAll: () => [] });
  for (const name of ['click', 'keydown', 'submit', 'input']) {
    assert.equal(listeners.get(name)?.length, 1, name);
  }
});
