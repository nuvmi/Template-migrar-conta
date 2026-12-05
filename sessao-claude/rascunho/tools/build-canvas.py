import json,re,hashlib,os,html,glob
S='/tmp/claude-0/s/106239091815/scratchpad'
# sha256 -> url, from this session's transcript
urls={}
for f in glob.glob('/root/.claude/projects/-home-user/*.jsonl'):
    for line in open(f,encoding='utf-8',errors='ignore'):
        if '_blob/' not in line or 'source_sha256' not in line: continue
        for m in re.finditer(r'\\*"url\\*":\\*"(/_blob/[0-9a-f]+)\\*",\\*"size_bytes\\*":\d+,\\*"content_type\\*":\\*"image/jpeg\\*",\\*"sha256\\*":\\*"([0-9a-f]{64})',line):
            urls[m.group(2)]=m.group(1)
man=json.load(open(S+'/telas/manifest.json'))
root=S+'/canvas-demo/project'; os.makedirs(root,exist_ok=True)
for x in man:
    h=hashlib.sha256(open(S+'/telas/'+x['file'],'rb').read()).hexdigest()
    x['url']=urls[h]
SEC_ORDER=['Projeto','Acesso','Estados','Operação','Analíticos','Gestão','IA Telefônica','Infraestrutura','Administração']
boards={};order=[];notes={}
def art(x,w,h,name):
    t=html.escape(x['title'])
    src=f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>{t}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width: {w}px; height: {h}px; background: #F4F1EA; overflow: hidden">
<img src="{x['url']}" alt="Tela {t} da demonstração NUVMI Vision ({x['route']})" style="display: block; width: {w}px; height: {h}px; object-fit: cover; object-position: top">
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
'''
    open(f'{root}/{name}','w').write(src)
summary={}
for tag,w,h,per,page in [('web',1440,900,5,'web'),('mobile',390,844,10,'celular')]:
    items=[x for x in man if x['tag']==tag]
    y=0
    secs=sorted(set(x['section'] for x in items),key=lambda s:SEC_ORDER.index(s) if s in SEC_ORDER else 99)
    for s in secs:
        group=[x for x in items if x['section']==s]
        summary.setdefault(tag,[]).append((s,len(group)))
        cols=min(per,len(group))
        nid=f'{tag}-'+re.sub(r'[^A-Za-z0-9]+','-',s.encode('ascii','ignore').decode() or 'x').strip('-').lower()
        nid=nid+'-'+str(len(notes))
        notes[nid]={'x':0,'y':y,'text':f'{s} · {len(group)} {"tela" if len(group)==1 else "telas"}','kind':'title1','maxW':cols*w+(cols-1)*80,'page':page}
        y+=260
        for i,x in enumerate(group):
            r,c=divmod(i,per)
            name=f"{tag}-{x['file'].split('/')[1][:-4]}.dc.html"
            art(x,w,h,name)
            boards[name]={'x':c*(w+80),'y':y+r*(h+120+40),'w':w,'h':h,'title':f"{x['title']} · {x['route'] if ':id' not in x['path'] else x['path']}",'page':page}
            order.append(name)
        rows=(len(group)-1)//per+1
        y+=rows*h+(rows-1)*160+200
json.dump(summary,open(S+'/canvas-demo/summary.json','w'),ensure_ascii=False)
boards={'Main.dc.html':{'x':0,'y':0,'w':1440,'h':900,'title':'Capa','page':'visao'},**boards}
order=['Main.dc.html']+order
canvas={'v':3,'createdOnFiles':{'v':1,'at':'2026-12-04T15:00:00Z'},'title':'NUVMI Vision Demo — Mapa de telas',
 'launch':{'view':'canvas','page':'visao'},
 'pages':[{'id':'visao','name':'Visão geral'},{'id':'web','name':'Sistema web'},{'id':'celular','name':'Celular'}],
 'boards':boards,'order':order,'notes':notes,'designSystems':[]}
json.dump(canvas,open(root+'/canvas.json','w'),ensure_ascii=False,indent=1)
print(len(boards),len(notes),summary)
