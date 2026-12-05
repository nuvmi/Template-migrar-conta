'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {pages}=require('../src/pages.cjs');
const {e,header,footer,videoDialog}=require('../src/components.cjs');
const root=path.resolve(__dirname,'..');
const dist=path.join(root,'dist');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const assetDir=path.join(root,'assets');
// A demonstração é um projeto separado (../NUVMI-Vision-Demo); o site só aponta para ela.
const {demoUrls}=require('../site.config.cjs');
function demoUrl(kind){if(!demoUrls[kind])throw new Error(`Endereço da demonstração "${kind}" ausente em site.config.cjs.`);return e(demoUrls[kind]);}
const mime={'.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.mp4':'video/mp4'};
function dataUrl(file){return `data:${mime[path.extname(file)]||'application/octet-stream'};base64,${fs.readFileSync(file).toString('base64')}`;}
const favicon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#14201f"/><image href="${dataUrl(path.join(assetDir,'nuvmi-original-cloud.png'))}" x="7" y="5" width="50" height="50"/></svg>`;
fs.mkdirSync(dist,{recursive:true});
for(const reviewFile of ['__review.html','__portable.html'])fs.rmSync(path.join(dist,reviewFile),{force:true});
fs.cpSync(assetDir,path.join(dist,'assets'),{recursive:true});
fs.writeFileSync(path.join(dist,'assets/favicon.svg'),favicon);
fs.rmSync(path.join(dist,'demos'),{recursive:true,force:true});
const relative=(from,to)=>path.posix.relative(path.posix.dirname(from),to)||path.posix.basename(to);
function replaceStatic(html,file){return html.replace(/@page:([^@]+)@/g,(_,p)=>relative(file,p)).replace(/@asset:([^@]+)@/g,(_,p)=>relative(file,'assets/'+p)).replace(/@demo:([^@]+)@/g,(_,p)=>demoUrl(p));}
function replacePortable(html){return html.replace(/@page:([^@]+)@(?:#([\w-]+))?/g,(_,p,anchor)=>`#/${p==='index.html'?'':p.replace(/\.html$/,'')}${anchor?'?section='+anchor:''}`).replace(/@demo:([^@]+)@/g,(_,p)=>demoUrl(p));}
function head(page,{portable=false}={}){
 return `<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#f4f1e8"><title>${e(page.title)}</title><meta name="description" content="${e(page.description)}"><meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="NUVMI Vision"><meta property="og:title" content="${e(page.title)}"><meta property="og:description" content="${e(page.description)}">${portable?'<meta name="robots" content="noindex, nofollow">':page.file==='404.html'?'<meta name="robots" content="noindex">':''}<link rel="icon" type="image/svg+xml" href="${portable?'data:image/svg+xml,'+encodeURIComponent(favicon):relative(page.file,'assets/favicon.svg')}">${portable?'':`<link rel="stylesheet" href="${relative(page.file,'assets/fonts.css')}"><link rel="stylesheet" href="${relative(page.file,'assets/site.css')}"><script defer src="${relative(page.file,'assets/interactions.js')}"></script>`}`;
}
for(const page of pages){
 const html=replaceStatic(`${head(page)}</head><body>${header(page.active)}<main id="conteudo" tabindex="-1" data-page="${page.file}">${page.render()}</main>${footer()}${videoDialog()}</body></html>`,page.file);
 const dest=path.join(dist,page.file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,html);
}
const css=read('src/styles.css');
fs.writeFileSync(path.join(dist,'assets/site.css'),css.replace(/@asset:([^@]+)@/g,(_,p)=>p));
fs.copyFileSync(path.join(root,'src/interactions.js'),path.join(dist,'assets/interactions.js'));
fs.writeFileSync(path.join(dist,'robots.txt'),'User-agent: *\nAllow: /\n');
const assetMap={};
for(const file of fs.readdirSync(assetDir))if(mime[path.extname(file)])assetMap[file]=dataUrl(path.join(assetDir,file));
const expandAssets=value=>value.replace(/@asset:([^@]+)@/g,(_,name)=>assetMap[name]);
const portableData={pages:pages.map(p=>({file:p.file,title:p.title,description:p.description,active:p.active,html:replacePortable(p.render())})),assets:assetMap};
const safeJson=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const fonts=read('assets/fonts.css').replace(/url\(([^)]+)\)/g,(_,filename)=>`url('${assetMap[filename]}')`);
const initial=pages[0];
const portable=`${head(initial,{portable:true})}<style>${fonts}\n${expandAssets(css)}</style></head><body>${expandAssets(replacePortable(header(initial.active)))}<main id="conteudo" tabindex="-1" data-page="index.html">${expandAssets(replacePortable(initial.render()))}</main>${expandAssets(replacePortable(footer()))}${expandAssets(videoDialog())}<script id="site-data" type="application/json">${safeJson(portableData)}</script><script>${read('src/interactions.js')}</script><script>${read('src/portable.js')}</script></body></html>`;
fs.writeFileSync(path.join(root,'NUVMI-Vision-Site.html'),portable);
const inventory={name:'NUVMI Vision — Site',version:'1.0.0',pages:pages.map(p=>({path:p.file,title:p.title})),demo:{project:'../NUVMI-Vision-Demo',urls:demoUrls},portable:'NUVMI-Vision-Site.html',contact:{whatsapp:'5562993099719',email:'contato@nuvmi.com'},remoteDependencies:[],publication:'Local para revisão; não publicado'};
fs.writeFileSync(path.join(root,'docs/site-manifest.json'),JSON.stringify(inventory,null,2)+'\n');
console.log(`Build concluído: ${pages.length} páginas estáticas e HTML portátil (${(Buffer.byteLength(portable)/1048576).toFixed(2)} MiB).`);
