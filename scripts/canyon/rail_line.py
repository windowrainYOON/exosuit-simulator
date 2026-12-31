# The line of the railway: the way found by rail_route.py, rounded off, 10 m a point, at most 4 % up or down. Run rail_route.py first.
import numpy as np,json
from scipy.ndimage import gaussian_filter1d as G, map_coordinates as M
H=np.load('/tmp/C.npy'); r=np.load('/tmp/r_SS.npy'); s=np.r_[0,np.cumsum(np.hypot(*np.diff(r[:,:2],axis=0).T))]; t=np.arange(0,s[-1],10.)
x,z,y=[np.interp(t,s,r[:,k]) for k in (0,1,2)]; x,z=[G(v,9,mode='nearest') for v in (x,z)]; t2=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(z)))]; n=np.arange(0,t2[-1],10.); x,z,y=[np.interp(n,t2,v) for v in (x,z,G(y,12,mode='nearest'))]
g=M(H,[z/6+1061,x/6+1080],order=1); 
k=.04*10; N=len(g)
def env(t):
    hi,lo=t.copy(),t.copy()
    for i in range(1,N): hi[i]=max(hi[i],hi[i-1]-k); lo[i]=min(lo[i],lo[i-1]+k)
    for i in range(N-2,-1,-1): hi[i]=max(hi[i],hi[i+1]-k); lo[i]=min(lo[i],lo[i+1]+k)
    return hi*.6+lo*.4
for _ in range(8): d=y-(g+1.1); w=np.where(np.abs(d)<14,.5,np.where(d<0,.25,0)); y=env(G(y-w*d,3,mode='nearest'))
y=G(y,4,mode='nearest'); e=y-g; gr=np.abs(np.diff(y))/10; print('len',n[-1],'grade max',gr.max(),'95%',np.percentile(gr,95),'h',y.min(),y.max())
c=np.abs(np.diff(np.unwrap(np.arctan2(np.diff(x),np.diff(z)))))/10; print('min radius',1/c.max())
def runs(m): 
    d=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0])); return list(zip(d[::2],d[1::2]))
B=[(int(a*10),int((b-a)*10),int(e[a:b].max()),int(x[(a+b)//2]),int(z[(a+b)//2])) for a,b in runs(e>4) if (b-a)>=3]; T=[(int(a*10),int((b-a)*10),int(-e[a:b].min())) for a,b in runs(e<-9) if b-a>=3]; print('bridges',len(B),B); print('tunnels',len(T),T)
json.dump([[round(float(v),1 if i!=1 else 2) for i,v in enumerate(q)] for q in zip(x,y,z)],open('src/canyon/rail.json','w'),separators=(',',':'))
