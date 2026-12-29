# Mechanism: rotary actuators on the joint axes, linear actuators across the joints (they really extend), brackets, power cables.
from mathutils import Matrix, Quaternion
from mathutils.bvhtree import BVHTree
AR=bpy.data.objects["Armature"]; mc=bpy.data.collections.new("Suit_Mechanism"); bpy.context.scene.collection.children.link(mc); su=bpy.data.objects["Suit"]
Vs=[];Fs=[]
for o in ("Suit","Suit_Rubber"):
    d=bpy.data.objects[o].data; k=len(Vs); Vs+=[v.co.copy() for v in d.vertices]; Fs+=[tuple(k+i for i in p.vertices) for p in d.polygons]
BV=BVHTree.FromPolygons(Vs,Fs); head=lambda b: AR.data.bones[b].head_local.copy(); mir=lambda v,s: Vector((v[0]*s,v[1],v[2]))
def hit(o,d): q=BV.ray_cast(Vector(o),Vector(d).normalized()); return (q[0],q[1] if q[1].dot(Vector(d))<0 else -q[1]) if q[0] else (None,None)
def solid(name,tint,rough,metal,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; return build(name,tint,rough,metal,**k)[0]
M_AN=solid("Actuator_Anodized",(.055,.058,.064),.34,1.,wear=.55,grime=.5,dust=.12,scr=.35,bare=(.55,.54,.52,1),surf="cast",maps=0.)
M_TI=solid("Actuator_Steel",(.40,.39,.375),.27,1.,wear=.3,grime=.55,dust=.08,scr=.4,bare=(.62,.61,.60,1),surf="cast",maps=0.,aniso=.4)
M_CH=bpy.data.materials["Chrome_Piston"]; M_FA=M_TI; M_HO=solid("Hose_Braided",(.022,.022,.024),.6,.0,wear=.0,grime=.35,dust=.15,scr=.0,surf="rubber",maps=0.); M_OR=solid("Connector_Orange",(.50,.105,.012),.42,.0,wear=.35,grime=.45,dust=.1,scr=.2,surf="paint",maps=0.)
def lathe(rows,n=48,cap=True):  # rows: (radius, height along Y)
    v=[];f=[]
    for r,y in rows: v+=[(r*math.cos(2*math.pi*i/n),y,r*math.sin(2*math.pi*i/n)) for i in range(n)]
    for k in range(len(rows)-1):
        for i in range(n): j=(i+1)%n; f.append((k*n+i,(k+1)*n+i,(k+1)*n+j,k*n+j))
    if cap: f+=[tuple(range(n)),tuple(reversed(range((len(rows)-1)*n,len(rows)*n)))]
    return v,f
def box(cx,cy,cz,sx,sy,sz,rot=0.):
    v=[(x*sx/2,y*sy/2,z*sz/2) for x in(-1,1) for y in(-1,1) for z in(-1,1)]; c,s=math.cos(rot),math.sin(rot)
    v=[(a+0,b+cy,d) for a,b,d in v]; v=[((a+cx)*c-(d+cz)*s,b,(a+cx)*s+(d+cz)*c) for a,b,d in v]; return v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
def join(parts):  # (verts, faces, material slot)
    v=[];f=[];m=[]
    for a,b,k in parts: o=len(v); v+=a; f+=[tuple(o+i for i in q) for q in b]; m+=[k]*len(b)
    return v,f,m
def obj(name,parts,mats,bone,mw,bev=.0005):
    v,f,m=join(parts); me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); [me.materials.append(x) for x in mats]; me.polygons.foreach_set("material_index",m); me.update(); me.shade_smooth(); o=bpy.data.objects.new(name,me); mc.objects.link(o)
    me.uv_layers.new(name="UVMap"); o.add_rest_position_attribute=True
    b=o.modifiers.new("Edge_Bevel","BEVEL"); b.limit_method="ANGLE"; b.angle_limit=math.radians(35); b.width=bev; b.segments=2; o.modifiers.new("Weighted_Normal","WEIGHTED_NORMAL").keep_sharp=False
    if bone: ride(o,bone,mw)
    else: o.matrix_world=mw
    return o
def ride(o,bone,mw): o.parent=AR; o.parent_type="BONE"; o.parent_bone=bone; bpy.context.view_layer.update(); o.matrix_world=mw
def frame(p,y,x=None):
    y=Vector(y).normalized(); x=Vector(x) if x is not None else y.orthogonal(); x=(x-y*x.dot(y)).normalized(); z=x.cross(y); return Matrix.Translation(p)@Matrix((x,y,z)).transposed().to_4x4()
def rotary(name,bone,c,axis,R,T,fins=30,bolts=10):
    """A frameless motor with a strain wave gear: finned stator ring, output flange with its bolt circle, encoder cap."""
    P=[(*lathe([(R*.90,-T*.9),(R*.90,0),(R,0),(R,T*.10),(R*.955,T*.13),(R*.955,T*.52),(R,T*.55),(R,T*.68),(R*.93,T*.78)],64),0),(*lathe([(R*.80,T*.70),(R*.80,T*.92),(R*.77,T*.96),(R*.50,T*.96),(R*.47,T*.90),(R*.44,T*.90)],64),1),(*lathe([(R*.40,T*.85),(R*.40,T*1.08),(R*.36,T*1.16),(R*.14,T*1.16),(R*.12,T*1.10)],40),0)]
    for i in range(fins): P.append((*box(R*.975,T*.325,0,R*.075,T*.38,R*.055,2*math.pi*i/fins),0))
    for i in range(bolts):
        a=2*math.pi*(i+.5)/bolts; v,f=lathe([(R*.055,T*.90),(R*.055,T*1.06),(R*.045,T*1.09),(R*.026,T*1.09),(R*.022,T*1.02)],10); P.append(([(x+R*.635*math.cos(a),y,z+R*.635*math.sin(a)) for x,y,z in v],f,1))
    return obj(name,P,[M_AN,M_TI],bone,frame(c,axis),.0004)
def clevis(name,bone,p,base,pin,w,r):
    """Two ears and a pin; the foot reaches down to the armour."""
    d=(Vector(base)-Vector(p)); h=max(d.length,.006); mw=frame(p,-d,pin); P=[]
    for s in(-1,1):
        v,f=lathe([(r,-w*.16),(r,w*.16)],24); P.append(([(y+s*w*.62,x,z) for x,y,z in v],[tuple(reversed(q)) for q in f],0)); P.append((*box(s*w*.62,-h/2,0,w*.32,h,r*1.5),0))
    v,f=lathe([(r*.52,-w*.95),(r*.52,w*.95)],20); P.append(([(y,x,z) for x,y,z in v],[tuple(reversed(q)) for q in f],1)); P.append((*box(0,-h+.0005,0,w*2.0,.0035,r*2.6),0)); return obj(name,P,[M_AN,M_TI],bone,mw,.0004)
def linear(name,ba,A,na,bb,Bp,nb,pin,r,motor=False,split=.40,ins=.62,clev=False,rk=.56):
    """Ball screw actuator: housing on one segment, chrome rod on the other, each aimed at the other's pin, so it extends as the joint moves."""
    A,Bp=Vector(A),Vector(Bp); L=(Bp-A).length; em=[]
    for t,b,p in(("A",ba,A),("B",bb,Bp)): e=bpy.data.objects.new(f"{name}_pin{t}",None); e.empty_display_size=.006; mc.objects.link(e); ride(e,b,Matrix.Translation(p)); em.append(e)
    h=split*L; P=[(*lathe([(r*.55,-r*.6),(r*.75,-r*.3),(r*.75,r*.9),(r*1.12,r*1.1),(r*1.12,r*1.9),(r,r*2.1),(r,h*.52),(r*1.07,h*.54),(r*1.07,h*.60),(r,h*.62),(r,h-r*1.3),(r*1.14,h-r*1.15),(r*1.14,h-r*.25),(r*.95,h),(r*.66,h)],40),0),(*lathe([(r*.70,h-.0004),(r*.70,h+r*.22),(r*.55,h+r*.30)],32),2)]
    if motor:  # the motor lies beside the screw, a belt case joins them at the foot
        x0=r*1.95; v,f=lathe([(r*.82,r*1.0),(r*.82,h*.60),(r*.74,h*.63),(r*.30,h*.63)],32); P.append(([(a+x0,b,c) for a,b,c in v],f,1)); P.append((*box(x0*.5,r*1.45,0,x0+r*1.5,r*1.0,r*1.75),0))
        for k in range(5): v,f=lathe([(r*.90,h*(.20+.07*k)),(r*.90,h*(.225+.07*k))],32); P.append(([(a+x0,b,c) for a,b,c in v],f,0))
    s=obj(name+"_housing",P,[M_AN,M_TI,M_HO],ba,frame(A,Bp-A,pin),.0004); rl=L*(1-split)+L*split*ins
    q=obj(name+"_rod",[(*lathe([(r*rk,rl),(r*rk,r*1.25),(r*.70,r*1.1),(r*.70,-r*.5),(r*.5,-r*.6)],32),0),(*lathe([(r*.74,r*.4),(r*.74,r*1.0)],6),1)],[M_CH,M_TI],bb,frame(Bp,A-Bp,pin),.0003)
    for o,t in((s,em[1]),(q,em[0])): c=o.constraints.new("DAMPED_TRACK"); c.target=t; c.track_axis="TRACK_Y"
    if not clev: return s
    clevis(name+"_clevisA",ba,A,na,pin,r*1.25,r*.85); clevis(name+"_clevisB",bb,Bp,nb,pin,r*1.15,r*.8); return s
def cable(name,pts,r,ba,bb,ends=True):
    """Power cable: a tube along a spline, weighted from one bone to the other."""
    c=[Vector(p) for p in pts]; c=[c[0]*2-c[1]]+c+[c[-1]*2-c[-2]]; path=[]
    for i in range(1,len(c)-2):
        for k in range(10): t=k/10; path.append(.5*((2*c[i])+(c[i+1]-c[i-1])*t+(2*c[i-1]-5*c[i]+4*c[i+1]-c[i+2])*t*t+(3*c[i]-c[i-1]-3*c[i+1]+c[i+2])*t**3))
    path.append(c[-2]); n=14; v=[];f=[];m=[]; u=(path[1]-path[0]).orthogonal().normalized(); N=len(path)
    for i,p in enumerate(path):
        t=(path[min(i+1,N-1)]-path[max(i-1,0)]).normalized(); u=(u-t*u.dot(t)).normalized(); w=t.cross(u); rr=r*(1.45 if ends and (i<3 or i>N-4) else 1)
        v+=[p+(u*math.cos(2*math.pi*k/n)+w*math.sin(2*math.pi*k/n))*rr for k in range(n)]
    for i in range(N-1):
        for k in range(n): f.append((i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k)); m.append(1 if ends and (i<2 or i>N-4) else 0)
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.materials.append(M_HO); me.materials.append(M_OR); me.polygons.foreach_set("material_index",m); me.shade_smooth(); me.uv_layers.new(name="UVMap"); o=bpy.data.objects.new(name,me); mc.objects.link(o); o.add_rest_position_attribute=True; o.parent=AR
    ga=o.vertex_groups.new(name=ba); gb=o.vertex_groups.new(name=bb) if bb!=ba else None
    for i in range(N):
        t=i/(N-1); t=t*t*(3-2*t); ix=list(range(i*n,i*n+n)); ga.add(ix,1-t if gb else 1.,"REPLACE"); gb and gb.add(ix,t,"REPLACE")
    o.modifiers.new("Armature","ARMATURE").object=AR; return o
exec(open("mech.py").read())
