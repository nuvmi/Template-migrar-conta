// Servidor de azulejos de teste: PNG 256x256 liso com borda, cor pelo zoom. Só para conferir o modo com provedor.
const http=require('http'),zlib=require('zlib');
const crcT=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crcT[n]=c>>>0;}
const crc=b=>{let c=0xffffffff;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c]);};
function png(r,g,b){const W=256,raw=Buffer.alloc((W*3+1)*W);for(let y=0;y<W;y++){raw[y*(W*3+1)]=0;for(let x=0;x<W;x++){const e=x<2||y<2;const o=y*(W*3+1)+1+x*3;raw[o]=e?150:r;raw[o+1]=e?160:g;raw[o+2]=e?170:b;}}
const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(W,4);ih[8]=8;ih[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
let count=0;
http.createServer((q,s)=>{const m=/\/(\d+)\/(\d+)\/(\d+)\.png/.exec(q.url);if(!m){s.writeHead(404);return s.end();}count++;const z=+m[1];s.writeHead(200,{'content-type':'image/png','access-control-allow-origin':'*'});s.end(png(220-z*4,235-z*2,215));}).listen(5199,()=>console.log('tiles on 5199'));
setInterval(()=>{},1e6);
