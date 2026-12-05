(function (global) {
  'use strict';

  const PHONE = '5562993099719';
  const LIMITS = { nome: 100, email: 254, empresa: 160, cameras: 100, interesse: 160, mensagem: 1500 };
  const initializedTabs = new WeakSet();
  const initializedDialogs = new WeakSet();
  const dialogTriggers = new WeakMap();
  let listenersBound = false;
  let revealObserver;
  let tabSequence = 0;

  function plainText(value, multiline) {
    const text = value == null ? '' : String(value);
    const clean = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
    return (multiline ? clean : clean.replace(/\s+/g, ' ')).trim();
  }

  function normalizeContact(input) {
    const source = input || {};
    const result = {};
    for (const key of [...Object.keys(LIMITS), 'website']) result[key] = plainText(source[key], key === 'mensagem');
    return result;
  }

  function validateContact(input) {
    const data = normalizeContact(input);
    const errors = {};
    if (!data.nome) errors.nome = 'Informe seu nome para preparar a mensagem.';
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      errors.email = 'Informe um e-mail válido ou deixe esse campo em branco.';
    }
    for (const [field, limit] of Object.entries(LIMITS)) {
      if (data[field].length > limit) errors[field] = `Use no máximo ${limit} caracteres neste campo.`;
    }
    if (data.website) errors.website = 'Não foi possível preparar a mensagem. Revise o formulário e tente novamente.';
    return { ok: Object.keys(errors).length === 0, data, errors };
  }

  function buildContactMessage(input) {
    const validation = validateContact(input);
    if (!validation.ok) throw new Error('Revise os campos antes de preparar a mensagem.');
    const data = validation.data;
    const lines = ['Olá! Quero conhecer a NUVMI Vision.', '', `Nome: ${data.nome}`];
    if (data.empresa) lines.push(`Empresa: ${data.empresa}`);
    if (data.email) lines.push(`E-mail: ${data.email}`);
    if (data.cameras) lines.push(`Quantidade de câmeras: ${data.cameras}`);
    if (data.interesse) lines.push(`Interesse: ${data.interesse}`);
    if (data.mensagem) lines.push('', 'Mensagem:', data.mensagem);
    return lines.join('\n');
  }

  function buildWhatsAppUrl(message) {
    if (typeof message !== 'string' || !message.trim()) throw new Error('A mensagem deve estar preenchida.');
    return `https://wa.me/${PHONE}?text=${encodeURIComponent(message)}`;
  }

  function elements(root, selector) {
    if (!root) return [];
    const items = Array.from(root.querySelectorAll ? root.querySelectorAll(selector) : []);
    if (root.matches && root.matches(selector)) items.unshift(root);
    return items;
  }

  function documentFor(root) {
    return (root && (root.nodeType === 9 ? root : root.ownerDocument)) || global.document;
  }

  function setMenu(open, returnFocus) {
    const doc = global.document;
    if (!doc) return;
    const button = doc.querySelector('[data-menu-toggle]');
    const nav = doc.getElementById('site-nav');
    if (!button || !nav) return;
    button.setAttribute('aria-expanded', String(open));
    if (!button.hasAttribute('aria-controls')) button.setAttribute('aria-controls', 'site-nav');
    nav.classList.toggle('is-open', open);
    nav.setAttribute('data-open', String(open));
    doc.body.classList.toggle('menu-open', open);
    const overlay = doc.querySelector('[data-menu-overlay]');
    if (overlay) overlay.hidden = !open;
    if (returnFocus) button.focus();
  }

  function menuIsOpen() {
    return global.document?.querySelector('[data-menu-toggle]')?.getAttribute('aria-expanded') === 'true';
  }

  function tabsFor(group) {
    return Array.from(group.querySelectorAll('[data-showcase-tab]'));
  }

  function panelFor(group, tab) {
    const doc = group.ownerDocument;
    const existingId = tab.getAttribute('aria-controls');
    if (existingId) {
      const panel = doc.getElementById(existingId);
      if (panel) return panel;
    }
    const scope = group.closest('[data-showcase]') || group.parentElement || doc;
    return Array.from(scope.querySelectorAll('[data-showcase-panel]')).find(panel => panel.dataset.showcasePanel === tab.dataset.showcaseTab)
      || Array.from(doc.querySelectorAll('[data-showcase-panel]')).find(panel => panel.dataset.showcasePanel === tab.dataset.showcaseTab);
  }

  function activateTab(group, selected, focus) {
    for (const tab of tabsFor(group)) {
      const isActive = tab === selected;
      tab.setAttribute('aria-selected', String(isActive));
      tab.setAttribute('tabindex', isActive ? '0' : '-1');
      tab.classList.toggle('is-active', isActive);
      const panel = panelFor(group, tab);
      if (panel) panel.hidden = !isActive;
    }
    if (focus) selected.focus();
  }

  function initializeTabs(group) {
    if (initializedTabs.has(group)) return;
    const tabs = tabsFor(group);
    if (!tabs.length) return;
    initializedTabs.add(group);
    const prefix = `showcase-${++tabSequence}`;
    group.setAttribute('role', 'tablist');
    if (!group.hasAttribute('aria-label') && !group.hasAttribute('aria-labelledby')) group.setAttribute('aria-label', 'Explore a plataforma');
    tabs.forEach((tab, index) => {
      tab.setAttribute('role', 'tab');
      if (!tab.id) tab.id = `${prefix}-tab-${index}`;
      const panel = panelFor(group, tab);
      if (panel) {
        if (!panel.id) panel.id = `${prefix}-panel-${index}`;
        tab.setAttribute('aria-controls', panel.id);
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.setAttribute('tabindex', '0');
      }
    });
    activateTab(group, tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0], false);
  }

  function pauseDialog(dialog) {
    const video = dialog.querySelector('video');
    if (video) video.pause();
  }

  function initializeDialog(dialog) {
    if (initializedDialogs.has(dialog)) return;
    initializedDialogs.add(dialog);
    dialog.addEventListener('close', () => {
      pauseDialog(dialog);
      const trigger = dialogTriggers.get(dialog);
      if (trigger && trigger.isConnected) trigger.focus();
    });
    dialog.addEventListener('cancel', () => pauseDialog(dialog));
  }

  function openVideo(trigger) {
    const dialog = global.document.getElementById('video-dialog');
    if (!dialog) return;
    initializeDialog(dialog);
    dialogTriggers.set(dialog, trigger);
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    const video = dialog.querySelector('video');
    if (video) {
      const play = video.play();
      if (play && typeof play.catch === 'function') play.catch(() => { video.controls = true; });
    }
  }

  function closeVideo(dialog) {
    if (!dialog) return;
    pauseDialog(dialog);
    if (typeof dialog.close === 'function') dialog.close();
    else {
      dialog.removeAttribute('open');
      const trigger = dialogTriggers.get(dialog);
      if (trigger && trigger.isConnected) trigger.focus();
    }
  }

  function setStatus(message) {
    const status = global.document.getElementById('contact-status');
    if (status) status.textContent = message;
  }

  function fieldValues(form) {
    const values = {};
    for (const key of [...Object.keys(LIMITS), 'website']) {
      const field = form.elements.namedItem(key);
      values[key] = field ? field.value : '';
    }
    return values;
  }

  function prepareContact(form) {
    const validation = validateContact(fieldValues(form));
    for (const field of Object.keys(LIMITS)) {
      const control = form.elements.namedItem(field);
      if (control && typeof control.setCustomValidity === 'function') {
        control.setCustomValidity(validation.errors[field] || '');
        if (validation.errors[field]) control.setAttribute('aria-invalid', 'true');
        else control.removeAttribute('aria-invalid');
      }
    }
    if (!validation.ok) {
      setStatus(validation.errors.website || Object.values(validation.errors)[0]);
      const firstField = form.elements.namedItem(Object.keys(validation.errors)[0]);
      if (firstField && firstField.type !== 'hidden') firstField.focus();
      if (!validation.errors.website && typeof form.reportValidity === 'function') form.reportValidity();
      return;
    }
    const doc = form.ownerDocument;
    const result = doc.getElementById('contact-result');
    const preview = doc.getElementById('contact-preview');
    const whatsapp = doc.getElementById('contact-whatsapp');
    if (!result || !preview || !whatsapp) return;
    const message = buildContactMessage(validation.data);
    preview.value = message;
    preview.readOnly = true;
    whatsapp.href = buildWhatsAppUrl(message);
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener noreferrer';
    result.hidden = false;
    setStatus('Mensagem preparada. Revise o texto abaixo e escolha continuar no WhatsApp. Nada foi enviado.');
    const reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof result.scrollIntoView === 'function') result.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', block: 'nearest' });
    if (!result.hasAttribute('tabindex')) result.setAttribute('tabindex', '-1');
    result.focus({ preventScroll: true });
  }

  async function copyContact() {
    const doc = global.document;
    const preview = doc.getElementById('contact-preview');
    if (!preview || !preview.value) {
      setStatus('Prepare sua mensagem antes de copiar.');
      return;
    }
    try {
      if (!global.navigator?.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await global.navigator.clipboard.writeText(preview.value);
      setStatus('Mensagem copiada. Você pode colar o texto no canal que preferir.');
    } catch (_) {
      const previousFocus = doc.activeElement;
      preview.focus();
      preview.select();
      let copied = false;
      try { copied = typeof doc.execCommand === 'function' && doc.execCommand('copy'); } catch (_) { /* The text remains selected for manual copying. */ }
      if (copied) {
        setStatus('Mensagem copiada. Você pode colar o texto no canal que preferir.');
        if (previousFocus && previousFocus.isConnected) previousFocus.focus();
      } else setStatus('O texto está selecionado. Use Copiar no seu dispositivo para copiá-lo.');
    }
  }

  function initializeReveals(root) {
    const items = elements(root, '[data-reveal]');
    const reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in global)) {
      items.forEach(item => { item.classList.add('is-visible'); item.classList.remove('reveal-ready'); });
      return;
    }
    if (!revealObserver) {
      revealObserver = new global.IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      }, { threshold: 0.08 });
    }
    items.forEach(item => {
      if (!item.classList.contains('is-visible')) {
        item.classList.add('reveal-ready');
        revealObserver.observe(item);
      }
    });
  }

  function bindListeners(doc) {
    if (listenersBound) return;
    listenersBound = true;
    doc.addEventListener('click', event => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const menu = target.closest('[data-menu-toggle]');
      if (menu) { event.preventDefault(); setMenu(!menuIsOpen(), false); return; }
      if (target.closest('[data-menu-overlay]')) { setMenu(false, false); return; }
      if (menuIsOpen() && (target.closest('#site-nav a') || !target.closest('#site-nav'))) setMenu(false, false);
      const tab = target.closest('[data-showcase-tab]');
      if (tab) {
        const group = tab.closest('[data-showcase-tabs]');
        if (group) { event.preventDefault(); initializeTabs(group); activateTab(group, tab, false); }
      }
      const videoOpen = target.closest('[data-video-open]');
      if (videoOpen) { event.preventDefault(); openVideo(videoOpen); return; }
      if (target.closest('[data-video-close]')) { event.preventDefault(); closeVideo(target.closest('dialog') || doc.getElementById('video-dialog')); return; }
      if (target.matches('dialog#video-dialog') && target.open) {
        const rect = target.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeVideo(target);
      }
      if (target.closest('[data-copy-message]')) { event.preventDefault(); copyContact(); }
    });
    doc.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menuIsOpen() && !doc.querySelector('dialog[open]')) {
        event.preventDefault();
        setMenu(false, true);
      }
      const tab = event.target?.closest?.('[data-showcase-tab]');
      if (!tab) return;
      const group = tab.closest('[data-showcase-tabs]');
      if (!group) return;
      const tabs = tabsFor(group);
      const current = tabs.indexOf(tab);
      let next;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % tabs.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next !== undefined) { event.preventDefault(); activateTab(group, tabs[next], true); }
    });
    doc.addEventListener('submit', event => {
      if (event.target.matches?.('form#contact-form')) {
        event.preventDefault();
        prepareContact(event.target);
      }
    });
    doc.addEventListener('input', event => {
      const field = event.target;
      if (field.closest?.('form#contact-form') && typeof field.setCustomValidity === 'function') {
        field.setCustomValidity('');
        field.removeAttribute('aria-invalid');
        const result = doc.getElementById('contact-result');
        if (result && !result.hidden) {
          result.hidden = true;
          setStatus('Você alterou os dados. Prepare a mensagem novamente para revisar a versão atualizada.');
        }
      }
    });
    if (global.matchMedia) {
      const desktop = global.matchMedia('(min-width: 768px)');
      const closeOnDesktop = event => { if (event.matches) setMenu(false, false); };
      if (desktop.addEventListener) desktop.addEventListener('change', closeOnDesktop);
      else if (desktop.addListener) desktop.addListener(closeOnDesktop);
    }
  }

  function init(root) {
    const doc = documentFor(root);
    if (!doc) return;
    const scope = root || doc;
    bindListeners(doc);
    elements(scope, '[data-showcase-tabs]').forEach(initializeTabs);
    elements(scope, 'dialog#video-dialog').forEach(initializeDialog);
    initializeReveals(scope);
    setMenu(false, false);
  }

  const api = { init, normalizeContact, validateContact, buildContactMessage, buildWhatsAppUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global.document) {
    global.NuvmiSite = api;
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', () => init(), { once: true });
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
