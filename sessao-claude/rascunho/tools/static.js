const http=require('http'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const [root,port]=[process.argv[2],+process.argv[3]];
const t={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png'};
http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';const p=path.join(root,u);
fs.readFile(p,(e,b)=>{if(e){r.writeHead(404);return r.end()}const ty=t[path.extname(p)]||'application/octet-stream';
if(/text|javascript/.test(ty)&&/br/.test(q.headers['accept-encoding']||'')){r.writeHead(200,{'Content-Type':ty,'Content-Encoding':'br'});return r.end(zlib.brotliCompressSync(b))}
r.writeHead(200,{'Content-Type':ty});r.end(b)})}).listen(port);
