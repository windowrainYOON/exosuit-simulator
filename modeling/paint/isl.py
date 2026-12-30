import json,struct,io,numpy as np
from PIL import Image
b=open('/home/claude/drones/public/models/suit.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
T={5126:np.float32,5121:np.uint8,5123:np.uint16,5120:np.int8,5125:np.uint32}; C={'VEC4':4,'VEC3':3,'VEC2':2,'SCALAR':1,'MAT4':16}
def acc(k):
    a=j['accessors'][k]; v=j['bufferViews'][a['bufferView']]; t=np.dtype(T[a['componentType']]); c=C[a['type']]; st=v.get('byteStride') or t.itemsize*c; o=v.get('byteOffset',0)+a.get('byteOffset',0)
    if st==t.itemsize*c: return np.frombuffer(B,t,offset=o,count=a['count']*c).reshape(-1,c)
    return np.stack([np.frombuffer(B,t,offset=o+i*st,count=c) for i in range(a['count'])])
p=j['meshes'][0]['primitives'][0]; P=acc(p['attributes']['POSITION']).astype(float); UV=acc(p['attributes']['TEXCOORD_0'])/65535; J=acc(p['attributes']['JOINTS_0']); W=acc(p['attributes']['WEIGHTS_0']); F=acc(p['indices']).reshape(-1,3).astype(int)
names=[j['nodes'][i]['name'] for i in j['skins'][0]['joints']]
_,inv=np.unique(np.round(P*2e4).astype(int),axis=0,return_inverse=True); inv=inv.ravel()
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
G=inv[F]; e=np.r_[G[:,:2],G[:,1:]]; nc,lab=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(inv.max()+1,)*2)); fi=lab[G[:,0]]; _,fi=np.unique(fi,return_inverse=True)
def tex(f):
    a=np.asarray(Image.open(f).convert('RGB'))/255.; h,w=a.shape[:2]; c=UV[F].mean(1); return a[np.clip((c[:,1]*h).astype(int),0,h-1),np.clip((c[:,0]*w).astype(int),0,w-1)]
