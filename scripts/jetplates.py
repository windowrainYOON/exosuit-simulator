# The plates that open for the jets under the chest and in the calves (src/backjet.ts): finds them in public/models/suit.glb (loose pieces of the mesh, drawn in
# modeling/detail/design.py) and writes their vertices, hinge and the dark bed under each to src/jetplates.json. Run again after a new suit.glb: python3 scripts/jetplates.py
import json,struct,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
b=open('public/models/suit.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def acc(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t=np.dtype(CT[a['componentType']]); c=NC[a['type']]; s=v.get('byteStride') or t.itemsize*c; o=v.get('byteOffset',0)+a.get('byteOffset',0); n=a['count']
    r=np.lib.stride_tricks.as_strided(np.frombuffer(B,np.uint8,offset=o)[:],(n,t.itemsize*c),(s,1)).copy().view(t).reshape(n,c); return r,a.get('normalized')
node=[x for x in j['nodes'] if 'mesh' in x]
sk=j['skins'][0]; names=[j['nodes'][i]['name'] for i in sk['joints']]; ib,_=acc(sk['inverseBindMatrices'])
for pi,pr in enumerate(j['meshes'][0]['primitives']):
    p,nm=acc(pr['attributes']['POSITION']); J,_=acc(pr['attributes']['JOINTS_0']); W,_=acc(pr['attributes']['WEIGHTS_0']); I=acc(pr['indices'])[0].ravel()
    if pi: break
    raw=p; P=p.astype(float)/(32767 if nm else 1)
    M=ib[names.index('chest')].reshape(4,4).T
    jc=names.index('chest'); inv=M;
    # to model space: bind pose = jointWorld * ib
    def world(k):
        par={c:i for i,x in enumerate(j['nodes']) for c in x.get('children',[])}; i=sk['joints'][k]; t=np.zeros(3)
        while i is not None: t+=np.array(j['nodes'][i].get('translation',[0,0,0])); i=par.get(i)
        T=np.eye(4); T[:3,3]=t; return T
    A=world(jc)@M; P=(np.c_[P,np.ones(len(P))]@A.T)[:,:3]
    u,iv=np.unique(raw,axis=0,return_inverse=True); iv=iv.ravel(); t=iv[I].reshape(-1,3); g=coo_matrix((np.ones(len(t)*2),(np.r_[t[:,0],t[:,1]],np.r_[t[:,1],t[:,2]])),shape=(len(u),)*2); nc,lab=connected_components(g,False); L=lab[iv]

    from matplotlib.path import Path
    N=acc(pr['attributes']['NORMAL'])[0][:,:3].astype(float); N/=np.linalg.norm(N,axis=1)[:,None]+1e-9; out=[]
    PL=(('chest','chest','f',[(.082,1.284),(.140,1.306),(.166,1.295),(.158,1.258),(.128,1.244)],((.082,1.284),(.140,1.306))),
        ('calfin','shin','b',[(.094,.415),(.146,.425),(.147,.345),(.120,.322),(.094,.345)],((.094,.415),(.146,.425))),
        ('calfout','shin','b',[(.162,.425),(.206,.415),(.214,.35),(.190,.322),(.162,.345)],((.162,.425),(.206,.415))))
    for nme,bn,side,poly,edge in PL:
      for sg in (1,-1):
        pa=Path(np.array(poly)*[sg,1]); sel=(pa.contains_points(P[:,:2])|pa.contains_points(P[:,:2],radius=.004)|pa.contains_points(P[:,:2],radius=-.004))&((P[:,2]>0) if side=='f' else (P[:,2]<.02))
        isl=[l for l in np.unique(L[sel]) if sel[L==l].mean()>.95]; big=max(isl,key=lambda l:(L==l).sum()); m=np.isin(L,isl); q=L==big; n=N[q].mean(0); n/=np.linalg.norm(n); c=P[q].mean(0)
        ends=[P[q][np.argmin(((P[q][:,:2]-np.array(e)*[sg,1])**2).sum(1))] for e in edge]; piv=(ends[0]+ends[1])/2; a=ends[1]-ends[0]; a/=np.linalg.norm(a)
        if np.cross(a,c-piv)@n<0: a=-a
        ids=np.flatnonzero(m); cuts=np.split(ids,np.flatnonzero(np.diff(ids)>1)+1); t=I.reshape(-1,3); t=t[q[t].all(1)]; fn=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]]); t=t[(fn@n)/(np.linalg.norm(fn,axis=1)+1e-12)>.5]
        us,inv=np.unique(t,return_inverse=True); d=P[us]-c; h=d@n; d=d-h[:,None]*n; bed=c+d*.93+(h[:,None]-.0022)*n
        out.append(dict(name=nme,side=int(sg),on=bn+('' if bn=='chest' else '_l' if sg>0 else '_r'),verts=[[int(x[0]),int(len(x))] for x in cuts],axis=np.round(a,4).tolist(),pivot=np.round(piv,4).tolist(),mid=np.round(c,4).tolist(),normal=np.round(n,4).tolist(),bed=np.round(bed-c,4).ravel().tolist(),tris=inv.ravel().tolist()))
        print(nme,sg,len(ids),len(cuts),np.round(a,2),np.round(piv,3),np.round(c,3),np.round(n,2),len(us),len(t))
    json.dump(out,open('src/jetplates.json','w'),separators=(',',':'))
