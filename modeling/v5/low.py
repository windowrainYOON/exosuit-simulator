# Low-poly motors, pistons and cables for the game (same places as the Blender suit: c3.py / mech.py), as plain arrays; pistons get two bones each.
import bpy, math, json, numpy as np
from mathutils import Vector, Matrix
bpy.ops.wm.open_mainfile(filepath="final.blend"); o=bpy.data.objects["Suit"]; AR=next(x for x in bpy.data.objects if x.type=="ARMATURE"); print(AR.name,AR.matrix_world.to_translation(),o.matrix_world.to_translation(),[u.name for u in o.data.uv_layers])
me=o.data; nv=len(me.vertices); co=np.empty(nv*3); me.vertices.foreach_get("co",co); co=co.reshape(-1,3); tri=np.array([tuple(p.vertices) for p in me.polygons])
# the four ragged temple plates go, the crest plate is lifted a little (as in c1.py)
_,inv=np.unique(np.round(co*2e4).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); par=list(range(inv.max()+1))
def f(x):
    while par[x]!=x: par[x]=par[par[x]]; x=par[x]
    return x
for a,b,c in inv[tri]: a,b,c=f(a),f(b),f(c); par[b]=a; par[c]=a
isl=np.array([f(x) for x in inv]); kill=np.zeros(nv,bool)
for k in np.unique(isl[co[:,2]>1.64]):
    ix=np.where(isl==k)[0]; p=co[ix]; c=p.mean(0); s=np.ptp(p,0)
    if c[2]>1.66 and abs(c[0])>.045 and s.max()<.075 and .02<s[2] and s.min()<.03 and len(ix)>30 and not np.sort(s)[1]/s.max()>.85: kill[ix]=True; print("DROP",c.round(3),s.round(3),len(ix))
    elif c[2]>1.72 and abs(c[0])<.01 and s[0]<.07: co[ix]+=np.c_[co[ix][:,0]*.02,np.full(len(ix),-.0012),np.full(len(ix),.0014)]; print("CREST",c.round(3),s.round(3))
np.savez("body.npz",co=co,kill=kill)
# ---- mechanism
V_,F_,S_,W_=[],[],[],[]; bones=[]; n0=0; CUR=[None]
class Mat: 
    def __init__(s,k): s.k=k
M_AN,M_TI,M_CH,M_HO,M_OR=[Mat(i) for i in range(5)]
def emit(v,f,m,w):
    global n0
    V_.extend(tuple(x) for x in v); W_.extend(w if isinstance(w,list) else [w]*len(v)); F_.extend(tuple(i+n0 for i in q) for q in f); S_.extend(m); n0+=len(v)
src=open("c3.py").read(); mir=lambda v,s: Vector((v[0]*s,v[1],v[2])); 
from mathutils.bvhtree import BVHTree
class Fake: pass
Vs=[Vector(p) for p in co]; BV=BVHTree.FromPolygons(Vs,[tuple(t) for t in tri if not kill[t[0]]])
head=lambda b: AR.data.bones[b].head_local.copy()
def hit(o,d): q=BV.ray_cast(Vector(o),Vector(d).normalized()); return (q[0],q[1] if q[1].dot(Vector(d))<0 else -q[1]) if q[0] else (None,None)
def cut(a,b): i=src.index(a); return src[i:src.index(b,i)]
exec(cut("def lathe","def obj(")); exec(cut("def frame","def rotary")); exec(cut("def clevis","def linear")) if False else None
_l=lathe
def lathe(rows,n=48,cap=True): return _l(rows,{64:18,48:16,40:9,32:9,24:8,20:6,10:5,6:6}.get(n,n),cap)
def obj(name,parts,mats,bone,mw,bev=0):
    v,f,m=join(parts); emit([mw@Vector(p) for p in v],f,[mats[i].k for i in m],{bone:1.})
def rotary(name,bone,c,axis,R,T,fins=30,bolts=10):
    P=[(*lathe([(R*.90,-T*.9),(R,0),(R*.955,T*.13),(R*.955,T*.52),(R,T*.55),(R,T*.68),(R*.93,T*.78)],64),0),(*lathe([(R*.80,T*.70),(R*.78,T*.95),(R*.50,T*.96),(R*.46,T*.88)],64),1),(*lathe([(R*.40,T*.85),(R*.38,T*1.12),(R*.14,T*1.16)],40),0)]
    for i in range(fins//2): P.append((*box(R*.975,T*.325,0,R*.075,T*.38,R*.09,4*math.pi*i/fins),0))
    for i in range(bolts):
        a=2*math.pi*(i+.5)/bolts; v,f=_l([(R*.055,T*.90),(R*.05,T*1.08)],5); P.append(([(x+R*.635*math.cos(a),y,z+R*.635*math.sin(a)) for x,y,z in v],f,1))
    obj(name,P,[M_AN,M_TI],bone,frame(c,axis))
def linear(name,ba,A,na,bb,Bp,nb,pin,r,motor=False,split=.40,ins=.62,clev=False,rk=.56):
    A,Bp=Vector(A),Vector(Bp); L=(Bp-A).length; h=split*L; rl=L*(1-split)+L*split*ins; a,b="pin_a_"+name,"pin_b_"+name
    bones.append(dict(name=a,parent=ba,at=list(A))); bones.append(dict(name=b,parent=bb,at=list(Bp)))
    obj(name,[(*_l([(r*.75,-r*.3),(r,h*.3),(r,h-r*1.3),(r*1.14,h-r*1.1),(r*1.14,h-r*.25),(r*.66,h)],10),0)],[M_AN],a,frame(A,Bp-A,pin))
    obj(name,[(*_l([(r*rk,rl),(r*rk,-r*.3)],10),0)],[M_CH],b,frame(Bp,A-Bp,pin))
def cable(name,pts,r,ba,bb,ends=True):
    c=[Vector(p) for p in pts]; c=[c[0]*2-c[1]]+c+[c[-1]*2-c[-2]]; path=[]; K=4
    for i in range(1,len(c)-2):
        for k in range(K): t=k/K; path.append(.5*((2*c[i])+(c[i+1]-c[i-1])*t+(2*c[i-1]-5*c[i]+4*c[i+1]-c[i+2])*t*t+(3*c[i]-c[i-1]-3*c[i+1]+c[i+2])*t**3))
    path.append(c[-2]); d0=(path[1]-path[0]).normalized(); d1=(path[-1]-path[-2]).normalized(); e=.011
    P=[(path[0],1.45),(path[0]+d0*e,1.45),(path[0]+d0*e*1.05,1.)]+[(p,1.) for p in path[1:-1]]+[(path[-1]-d1*e*1.05,1.),(path[-1]-d1*e,1.45),(path[-1],1.45)]
    n=6; v=[];f=[];m=[];w=[]; N=len(P); u=d0.orthogonal().normalized(); s=[0]
    for i in range(1,N): s.append(s[-1]+(P[i][0]-P[i-1][0]).length)
    for i,(p,k) in enumerate(P):
        t=(P[min(i+1,N-1)][0]-P[max(i-1,0)][0]).normalized(); u=(u-t*u.dot(t)).normalized(); q=t.cross(u); v+=[p+(u*math.cos(2*math.pi*j/n)+q*math.sin(2*math.pi*j/n))*r*k for j in range(n)]; x=s[i]/s[-1]; x=x*x*(3-2*x); w+=[{ba:1.} if ba==bb else {ba:1-x,bb:x}]*n
    for i in range(N-1):
        for j in range(n): f.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)); m.append(4 if i in(0,N-2) else 3)
    emit(v,f,m,w)
mc=Fake(); mc.objects=bones; exec(open("mech.py").read())
# flat arrays with split, smoothed-within-angle normals
import bmesh
me2=bpy.data.meshes.new("m"); me2.from_pydata(V_,[],F_); me2.update(); at=me2.attributes.new("sw","INT","FACE"); at.data.foreach_set("value",S_); bw=me2.attributes.new("vi","INT","POINT"); bw.data.foreach_set("value",range(len(V_)))
bm=bmesh.new(); bm.from_mesh(me2)
# faces of each closed part outward
bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(me2); me2.shade_smooth(); me2.set_sharp_from_angle(angle=math.radians(42))
nr=np.empty(len(me2.loops)*3,"f"); me2.corner_normals.foreach_get("vector",nr); vi=np.empty(len(me2.loops),int); me2.loops.foreach_get("vertex_index",vi); sw=np.empty(len(me2.polygons),int); me2.attributes["sw"].data.foreach_get("value",sw); V=np.empty(len(me2.vertices)*3,"f"); me2.vertices.foreach_get("co",V)
json.dump(dict(bones=bones,w=W_),open("mech.json","w")); np.savez("mech.npz",V=V.reshape(-1,3),N=nr.reshape(-1,3),vi=vi,sw=sw); print("MECH tris",len(sw),"verts",len(V)//3,"bones",len(bones))
