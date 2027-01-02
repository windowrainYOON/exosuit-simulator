# the machinery under the plates, as one tile (0.22 m): heights stamped one over the other, then normals, shade, wear. Own layout.
import numpy as np,sys
from scipy.ndimage import gaussian_filter,maximum_filter,minimum_filter
from PIL import Image
S=2048;T=.22;PX=S/220.          # px per mm
rng=np.random.default_rng(12);H=np.zeros((S,S),np.float32);M=np.zeros((S,S),np.uint8);V=np.zeros((S,S),np.float32)
yy,xx=np.mgrid[0:S,0:S].astype(np.float32)/PX     # mm
def put(x0,y0,x1,y1,f,mat,tone=0,cut=False):
    """f(X,Y)->height (nan: nothing) over a window in mm, wrapped round the tile"""
    a,b,c,d=[int(np.floor(v*PX)) for v in(x0,y0,x1,y1)];ix=np.arange(a,c+1);iy=np.arange(b,d+1);X,Y=np.meshgrid(ix/PX,iy/PX);h=f(X,Y).astype(np.float32);W=np.ix_(iy%S,ix%S);o=H[W]
    m=~np.isnan(h)&((h<o) if cut else (h>o));o[m]=h[m];H[W]=o
    if mat is not None:
        q=M[W];q[m]=mat;M[W]=q;q=V[W];q[m]=tone;V[W]=q
def rot(X,Y,cx,cy,a):c,s=np.cos(a),np.sin(a);u,v=X-cx,Y-cy;return u*c+v*s,-u*s+v*c
def sdbox(u,v,w,h,r=0):qx,qy=np.abs(u)-w/2+r,np.abs(v)-h/2+r;return np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
def slab(d,z,ch=.5):return np.where(d<0,z-np.clip(ch+d,0,ch),np.nan)
def box(cx,cy,w,h,z,mat,a=0,r=.6,ch=.5,tone=None,holes=()):
    R=np.hypot(w,h)/2+1;tn=rng.normal(0,.12) if tone is None else tone
    def f(X,Y):
        u,v=rot(X,Y,cx,cy,a);d=sdbox(u,v,w,h,r)
        for hx,hy,hw,hh,hr in holes:d=np.maximum(d,-sdbox(u-hx,v-hy,hw,hh,hr))
        return slab(d,z,ch)
    put(cx-R,cy-R,cx+R,cy+R,f,mat,tn)
def bolt(cx,cy,r,z,mat=2):
    def f(X,Y):
        u,v=X-cx,Y-cy;R=np.hypot(u,v);h=np.where(R<r,z+np.clip((r-R)*1.1,0,.9*r*.6),np.nan);a=np.arctan2(v,u)+cx;hx=R*np.cos((a%(np.pi/3))-np.pi/6);return np.where(hx<r*.48,z-.2,h)
    put(cx-r-1,cy-r-1,cx+r+1,cy+r+1,f,mat,.1)
def ring(cx,cy,ro,ri,z,mat,teeth=0):
    def f(X,Y):
        u,v=X-cx,Y-cy;R=np.hypot(u,v);o=ro-(0 if not teeth else .9*(np.sin(np.arctan2(v,u)*teeth)>0));return slab(np.maximum(R-o,ri-R),z,.5)
    put(cx-ro-1,cy-ro-1,cx+ro+1,cy+ro+1,f,mat,rng.normal(0,.1))
def tube(pts,r,z,mat,tone=0,braid=0):
    pts=np.asarray(pts,float);s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
    for i in range(len(pts)-1):
        a,b=pts[i],pts[i+1];lo,hi=np.minimum(a,b)-r-.3,np.maximum(a,b)+r+.3;d=b-a;L=np.hypot(*d)+1e-6;d/=L
        def f(X,Y):
            u,v=X-a[0],Y-a[1];t=np.clip(u*d[0]+v*d[1],0,L);q=np.hypot(u-t*d[0],v-t*d[1]);e=np.where(q<r,z+np.sqrt(np.maximum(r*r-q*q,0)),np.nan)
            if braid:sg=(u*-d[1]+v*d[0]);e=e+.16*r*np.maximum(np.sin((s[i]+t)*braid+sg*2.2),np.sin((s[i]+t)*braid-sg*2.2+2))
            return e
        put(lo[0],lo[1],hi[0],hi[1],f,mat,tone)
def cyl(cx,cy,L,r,z,mat,a=np.pi/2,rings=0,rod=0):
    R=L/2+r+2+rod
    def f(X,Y):
        u,v=rot(X,Y,cx,cy,a);g=np.sqrt(np.maximum(r*r-v*v,0));h=np.where((np.abs(u)<L/2)&(np.abs(v)<r),z+g,np.nan)
        if rings:h=np.where((np.abs((u/L*rings)%1-.5)<.14),h+.55,h)
        h=np.where((np.abs(np.abs(u)-L/2+1.4)<1.1)&(np.abs(v)<r+.7),z+np.sqrt(np.maximum((r+.8)**2-v*v,0)),h);return h
    put(cx-R,cy-R,cx+R,cy+R,f,mat,rng.normal(0,.1))
    if rod:
        c,s=np.cos(a),np.sin(a);e=np.array([cx+c*L/2,cy+s*L/2]);tube([e,e+np.array([c,s])*rod],r*.45,z+r*.3,3);ring(e[0]+c*rod,e[1]+s*rod,r*.9,r*.35,z+r*.7,2)
# 0 dark cast, 1 steel, 2 dull zinc, 3 chrome, 4 black rubber, 5 yellow wire, 6 red wire, 7 brass, 8 grey paint
# floor: boxes of different depth
for _ in range(150):box(rng.uniform(0,220),rng.uniform(0,220),rng.uniform(6,30),rng.uniform(5,26),rng.uniform(.3,2.2),0,r=.4,ch=.4)
for _ in range(60):
    x,y=rng.uniform(0,220,2);n=rng.integers(4,9)
    for k in range(n):box(x+k*1.9,y,1.0,rng.uniform(7,11),2.6,0,r=.2,ch=.3,tone=-.1)
# pierced sheets
def hexsheet(cx,cy,w,h,z,a):
    R=np.hypot(w,h)/2
    def f(X,Y):
        u,v=rot(X,Y,cx,cy,a);d=np.maximum(sdbox(u,v,w,h,1),(np.abs(u)*.6+np.abs(v)*.8)-(w*.3+h*.4)*.86);p=3.1;q=p*.8660254
        def hx(u,v):uu=(u%p)-p/2;vv=(v%(2*q))-q;return np.hypot(uu,vv)
        g=np.minimum(hx(u,v),hx(u+p/2,v+q));return np.where((d<0)&((g>1.12)|(d>-1.3)),z-np.clip(.3+d,0,.3),np.nan)
    put(cx-R,cy-R,cx+R,cy+R,f,1,-.1)
for cx,cy,w,h,a in((38,52,52,40,.12),(160,40,46,44,-.2),(182,150,50,42,.1),(70,172,48,40,-.1)):hexsheet(cx,cy,w,h,3.6,a)
# bundles of wires, running down and closing on themselves over the tile
def run(x0,amp,ph,k=1,side=0,n=64,x1=None):
    y=np.linspace(0,220,n+1);return np.c_[x0+amp*np.sin(2*np.pi*(y/220)*k+ph)+.35*amp*np.sin(4*np.pi*y/220+1.7*ph)+side,y]
for x0,amp,ph,k,n in((20,7,.4,1,13),(96,5,2.1,1,13),(128,8,4.,1,13),(206,5,1.2,1,11),(66,10,5.1,1,8),(170,9,3.,1,7)):
    for i in range(n):
        c=rng.choice([4,4,4,5,5,6,2,4]);r=rng.uniform(.5,1.05);tube(run(x0,amp*rng.uniform(.8,1.2),ph+rng.normal(0,.16),k,(i-n/2)*1.35+rng.normal(0,.5)),r,2.4+rng.uniform(0,2.6),c,rng.normal(0,.12),braid=1.9 if c==2 else 0)
for _ in range(16):   # wires across
    x,y=rng.uniform(0,220,2);L=rng.uniform(25,60);t=np.linspace(0,1,18);a=rng.normal(0,.5);b=rng.normal(0,14);tube(np.c_[x+L*t,y+np.sin(t*np.pi)*b+a*L*t*.4],rng.uniform(.6,1.1),5+rng.uniform(0,1.5),rng.choice([4,5,6,4]))
# ribs: curved straps across
for y0 in np.arange(8,220,18.3):
    for sd in(-1,1):
        t=np.linspace(0,1,16);x=110+sd*(10+62*t);y=y0+13*t**1.7+rng.normal(0,.6);P=np.c_[x,y]
        for a,b in zip(P[:-1],P[1:]):c=(a+b)/2;d=b-a;box(c[0],c[1],np.hypot(*d)+.6,3.2,6.6,1,a=np.arctan2(d[1],d[0]),r=.3,ch=.5,tone=.02)
        bolt(P[-1,0],P[-1,1],1.5,6.9);bolt(P[2,0],P[2,1],1.2,6.9)
# the spine: two rails and the blocks between them
for sd in(-1,1):
    box(110+sd*9.5,110,5.2,222,9.2,1,r=0,ch=.7,tone=.05)
    for y in np.arange(5,220,11):bolt(110+sd*9.5,y,1.25,9.2)
for i,y in enumerate(np.arange(9,220,22)):
    box(110,y,12.5,9,7.6,0,r=1,ch=.9,tone=.08);box(110,y,7,3.2,8.6,2,r=.5)
    for sd in(-1,1):box(110+sd*1.6,y+11,1.8,9.5,7.1,1,a=sd*.55,r=.3)
    ring(110,y+11,3.1,1.5,8.,2)
# frames with cut-outs, left and right of it
def frame(cx,cy,w,h,z,a,mir=1,mat=1):
    hs=[(mir*w*-.24,-h*.2,w*.36,h*.34,1.4),(mir*w*.2,-h*.22,w*.3,h*.26,1.2),(0,h*.24,w*.7,h*.2,1.2)];box(cx,cy,w,h,z,mat,a=a,r=2.2,ch=.7,holes=hs)
    for sx in(-1,1):
        for sy in(-1,1):
            c,s=np.cos(a),np.sin(a);u,v=sx*(w/2-2.2),sy*(h/2-2.2);bolt(cx+u*c-v*s,cy+u*s+v*c,1.15,z)
for cx,cy,w,h,a in((84,26,30,34,.09),(137,26,30,34,-.09),(82,98,28,30,-.06),(139,104,28,32,.08),(80,178,32,30,.05),(141,182,30,30,-.07),(14,120,26,40,.05),(204,90,24,36,-.05),(30,200,30,26,0),(186,208,32,24,.04)):frame(cx,cy,w,h,8.4,a,1 if cx<110 else -1,rng.choice([1,1,8]))
# lattice
for cx,cy,n in((48,112,5),(172,104,5),(50,20,3),(168,190,3)):
    for k in range(n):
        for s in(-1,1):box(cx,cy+(k-n/2)*9+4.5,13.5,1.7,7.8,1,a=s*.62,r=.2,ch=.4,tone=-.05)
        bolt(cx,cy+(k-n/2)*9+4.5,1.,7.9)
    for s in(-1,1):box(cx+s*6.8,cy,2.2,n*9+3,8.5,1,r=.5)
# cylinders, motors, gears, connectors
for cx,cy,L,r,a,rod in((60,68,24,3.3,1.35,10),(160,72,24,3.3,1.79,10),(20,82,18,2.6,1.5,8),(198,46,20,2.8,1.65,9),(62,146,22,3.,1.75,9),(158,142,22,3.,1.4,9),(28,160,16,4.2,.1,0),(188,126,16,4.2,-.15,0),(36,34,14,3.6,.3,0),(184,24,14,3.8,-.25,0)):cyl(cx,cy,L,r,7.,2 if rod else 8,a,rings=0 if rod else 5,rod=rod)
for cx,cy,r,t in((92,62,8,26),(128,64,7,22),(88,140,7.5,24),(133,146,8,26),(12,48,6.5,20),(208,168,7,22)):ring(cx,cy,r,0,8.,1,t);ring(cx,cy,r*.62,r*.34,9.3,2);bolt(cx,cy,r*.26,9.2,7)
for cx,cy,n,a in((84,46,10,0),(137,47,10,0),(40,138,8,.1),(176,170,8,-.1),(16,16,7,0),(206,200,7,0)):
    box(cx,cy,n*2.1+3,5.4,8.8,0,r=.5,tone=-.05)
    for k in range(n):box(cx+(k-(n-1)/2)*2.1,cy+1,1.15,4.6,9.5,7,r=.3,ch=.3)
for _ in range(34):
    x,y=rng.uniform(0,220,2);w,h=rng.uniform(5,11),rng.uniform(4,9);z=rng.uniform(7.2,9.6);m=rng.choice([0,0,8,2]);box(x,y,w,h,z,m,r=.5,ch=.6)
    for k in range(int(w//2.2)):box(x-w/2+1.3+k*2.1,y,.9,h*.62,z+.7,m,r=.2,ch=.25)
for _ in range(70):
    x,y=rng.uniform(0,220,2);z=H[int(y*PX)%S,int(x*PX)%S];bolt(x,y,rng.uniform(.7,1.2),z)
# ---- pictures
W_=lambda a,s:gaussian_filter(a,s,mode='wrap')
h=H/220*S                                    # px
gx=(np.roll(h,-1,1)-np.roll(h,1,1))/2;gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2;k=.62;n=np.stack([-gx*k,gy*k,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
ao=np.ones_like(H)
for s,w in((5,.34),(14,.42),(40,.34),(90,.22)):ao*=np.clip(1-w*np.clip((W_(H,s)-H)/(s/PX*.55),0,1.6),.1,1)
edge=np.clip((H-W_(H,3.5))*1.5,0,1);g1,g2=[W_(rng.standard_normal((S,S)),s) for s in(3,24)];g1/=g1.std();g2/=g2.std()
C=np.array([[.055,.058,.064],[.125,.129,.137],[.25,.25,.245],[.55,.55,.56],[.022,.022,.024],[.55,.36,.04],[.33,.035,.028],[.52,.36,.13],[.13,.135,.145]],np.float32);Ro=np.array([.58,.40,.38,.16,.72,.52,.5,.32,.55],np.float32);Me=np.array([.55,.95,.95,1,0,0,0,1,.3],np.float32)
col=C[M]*(1+V[...,None]*1.3)*(1+.10*g1[...,None]*(M!=3)[...,None]);met=Me[M]
col+=(edge*(met>.3))[...,None]*.22                                                   # rubbed bright at the edges
dirt=np.clip(.25+.3*g2+.9*(1-ao),0,1);col*=(1-.55*dirt[...,None]*np.array([.9,.97,1.06]))
ro=np.clip(Ro[M]+.06*g1+.22*dirt-.12*edge,.1,1)
sr=lambda l:255*np.where(l<=.0031308,12.92*l,1.055*np.clip(l,0,None)**(1/2.4)-.055);c8=lambda a:np.clip(a,0,255).round().astype(np.uint8)
A=c8(sr(col*(.55+.45*ao[...,None])));N=c8(np.stack([n[...,0]*127.5+127.5,n[...,1]*127.5+127.5,H/max(H.max(),1e-6)*255],-1));O=c8(np.stack([ao*255,ro*255,met*255],-1));print('deep',H.max())
R='/home/claude/dl/exosuit-simulator/public/models/';import os
for sz,tag in((2048,'-check'),(1024,'')):
    for a,nm,q in((A,'works',82),(N,'works-n',84),(O,'works-m',76)):
        im=Image.fromarray(a);im=im if sz==S else im.resize((sz,sz),Image.LANCZOS);f=f'{R}{nm}{tag}.webp';im.save(f,quality=q,method=6);print(f[len(R):],os.path.getsize(f)//1000,'KB')
# a look: light from above left
L=np.array([-.45,.6,.66]);L/=np.linalg.norm(L);sh=np.clip((n*L).sum(-1),0,1)[...,None];hv=L+[0,0,1];hv/=np.linalg.norm(hv);sp=np.clip((n*hv).sum(-1),0,1)[...,None]**(6+60*(1-ro[...,None]));Image.fromarray(c8(sr(col*ao[...,None]*(.25+1.6*sh)+sp*ao[...,None]*(.05+.5*met[...,None])*.8))).save('wk.png')
