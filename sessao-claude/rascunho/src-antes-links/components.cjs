'use strict';
const e = (value = '') => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const paths = {
 camera: '<path d="M14 7h3l3 4v7H4v-7l3-4h3"/><circle cx="12" cy="13" r="3"/><path d="M9 7V5h6v2"/>',
 video: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3"/>',
 cloud: '<path d="M5 18a4 4 0 0 1-1-7.9 4 4 0 0 1 5-3 6 6 0 0 1 11 4.4A3.5 3.5 0 0 1 19.5 18Z"/>',
 grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5Z"/><path d="M10 21h4M12 2v2"/>',
 plate: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10v4m4-4v4m4-4v4m4-4v4"/>',
 face: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 8v2m8-2v2m-7 5q3 3 6 0"/>',
 scan: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 12h18"/>',
 activity: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
 play: '<path d="m9 5 11 7-11 7Z"/>',
 shield: '<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6Z"/><path d="m8 12 3 3 5-6"/>',
 phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4m-3 14h2"/>',
 clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 check: '<path d="m5 12 4 4L19 6"/>',
 building: '<path d="M4 21V4h10v17m0-12h6v12M2 21h20M8 8h2m-2 4h2m-2 4h2m6-3h1m-1 4h1"/>',
 store: '<path d="m3 9 2-6h14l2 6M4 12v9h16v-9M9 21v-6h6v6M3 9q3 6 6 0 3 6 6 0 3 6 6 0"/>',
 warehouse: '<path d="m2 8 10-6 10 6v13H2Z"/><path d="M6 21V10h12v11M6 14h12m-12 4h12"/>',
 truck: '<path d="M2 5h12v12H2Zm12 4h4l4 5v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
 office: '<path d="M3 21V3h12v18m0-12h6v12M7 7h4m-4 4h4m-4 4h4m-2 6v-3m9-5v1m0 3v1"/>',
 network: '<rect x="9" y="2" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><path d="M12 8v4M5 16v-4h14v4"/>',
 factory: '<path d="M3 21V10l6 4V9l6 4V3h4l2 18Z"/><path d="M6 17h2m3 0h2m4 0h1"/>',
 map: '<path d="m3 5 6-3 6 3 6-3v17l-6 3-6-3-6 3Zm6-3v17m6-14v17"/>',
 users: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6m1 5a5 5 0 0 1 3 5"/>',
 layers: '<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 17l10 5 10-5"/>',
 mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 5 9 8 9-8"/>',
 whatsapp: '<path d="M21 11.5A9 9 0 0 1 7.5 19.3L3 21l1.7-4.5A9 9 0 1 1 21 11.5Z"/><path d="M8 7q-2 5 7 9l2-2-3-2-1 1q-3-1-3-3l1-1-2-2Z"/>',
 menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
 close: '<path d="m6 6 12 12M6 18 18 6"/>',
 search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
 expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
 globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 chevron: '<path d="m9 5 7 7-7 7"/>',
 plus: '<path d="M12 4v16M4 12h16"/>'
};
function icon(name, cls='') { return `<svg class="icon ${e(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.grid}</svg>`; }
const link = (path) => `@page:${path}@`;
const asset = (file) => `@asset:${file}@`;
function logo(light=false) {return `<span class="brand${light?' brand-light':''}"><img src="${asset('nuvmi-original-cloud.png')}" width="54" height="54" alt=""><span class="brand-type"><strong>NUVMI</strong><span>VISION</span></span></span>`;}
function header(active='') {
 const items=[['plataforma.html','Plataforma','plataforma'],['solucoes.html','Soluções','solucoes'],['aplicativo.html','Aplicativo','aplicativo'],['segmentos.html','Segmentos','segmentos']];
 return `<a class="skip-link" href="#conteudo">Pular para o conteúdo</a><header class="site-header"><div class="container header-inner"><a class="brand-link" href="${link('index.html')}" aria-label="NUVMI Vision — início">${logo()}</a><button type="button" class="menu-toggle icon-button" data-menu-toggle aria-label="Abrir menu" aria-controls="site-nav" aria-expanded="false">${icon('menu')}</button><nav id="site-nav" aria-label="Navegação principal">${items.map(([href,label,key])=>`<a href="${link(href)}"${active===key?' aria-current="page"':''}>${label}</a>`).join('')}<a class="button button-small" href="${link('contato.html')}"${active==='contato'?' aria-current="page"':''}>Falar com especialista</a></nav></div></header><div class="menu-overlay" data-menu-overlay hidden></div>`;
}
function footer() {
 return `<footer class="site-footer"><div class="container footer-main"><div class="footer-brand"><a href="${link('index.html')}" aria-label="NUVMI Vision — início">${logo(true)}</a><p>Inteligência para ver.<br>Clareza para agir.</p><span class="mono">ONLINE COMEÇA AQUI!</span></div><div><h2>Explore</h2><a href="${link('plataforma.html')}">Plataforma</a><a href="${link('aplicativo.html')}">Aplicativo</a><a href="${link('segmentos.html')}">Segmentos</a><a href="@demo:sistema@" target="_blank" rel="noopener">Demonstração do sistema</a></div><div><h2>Soluções</h2><a href="${link('solucoes/vms.html')}">VMS em nuvem</a><a href="${link('solucoes/lpr-ocr.html')}">Leitura de placas</a><a href="${link('solucoes/reconhecimento-facial.html')}">Reconhecimento facial</a><a href="${link('solucoes/analytics.html')}">Analytics</a></div><div><h2>Vamos conversar</h2><a href="${link('contato.html')}">Solicitar demonstração</a><a href="https://wa.me/5562993099719" target="_blank" rel="noopener">+55 (62) 99309-9719</a><a href="mailto:contato@nuvmi.com">contato@nuvmi.com</a><a href="https://instagram.com/nuvmi.vision" target="_blank" rel="noopener">Instagram</a></div></div><div class="container footer-bottom"><span>© 2026 NUVMI Vision.</span><div><a href="https://nuvmi.vision/privacidade" target="_blank" rel="noopener">Privacidade</a><a href="https://nuvmi.vision/termos-de-uso" target="_blank" rel="noopener">Termos de uso</a><a href="https://nuvmi.vision/politica-de-cookies" target="_blank" rel="noopener">Cookies</a></div><span class="footer-made">Clareza em cada conexão.</span></div></footer>`;
}
function actions(primary='Solicitar demonstração',secondary=true) {return `<div class="actions"><a class="button" href="${link('contato.html')}">${primary}</a>${secondary?`<a class="button button-outline" href="@demo:sistema@" target="_blank" rel="noopener">Explorar a plataforma</a>`:''}</div>`;}
function eyebrow(text) {return `<p class="eyebrow">${e(text)}</p>`;}
function cta({title='Veja sua operação com mais clareza.',body='Conte o que você precisa monitorar. Vamos pensar na configuração certa para o seu cenário.',button='Conversar com especialista'}={}) {return `<section class="closing-cta"><div class="container cta-inner"><div>${eyebrow('VAMOS CONECTAR')}<h2>${e(title)}</h2><p>${e(body)}</p></div><a class="button button-light" href="${link('contato.html')}">${e(button)}</a></div></section>`;}
function faq(items,title='Antes de conectar, tire suas dúvidas.') {return `<section class="section faq-section"><div class="container faq-layout"><div>${eyebrow('PERGUNTAS FREQUENTES')}<h2>${e(title)}</h2><p>Quer conversar sobre o seu cenário?<br><a class="text-link" href="${link('contato.html')}">Fale com a NUVMI.</a></p></div><div class="faq-list">${items.map(({question,answer})=>`<details><summary>${e(question)}${icon('plus')}</summary><p>${e(answer)}</p></details>`).join('')}</div></div></section>`;}
function camera(scene='entry',{label='Portaria · Entrada',detection=false,extra=''}={}) {return `<div class="camera-scene scene-${scene} ${e(extra)}" role="img" aria-label="Cena ilustrativa de câmera: ${e(label)}"><span class="live-label"><i></i> Demonstração</span>${detection?'<div class="detection-box"><span>Veículo</span></div>':''}<span class="camera-caption">${e(label)}</span><span class="camera-expand">${icon('expand')}</span></div>`;}
function miniEvent(title='Veículo no acesso',place='Portaria · Entrada',time='15:42',type='plate') {return `<div class="mini-event"><span class="event-symbol">${icon(type)}</span><span><strong>${e(title)}</strong><small>${e(place)}</small></span><time>${e(time)}</time></div>`;}
function productWindow(kind='hero-product') {return `<div class="product-window ${e(kind)}"><div class="product-top"><span class="window-title">${icon('grid')} Visão da operação</span><span class="product-tag">DEMO</span></div><div class="product-body">${camera('entry',{detection:true})}<div class="product-bottom"><div class="small-scene">${camera('garage',{label:'Garagem · Bloco A'})}</div><div class="small-scene">${camera('lobby',{label:'Recepção · Torre 1'})}</div></div>${miniEvent()}</div><div class="product-foot"><span>${icon('cloud')} Sua operação conectada</span><span>Dados de exemplo</span></div></div>`;}
function videoDialog(){return `<dialog id="video-dialog" class="video-dialog" aria-label="Apresentação da NUVMI Vision"><div class="dialog-top"><span>NUVMI Vision · apresentação</span><button class="icon-button" type="button" data-video-close aria-label="Fechar vídeo">${icon('close')}</button></div><video controls playsinline preload="none" poster="${asset('reel-cover.webp')}"><source src="${asset('apresentacao.mp4')}" type="video/mp4"><p>Seu navegador não reproduziu o vídeo.</p></video><p class="video-note">25 segundos · trilha instrumental · interface demonstrativa</p></dialog>`;}
function demoNote(){return `<p class="demo-note">${icon('scan')} Interfaces demonstrativas. Imagens e dados de exemplo.</p>`;}
function pageIntro({label,title,accent,body}) {return `<section class="page-intro container">${eyebrow(label)}<h1>${e(title)}${accent?`<br><em>${e(accent)}</em>`:''}</h1><p class="lead">${e(body)}</p></section>`;}
module.exports={e,icon,link,asset,logo,header,footer,actions,eyebrow,cta,faq,camera,miniEvent,productWindow,videoDialog,demoNote,pageIntro};
