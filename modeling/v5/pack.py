"""v5: body of final.blend (body.npz: moved crest, dropped plates) with the textures baked from the Blender suit, plus the motors, pistons and cables of low.py (mech.npz) as a second primitive on 40 more bones.
final.blend + the skeleton of the game's suit.glb -> new suit.glb (same nodes, bones and quantisation; mesh and textures replaced)."""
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
import json as _j
mech=_j.load(open('mech.json')); mz=np.load('mech.npz'); nid={x.get('name'):i for i,x in enumerate(j['nodes'])}
def world(i):
    p=np.array(j['nodes'][i].get('translation',[0,0,0]),float); q=next((k for k,x in enumerate(j['nodes']) if i in x.get('children',[])),None); return p if q is None else p+world(q)
extra=[]
for b in mech['bones']:
    w=np.array([b['at'][0],b['at'][2],-b['at'][1]]); pi=nid[b['parent']]; j['nodes'].append(dict(name=b['name'],translation=[round(float(x),5) for x in w-world(pi)])); k=len(j['nodes'])-1; j['nodes'][pi].setdefault('children',[]).append(k); j['skins'][0]['joints'].append(k); extra.append(w)
names=[j['nodes'][i]['name'] for i in j['skins'][0]['joints']]; gi={g.index:names.index(g.name) for g in o.vertex_groups if g.name in names}
nv=len(me.vertices); co=np.empty(nv*3,'f'); me.vertices.foreach_get('co',co); bd=np.load('body.npz'); co=bd['co'].astype('f'); kill=bd['kill']; L=len(me.loops); vi=np.empty(L,int); me.loops.foreach_get('vertex_index',vi); uv=np.empty(L*2,'f'); me.uv_layers['UV2'].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
nr=np.empty(L*3,'f'); me.corner_normals.foreach_get('vector',nr); nr=nr.reshape(-1,3); ax=lambda a:np.c_[a[:,0],a[:,2],-a[:,1]]
J=np.zeros((nv,4),np.uint8); W=np.zeros((nv,4))
for v in me.vertices:
    g=sorted(((x.weight,gi[x.group]) for x in v.groups if x.group in gi and x.weight>1e-3),reverse=True)[:4]
    for k,(w,b) in enumerate(g): J[v.index,k]=b; W[v.index,k]=w
W/=W.sum(1,keepdims=True); q=np.round(W*255).astype(int); q[:,0]+=255-q.sum(1); assert (q>=0).all(); J[q==0]=0
P=ax(co)[vi]; N=ax(nr); N/=np.linalg.norm(N,axis=1,keepdims=True)
key=np.c_[vi,np.round(uv*16384).astype(int),np.round(N*24).astype(int)]; _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); F=inv.ravel().reshape(-1,3); F=F[~kill[vi.reshape(-1,3)[:,0]]]
# order: vertices in first use, triangles as they come (grouped by plate)
u,first=np.unique(F.ravel(),return_index=True); od=u[np.argsort(first)]; mp=np.zeros(u.max()+1,int); mp[od]=np.arange(len(od)); F=mp[F]; ix=ix[od]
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
ibm=acc(j['skins'][0]['inverseBindMatrices']).astype(np.float32); E=np.tile(np.eye(4,dtype=np.float32).ravel(),(len(extra),1)); E[:,12:15]=-np.array(extra); print('ibm check',ibm[1][12:15],-world(j['skins'][0]['joints'][1])); ibm=np.r_[ibm,E]
qn=np.zeros((len(N),4),np.int8); qn[:,:3]=np.round(N*127)
at=dict(POSITION=A(np.round(P,5).astype(np.float32),'VEC3',5126,34962,mm=True),NORMAL=A(qn,'VEC3',5120,34962,True,4),TEXCOORD_0=A(np.round(np.clip(U,0,1)*65535).astype(np.uint16),'VEC2',5123,34962,True),JOINTS_0=A(J,'VEC4',5121,34962),WEIGHTS_0=A(q,'VEC4',5121,34962,True))
big=len(P)>65535; pr['attributes']=at; pr['indices']=A(F.ravel().astype(np.uint32 if big else np.uint16),'SCALAR',5125 if big else 5123,34963,count=F.size); j['skins'][0]['inverseBindMatrices']=A(ibm,'MAT4',5126)
# --- second primitive: one swatch per material (anodised, steel, chrome, hose, connector)
mv,mn,ml,ms=mz['V'],mz['N'],mz['vi'],mz['sw']; mu=np.c_[(np.repeat(ms,3)+.5)/8,np.full(len(ml),.5)]
MJ=np.zeros((len(mv),4),np.uint8); MW=np.zeros((len(mv),4),int)
for i,w in enumerate(mech['w']):
    for k,(b,x) in enumerate(sorted(w.items(),key=lambda t:-t[1])[:4]): MJ[i,k]=names.index(b); MW[i,k]=round(x*255)
MW[:,0]+=255-MW.sum(1); MJ[MW==0]=0
k2=np.c_[ml,np.repeat(ms,3),np.round(mn*24).astype(int)]; _,i2,v2=np.unique(k2,axis=0,return_index=True,return_inverse=True); v2=v2.ravel(); mN=np.zeros((len(i2),4),np.int8); mN[:,:3]=np.round(ax(mn[i2])*127)
j['meshes'][0]['primitives'].append(dict(attributes=dict(POSITION=A(np.round(ax(mv)[ml[i2]],5).astype(np.float32),'VEC3',5126,34962,mm=True),NORMAL=A(mN,'VEC3',5120,34962,True,4),TEXCOORD_0=A(np.round(mu[i2]*65535).astype(np.uint16),'VEC2',5123,34962,True),JOINTS_0=A(MJ[ml[i2]],'VEC4',5121,34962),WEIGHTS_0=A(MW[ml[i2]].astype(np.uint8),'VEC4',5121,34962,True)),indices=A(v2.astype(np.uint16),'SCALAR',5123,34963,count=v2.size),material=1)); assert len(i2)<65536; print('mech verts',len(i2))
SW=[((.075,.078,.085),.42,.9),((.46,.45,.435),.34,1.),((.80,.80,.81),.10,1.),((.024,.024,.026),.62,0.),((.50,.105,.012),.45,0.)]
s8=lambda c:round(255*(12.92*c if c<=.0031308 else 1.055*c**(1/2.4)-.055))
sc_=np.zeros((4,32,3),np.uint8); so_=np.zeros((4,32,3),np.uint8)
for k,(c,ro,mt) in enumerate(SW): sc_[:,k*4:k*4+4]=[s8(x) for x in c]; so_[:,k*4:k*4+4]=[255,round(ro*255),round(mt*255)]
j['samplers'].append(dict(magFilter=9728,minFilter=9728,wrapS=33071,wrapT=33071)); sn=len(j['samplers'])-1; ti=len(j['textures'])
for nm,a in(('mcol',sc_),('morm',so_)):
    b=io.BytesIO(); Image.fromarray(a).save(b,'PNG'); j['images'].append(dict(name=nm,mimeType='image/png',_b=b.getvalue())); j['textures'].append(dict(sampler=sn,source=len(j['images'])-1))
j['materials'].append(dict(name='Mechanism',doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=dict(index=ti),metallicRoughnessTexture=dict(index=ti+1))))
# --- baked textures: islands grown outward over the gaps
from PIL import ImageFilter
def grow(a,m,n=10):
    a=a.astype(float); m=m.copy()
    for _ in range(n):
        s=np.zeros_like(a); c=np.zeros(m.shape)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0),(1,1),(-1,-1),(1,-1),(-1,1)): mm=np.roll(m,(dy,dx),(0,1)); s+=np.roll(a,(dy,dx),(0,1))*mm[...,None]; c+=mm
        f=~m&(c>0); a[f]=s[f]/c[f][:,None]; m|=f
    return a.round().astype(np.uint8)
bc=np.array(Image.open('bk_col.png').convert('RGBA')); br=np.array(Image.open('bk_rm.png').convert('RGBA')); cov=bc[...,3]>127; old=np.array(Image.open('n_orm.png').convert('RGB').resize(bc.shape[:2],Image.LANCZOS))
C2=grow(bc[...,:3],cov); R2=grow(br[...,:3],cov); R2[...,0]=old[...,0]; lum=C2.astype(float).mean(-1); gl=np.clip((lum-70)/60,0,1)*(R2[...,2]<90); R2[...,1]=np.clip(R2[...,1]*(1-.24*gl),12,255).astype(np.uint8)  # the clear coat of the paint, as gloss
w=np.clip((lum-85)/40,0,1)[...,None]; ref=np.median(lum[(lum>120)&cov]); k=1+.55*w*(lum[...,None]<ref); C2=np.clip(ref+(C2-ref)*k,0,255).round().astype(np.uint8) if True else C2; print('white',ref)  # the marks on the white plates stand out from a distance
Image.fromarray(C2).save('v_col.png'); Image.fromarray(R2).save('v_orm.png'); Image.open('n_nor.png').save('v_nor.png')
size={'col':2048,'nor':2048,'orm':2048}; qual={'col':86,'nor':86,'orm':82}
for im in j['images']:
    if '_b' in im: im['bufferView']=view(im.pop('_b')); continue
    k=im['name']; a=Image.open(f'v_{k}.png').convert('RGB'); 
    if a.width!=size[k]: a=a.resize((size[k],)*2,Image.LANCZOS)
    b=io.BytesIO(); a.save(b,'WEBP',quality=qual[k],method=6); im['bufferView']=view(b.getvalue()); print(k,size[k],len(b.getvalue()))
j['accessors']=accs; j['bufferViews']=views; j['buffers']=[dict(byteLength=off)]; s=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode(); s+=b' '*(-len(s)%4); D=b''.join(out)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(D)-0)+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(D),b'BIN\0')+D); print('tris',len(F),'verts',len(P),'MB',(28+len(s)+len(D))/1e6)
