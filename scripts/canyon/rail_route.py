# Finds the cheapest way for a railway from the west edge of the canyon map to the east one: at most 4 %, bridges and cuttings cost.
import gzip,struct,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
b=gzip.decompress(open('public/canyon/height.bin.gz','rb').read()); n,cell,low,step=struct.unpack('<Ifff',b[:16]); z=np.frombuffer(b,np.uint8,n*n,16).astype(np.int64)|(np.frombuffer(b,np.uint8,n*n,16+n*n).astype(np.int64)<<8); d=np.where(z&1,-((z+1)>>1),z>>1).reshape(n,n); q=np.cumsum(np.cumsum(d,0),1); O=(1080,1061); H=(low+q*step); H=H-H[O[1],O[0]]; np.save('/tmp/C.npy',H.astype(np.float32))
from math import gcd
S=8; G=H[4::S,4::S]; m=len(G); L0=S*cell; idx=np.arange(m*m).reshape(m,m); R,C,W=[],[],[]
ok0=(G>170)&(G<560); RAD=11
for dj in range(-RAD,RAD+1):
    for di in range(-RAD,RAD+1):
        if gcd(abs(di),abs(dj))!=1: continue
        L=L0*np.hypot(di,dj)
        if L>540: continue
        a=(slice(max(0,-dj),m-max(0,dj)),slice(max(0,-di),m-max(0,di))); b_=(slice(max(0,dj),m+min(0,dj)),slice(max(0,di),m+min(0,di))); h0,h1=G[a],G[b_]; ok=(np.abs(h1-h0)/L<.04)&ok0[a]&ok0[b_]; jj,ii=np.nonzero(ok); 
        if not len(jj): continue
        h0,h1=h0[ok],h1[ok]; jj=jj+max(0,-dj); ii=ii+max(0,-di); k=max(2,int(L/20)); fill=0; cut=0; deep=np.zeros(len(jj)); dcut=deep.copy()
        for t in range(1,k): f=t/k; e=h0+(h1-h0)*f-H[np.round((jj+dj*f)*S+4).astype(int),np.round((ii+di*f)*S+4).astype(int)]; fill=fill+np.maximum(e-8,0); cut=cut+np.maximum(-e-6,0); deep=np.maximum(deep,e); dcut=np.maximum(dcut,-e)
        g=(deep<230)&(dcut<140); cost=L+(fill*.010+cut*.05)*L/k+18; R.append(idx[jj[g],ii[g]]); C.append(idx[jj[g]+dj,ii[g]+di]); W.append(cost[g])
M=coo_matrix((np.concatenate(W),(np.concatenate(R),np.concatenate(C))),shape=(m*m,m*m)).tocsr(); print(M.nnz)
riv=[np.argmin(G[:,i]) for i in (1,m-2)]; west=lambda s:[idx[j,1] for j in range(m) if ok0[j,1] and (j>riv[0])==s]; east=lambda s:[idx[j,m-2] for j in range(m) if ok0[j,m-2] and (j>riv[1])==s]
for (w,e,name,c) in ((1,0,'SN','yellow'),(1,1,'SS','cyan'),(0,0,'NN','lime'),(0,1,'NS2','magenta')):
    s,t=west(bool(w)),np.array(east(bool(e))); 
    if not s or not len(t): print(name,'no ends'); continue
    D,P,_=dijkstra(M,indices=s,return_predecessors=True,min_only=True); k=t[np.argmin(D[t])]
    if not np.isfinite(D[k]): print(name,'none'); continue
    o=[k]
    while P[o[-1]]>=0: o.append(P[o[-1]])
    o=o[::-1]; pts=np.array([[(i%m)*S+4,(i//m)*S+4] for i in o]); xy=(pts-np.array(O))*cell; h=H[pts[:,1],pts[:,0]]; np.save(f'/tmp/r_{name}.npy',np.c_[xy,h]); br=[]
    for (p,q,a,b2) in zip(pts,pts[1:],h,h[1:]):
        kk=40; f=np.arange(kk+1)/kk; e=a+(b2-a)*f-H[np.round(p[1]+(q[1]-p[1])*f).astype(int),np.round(p[0]+(q[0]-p[0])*f).astype(int)]
        if e.max()>25: br.append((int(np.hypot(*(q-p))*6),int(e.max())))
    print(name,'cost',int(D[k]),'len',int(np.hypot(*np.diff(xy,axis=0).T).sum()),'h',int(h.min()),int(h.max()),'bridges',br)

