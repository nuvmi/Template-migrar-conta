
(function(N){
  'use strict';
  const e=N.e;
  const paths={
    grid:'<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
    map:'<path d="m9 18-6 3V6l6-3 6 3 6-3v15l-6 3-6-3Z"/><path d="M9 3v15M15 6v15"/>',
    video:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 9 5-3v12l-5-3"/>',
    film:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4m-4 8h4m10-8h4m-4 8h4"/>',
    bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    layout:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12"/>',
    camera:'<path d="M14 4H9L7 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-3-3Z"/><circle cx="12" cy="13.5" r="3.5"/>',
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    face:'<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/><path d="M8 9h.01M16 9h.01M9 16a5 5 0 0 0 6 0M12 10v3"/>',
    box:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/>',
    shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    plate:'<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M5 10v4m3-4v4m4-4v4m3-4v4m4-4v4M5 6V4m14 2V4"/>',
    brain:'<path d="M12 5a3 3 0 0 0-5.9-.6A4 4 0 0 0 4 12a4 4 0 0 0 3 7.9A3 3 0 0 0 12 21V5Zm0 0a3 3 0 0 1 5.9-.6A4 4 0 0 1 20 12a4 4 0 0 1-3 7.9A3 3 0 0 1 12 21M8 8l-2 2m2 4v3m8-9 2 2m-2 4v3"/>',
    phone:'<path d="m7 3 3 5-3 2c1 3 4 6 7 7l2-3 5 3-1 4C10 23 1 14 3 4l4-1Z"/>',
    harddrive:'<path d="m5 3-3 10v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6L19 3H5ZM2 13h20M6 17h.01M10 17h.01"/>',
    server:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/>',
    building:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M10 21v-3h4v3"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
    settings:'<path d="m9 3-1 3-3 1v3l-2 2 2 2v3l3 1 1 3h6l1-3 3-1v-3l2-2-2-2V7l-3-1-1-3H9Z"/><circle cx="12" cy="12" r="3"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',filter:'<path d="M4 5h16l-6 7v7l-4 2v-9L4 5Z"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    chevron:'<path d="m6 9 6 6 6-6"/>',chevronLeft:'<path d="m15 5-7 7 7 7"/>',chevronRight:'<path d="m9 5 7 7-7 7"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    check:'<path d="m5 12 4 4L19 6"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4M7 14h2m4 0h2m-8 3h2"/>',
    eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',eyeoff:'<path d="m3 3 18 18M10 5a10 10 0 0 1 12 7 18 18 0 0 1-3 4M6 6a20 20 0 0 0-4 6s4 7 10 7a12 12 0 0 0 4-1"/>',
    edit:'<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-4-4L5 15l-1 5Z"/>',trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
    play:'<path d="m8 4 12 8-12 8V4Z"/>',pause:'<path d="M8 4v16M16 4v16"/>',refresh:'<path d="M20 7v5h-5M4 17v-5h5M20 12a8 8 0 0 0-14-5M4 12a8 8 0 0 0 14 5"/>',maximize:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
    volume:'<path d="m11 4-6 5H2v6h3l6 5V4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',volumeOff:'<path d="m11 4-6 5H2v6h3l6 5V4Zm5 5 6 6m-6 0 6-6"/>',
    logout:'<path d="M9 3H3v18h6m6-14 5 5-5 5m-7-5h12"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',moon:'<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
    help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 8a2.7 2.7 0 1 1 4 3c-1 .5-1.5 1-1.5 2m0 3h.01"/>',link:'<path d="m10 13 4-4M8 15l-2 2a4 4 0 0 1-5-5l4-4a4 4 0 0 1 5 0m4 1 2-2a4 4 0 0 1 5 5l-4 4a4 4 0 0 1-5 0"/>',
    external:'<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>',arrowUpRight:'<path d="M7 17 17 7M7 7h10v10"/>',activity:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',wifi:'<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 16a6 6 0 0 1 8 0M12 20h.01"/>',
    cloud:'<path d="M7 19a5 5 0 0 1-1-10 5 5 0 0 1 8-4 7 7 0 0 1 7 8 3 3 0 0 1-1 6H7Z"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',key:'<circle cx="8" cy="8" r="5"/><path d="m12 12 9 9m-4-4 3-3m-6 0 3-3"/>',
    checkCircle:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',alert:'<path d="m12 3 10 18H2L12 3ZM12 9v5m0 3h.01"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',home:'<path d="m3 10 9-7 9 7v11h-7v-7h-4v7H3V10Z"/>',user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>',save:'<path d="M3 3h15l3 3v15H3V3Zm4 0v6h10V3M7 21v-8h10v8"/>',send:'<path d="m22 2-7 20-4-9-9-4 20-7Zm0 0L11 13"/>',route:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h9a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h9"/>',chart:'<path d="M3 3v18h18M7 16v-5m5 5V7m5 9V4"/>',folder:'<path d="M3 7V4h7l2 3h9v14H3V7Z"/>',file:'<path d="M14 3H4v18h16V9l-6-6Zm0 0v6h6M8 13h8m-8 4h6"/>',loader:'<path d="M12 3a9 9 0 1 1-9 9"/>',sliders:'<path d="M5 3v6m0 4v8M12 3v10m0 4v4M19 3v3m0 4v11M2 9h6m1 8h6m1-11h6"/>',mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',power:'<path d="M12 2v10M6 5a9 9 0 1 0 12 0"/>'
  };
  function icon(name,size=18){return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.box}</svg>`;}
  function button(label,o={}) {const cls=`btn btn-${o.variant||'secondary'}`;return o.href?`<a class="${cls}" href="#${e(o.href)}" ${o.attrs||''}>${o.icon?icon(o.icon):''}${e(label)}</a>`:`<button type="${e(o.type||'button')}" class="${cls}" ${o.action?`data-action="${e(o.action)}"`:''} ${o.disabled?'disabled':''} ${o.attrs||''}>${o.icon?icon(o.icon):''}${e(label)}</button>`;}
  function badge(label,tone='neutral'){return `<span class="badge badge-${e(tone)}">${e(label)}</span>`;}
  function header(title,description,actions='',eyebrow=''){return `<div class="page-header"><div>${eyebrow?`<div class="eyebrow">${e(eyebrow)}</div>`:''}<h1 class="page-title">${e(title)}</h1>${description?`<p class="page-subtitle">${e(description)}</p>`:''}</div>${actions?`<div class="page-actions">${actions}</div>`:''}</div>`;}
  function card(title,body,action='',className=''){return `<section class="card ${e(className)}">${title?`<div class="card-header"><h2 class="card-title">${e(title)}</h2>${action}</div>`:''}<div class="card-body">${body}</div></section>`;}
  function stat(label,value,meta='',iconName='activity',tone=''){return `<div class="stat ${e(tone)}"><div class="stat-top"><span class="stat-label">${e(label)}</span><span class="stat-icon">${icon(iconName,19)}</span></div><strong class="stat-value">${e(value)}</strong><div class="stat-meta">${meta}</div></div>`;}
  function table(headers,rows,o={}){return `<div class="table-wrap ${e(o.className||'')}"><table class="data-table"><thead><tr>${headers.map(h=>`<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr>${r.map((c,i)=>`<td data-label="${e(headers[i]||'')}">${c}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}" class="table-empty">${e(o.empty||'Nenhum registro encontrado.')}</td></tr>`}</tbody></table></div>`;}
  function field(label,name,value='',o={}){const id='f-'+name.replace(/[^a-zA-Z0-9_-]/g,'-'),attrs=`id="${e(id)}" name="${e(name)}" class="field-control" ${o.required?'required':''} ${o.placeholder?`placeholder="${e(o.placeholder)}"`:''} ${o.min!==undefined?`min="${e(o.min)}"`:''} ${o.max!==undefined?`max="${e(o.max)}"`:''} ${o.step?`step="${e(o.step)}"`:''} ${o.attrs||''}`;
    const control=o.options?`<select ${attrs}>${o.options.map(x=>`<option value="${e(typeof x==='object'?x.value:x)}" ${String(typeof x==='object'?x.value:x)===String(value)?'selected':''}>${e(typeof x==='object'?x.label:x)}</option>`).join('')}</select>`:o.type==='textarea'?`<textarea ${attrs} rows="4">${e(value)}</textarea>`:`<input type="${e(o.type||'text')}" ${attrs} value="${e(value)}">`;
    return `<div class="field ${o.full?'full-width':''}"><label class="field-label" for="${e(id)}">${e(label)}${o.required?' <span class="required">*</span>':''}</label>${control}${o.help?`<p class="field-help">${e(o.help)}</p>`:''}</div>`;
  }
  function empty(title,description,action=''){return `<div class="empty-state"><span class="empty-icon">${icon('search',28)}</span><h3>${e(title)}</h3><p>${e(description)}</p>${action}</div>`;}
  function tabs(items){return `<nav class="tabs" aria-label="Seções">${items.map(x=>`<a class="tab ${x.active?'active':''}" href="#${e(x.href)}" ${x.active?'aria-current="page"':''}>${e(x.label)}</a>`).join('')}</nav>`;}
  function camera(c,o={}) {
    if(!c)return empty('Câmera não encontrada','Escolha outra câmera para continuar.');
    const ok=c.status==='online', status=ok?'Online':c.status==='offline'?'Offline':'Com erro';
    const image=`<div class="camera-scene scene-${Number(c.scene)%4}" role="img" aria-label="Imagem ilustrativa: ${e(c.name)}"></div>`;
    const overlay=ok?`${o.detection?'<span class="detection-box"><span>Veículo · 99%</span></span>':''}`:`<div class="camera-unavailable">${icon(c.status==='error'?'alert':'wifi',28)}<strong>${status}</strong><span>${c.status==='error'?'Verifique a configuração':'Aguardando reconexão'}</span></div>`;
    const inner=`<div class="camera-frame ${ok?'':'unavailable'}">${image}<div class="camera-top"><span class="camera-live ${ok?'':'camera-live-off'}"><span></span>${o.live===false?'Gravação · exemplo':status}</span><span class="camera-resolution">HD</span></div>${overlay}<div class="camera-bottom"><span class="mono">01/12/2026 15:42:08</span>${icon('maximize',15)}</div><span class="camera-demo-label">CENA ILUSTRATIVA</span></div>${o.compact?'':`<div class="camera-meta"><div><strong>${e(c.name)}</strong><span>${e(c.unit)}</span></div>${icon('more',18)}</div>`}`;
    return o.link===false?`<div class="camera-tile ${o.compact?'compact':''}">${inner}</div>`:`<a class="camera-tile ${o.compact?'compact':''}" href="#/ao-vivo?camera=${encodeURIComponent(c.id)}">${inner}</a>`;
  }
  function sparkline(values,o={}) {const max=Math.max(...values,1),min=Math.min(...values,0),height=o.height||80;const pts=values.map((v,i)=>`${i/(values.length-1||1)*300},${height-5-(v-min)/(max-min||1)*(height-10)}`);return `<svg class="sparkline" viewBox="0 0 300 ${height}" role="img" aria-label="Tendência demonstrativa"><path d="M${pts.join(' L')} L300,${height} L0,${height} Z" fill="${o.color||'var(--primary)'}" opacity=".07"/><path d="M${pts.join(' L')}" fill="none" stroke="${o.color||'var(--primary)'}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;}
  function logo(){return `<span class="brand-cloud" role="img" aria-label="Nuvem NUVMI"></span><span class="brand-wordmark"><strong>NUVMI</strong><span>VISION</span></span>`;}
  N.ui={icon,button,badge,header,card,stat,table,field,empty,tabs,camera,sparkline,logo};
})(window.NV);

