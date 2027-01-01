# The new breastplate and back with plates that open for the jets (user's choice, 2027-01-01). Run from the repository root with Blender's python (pip install bpy scipy matplotlib):
#   python3 modeling/jets/build.py /tmp/jets.npz && python3 modeling/jets/pack.py /tmp/jets.npz
# Cuts the old armour away along the outlines, lays new plates over the smoothed body, a dark bay under them. Starts from modeling/jets/suit_v5.glb.
import bpy,bmesh,numpy as np,gzip,sys,math,re
from mathutils import Vector as V,Matrix,Quaternion
from mathutils.bvhtree import BVHTree
OPT='F2'; U=0.
R='./'; STEP=.011
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=R+'modeling/jets/suit_v5.glb',merge_vertices=False)
S=bpy.context.scene; suit=[o for o in S.objects if o.type=='MESH' and 'Suit' in o.name][0]
for m in list(suit.modifiers): suit.modifiers.remove(m)
M=suit.matrix_world.copy(); suit.parent=None; suit.matrix_world=M
me=suit.data; P=np.array([suit.matrix_world@v.co for v in me.vertices]); print(len(P),P.min(0),P.max(0),[m.name for m in me.materials])
b=np.frombuffer(gzip.decompress(open(R+'modeling/jets/parts_v5.bin.gz','rb').read()),np.uint8).reshape(-1,2)
src=open(R+'src/paint.ts').read(); PL=re.findall(r"'(\w+)'",src[src.index('PLATES = ['):src.index('] as const')]); ACC=['helm','backup','backlow','upper','thigh','thighfront']
def lin(h): return [((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in(1,3,5)]
main,acc=lin('#a3141c'),lin('#a9afb4'); n=len(b); col=np.zeros((len(P),4)); us=np.ones(len(P))
for i in range(n):
    p=b[i,0]
    if p and PL[p-1]!='disc': c=acc if PL[p-1] in ACC else main; col[i]=[*c,1]; us[i]=max((b[i,1]/255)**2,.004)
    if p and PL[p-1]=='helm' and P[i][1]>-.06: col[i]=[*main,1]
a=me.attributes.new('pc','FLOAT_COLOR','POINT'); a.data.foreach_set('color',col.astype('f').ravel()); a=me.attributes.new('us','FLOAT','POINT'); a.data.foreach_set('value',us.astype('f'))
mat=[m for m in me.materials if m.name.startswith('Suit')][0]; 
def pmat(name,c,met=.45,ro=.3,em=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; q=m.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value=(*c,1); q.inputs['Metallic'].default_value=met; q.inputs['Roughness'].default_value=ro
    if em: q.inputs['Emission Color'].default_value=(*em[0],1); q.inputs['Emission Strength'].default_value=em[1]
    return m
RED=pmat('red',main); WH=pmat('wh',acc,.5,.3); DK=pmat('dk',(.018,.02,.023),.6,.5); ST=pmat('st',(.28,.29,.31),.95,.28); HOT=pmat('hot',(0,0,0),0,1,((1,.55,.25),18))
# surface of the back as r(theta,z): rays toward an upright axis, holes and grooves closed
FS=-1 if OPT[0]=='F' else 1; Y0=.0; T=np.radians(np.arange(4,96,1.)); Z=np.arange(1.15,1.53,.004)
dg=bpy.context.evaluated_depsgraph_get(); sel=[p.index for p in me.polygons if 1.1<P[p.vertices[0]][2]<1.56 and all(abs(P[v][0])<.2 for v in p.vertices)]
bv=BVHTree.FromPolygons([V(p) for p in P],[tuple(me.polygons[i].vertices) for i in sel])
def dirn(t): return V((math.sin(t),FS*math.cos(t),0))
G=np.zeros((len(T),len(Z)))
for i,t in enumerate(T):
    for k,z in enumerate(Z):
        d=dirn(t); h=bv.ray_cast(V((0,Y0,z))+d*.5,-d); G[i,k]=(h[0]-V((0,Y0,z))).length if h[0] else .12
from scipy.ndimage import grey_closing,gaussian_filter,map_coordinates
G0=G.copy(); G=gaussian_filter(np.maximum(grey_closing(G,(15,13)),G),(3,3))
def surf(x,z,off=0):
    "point on the smooth back for a back-view x (m, left side) or angle"
    t=x; r=map_coordinates(G,[[ (math.degrees(t)-4) ],[ (z-1.15)/.004 ]],order=1,mode='nearest')[0]; return V((0,Y0,z))+dirn(t)*(r+off)
def th(x,z):
    lo,hi=.07,1.6
    for _ in range(30):
        m=(lo+hi)/2
        if surf(m,z).x<x: lo=m
        else: hi=m
    return lo
from matplotlib.path import Path
def inside(poly,pts): return Path(poly).contains_points(pts)
def shrink(poly,d): # toward the middle, in (theta*.13, z) space
    q=np.array(poly)*[.13,1]; c=q.mean(0); v=c-q; return ((q+v/np.linalg.norm(v,axis=1)[:,None]*d)/[.13,1])
def patch(name,poly,off,thick,mat,bev=.0016,sub=26):
    "a plate of the shape poly lying off m over the back"
    from scipy.spatial import Delaunay
    poly=np.array(poly); e=[]
    for a,b in zip(poly,np.roll(poly,-1,0)):
        k=max(1,round(np.hypot((b-a)[0]*.13,(b-a)[1])/STEP)); e+=[a+(b-a)*i/k for i in range(k)]
    e=np.array(e); g=np.array([(a,z) for a in np.arange(poly[:,0].min()+.03,poly[:,0].max(),STEP/.13) for z in np.arange(poly[:,1].min()+.004,poly[:,1].max(),STEP)]); g=g[inside(shrink(poly,.006),g)]
    q=np.r_[e,g]; d=Delaunay(q*[.13,1]); t=d.simplices; t=t[inside(poly,q[t].mean(1))]; bm=bmesh.new(); vs=[bm.verts.new(surf(a,z,off)) for a,z in q]
    for f in t:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); f=max(bm.faces,key=lambda f:f.calc_area())
    if f.normal.dot(f.calc_center_median()-V((0,0,f.calc_center_median().z)))<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
    m=bpy.data.meshes.new(name); bm.to_mesh(m); o=bpy.data.objects.new(name,m); S.collection.objects.link(o); m.materials.append(mat)
    for p in m.polygons: p.use_smooth=True
    if thick: s=o.modifiers.new('s','SOLIDIFY'); s.thickness=thick; s.offset=-1; s.use_even_offset=False # even: thin spikes at sharp corners
    if bev: w=o.modifiers.new('b','BEVEL'); w.width=bev; w.segments=1; w.limit_method='ANGLE'; w.angle_limit=.7; o.modifiers.new('w','WEIGHTED_NORMAL')
    return o
def bay(poly,d,rim):
    "dark recess with a steel edge"
    o=patch('bay',shrink(poly,.006),-d,0,DK,0); pr=np.array(poly); e=[]
    for a,b in zip(pr,np.roll(pr,-1,0)):
        k=max(1,round(np.hypot((b-a)[0]*.13,(b-a)[1])/STEP)); e+=[a+(b-a)*i/k for i in range(k)]
    s=shrink(e,.006) ; bm=bmesh.new(); A=[bm.verts.new(surf(a,z,rim+.0012)) for a,z in shrink(e,-.004)]; B=[bm.verts.new(surf(a,z,rim-.001)) for a,z in shrink(e,.005)]; C=[bm.verts.new(surf(a,z,-d-.002)) for a,z in s]; n=len(e)
    for i in range(n): j=(i+1)%n; bm.faces.new((A[i],A[j],B[j],B[i])); bm.faces.new((B[i],B[j],C[j],C[i]))
    m=bpy.data.meshes.new('wall'); bm.to_mesh(m); w=bpy.data.objects.new('wall',m); S.collection.objects.link(w); m.materials.append(ST); m.materials.append(DK)
    for i,p in enumerate(m.polygons): p.material_index=i%2
    return [o,w]
def xz(l): return [(th(x,z),z) if x<.19 else (x-10,z) for x,z in l] # x over 10: an angle + 10
D=math.radians

def smooth():
    global T,G
    G=np.array([[(lambda h:(h[0]-V((0,Y0,z))).length if h[0] else .12)(bv.ray_cast(V((0,Y0,z))+dirn(t)*.5,-dirn(t))) for z in Z] for t in T]); G=gaussian_filter(np.maximum(grey_closing(G,(15,13)),G),(3,3))
bm=bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); orig={v:i for i,v in enumerate(bm.verts)}; LF=bm.faces.layers.int.new('of')
for i,f in enumerate(bm.faces): f[LF]=i
jt=suit.vertex_groups['airbrake_low_l'].index,suit.vertex_groups['airbrake_low_r'].index; low={i for i,v in enumerate(me.vertices) if any(g.group in jt and g.weight>.5 for g in v.groups)}; bmesh.ops.delete(bm,geom=[f for f in bm.faces if orig[f.verts[0]] in low],context='FACES_ONLY') # the back hatch is the lower airbrake plate now
MW=suit.matrix_world; IV=MW.inverted()
def cutaway(poly,depth=.05):
    poly=np.array(poly); lo,hi=poly.min(0)-[.12,.02],poly.max(0)+[.12,.02]
    def near(f):
        if f.material_index!=0: return False
        c=MW@f.calc_center_median(); t=math.atan2(abs(c.x),FS*(c.y-Y0)); return FS*c.y>-.03 and lo[0]<t<hi[0] and lo[1]<c.z<hi[1] and abs(c.x)<.21 and math.hypot(c.x,c.y-Y0)>surf(t,c.z).xy.length-depth
    for sg in (1,-1):
        for a,b in zip(poly,np.roll(poly,-1,0)):
            p0,p1=surf(*a),surf(*b); nrm=(p1-p0).cross(dirn((a[0]+b[0])/2)); p0=V((p0.x*sg,p0.y,p0.z)); nrm=V((nrm.x*sg,nrm.y,nrm.z)).normalized(); mid=V(((p0.x+p1.x*sg)/2,(p0.y+p1.y)/2,(p0.z+p1.z)/2)); rad=(p1-surf(*a)).length/2+.02
            fs=[f for f in bm.faces if near(f) and (MW@f.calc_center_median()).x*sg>0 and min((MW@v.co-mid).length for v in f.verts)<rad and len({(MW@v.co-p0).dot(nrm)>0 for v in f.verts})>1]
            bmesh.ops.bisect_plane(bm,geom=list({*fs,*(e for f in fs for e in f.edges),*(v for f in fs for v in f.verts)}),plane_co=IV@p0,plane_no=(IV.to_3x3()@nrm).normalized(),dist=1e-5)
    q=[f for f in bm.faces if near(f) and inside(poly,[(lambda c:(math.atan2(abs(c.x),FS*(c.y-Y0)),c.z))(MW@f.calc_center_median())])[0]]; bmesh.ops.delete(bm,geom=q,context='FACES_ONLY'); print('cut',len(q))
parts=[]
def take(o,name,kind,**k):
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); m.calc_loop_triangles(); cn=m.corner_normals; seen={}; p=[];n=[];t=[]
    for tr in m.loop_triangles:
        for l in tr.loops:
            v=m.loops[l].vertex_index; c=m.vertices[v].co; q=cn[l].vector; key=(v,round(q.x,1),round(q.y,1),round(q.z,1))
            if key not in seen: seen[key]=len(p); p.append((c.x,c.z,-c.y)); n.append((q.x,q.z,-q.y))
            t.append(seen[key])
    parts.append(dict(name=name,kind=kind,p=np.array(p),n=np.array(n),t=np.array(t).reshape(-1,3),**{a:np.array(b) for a,b in k.items()})); print(name,len(p),len(t)//3)
def g3(v): return (v.x,v.z,-v.y)
def plate(name,outline,hinge_,kind,angle,extra=(),off=.004):
    "hinge_: two points (x or angle, z) on the edge that stays; the other edge lifts"
    (A_,za),(B_,zb)=hinge_; a,b=surf(A_,za,.003),surf(B_,zb,.003); o=patch(name,shrink(outline,.0014),off,.0055,RED,.0012); ol=np.array(outline); c=ol.mean(0); m=surf(c[0],c[1]); ax=(b-a).normalized(); pv=(a+b)/2; d=m-pv; d=(d-ax*d.dot(ax)).normalized()
    if (ax.cross(d)).dot(dirn(c[0]))<0: ax=-ax
    M_=(A_+B_)/2; h0=surf(M_,(za+zb)/2); nr=(surf(M_+.12,c[1])-surf(M_-.12,c[1])).cross(surf(M_,c[1]+.015)-surf(M_,c[1]-.015)).normalized(); nr=nr if nr.dot(dirn(c[0]))>0 else -nr # the way the middle of the plate looks
    dn=V((0,0,-1)); dn=(dn-nr*dn.dot(nr)).normalized(); noz=h0+dn*.018-nr*.017; take(o,name,kind,axis=g3(ax),pivot=g3(pv),normal=g3(nr),noz=g3(noz),width=(b-a).length,angle=angle)
    for ol2,kd in extra: take(patch(name+'x',ol2,off+.0026,.003,WH,.0008),name,kd)
def box(poly,d): 
    for o in bay(poly,d,.0): take(o,'bay','dark')
# front: three ribs a side, each lifting under the one above
ribs=xz([(.020,1.300),(.075,1.318),(.13,1.334),(10+D(72),1.346),(10+D(74),1.196),(.150,1.196),(.118,1.220),(.080,1.258),(.026,1.281)])
B3=[[(.020,1.300),(.075,1.318),(.13,1.334),(10+D(72),1.346),(10+D(73),1.300),(.135,1.288),(.085,1.276),(.022,1.290)],[(.060,1.268),(.085,1.274),(.135,1.286),(10+D(73),1.298),(10+D(73.5),1.250),(.145,1.242),(.100,1.238),(.080,1.258)],[(.103,1.235),(.145,1.240),(10+D(73.5),1.248),(10+D(74),1.196),(.150,1.196),(.118,1.220)]]
HG=[((.075,1.318),(10+D(72),1.346)),((.085,1.274),(10+D(73),1.298)),((.103,1.235),(10+D(73.5),1.248))]
cutaway(ribs); box(ribs,.032)
for i in range(3): plate(f'rib{i}',xz(B3[i]),xz(HG[i]),('main','accent','main')[i],D((56,51,46)[i]),off=.004+.0005*i)
# back: the whole plate under the shoulder blade
FS=1; smooth(); hat=xz([(.046,1.385),(.052,1.290),(.10,1.257),(.148,1.228),(10+D(74),1.219),(10+D(76),1.300),(.160,1.322),(.118,1.318),(.088,1.338),(.070,1.372)]); cutaway(hat); box(hat,.034)
plate('hatch',hat,xz([(.060,1.372),(.160,1.318)]),'main',D(58),extra=[(xz([(.060,1.345),(.064,1.305),(.135,1.262),(.150,1.270),(.118,1.300),(.085,1.318)]),'accent')],off=.0045)
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]); new={}; np_=[]; nof=[]; tri=[]; tm=[]
for f in bm.faces:
    r=[]
    for v in f.verts:
        if v in orig: r.append(orig[v]); continue
        if v not in new: new[v]=len(me.vertices)+len(np_); np_.append(g3(MW@v.co)); nof.append(f[LF])
        r.append(new[v])
    tri.append(r); tm.append(f.material_index)
OT=np.array([tuple(p.vertices) for p in me.polygons]); print('new cut verts',len(np_))
np.savez(sys.argv[1],tri=np.array(tri),tm=np.array(tm),cp=np.array(np_),co=OT[np.array(nof)],nv=len(me.vertices),parts=np.array(parts,dtype=object))
