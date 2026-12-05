(function () {
  'use strict';
  const data = JSON.parse(document.getElementById('site-data').textContent);
  const main = document.getElementById('conteudo');
  const pathFor = file => file === 'index.html' ? '/' : '/' + file.replace(/\.html$/, '');
  const routes = new Map(data.pages.map(page => [pathFor(page.file), page]));
  const assets = value => value.replace(/@asset:([^@]+)@/g, (_, name) => data.assets[name] || '');
  let initial = true;

  function render() {
    const hash = location.hash.slice(1) || '/';
    if (!hash.startsWith('/')) return;
    const [pathname, query = ''] = hash.split('?');
    const page = routes.get(pathname) || routes.get('/404');
    const params = new URLSearchParams(query);
    document.title = page.title;
    document.querySelector('meta[name="description"]').content = page.description;
    main.innerHTML = assets(page.html);
    main.dataset.page = page.file;
    document.querySelectorAll('#site-nav a').forEach(anchor => {
      const active = anchor.getAttribute('href') === '#' + pathFor(page.active + '.html');
      if (active) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    });
    const videoDialog = document.getElementById('video-dialog');
    if (videoDialog?.open) videoDialog.close();
    window.NuvmiSite.init(document);
    if (!initial) main.focus({ preventScroll: true });
    const anchor = params.get('section');
    if (anchor && document.getElementById(anchor)) document.getElementById(anchor).scrollIntoView({ block: 'start', behavior: 'instant' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
    initial = false;
  }

  document.addEventListener('click', event => {
    const anchor = event.target.closest('a');
    if (!anchor || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = anchor.getAttribute('href');
    if (href?.startsWith('#') && !href.startsWith('#/')) {
      const target = document.getElementById(href.slice(1));
      if (target) {
        event.preventDefault();
        target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        if (target === main) main.focus({ preventScroll: true });
      }
    }
    if (href === location.hash && href?.startsWith('#/')) {
      event.preventDefault();
      render();
    }
  });
  window.addEventListener('hashchange', render);
  render();
})();
