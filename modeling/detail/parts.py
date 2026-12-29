"""Adds layered armour plates, fasteners, cooling fins and small struts to the suit. Left side (+x) is modelled, the right mirrored.
Blender axes: x left, y back, z up (m). Every new vertex takes its weights from the surface under it."""
import bpy, bmesh, math, sys, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
bpy.ops.wm.open_mainfile(filepath='base.blend')
suit=bpy.data.objects['Suit']; me=suit.data; arm=bpy.data.objects['Armature']
assert max(abs(suit.matrix_world[i][j]-(i==j)) for i in range(4) for j in range(4))<1e-4, suit.matrix_world
V=[v.co.copy() for v in me.vertices]; me.calc_loop_triangles(); T=[tuple(t.vertices) for t in me.loop_triangles]
bvh=BVHTree.FromPolygons(V,T,epsilon=0); co=np.array(V); tri=np.array(T)
# islands (welded)
_,inv=np.unique(np.round(co*2e4).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); par=list(range(inv.max()+1))
def fnd(x):
    while par[x]!=x: par[x]=par[par[x]]; x=par[x]
    return x
for a,b,c in inv[tri]:
    a,b,c=fnd(a),fnd(b),fnd(c); par[b]=a; par[c]=a
isl=np.array([fnd(x) for x in inv[tri[:,0]]])
nr=np.zeros_like(co); P=co[tri]; fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); area=np.linalg.norm(fn,axis=1)/2
wn=np.zeros((inv.max()+1,3)); [np.add.at(wn,inv[tri[:,k]],fn) for k in range(3)]; wn/=np.linalg.norm(wn,axis=1,keepdims=True)+1e-12; vn=wn[inv]
cen=P.mean(1); fnu=fn/(2*area[:,None]+1e-15)
names=[g.name for g in suit.vertex_groups]
W=[{names[g.group]:g.weight for g in v.groups if g.weight>1e-4} for v in me.vertices]
def weights(p,face=None):
    if face is None: q,n,face,d=bvh.find_nearest(p)
    else: q=p
    a,b,c=T[face]; A,B,C=V[a],V[b],V[c]
    v0,v1,v2=B-A,C-A,q-A; d00,d01,d11,d20,d21=v0.dot(v0),v0.dot(v1),v1.dot(v1),v2.dot(v0),v2.dot(v1); den=d00*d11-d01*d01 or 1e-12
    v=min(1,max(0,(d11*d20-d01*d21)/den)); w=min(1-v,max(0,(d00*d21-d01*d20)/den)); out={}
    for k,t in ((a,1-v-w),(b,v),(c,w)):
        for n,x in W[k].items(): out[n]=out.get(n,0)+x*t
    s=sorted(out.items(),key=lambda x:-x[1])[:4]; t=sum(x for _,x in s); return {n:x/t for n,x in s}
DIR={'f':Vector((0,1,0)),'b':Vector((0,-1,0)),'s':Vector((-1,0,0)),'i':Vector((1,0,0)),'t':Vector((0,0,-1))}
def to3(view,u,v): return Vector((u,0,v)) if view in 'fb' else Vector((0,u,v)) if view in 'si' else Vector((u,v,0))
verts=[];faces=[];zone=[];wts=[]  # new geometry
def add(vs,fs,z,ws):
    o=len(verts); verts.extend(vs); faces.extend([tuple(o+i for i in f) for f in fs]); zone.extend([z]*len(fs)); wts.extend(ws)
def cast(view,u,v,off=0):
    d=DIR[view]; p=to3(view,u,v)-d*(.27 if view=='s' and v<.96 else 1.0)  # (the hands hang beside the thighs)
    if view=='i': p=to3(view,u,v)+Vector((0.0,0,0))  # from the middle plane outwards
    h=bvh.ray_cast(p,d); return h
gone=set()  # base triangles wholly under a plate: never seen, and they would poke through
def plate(view,poly,h=.0032,bev=.0022,z=1,bolts=4,rim=True,bolt_r=.0026):
    """poly: convex outline in the view's plane. h: height over the surface, bev: chamfer."""
    d=DIR[view]; ax=(0,2) if view in 'fb' else (1,2) if view in 'si' else (0,1); poly=np.array(poly,float); c=poly.mean(0)
    _a,_b=poly[1]-poly[0],poly[2]-poly[1]
    if _a[0]*_b[1]-_a[1]*_b[0]<0: poly=poly[::-1]
    # faces seen from this side inside the outline
    uv=cen[:,ax]; ins=np.ones(len(tri),bool); dv=np.array(d)
    mx=np.zeros((len(tri),2)); 
    for a,b in zip(poly,np.roll(poly,-1,0)):
        e=b-a; n=np.array([-e[1],e[0]])/np.linalg.norm(e); s=((P[:,:,ax]-a)@n).max(1); ins&=s>0
    ins&=(fnu@dv)<-.12
    if view=='s': ins&=cen[:,0]>0
    if view=='i': ins&=cen[:,0]>0
    idx=np.nonzero(ins)[0]; ok=[]
    for i in idx:
        o=Vector(cen[i])-d*(.5 if view in 'fb' else .035 if view=='s' else max(.001,cen[i][0]-.002)); r=bvh.ray_cast(o,d)
        if r[0] is not None and (r[0]-Vector(cen[i])).length<.006: ok.append(i)
    if not ok: print('EMPTY',view,poly[0]); return
    ok=np.array(ok); ids,ar=np.unique(isl[ok],return_inverse=True); best=ids[np.argmax(np.bincount(ar,area[ok]))]; ok=ok[isl[ok]==best]
    deep=np.ones(len(ok),bool)
    for a,b in zip(poly,np.roll(poly,-1,0)):
        e=b-a; n=np.array([-e[1],e[0]])/np.linalg.norm(e); deep&=((P[ok][:,:,ax]-a)@n).min(1)>.0045
    under=[int(i) for i in ok[deep]]
    bm=bmesh.new(); mp={}
    for i in ok:
        f=[]
        for k in tri[i]:
            w=inv[k]
            if w not in mp: mp[w]=bm.verts.new(co[k]); 
            f.append(mp[w])
        if len(set(f))==3 and not bm.faces.get(f): bm.faces.new(f)
    for a,b in zip(poly,np.roll(poly,-1,0)):
        e=b-a; n=np.array([-e[1],e[0]])/np.linalg.norm(e); pn=to3(view,*n); pc=to3(view,*a)
        g=list(bm.verts)+list(bm.edges)+list(bm.faces); bmesh.ops.bisect_plane(bm,geom=g,plane_co=pc,plane_no=pn,clear_inner=True,dist=1e-6)
    # keep the largest patch, weld slivers, even out the triangles
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0012); bm.normal_update()
    seen=set();best=[]
    for f in bm.faces:
        if f in seen: continue
        st=[f];seen.add(f);cu=[]
        while st:
            x=st.pop();cu.append(x)
            for e in x.edges:
                for y in e.link_faces:
                    if y not in seen: seen.add(y);st.append(y)
        if sum(x.calc_area() for x in cu)>sum(x.calc_area() for x in best): best=cu
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f not in set(best)],context='FACES')
    A=sum(f.calc_area() for f in bm.faces); tgt=max(.009,min(.017,math.sqrt(A)/7))
    bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>tgt*1.6],cuts=1); bmesh.ops.triangulate(bm,faces=bm.faces)
    for _ in range(2):
        iv=[v for v in bm.verts if not v.is_boundary]; bmesh.ops.smooth_vert(bm,verts=iv,factor=.4,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bmesh.ops.beautify_fill(bm,faces=bm.faces,edges=[e for e in bm.edges if not e.is_boundary]); bm.normal_update()
    for v in bm.verts:  # back on the surface
        q,n,fi,_=bvh.find_nearest(v.co)
        if q is not None: v.co=q
    def nrm(p):
        q,n,fi,_=bvh.find_nearest(p); a,b,c=T[fi]; s=Vector((0,0,0))
        for k in (a,b,c): s+=Vector(vn[k])/(1e-4+(V[k]-q).length)
        return s.normalized()
    bm.verts.ensure_lookup_table(); N={v:nrm(v.co) for v in bm.verts}
    # outline loop in order
    be=[e for e in bm.edges if e.is_boundary]; nx={}
    for e in be:
        f=e.link_faces[0]
        for l in f.loops:
            if l.edge==e: nx[l.vert]=l.link_loop_next.vert
    st=next(iter(nx)); loop=[st]
    while nx[loop[-1]]!=st and len(loop)<len(nx)+2: loop.append(nx[loop[-1]])
    if len(loop)!=len(nx): print('loop?',view,poly[0],len(loop),len(nx))
    L=len(loop); lp=[v.co.copy() for v in loop]; ln=[N[v] for v in loop]; inn=[]
    for i in range(L):
        t0=(lp[i]-lp[i-1]).normalized(); t1=(lp[(i+1)%L]-lp[i]).normalized(); m0=ln[i].cross(t0); m1=ln[i].cross(t1); m=(m0+m1)
        m=m/max(.5,m.length**2/2) if m.length>1e-6 else m0; inn.append(m)  # mitre inwards
    vs=[];vid={}
    lset={v:i for i,v in enumerate(loop)}
    for v in bm.verts:
        vid[v]=len(vs)
        if v in lset: i=lset[v]; vs.append(lp[i]+inn[i]*bev*1.25+ln[i]*h)
        else: vs.append(v.co+N[v]*h)
    fs=[tuple(vid[v] for v in f.verts) for f in bm.faces]
    r1=len(vs); vs+=[lp[i]+inn[i]*bev*.2+ln[i]*(h-bev*.8) for i in range(L)]
    r2=len(vs); vs+=[lp[i]+ln[i]*(-.0012) for i in range(L)]
    for i in range(L):
        j=(i+1)%L; a,b=vid[loop[i]],vid[loop[j]]; fs+=[(a,r1+i,r1+j,b),(r1+i,r2+i,r2+j,r1+j)]
    ws=[weights(Vector(p)) for p in vs]; add(vs,fs,z,ws); bm.free(); gone.update(under)
    if bolts:
        k=len(poly); pick=[int(round(i*k/bolts))%k for i in range(bolts)] if k>bolts else range(k)
        for i in pick:
            u=poly[i]+(c-poly[i])/np.linalg.norm(c-poly[i])*(.0095 if A>.004 else .007); bolt(view,u,h,bolt_r)
    return A
def frame(n):
    t=n.orthogonal().normalized(); return t,n.cross(t)
def bolt(view,u,h,r=.0026,z=3,sides=8):
    q=cast(view,*u)
    if q[0] is None: return
    n=Vector(vn[T[q[2]][0]]); p=q[0]+n*h; t,b=frame(n); vs=[];fs=[]
    prof=[(1.0,-.0003),(1.0,.0007),(.8,.0011),(.42,.0011),(.36,.0002)]
    for rr,y in prof: vs+=[p+(t*math.cos(a)+b*math.sin(a))*r*rr+n*y for a in [2*math.pi*i/sides for i in range(sides)]]
    for k in range(len(prof)-1):
        for i in range(sides): j=(i+1)%sides; fs.append((k*sides+i,k*sides+j,(k+1)*sides+j,(k+1)*sides+i))
    fs.append(tuple(4*sides+i for i in range(sides))); w=weights(q[0]); add(vs,fs,z,[w]*len(vs))
def fins(view,a,b,c,dn,n,h=.0045,wd=.0062,z=2,seg=5,over=0):
    """n cooling fins between the lines a-b (first) and c-dn (last); wedge profile, open to the rear."""
    a,b,c,dn=[np.array(x,float) for x in (a,b,c,dn)]
    for k in range(n):
        t=k/(n-1); p0,p1=a+(c-a)*t,b+(dn-b)*t; pts=[];nn=[]
        for i in range(seg+1):
            q=cast(view,*(p0+(p1-p0)*i/seg))
            if q[0] is None: break
            m=sum((Vector(vn[k2]) for k2 in T[q[2]]),Vector()).normalized(); pts.append(q[0]+m*over); nn.append(m)
        if len(pts)<seg+1: print('fin off',view,p0); continue
        vs=[];fs=[]; dr=(pts[-1]-pts[0]).normalized()
        for i,(p,m) in enumerate(zip(pts,nn)):
            s=m.cross(dr).normalized(); e=1-.55*(1 if i in(0,seg) else 0)
            vs+=[p-s*wd*.5-m*.001,p-s*wd*.35+m*h*e,p-s*wd*.05+m*h*e,p+s*wd*.5-m*.001]
        for i in range(seg):
            o=i*4
            for j in range(3): fs.append((o+j,o+j+1,o+4+j+1,o+4+j))
        fs+=[(3,2,1,0),(seg*4,seg*4+1,seg*4+2,seg*4+3)]; add(vs,fs,z,[weights(Vector(p)) for p in vs])
def on(view,u,v,off):
    q=bvh.ray_cast(Vector((.215,u,v)),Vector((-1,0,0)));  # between arm and waist
    return q[0]+sum((Vector(vn[k]) for k in T[q[2]]),Vector()).normalized()*off
def rod(p0,p1,r0,r1,b0,b1,z=3,sides=10,split=.55):
    """A strut: thick sleeve on b0, thin rod on b1."""
    p0,p1=Vector(p0),Vector(p1); d=(p1-p0).normalized(); t,b=frame(d); L=(p1-p0).length
    def tube(rows,w):
        vs=[];fs=[]
        for s,r in rows: vs+=[p0+d*s*L+(t*math.cos(a)+b*math.sin(a))*r for a in [2*math.pi*i/sides for i in range(sides)]]
        for k in range(len(rows)-1):
            for i in range(sides): j=(i+1)%sides; fs.append((k*sides+i,k*sides+j,(k+1)*sides+j,(k+1)*sides+i))
        fs+=[tuple(reversed(range(sides))),tuple((len(rows)-1)*sides+i for i in range(sides))]; return vs,fs,w
    vs,fs,w=tube([(-.02,r0*.7),(0,r0*1.25),(.06,r0*1.25),(.08,r0),(split-.05,r0),(split-.03,r0*1.18),(split,r0*1.18),(split+.01,r1)],b0); add(vs,fs,z,[w]*len(vs))
    vs,fs,w=tube([(split-.2,r1),(.93,r1),(.94,r1*1.9),(1,r1*1.9),(1.02,r1)],b1); add(vs,fs,4,[w]*len(vs))
# zones: 1 white armour, 2 graphite, 3 dark steel, 4 bright metal, 5 light grey armour
exec(open('design.py').read())
# mirror
nL=len(verts); sw=lambda n: n[:-2]+('_r' if n.endswith('_l') else '_l') if n[-2:] in('_l','_r') else n
half=[k for k in range(len(faces)) if k not in CENTRE]; mv=sorted({i for k in half for i in faces[k]}); mm={i:nL+j for j,i in enumerate(mv)}
verts+=[Vector((-verts[i].x,verts[i].y,verts[i].z)) for i in mv]; wts+=[{sw(n):x for n,x in wts[i].items()} for i in mv]
nf=[tuple(mm[i] for i in reversed(faces[k])) for k in half]; faces+=nf; zone+=[zone[k] for k in half]
# the hidden base triangles go, on both sides (the mirror twin found by its centre)
from mathutils.kdtree import KDTree
kd=KDTree(len(tri)); [kd.insert(cen[i],i) for i in range(len(tri))]; kd.balance(); g2=set(gone)
for i in gone:
    q,k,dd=kd.find(Vector((-cen[i][0],cen[i][1],cen[i][2])))
    if dd<4e-4: g2.add(k)
bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); pm={}
for t in me.loop_triangles: pm[t.index]=t.polygon_index
bmesh.ops.delete(bm,geom=[bm.faces[pm[i]] for i in g2],context='FACES'); bm.to_mesh(me); bm.free(); print('hidden base triangles removed',len(g2))
m2=bpy.data.meshes.new('Detail'); m2.from_pydata(verts,[],faces); m2.update(); ob=bpy.data.objects.new('Detail',m2); bpy.context.scene.collection.objects.link(ob)
at=m2.attributes.new('zone','FLOAT','FACE'); at.data.foreach_set('value',[float(z) for z in zone])
for n in names: ob.vertex_groups.new(name=n)
for i,w in enumerate(wts):
    for n,x in w.items(): ob.vertex_groups[n].add([i],x,'REPLACE')
bm=bmesh.new(); bm.from_mesh(m2); bmesh.ops.triangulate(bm,faces=bm.faces); bm.normal_update(); bm.to_mesh(m2); bm.free()
m2.shade_smooth(); m2.set_sharp_from_angle(angle=math.radians(38))
print('TRIS base',len(T),'detail',len(m2.polygons),'verts',len(m2.vertices))
bpy.ops.wm.save_as_mainfile(filepath='detail.blend')
