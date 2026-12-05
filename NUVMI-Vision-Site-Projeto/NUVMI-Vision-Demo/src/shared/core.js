
(function(root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  if (root) { root.NV = root.NV || {}; root.NV.core = core; }
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const filterRows = (rows, query, fields) => {
    const q = normalize(query);
    return (Array.isArray(rows) ? rows : []).filter(row => !q || fields.some(field => normalize(row[field]).includes(q)));
  };
  function matchRoute(routes,path) {
    let input;
    try { input = decodeURIComponent(path).replace(/\/+$/,'') || '/'; } catch { return null; }
    const ordered = [...routes].sort((a,b) => a.path.split(':').length - b.path.split(':').length || b.path.length - a.path.length);
    for (const page of ordered) {
      const pattern=page.path.split('/').filter(Boolean), parts=input.split('/').filter(Boolean), params={};
      if(pattern.length!==parts.length) continue;
      if(pattern.every((p,i)=>p.startsWith(':') ? (params[p.slice(1)]=parts[i],true) : p===parts[i])) return {page,params};
    }
    return null;
  }
  const validateEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
  function safeLoad(raw,seed) {
    const clean=JSON.parse(JSON.stringify(seed));
    let parsed;
    try { parsed=JSON.parse(raw); } catch { return clean; }
    if(!parsed || typeof parsed!=='object' || Array.isArray(parsed)) return clean;
    for(const key of Object.keys(clean)) {
      const value=parsed[key];
      if(Array.isArray(clean[key])) {
        if(Array.isArray(value) && value.every(x=>x && typeof x==='object' && !Array.isArray(x) && typeof x.id==='string')) {
          const nestedArrays=Object.keys(clean[key][0]||{}).filter(field=>Array.isArray(clean[key][0][field]));
          clean[key]=value.map(record=>{const copy={...record};for(const field of nestedArrays)copy[field]=Array.isArray(record[field])?record[field].filter(item=>typeof item==='string'):[];return copy;});
        }
      } else if(clean[key] && typeof clean[key]==='object') {
        if(value && typeof value==='object' && !Array.isArray(value)) {
          for(const prop of Object.keys(clean[key])) if(Object.hasOwn(value,prop) && typeof value[prop]===typeof clean[key][prop]) clean[key][prop]=value[prop];
        }
      } else if(typeof value===typeof clean[key]) clean[key]=value;
    }
    return clean;
  }
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function stats(cameras,events) {
    const total=cameras.length, online=cameras.filter(c=>c.status==='online').length;
    return {total,online,offline:cameras.filter(c=>c.status==='offline').length,error:cameras.filter(c=>c.status==='error').length,open:events.filter(e=>e.status!=='resolved').length,events:events.length,availability:total?Math.round(online/total*100):0};
  }
  const eventsForDay=(events,day)=>events.filter(event=>event.date===day);
  const latestEvents=(events,limit=4)=>events.map((event,index)=>({event,index})).sort((a,b)=>(String(b.event.date)+' '+String(b.event.time)).localeCompare(String(a.event.date)+' '+String(a.event.time))||b.index-a.index).slice(0,limit).map(x=>x.event);
  return { normalize, filterRows, matchRoute, validateEmail, safeLoad, escapeHTML, stats, eventsForDay, latestEvents };
});

