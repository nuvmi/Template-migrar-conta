'use strict';
// Harness local para revisão de viewports. Não faz parte da saída publicável.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'dist');
const markup=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Revisão responsiva NUVMI Vision</title><style>body{margin:0;background:#dae1d7;font:14px Arial;color:#14201f}h1{font-size:20px;padding:20px 28px;margin:0}main{display:flex;gap:32px;padding:0 28px 28px;align-items:flex-start}section{flex-shrink:0}h2{font-size:14px;margin:0 0 12px}iframe{display:block;border:1px solid #aab9ab;border-radius:8px;height:844px;background:#f4f1e8}.wide{width:390px}.narrow{width:320px}a{color:#00776b}</style></head><body><h1>Revisão responsiva · NUVMI Vision</h1><main><section><h2>Celular — 390 px</h2><iframe class="wide" id="mobile390" title="Site mobile 390 pixels" src="index.html"></iframe></section><section><h2>Celular compacto — 320 px</h2><iframe class="narrow" id="mobile320" title="Site mobile 320 pixels" src="index.html"></iframe></section></main><p style="padding:0 28px"><a href="__portable.html">Abrir arquivo portátil</a></p></body></html>`;
fs.writeFileSync(path.join(out,'__review.html'),markup);
fs.copyFileSync(path.join(root,'NUVMI-Vision-Site.html'),path.join(out,'__portable.html'));
console.log('Revisão local: /__review.html e /__portable.html. Remover ambos antes de empacotar dist.');
