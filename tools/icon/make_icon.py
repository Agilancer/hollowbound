# The app icon and link-preview card, built from the title logo (assets/ui/title_hollowbound.webp) and its ember
# masks (title/logo_veins.webp, logo_cracks.webp): the rusted-iron H, veins lit, bound in a thin hot ring.
#   python3 tools/icon/make_icon.py      (needs numpy, scipy, Pillow) -> assets/ui/icon*.png, favicon.ico, og.jpg
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
import os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','assets','ui')+os.sep
X0,Y0,X1,Y1=0,120,420,640
src=Image.open(R+'title_hollowbound.webp').convert('RGBA')
cr=np.array(src.crop((X0,Y0,X1,Y1))).astype(np.float32)
a=cr[:,:,3]
lab,n=ndimage.label(ndimage.binary_opening(a>90,iterations=2))
keep=lab==lab[200,100]
yy,xx=np.mgrid[0:a.shape[0],0:a.shape[1]]
# taper the underline swash into a point so it ends with the H
keep&=~((yy>300)&(xx>370-2.2*np.abs(yy-352)))
keep=ndimage.binary_dilation(keep,iterations=4)&(a>0)
cr[:,:,3]*=keep
# glow masks (half-res, aligned with the logo)
def ov(f):
    o=Image.open(R+'title/'+f).convert('RGBA').resize(src.size,Image.LANCZOS)
    o=np.array(o.crop((X0,Y0,X1,Y1))).astype(np.float32)/255
    return o[:,:,3]*keep
veins=np.maximum(ov('logo_veins.webp'),ov('logo_cracks.webp'))
ys,xs=np.nonzero(cr[:,:,3]>8); bx0,bx1,by0,by1=xs.min(),xs.max(),ys.min(),ys.max()
cr=cr[by0:by1+1,bx0:bx1+1]; veins=veins[by0:by1+1,bx0:bx1+1]
h,w=cr.shape[:2]
N=1024; sc=N*0.80/max(h,w)
def big(arr): return np.array(Image.fromarray(arr).resize((round(w*sc),round(h*sc)),Image.LANCZOS))
L=big(cr.clip(0,255).astype(np.uint8)).astype(np.float32)/255
V=np.array(Image.fromarray((veins*255).astype(np.uint8)).resize((L.shape[1],L.shape[0]),Image.LANCZOS)).astype(np.float32)/255
ox=(N-L.shape[1])//2+8; oy=(N-L.shape[0])//2
def place(img):
    out=np.zeros((N,N)+img.shape[2:],np.float32); out[oy:oy+img.shape[0],ox:ox+img.shape[1]]=img; return out
L=place(L); V=place(V)
la=L[:,:,3]
yy,xx=np.mgrid[0:N,0:N]/N
# background: near-black aubergine with an ember bloom behind the letter
r=np.hypot(xx-0.5,yy-0.54)
bg=np.zeros((N,N,3),np.float32)
base=np.array([10,8,16])/255; ember=np.array([120,34,10])/255
t=np.clip(1-r/0.62,0,1)**2.2
bg=base*(1-t[...,None])+ember*t[...,None]
# hollow ring: a thin iron ring with a hot inner rim
ring=np.exp(-((r-0.405)/0.012)**2); rim=np.exp(-((r-0.39)/0.006)**2)
bg=bg*(1-0.55*ring[...,None])+np.array([0.16,0.12,0.11])*ring[...,None]*0.9+np.array([1.0,0.45,0.12])*rim[...,None]*0.35
# halo: blurred letter silhouette in ember
halo=np.array(Image.fromarray((la*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(28))).astype(np.float32)/255
bg+=np.array([1.0,0.38,0.08])*halo[...,None]*0.55
# drop shadow
sh=np.array(Image.fromarray((la*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))).astype(np.float32)/255
sh=np.roll(np.roll(sh,10,0),6,1)
bg*=1-0.7*sh[...,None]
# letter over
col=bg*(1-la[...,None])+L[:,:,:3]*la[...,None]
# lit veins: molten orange with a white-hot core
vb=np.array(Image.fromarray((V*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32)/255
col+=np.array([1.0,0.42,0.08])*(vb*0.55)[...,None]+np.array([1.0,0.78,0.4])*(V**1.5*0.45)[...,None]
# vignette
col*=(1-0.45*np.clip((r-0.45)/0.35,0,1)**1.5)[...,None]
img=Image.fromarray((col.clip(0,1)*255).astype(np.uint8),'RGB')
img.resize((512,512),Image.LANCZOS).save(R+'icon.png',optimize=True)
img.resize((192,192),Image.LANCZOS).save(R+'icon-192.png',optimize=True)
img.resize((180,180),Image.LANCZOS).save(R+'icon-180.png',optimize=True)
# favicons: a tighter crop so the H fills the tab
fav=img.crop((96,96,928,928))
fav.resize((32,32),Image.LANCZOS).save(R+'favicon-32.png',optimize=True)
fav.save(R+'favicon.ico',sizes=[(16,16),(32,32),(48,48)])

# link preview (Open Graph / Twitter large card): the whole title on the same ember ground, the icon beside it
W,H=1200,630
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
r=np.hypot((xx-W*0.5)/W,(yy-H*0.52)/W)
t=np.clip(1-r/0.45,0,1)**2.0
g=base*(1-t[...,None])+ember*t[...,None]*0.8
logo=np.array(src).astype(np.float32)/255
lv=np.maximum(*(np.array(Image.open(R+'title/'+f).convert('RGBA').resize(src.size,Image.LANCZOS))[:,:,3].astype(np.float32)/255 for f in ('logo_veins.webp','logo_cracks.webp')))
s2=1080/logo.shape[1]; lw,lh=1080,round(logo.shape[0]*s2)
LG=np.array(Image.fromarray((logo*255).astype(np.uint8)).resize((lw,lh),Image.LANCZOS)).astype(np.float32)/255
LV=np.array(Image.fromarray((lv*255).astype(np.uint8)).resize((lw,lh),Image.LANCZOS)).astype(np.float32)/255
ox,oy=(W-lw)//2,(H-lh)//2-6
A=np.zeros((H,W),np.float32); A[oy:oy+lh,ox:ox+lw]=LG[:,:,3]
C=np.zeros((H,W,3),np.float32); C[oy:oy+lh,ox:ox+lw]=LG[:,:,:3]
VV=np.zeros((H,W),np.float32); VV[oy:oy+lh,ox:ox+lw]=LV*LG[:,:,3]
blur=lambda m,k: np.array(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(k))).astype(np.float32)/255
g+=np.array([1.0,0.38,0.08])*blur(A,22)[...,None]*0.45
g*=1-0.7*np.roll(np.roll(blur(A,8),8,0),5,1)[...,None]
g=g*(1-A[...,None])+C*A[...,None]
g+=np.array([1.0,0.42,0.08])*(blur(VV,3)*0.6)[...,None]+np.array([1.0,0.78,0.4])*(VV**1.5*0.5)[...,None]
g*=(1-0.5*np.clip((r-0.3)/0.4,0,1)**1.5)[...,None]
Image.fromarray((g.clip(0,1)*255).astype(np.uint8),'RGB').save(R+'og.jpg',quality=88,optimize=True,progressive=True)
