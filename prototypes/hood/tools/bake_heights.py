import math,sys,os,subprocess,concurrent.futures as cf
import numpy as np
from PIL import Image
D=sys.argv[1]; Z=13; X0,X1,Z0,Z1=5,165,-25,125; n=2**Z
lon=lambda x:-121.8+x/168*.21; lat=lambda z:45.405-z/168*.15
px=lambda x:(lon(x)+180)/360*n*256; py=lambda z:(1-math.asinh(math.tan(math.radians(lat(z))))/math.pi)/2*n*256
tx0,tx1=int(px(X0)//256),int(px(X1)//256); ty0,ty1=int(py(Z0)//256),int(py(Z1)//256); print(tx0,tx1,ty0,ty1)
def g(t):
    f=f'{D}/{t[0]}_{t[1]}.png'
    if not os.path.exists(f): subprocess.run(['curl','-s','-m','30','--retry','3','-A','hobby-map','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png'],check=True)
    a=np.asarray(Image.open(f).convert('RGB')).astype(float); return t,a[...,0]*256+a[...,1]+a[...,2]/256-32768
A=np.zeros(((ty1-ty0+1)*256,(tx1-tx0+1)*256))
with cf.ThreadPoolExecutor(8) as ex:
    for t,a in ex.map(g,[(x,y) for x in range(tx0,tx1+1) for y in range(ty0,ty1+1)]): A[(t[1]-ty0)*256:][:256,(t[0]-tx0)*256:(t[0]-tx0+1)*256]=a
W,H=641,601; xs=np.array([px(X0+i*.25)-tx0*256-.5 for i in range(W)]); ys=np.array([py(Z0+j*.25)-ty0*256-.5 for j in range(H)])
xi=xs.astype(int);yi=ys.astype(int);fx=xs-xi;fy=(ys-yi)[:,None]
# light blur then sample: source is 13.5 m, target 25 m
B=(A+np.roll(A,1,0)+np.roll(A,-1,0)+np.roll(A,1,1)+np.roll(A,-1,1))/5
q=lambda a,b:B[np.ix_(yi+a,xi+b)]
h=(q(0,0)*(1-fx)+q(0,1)*fx)*(1-fy)+(q(1,0)*(1-fx)+q(1,1)*fx)*fy
print(h.min(),h.max(),np.unravel_index(h.argmax(),h.shape))
b=round(h[0,0]); print("base",b); t=np.round(h-b).astype(int); r=np.zeros((H,W),int); out=np.zeros((H,W),np.uint8)
for j in range(H):
    for i in range(W):
        p=(r[j,i-1] if i else 0)+(r[j-1,i] if j else 0)-(r[j-1,i-1] if i and j else 0)
        e=max(-128,min(127,t[j,i]-p)); out[j,i]=e+128; r[j,i]=p+e
print('worst',abs(r-t).max(), (abs(r-t)>1).sum())
Image.fromarray(out).save(sys.argv[2],optimize=True); print(os.path.getsize(sys.argv[2]))
Image.fromarray(out).save(sys.argv[2][:-3]+'webp',lossless=True,quality=100,method=6); print(os.path.getsize(sys.argv[2][:-3]+'webp'))
