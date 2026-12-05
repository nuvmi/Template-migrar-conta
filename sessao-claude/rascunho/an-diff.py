import json,re,sys
from PIL import Image, ImageChops
m=json.load(open('telas/manifest.json'))
for x in m:
    r=x['route']
    if not re.match(r'^/(alertas|facial|objetos|prevencao|ocr|machine|perimetros)',r): continue
    f='agent-analiticos/%s-%s.png'%(x['tag'],re.sub(r'[^a-z0-9]+','-',r,flags=re.I).strip('-'))
    try:
        a=Image.open('telas/'+x['file']).convert('RGB'); b=Image.open(f).convert('RGB')
    except Exception as e: print('ERR',f,e); continue
    if a.size!=b.size: print(x['tag'],r,'size',a.size,b.size); continue
    d=ImageChops.difference(a,b).convert('L').point(lambda v:255 if v>40 else 0)
    bbox=d.getbbox(); n=sum(1 for p in d.getdata() if p)
    print(x['tag'],r,n,bbox)
