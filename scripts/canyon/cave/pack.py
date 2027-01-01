"""python3 scripts/canyon/cave/pack.py  (from the top of the repository) -> public/canyon/cave.bin.gz: the rock, what stands in it, the light of the lamps that still burn, and where one can walk."""
import sys,os,json,gzip,struct,math; sys.argv=['scene','','dark']; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np,bpy; from scipy.ndimage import map_coordinates,distance_transform_edt,gaussian_filter
import shell as SH; from plan import *
# ---------------------------------------------------------------- the rock
S=.55; SH.S=S; us=np.arange(-14,127,S); vs=np.arange(-50,73,S); ys=np.arange(-1.1,12.6,S); SH.us,SH.vs,SH.ys=us,vs,ys; SH.U,SH.V=np.meshgrid(us,vs,indexing='ij')
g=SH.vol(); rng=np.random.default_rng(4); n=np.zeros_like(g)
for sig,amp in((5.7,.5),(2.2,.3)): q=gaussian_filter(rng.standard_normal(g.shape).astype(np.float32),[sig,sig,sig*.55],mode='wrap'); n+=amp*q/q.std()*.6
small=np.minimum.reduce([sd_room(k,c,h,SH.U,SH.V) for nm,_,k,c,h,H in ROOMS if nm.startswith('bed')]+[sd_way(P,w,SH.U,SH.V) for nm,P,w,H in WAYS if nm.startswith('door')]); damp=np.clip((small+.5)/3,.2,1)[...,None]
g=gaussian_filter(np.minimum(g,3),.7)+n*damp; from skimage.measure import marching_cubes
v,f,_,_=marching_cubes(g,0.,spacing=(S,S,S)); v+=[us[0],vs[0],ys[0]]; v[:,:]=v; f=f[v[f][:,:,2].max(1)>-.4]; f=f[v[f][:,:,0].min(1)>4.6]
def field(p): return map_coordinates(g,[(p[:,0]-us[0])/S,(p[:,1]-vs[0])/S,(p[:,2]-ys[0])/S],order=1,mode='nearest')
import scene as K; me=bpy.data.meshes.new('shell'); me.from_pydata(v.tolist(),[],f.tolist()); o=bpy.data.objects.new('shell',me); K.sc.collection.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,46000/len(f)); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
V=np.array([q.co for q in e.vertices]); F=np.array([t.vertices[:] for t in e.loop_triangles]); e_=.3
def grad(p): return np.stack([field(p+np.eye(3)[i]*e_)-field(p-np.eye(3)[i]*e_) for i in range(3)],1)
N=-grad(V); N/=np.linalg.norm(N,axis=1)[:,None]+1e-9; a=V[F]; w=(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])*N[F].mean(1)).sum(1)<0; F[w]=F[w][:,::-1]; print('rock',len(V),len(F)); bpy.data.objects.remove(o)
# the floor: squares where it is cave
fs=1.1; fu=np.arange(3.5,127,fs); fv=np.arange(-50,73,fs); FV=[];FF=[];ix={}
def fp(i,j):
    if (i,j) not in ix: ix[i,j]=len(FV); FV.append((fu[i],fv[j],0))
    return ix[i,j]
gu,gv=np.meshgrid(fu,fv,indexing='ij'); fl=field(np.c_[gu.ravel(),gv.ravel(),np.full(gu.size,.2)]).reshape(gu.shape)
for i in range(len(fu)-1):
    for j in range(len(fv)-1):
        if fl[i:i+2,j:j+2].min()<.9: q=[fp(i,j),fp(i+1,j),fp(i+1,j+1),fp(i,j+1)]; FF+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]
FV=np.array(FV,float); FF=np.array(FF); k=len(V); V=np.r_[V,FV]; N=np.r_[N,np.tile([0,0,1.],(len(FV),1))]; F=np.r_[F,FF+k]; print('floor',len(FV),len(FF))
# ---- what stands in it
LIGHTS=[]
def light(u,v,h,e,col=(1,.66,.36),r=.15,kind='POINT',spot=None,to=None,keep=False):
    if keep: LIGHTS.append((u,v,h,e,col,spot,to))
K.light=light; tube=K.tube; _b,_c,_r=K.box,K.cyl,K.ring
def box(*a,bev=0,**k): return _b(*a,**k)
def cyl(u,v,h,r,H,m,*a,n=24,**k): return _c(u,v,h,r,H,m,*a,n=min(n,24 if r>1 else 12 if r>.2 else 8),**k)
def ring(u,v,h,r,w,H,m,n=64,a0=0,a1=360): return _r(u,v,h,r,w,H,m,min(n,32 if r>1.5 else 16),a0,a1)
K.box,K.cyl,K.ring=box,cyl,ring
def all_(): return set(bpy.data.objects)
base=all_(); K.plaza(); K.entry(); K.store(); K.hall(); K.mess(); K.shop(); K.control()
for q in((46,58,-8,9),22),((58,76,-13,13),22,2),((46,66,51,54.6),14,3),((98,112,7,19),12,4),((104,118,39,49),20,5),((95,108,-36,-25),12,6),((27,34,-18,-12),8,7),((25,33,33,41),8,8): K.mess_(*q)
K.craft(106.8,48.6,0,70,2); K.craft(117.5,38.3,0,10,4)
for a in((43,-3.2,4.4,150),(62.5,16.2,5.7,200),(81.3,1.2,4.5,120),(89.3,46,5.2,160),(89.3,58,7,160),(108,21.6,4.3,90),(104.5,49.5,3.6,130),(62,-35.2,3.1,70),(84,-35.3,3,60),(43,-35.3,3,60),(93,-26,3.7,90),(24.3,-13,3.3,60),(33.5,41,4.2,110),(24,2.5,4.6,120)): K.siren(*a)
box(117.43,41.6,1.27,.03,1.98,1.1,K.SON); light(116.8,41.6,1.8,70,(.2,.6,1),keep=True); light(105,13,2.4,90,(.3,.65,1),keep=True)
box(34.5,-15,1.38,.03,2.7,1.74,K.SON); light(33.6,-15,2,70,(.2,.6,1),keep=True) # the one screen of the control room that still runs
for du,dv in((-2.5,-2),(1.5,-2),(-2.5,2.2)): u,w=29+du,37+dv; box(u,w,0,3,1.7,1.5,K.ORANGE); box(u-.3,w,1.5,1.7,1.2,.4,K.DARK); cyl(u+1.1,w,1.5,.14,2.2,K.STEEL); [box(u-1+q*.5,w+.86,.35,.3,.02,.8,K.DARK) for q in range(4)]
box(32.9,39.6,0,.6,1.9,2,K.PANEL); light(10,0,3.4,150,(1,.86,.72),keep=True); light(3,0,4,420,(1,.84,.7),keep=True) # daylight in the mouth
b4=all_(); K.bed(); bed=all_()-b4
# the gate house and the landing ground outside
strip=K.mat('strip',(1,1,1),emit=(1,.72,.42),es=3); pad=K.mat('pad',(1,1,1),emit=(.5,.8,1),es=8)
for k in(-1,1): box(6.3,k*4.75,-1,5.5,1.1,8.4,K.CONC); box(3.5,k*4.15,.4,.06,.12,5.4,strip); box(6.9,k*3.35,0,.3,2.1,5.9,K.ORANGE)
box(6.3,0,6.1,5.8,10.8,1.5,K.CONC); box(3.7,0,5.75,1.2,8.2,.4,K.STEEL)
_c(-16,0,-1.5,7.5,1.62,K.CONC,n=40); _r(-16,0,.12,6.3,.25,.02,K.WHITE,40); _r(-16,0,.12,3,.2,.02,K.ORANGE,32); [cyl(-16+7.1*math.cos(t),7.1*math.sin(t),.12,.09,.12,pad) for t in np.arange(0,6.28,.5236)]; box(-2.7,0,-1.2,13.4,8,1.32,K.CONC); K.crate(-3,5.2,.0,1.3,20); K.crate(-4.6,5.4,0,1,50)
for o in all_()-base:
    if o.type=='CURVE': o.data.bevel_resolution=0
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); PV,PN,PC,PG,PF=[],[],[],[],[]; nv=0; tot={}
def tone(m):
    b=m.node_tree.nodes.get('Principled BSDF')
    if not b or m.name in('beam','holo'): return None
    c=b.inputs['Base Color']; e=b.inputs['Emission Color'].default_value; s=b.inputs['Emission Strength'].default_value
    if s>0 and sum(e[:3])>.01: return tuple(e[:3]),min(1,s/10+.25)
    if c.is_linked: return {'rock':(.42,.27,.18),'wet':(.13,.1,.08),'conc':(.3,.29,.27)}.get(m.name,tuple(c.default_value[:3])),0
    return tuple(c.default_value[:3]),0
def put(o,T=None):
    "one object's triangles, in (u, v right, up)"
    global nv
    if o.type not in('MESH','CURVE') or not o.data.materials: return 0
    t=tone(o.data.materials[0])
    if not t: return 0
    m=o.evaluated_get(dg).to_mesh(); m.calc_loop_triangles(); R=np.array(o.matrix_world); tr=np.array([x.vertices[:] for x in m.loop_triangles])
    if not len(tr): return 0
    p=np.array([q.co for q in m.vertices])@R[:3,:3].T+R[:3,3]; q=p[tr]; nn=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); L=np.linalg.norm(nn,axis=1); ok=L>1e-7; nn=np.repeat(nn[ok]/L[ok][:,None],3,0); p=q[ok].reshape(-1,3); p[:,1]*=-1; nn[:,1]*=-1
    if T is not None: p=p@T[:3,:3].T+T[:3,3]; nn=nn@T[:3,:3].T
    _,i,inv=np.unique(np.round(np.c_[p*200,nn*60]).astype(np.int64),axis=0,return_index=True,return_inverse=True); PV.append(p[i]); PN.append(nn[i]); PC.append(np.tile(t[0],(len(i),1))); PG.append(np.full(len(i),t[1])); PF.append(inv.reshape(-1,3)+nv); nv+=len(i)
    k=o.data.materials[0].name; tot[k]=tot.get(k,0)+len(p)//3; return 1
for o in all_()-base-bed: put(o)
for u,v_ in BEDS:
    t=np.eye(4)
    if v_>-34: t[0,0]=t[1,1]=-1; t[0,3]=u+61; t[1,3]=v_-41.5
    else: t[0,3]=u-61; t[1,3]=v_+41.5
    for o in bed: put(o,t)
PV,PN,PC,PG,PF=map(np.concatenate,(PV,PN,PC,PG,PF)); print('things',len(PV),len(PF),sorted(tot.items(),key=lambda q:-q[1])[:9],'lights',len(LIGHTS))
# ---------------------------------------------------------------- light and hollows, per point
def bake(P,N):
    C=np.zeros((len(P),3)); q=P+N*.25
    for u,v_,h,e,col,spot,to in LIGHTS:
        at=np.array([u,v_,h]); d=at-q; r=np.linalg.norm(d,axis=1); i=np.nonzero(r<42)[0]
        if not len(i): continue
        D=d[i]/r[i][:,None]; vis=np.ones(len(i))
        for t in np.linspace(.06,.94,26): vis=np.minimum(vis,np.clip(-field(q[i]+d[i]*t)*2.2+.6,0,1))
        E=e/(12.57*(r[i]**2+.5))*np.clip((D*N[i]).sum(1)*.85+.15,0,1)*vis
        if spot: ax=np.array(to)-at; ax=ax/np.linalg.norm(ax); E*=np.clip((-(D@ax)-math.cos(math.radians(spot/2)))/.12,0,1)*3
        C[i]+=E[:,None]*np.array(col)
    ao=np.ones(len(P))
    for t in(.4,1,2.2): ao*=np.clip(.35+.65*np.clip(-field(P+N*t),0,t)/t,0,1)**.6
    return C,ao
C,ao=bake(V,N); C2,ao2=bake(PV,PN); ao2=np.maximum(ao2,.5); ao2[PV[:,0]<3]=1; print('light',C.max(0),np.percentile(C,90,axis=0),np.percentile(C,50,axis=0))
# ---------------------------------------------------------------- where one can walk: every 0.25 m the way to the next wall or thing (1/16 m), and the height of the roof (1/16 m)
GS=.25; wu=np.arange(-2,126,GS); wv=np.arange(-48,70,GS); A,B=np.meshgrid(wu,wv,indexing='ij'); q=lambda y:field(np.c_[A.ravel(),B.ravel(),np.full(A.size,y)]).reshape(A.shape)
solid=np.maximum.reduce([q(.3),q(1),q(1.75)])>0; roof=np.zeros(A.shape)
for y in np.arange(.4,12.4,.2): roof=np.where((q(y)<0)&(roof>=y-.41),y+.2,np.maximum(roof,.4*(y<.5)))
T3=PV[PF]; lo,hi=T3[:,:,2].min(1),T3[:,:,2].max(1); gate=T3[:,:,0].mean(1)<3.4; rng=np.random.default_rng(1)
for t in T3[(hi>.4)&(lo<1.8)&~gate]:
    L=max(np.ptp(t[:,0]),np.ptp(t[:,1])); k=int((L/.14+2)**2/2)+3; a=rng.random((k*2,2)); a=np.where(a.sum(1,keepdims=True)>1,1-a,a); p=np.r_[t,t[0]+a[:,:1]*(t[1]-t[0])+a[:,1:]*(t[2]-t[0])]; p=p[(p[:,2]>.4)&(p[:,2]<1.8)]
    solid[np.clip(((p[:,0]-wu[0])/GS).round().astype(int),0,len(wu)-1),np.clip(((p[:,1]-wv[0])/GS).round().astype(int),0,len(wv)-1)]=True
cam=np.maximum(q(2.2),q(1.7))>-.05
for t in T3[(hi>1.9)&(lo<3.3)&~gate]:
    L=max(np.ptp(t[:,0]),np.ptp(t[:,1])); k=int((L/.14+2)**2/2)+3; a=rng.random((k*2,2)); a=np.where(a.sum(1,keepdims=True)>1,1-a,a); p=np.r_[t,t[0]+a[:,:1]*(t[1]-t[0])+a[:,1:]*(t[2]-t[0])]; p=p[(p[:,2]>1.9)&(p[:,2]<3.3)]
    cam[np.clip(((p[:,0]-wu[0])/GS).round().astype(int),0,len(wu)-1),np.clip(((p[:,1]-wv[0])/GS).round().astype(int),0,len(wv)-1)]=True
way=distance_transform_edt(~solid)*GS; eye=distance_transform_edt(~cam)*GS; print('free',(way>.4).mean(),'roof',roof.max())
# ---------------------------------------------------------------- the file
def order(P,F):
    "triangles by squares of 32 m, so that the game can leave out what is out of sight"
    c=P[F].mean(1); k=np.floor((c[:,0]+16)/32).astype(int)*8+np.floor((c[:,1]+52)/32).astype(int); i=np.argsort(k,kind='stable'); u,n=np.unique(k[i],return_counts=True); return F[i],[int(x)*3 for x in n]
F,nF=order(V,F); PF,nP=order(PV,PF); out=[]; head={'rock':{'n':len(V),'parts':nF},'things':{'n':len(PV),'parts':nP},'walk':{'u':-2,'v':-48,'s':GS,'nu':len(wu),'nv':len(wv)}}
def add(name,key,a):
    a=np.ascontiguousarray(a); b=a.tobytes(); head[name][key]=[sum(map(len,out)),a.size]; out.append(b+b'\0'*(-len(b)%4))
w4=lambda a,last:np.c_[a,np.full(len(a),last) if np.isscalar(last) else last]
for name,P,N_,F_,C_,o in(('rock',V,N,F[:,::-1],C,ao),('things',PV,PN,PF,C2,ao2)): add(name,'pos',w4((P[:,[0,2,1]]*200).round(),0).astype('<i2')); add(name,'nor',w4((N_[:,[0,2,1]]*127).round(),0).astype(np.int8)); add(name,'light',(w4(np.sqrt(np.clip(C_/4,0,1)),o)*255).round().astype(np.uint8)); add(name,'index',F_.astype('<u4'))
add('things','col',(w4(np.clip(PC,0,1)**(1/2.2),np.clip(PG,0,1))*255).round().astype(np.uint8)); add('walk','way',np.clip(way*16,0,255).astype(np.uint8)); add('walk','eye',np.clip(eye*16,0,255).astype(np.uint8)); add('walk','roof',np.clip(roof*16,0,255).astype(np.uint8))
j=json.dumps(head,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); z=gzip.compress(struct.pack('<I',len(j))+j+b''.join(out),9); open('public/canyon/cave.bin.gz','wb').write(z); print('file',len(z))
from PIL import Image; import tempfile; Image.fromarray((np.clip(way.T[::-1]*60,0,255)).astype(np.uint8)).save(os.path.join(tempfile.gettempdir(),'cave','way.png'))
