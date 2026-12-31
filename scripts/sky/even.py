"""Takes single dark corners out of the baked light of the jumbo's skin (corners behind window frames): median of the neighbours that face the same way. Run after jumbo.py: python3 even.py public/sky/jumbo.bin"""
import sys,json,struct,numpy as np
from scipy.spatial import cKDTree
f=sys.argv[1]; b=bytearray(open(f,'rb').read()); n=struct.unpack('<I',b[:4])[0]; nv=json.loads(b[4:4+n])['nv']; o=4+n
P=np.frombuffer(bytes(b),'<f4',nv*3,o).reshape(-1,3); N=np.frombuffer(bytes(b),'i1',nv*4,o+nv*12).reshape(-1,4); at=o+nv*24; A=np.frombuffer(bytes(b),'u1',nv*2,at).reshape(-1,2).copy(); K=np.round(N[:,3]/8); D=N[:,:3]/127
i=np.where((K==0)&(np.abs(P[:,0])<3.6)&(P[:,1]<6))[0]; t=cKDTree(P[i]); R=A.copy()
for k,q in zip(i,t.query_ball_point(P[i],1.6)): q=i[q]; q=q[D[q]@D[k]>.9]; R[k]=np.maximum(A[k],np.percentile(A[q],65,axis=0)) if len(q)>3 else A[k]
b[at:at+nv*2]=R.tobytes(); open(f,'wb').write(b); print((R!=A).any(1).sum(),'of',len(i))
