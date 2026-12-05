import re,sys,os,base64,hashlib
src_dir,out=sys.argv[1],sys.argv[2]
STY_SHARED=['shared/fonts.css','shared/base.css','shared/operacao.css','shared/analiticos.css','shared/administracao.css']
plan={
 'index.html':{'styles':STY_SHARED,
   'scripts':['shared/core.js','web/app.js','web/ui.js','web/inicio.js','shared/acesso.js','web/operacao.js','web/analiticos.js','web/administracao.js','web/roteador.js']},
 'mobile.html':{'styles':STY_SHARED+['mobile/mobile.css','mobile/mobile-operacao.css','mobile/mobile-analiticos.css','mobile/mobile-administracao.css'],
   'scripts':['shared/core.js','mobile/app.js','mobile/ui.js','mobile/referencias.js','mobile/inicio.js','shared/acesso.js','mobile/operacao.js','mobile/analiticos.js','mobile/administracao.js','mobile/navegacao.js','mobile/roteador.js']},
}
ext={'image/png':'png','font/ttf':'ttf'}
assets={}  # b64 -> name
def asset_name(mime,b64,ctx):
    if b64 in assets: return assets[b64]
    if mime=='font/ttf':
        fam=re.findall(r"font-family:\s*'([^']+)'",ctx)[-1]; st=re.findall(r"font-style:\s*(\w+)",ctx)[-1]; w=re.findall(r"font-weight:\s*(\d+)",ctx)[-1]
        name='fonts/'+fam.lower().replace(' ','-')+'-'+w+('-italic' if st=='italic' else '')+'.ttf'
    elif len(b64)>1_000_000: name='camera-scenes.png'
    else: name='nuvmi-cloud.png'
    assert name not in assets.values(), name
    assets[b64]=name; return name
def tokenize(text):
    def r(m):
        n=asset_name(m.group(1),m.group(2),text[max(0,m.start()-400):m.start()])
        return '@asset:'+n+'@'
    return re.sub(r'data:([a-z]+/[a-z0-9+.-]+);base64,([A-Za-z0-9+/=]+)',r,text)
written={}
def write(rel,content):
    p=os.path.join(out,'src',rel)
    if rel in written: assert written[rel]==content, 'conflito '+rel; return
    os.makedirs(os.path.dirname(p),exist_ok=True)
    open(p,'w',encoding='utf-8',newline='').write(content); written[rel]=content
for f,pl in plan.items():
    s=open(os.path.join(src_dir,f),encoding='utf-8',newline='').read()
    blocks=list(re.finditer(r'<(style|script)>(.*?)</\1>',s,re.S))
    sty=[b for b in blocks if b.group(1)=='style']; scr=[b for b in blocks if b.group(1)=='script']
    assert len(sty)==len(pl['styles']) and len(scr)==len(pl['scripts']),(f,len(sty),len(scr))
    tpl=[];pos=0;si=iter(pl['styles']);ci=iter(pl['scripts'])
    for b in blocks:
        tpl.append(s[pos:b.start()])
        rel=next(si) if b.group(1)=='style' else next(ci)
        write(rel,tokenize(b.group(2)))
        tpl.append('<%s>@include:%s@</%s>'%(b.group(1),rel,b.group(1))); pos=b.end()
    tpl.append(s[pos:])
    write('pages/'+f,tokenize(''.join(tpl)))
for b64,name in assets.items():
    p=os.path.join(out,'assets',name); os.makedirs(os.path.dirname(p),exist_ok=True)
    open(p,'wb').write(base64.b64decode(b64))
for k in sorted(written): print('src/'+k,len(written[k].encode()))
for n in sorted(assets.values()): print('assets/'+n,os.path.getsize(os.path.join(out,'assets',n)))
