import json,sys,math
d=json.load(open(sys.argv[1]))['elements']; X=lambda p:round((p['lon']+121.8)/.21*16800); Z=lambda p:round((45.405-p['lat'])/.15*16800)
G=[[round(a) for a in l] for l in []]; runs=[];parks=[];lifts=[]
def simp(p,e):
    if len(p)<3: return p
    a,b=p[0],p[-1]; L=math.dist(a,b) or 1; m,k=0,0
    for i in range(1,len(p)-1):
        q=abs((b[0]-a[0])*(a[1]-p[i][1])-(a[0]-p[i][0])*(b[1]-a[1]))/L if a!=b else math.dist(a,p[i])
        if q>m: m,k=q,i
    return simp(p[:k+1],e)[:-1]+simp(p[k:],e) if m>e else [a,b]
LV={'novice':0,'easy':0,'intermediate':1,'advanced':2,'expert':3,'extreme':3,'freeride':3}
def fl(p):
    o=[];x=z=0
    for a,b in p: o+=[a-x,b-z];x,z=a,b
    return o
for e in d:
    t=e['tags'];p=[(X(q),Z(q)) for q in e['geometry']]; n=t.get('name') or t.get('piste:name') or ''
    if not all(500<x<16500 and -2500<z<12500 for x,z in p): continue
    k=t.get('piste:type'); shut=p[0]==p[-1] and len(p)>3
    if t.get('aerialway') and not k:
        if t['aerialway'] in('station','pylon'): continue
        lifts.append([n,t['aerialway'],*p[0],*p[-1]]); continue
    if k=='snow_park' or n=='Superpipe': parks.append([n,int(shut),fl(simp(p,3))]); continue
    if k!='downhill': continue
    n=n.replace('Ho Chi Minh','').replace('Anthrax',''); wild=t.get('piste:grooming')=='backcountry'
    runs.append([n,LV.get(t.get('piste:difficulty'),1)+(4 if wild else 0),int(shut),fl(simp(p,6))])
s='/* Baked by tools/bake_ski.py from OpenStreetMap (ODbL): ski runs [name, level (+4 left wild), is an area, steps in metres], parks and lifts. */\nwindow.SKI='+json.dumps({'runs':runs,'parks':parks,'lifts':lifts},separators=(',',':'),ensure_ascii=False)+';\n'
open(sys.argv[2],'w').write(s); print(len(s),len(runs),[ (q[0],q[1],q[2][:2],len(q[2])//2) for q in parks]); print(lifts)
