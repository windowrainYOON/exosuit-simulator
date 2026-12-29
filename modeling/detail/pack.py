"""final.blend + the skeleton of the game's suit.glb -> new suit.glb (same nodes, bones and quantisation; mesh and textures replaced)."""
import bpy, json, struct, io, sys, numpy as np
from PIL import Image
OLD,OUT=sys.argv[1:3]
f=open(OLD,'rb').read(); n=struct.unpack('<I',f[12:16])[0]; j=json.loads(f[20:20+n]); B=f[20+n+8:]
T={5126:np.float32,5121:np.uint8,5123:np.uint16,5120:np.int8,5125:np.uint32,5122:np.int16}; C={'VEC4':4,'VEC3':3,'VEC2':2,'SCALAR':1,'MAT4':16}
def acc(k):
    a=j['accessors'][k]; v=j['bufferViews'][a['bufferView']]; t=np.dtype(T[a['componentType']]); c=C[a['type']]; st=v.get('byteStride') or t.itemsize*c; o=v.get('byteOffset',0)+a.get('byteOffset',0)
    return np.stack([np.frombuffer(B,t,offset=o+i*st,count=c) for i in range(a['count'])]) if st!=t.itemsize*c else np.frombuffer(B,t,offset=o,count=a['count']*c).reshape(-1,c)
pr=j['meshes'][0]['primitives'][0]; print({k:(j['accessors'][v]['componentType'],j['accessors'][v]['type'],j['accessors'][v].get('normalized')) for k,v in pr['attributes'].items()}, [x for x in j['nodes'] if x.get('mesh')==0], j['materials'], j['samplers'], j['textures'])
bpy.ops.wm.open_mainfile(filepath='final.blend'); o=bpy.data.objects['Suit']; me=o.data
names=[j['nodes'][i]['name'] for i in j['skins'][0]['joints']]; gi={g.index:names.index(g.name) for g in o.vertex_groups if g.name in names}
nv=len(me.vertices); co=np.empty(nv*3,'f'); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); L=len(me.loops); vi=np.empty(L,int); me.loops.foreach_get('vertex_index',vi); uv=np.empty(L*2,'f'); me.uv_layers['UV2'].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
nr=np.empty(L*3,'f'); me.corner_normals.foreach_get('vector',nr); nr=nr.reshape(-1,3); ax=lambda a:np.c_[a[:,0],a[:,2],-a[:,1]]
J=np.zeros((nv,4),np.uint8); W=np.zeros((nv,4))
for v in me.vertices:
    g=sorted(((x.weight,gi[x.group]) for x in v.groups if x.group in gi and x.weight>1e-3),reverse=True)[:4]
    for k,(w,b) in enumerate(g): J[v.index,k]=b; W[v.index,k]=w
W/=W.sum(1,keepdims=True); q=np.round(W*255).astype(int); q[:,0]+=255-q.sum(1); assert (q>=0).all(); J[q==0]=0
P=ax(co)[vi]; N=ax(nr); N/=np.linalg.norm(N,axis=1,keepdims=True)
key=np.c_[vi,np.round(uv*16384).astype(int),np.round(N*24).astype(int)]; _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); F=inv.ravel().reshape(-1,3)
# order: vertices in first use, triangles as they come (grouped by plate)
u,first=np.unique(F.ravel(),return_index=True); od=u[np.argsort(first)]; mp=np.empty(len(u),int); mp[od]=np.arange(len(od)); F=mp[F]; ix=ix[od]
P,N,U,J,q=P[ix],N[ix],uv[ix].copy(),J[vi[ix]],q[vi[ix]].astype(np.uint8); U[:,1]=1-U[:,1]
out=[];views=[];accs=[];off=0
def view(b,target=None,stride=None):
    global off; v=dict(buffer=0,byteOffset=off,byteLength=len(b)); 
    if target: v['target']=target
    if stride: v['byteStride']=stride
    b+=b'\0'*(-len(b)%4); out.append(b); off+=len(b); views.append(v); return len(views)-1
def A(x,typ,ct,target=None,norm=False,stride=None,mm=False,count=None):
    a=dict(bufferView=view(x.tobytes(),target,stride),componentType=ct,count=count or len(x),type=typ)
    if norm: a['normalized']=True
    if mm: a['min']=x.min(0).tolist(); a['max']=x.max(0).tolist()
    accs.append(a); return len(accs)-1
ibm=acc(j['skins'][0]['inverseBindMatrices']).astype(np.float32)
qn=np.zeros((len(N),4),np.int8); qn[:,:3]=np.round(N*127)
at=dict(POSITION=A(np.round(P,5).astype(np.float32),'VEC3',5126,34962,mm=True),NORMAL=A(qn,'VEC3',5120,34962,True,4),TEXCOORD_0=A(np.round(np.clip(U,0,1)*65535).astype(np.uint16),'VEC2',5123,34962,True),JOINTS_0=A(J,'VEC4',5121,34962),WEIGHTS_0=A(q,'VEC4',5121,34962,True))
big=len(P)>65535; pr['attributes']=at; pr['indices']=A(F.ravel().astype(np.uint32 if big else np.uint16),'SCALAR',5125 if big else 5123,34963,count=F.size); j['skins'][0]['inverseBindMatrices']=A(ibm,'MAT4',5126)
size={'col':2048,'nor':2048,'orm':1024}; qual={'col':86,'nor':86,'orm':82}
for im in j['images']:
    k=im['name']; a=Image.open(f'n_{k}.png').convert('RGB'); 
    if a.width!=size[k]: a=a.resize((size[k],)*2,Image.LANCZOS)
    b=io.BytesIO(); a.save(b,'WEBP',quality=qual[k],method=6); im['bufferView']=view(b.getvalue()); print(k,size[k],len(b.getvalue()))
j['accessors']=accs; j['bufferViews']=views; j['buffers']=[dict(byteLength=off)]; s=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode(); s+=b' '*(-len(s)%4); D=b''.join(out)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(D)-0)+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(D),b'BIN\0')+D); print('tris',len(F),'verts',len(P),'MB',(28+len(s)+len(D))/1e6)
