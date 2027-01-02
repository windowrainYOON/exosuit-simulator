# wear of the paint, worked out in space for every point of the plates: R chips and scratches, G dirt and soot, B dust. bake.py play|film
import sys,json,pickle,io,numpy as np,numba as nb
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt,gaussian_filter
from PIL import Image
mode=sys.argv[1];RES=4096 if mode=='film' else 2048;S=pickle.load(open(f'/home/claude/w/sheet_{mode}.pkl','rb'));R='/home/claude/dl/exosuit-simulator/'
@nb.njit(parallel=False,cache=True)
def raster(UV,F,P,N,ids,pos,nrm,pid,res):
    for f in range(len(F)):
        a,b,c=F[f];x0,y0=UV[a];x1,y1=UV[b];x2,y2=UV[c];d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-9:continue
        for y in range(max(0,int(min(y0,y1,y2))-1),min(res,int(max(y0,y1,y2))+2)):
            for x in range(max(0,int(min(x0,x1,x2))-1),min(res,int(max(x0,x1,x2))+2)):
                px,py=x+.5,y+.5;v=((px-x0)*(y2-y0)-(x2-x0)*(py-y0))/d;w=((x1-x0)*(py-y0)-(px-x0)*(y1-y0))/d;u=1-v-w
                if min(u,v,w)<-.03:continue
                pid[y,x]=ids[f]
                for k in range(3):pos[y,x,k]=u*P[a,k]+v*P[b,k]+w*P[c,k];nrm[y,x,k]=u*N[a,k]+v*N[b,k]+w*N[c,k]
@nb.njit
def h3(x,y,z,s):
    n=(x*374761393+y*668265263+z*2147483647+s*1274126177)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;return ((n^(n>>16))&0xffffff)/16777215.
@nb.njit(parallel=True,cache=True)
def noise(P,fx,fy,fz,s):
    o=np.empty(len(P),np.float32)
    for i in nb.prange(len(P)):
        x,y,z=P[i,0]*fx+91.7,P[i,1]*fy+37.3,P[i,2]*fz+53.1;a,b,c=int(np.floor(x)),int(np.floor(y)),int(np.floor(z));x-=a;y-=b;z-=c;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);t=0.
        for p in range(2):
            for q in range(2):
                for r in range(2):t+=(x if p else 1-x)*(y if q else 1-y)*(z if r else 1-z)*h3(a+p,b+q,c+r,s)
        o[i]=t
    return o
def fbm(P,f,s,n=3):
    o=0;w=0
    for k in range(n):o=o+noise(P,f*2.07**k,f*2.07**k,f*2.07**k,s+k)*.55**k;w+=.55**k
    return o/w
pos=np.zeros((RES,RES,3),np.float32);nrm=np.zeros((RES,RES,3),np.float32);pid=np.full((RES,RES),-1,np.int32);UV,F,P,N,ids=[],[],[],[],[];n=0
for i,q in enumerate(S):
    uv,f,p,nn=q['uvt'];UV.append(uv*RES);F.append(f+n);P.append(p);N.append(nn);ids.append(np.full(len(f),i));n+=len(p)
raster(np.concatenate(UV),np.concatenate(F),np.concatenate(P).astype(float),np.concatenate(N).astype(float),np.concatenate(ids),pos,nrm,pid,RES)
m=pid>=0;X=pos[m];Nx=nrm[m];Nx/=np.linalg.norm(Nx,axis=1,keepdims=True)+1e-9;I=pid[m];print(mode,'covered',round(m.mean(),2),len(X))
# the way to the nearest edge of its own plate
o=np.argsort(I,kind='stable');st=np.searchsorted(I[o],np.arange(len(S)+1));d=np.full(len(X),.05,np.float32);ed=np.zeros((len(X),3),np.float32)
for i,q in enumerate(S):
    a,b=q['edge'];k=o[st[i]:st[i+1]]
    if not len(k) or not len(a):continue
    L=np.linalg.norm(b-a,axis=1);c=np.maximum(np.ceil(L/.0006).astype(int),1);e=np.repeat(np.arange(len(a)),c);t=np.concatenate([np.arange(x)/x for x in c]);Q=a[e]+(b-a)[e]*t[:,None];dd,ix=cKDTree(Q).query(X[k],workers=-1);d[k]=dd;ed[k]=Q[ix]
WEAR=dict(knee=1.25,toe=1.3,heel=1.2,instep=1.,shinfront=1.,forepl=1.05,fore=.95,foretop=.95,elbow=1.15,shoulder=.85,shoulderpl=.9,hand=1.15,thighside=.8,thighfront=.75,shin=.9,pec=.6,helm=.42,crest=.6,helmback=.5,ear=.6,butt=.55,belly=.55,spine=.65,disc=.7)
wr=np.array([WEAR.get(q['kind'],.68) for q in S],np.float32)[I]
b1=fbm(X,34,11);b2=fbm(X,330,21,3);b3=fbm(X,900,31,2);sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
out=np.clip(Nx[:,2]*.25+Nx[:,1]*.3+.75,.35,1.25)                      # what looks up and ahead is hit more
amt=wr*out*(.25+1.5*sm(b1,.36,.66))
reach=.0007+.0046*amt*sm(b1,.5,.76)**1.5                            # bare metal: along the edges, in bites
chip=sm(reach*(-.1+1.9*sm(b2,.42,.68))*(.6+.8*b3)-d,-.00025,.00025)
spot=sm(b2*.62+b3*.38,.80-.055*amt*sm(b1,.55,.75),.81-.055*amt*sm(b1,.55,.75))*sm(b1,.55,.66);chip=np.maximum(chip,spot)
prim=sm(reach*(-.1+1.9*sm(b2,.42,.68))*(.6+.8*b3)+.0006-d,-.00025,.00025);prim=np.maximum(prim,sm(b2*.62+b3*.38,.787-.055*amt*sm(b1,.55,.75),.80-.055*amt*sm(b1,.55,.75))*sm(b1,.55,.66))
# scratches
rng=np.random.default_rng(7)
@nb.njit(parallel=True,cache=True)
def scratch(X,Nx,k,p0,n0,dr,ln,wd,am,out):
    for j in nb.prange(len(k)):
        i=k[j]
        for s in range(len(p0)):
            x,y,z=X[i,0]-p0[s,0],X[i,1]-p0[s,1],X[i,2]-p0[s,2];t=(x*dr[s,0]+y*dr[s,1]+z*dr[s,2])
            if abs(t)>ln[s]:continue
            if Nx[i,0]*n0[s,0]+Nx[i,1]*n0[s,1]+Nx[i,2]*n0[s,2]<.6:continue
            sx,sy,sz=n0[s,1]*dr[s,2]-n0[s,2]*dr[s,1],n0[s,2]*dr[s,0]-n0[s,0]*dr[s,2],n0[s,0]*dr[s,1]-n0[s,1]*dr[s,0];q=x*sx+y*sy+z*sz+.06*t*t/ln[s]*(1 if s%2 else -1);e=wd[s]*(1-(t/ln[s])**2)
            if abs(q)<e+.0003:
                v=am[s]*min(1.,max(0.,(e+.0003-abs(q))/.0004))
                if v>out[i]:out[i]=v
scr=np.zeros(len(X),np.float32);px=(.95 if mode=='play' else .5)*1e-3
for i,q in enumerate(S):
    k=o[st[i]:st[i+1]];ar=len(k)*px*px;M=int(ar*2600*WEAR.get(q['kind'],.68))+(1 if rng.random()<.5 else 0)
    if not M or not len(k):continue
    c=k[rng.integers(0,len(k),M)];n0=Nx[c].astype(float);g=np.array([.25,1,.25])+rng.normal(0,.55,(M,3));g[rng.random(M)<.3]=rng.normal(0,1,(M,3))[:(rng.random(M)<2).sum()][:1];dr=g-n0*(g*n0).sum(1,keepdims=True);dr/=np.linalg.norm(dr,axis=1,keepdims=True)+1e-9;scratch(X.astype(float),Nx.astype(float),k,X[c].astype(float),n0,dr,rng.gamma(2.,.006,M)+.003,rng.uniform(.00008,.00035,M),rng.uniform(.35,.95,M),scr)
Rch=np.maximum(np.maximum(chip,prim*.42),scr*.52*(1-prim))
# dirt: sits in the joints and under edges, runs down; soot by the nozzles and the soles
run=noise(X,210,9,210,41)*.6+noise(X,480,16,480,42)*.4;below=np.clip((ed[:,1]-X[:,1])/.06,0,1)*(ed[:,1]>X[:,1]);dirt=.85*np.exp(-d/.0032)*(.35+.9*fbm(X,60,51))+.62*sm(run,.52,.8)*np.exp(-np.maximum(ed[:,1]-X[:,1],0)/.05)*(ed[:,1]>X[:,1]+.001)*sm(b1,.35,.6)+.42*sm(fbm(X,14,61),.5,.72)*sm(fbm(X,90,62),.35,.7)+.35*np.clip(-Nx[:,1],0,1)
J=json.load(open(R+'src/jetplates.json'))
for q in J:
    r=np.linalg.norm(X-np.array(q['mouth']),axis=1);v=X-np.array(q['mouth']);dn=np.clip(-v[:,1],0,1);dirt+=.75*np.exp(-np.hypot(v[:,0]*1.6,v[:,2]*1.1)/.045)*np.exp(-np.abs(v[:,1]+.03)/.055)*(.6+.6*b2)
dirt+=.8*sm(X[:,1],.06,.0)
dust=(.7*sm(X[:,1],.38,.0)+.10)*sm(fbm(X,26,71),.33,.66)*(.55+.6*np.clip(Nx[:,1],0,1)+.3*np.exp(-d/.006))+.25*np.clip(Nx[:,1]-.55,0,1)
img=np.zeros((RES,RES,3),np.float32);img[m]=np.c_[Rch,np.clip(dirt,0,1),np.clip(dust,0,1)]
dt,ix=distance_transform_edt(~m,return_indices=True);img=img[ix[0],ix[1]]*(dt<9)[...,None]
im=Image.fromarray((img*255).round().astype(np.uint8));f=R+'public/models/suit-'+('check-wear' if mode=='film' else 'wear')+'.webp';im.save(f,quality=82 if mode=='play' else 86,method=6);im.resize((1024,1024)).save('/home/claude/w/wear.png');import os;print(f,os.path.getsize(f)//1000,'KB','chip',round(float((chip>.5).mean()),3))
