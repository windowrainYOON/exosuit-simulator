# Stage 2 + 3: materials by function and light weathering. The baked maps stay connected; everything procedural is laid over them.
import bpy, math, os, numpy as np
from mathutils import Vector
D=os.path.expanduser("~/Developer/suit-blender/"); bpy.ops.wm.open_mainfile(filepath=D+"suit_cinematic.blend")
IM={k:next(i for i in bpy.data.images if i.name.split(".")[0]==k) for k in("col","orm","nor")}
class B:  # small node builder
    def __init__(s,nt): s.nt=nt; s.x=0
    def n(s,t,**k):
        q=s.nt.nodes.new(t); s.x+=1; q.location=(-2400+(s.x%14)*175,600-(s.x//14)*260)
        for a,b in k.items(): setattr(q,a,b)
        return q
    def put(s,sock,v):
        if isinstance(v,bpy.types.NodeSocket): s.nt.links.new(v,sock)
        else: sock.default_value=v
    def m(s,op,a,b=0.,c=None,cl=False):
        q=s.n("ShaderNodeMath",operation=op,use_clamp=cl); s.put(q.inputs[0],a); s.put(q.inputs[1],b)
        if c is not None: s.put(q.inputs[2],c)
        return q.outputs[0]
    def ss(s,v,a,b,lo=0.,hi=1.):
        q=s.n("ShaderNodeMapRange",interpolation_type="SMOOTHSTEP"); s.put(q.inputs[0],v)
        for i,x in enumerate((a,b,lo,hi)): q.inputs[i+1].default_value=x
        return q.outputs[0]
    def mix(s,f,a,b,mode="MIX"):
        q=s.n("ShaderNodeMix",data_type="RGBA",blend_type=mode); s.put(q.inputs[0],f); r=[i for i in q.inputs if i.type=="RGBA"]; s.put(r[0],a); s.put(r[1],b); return [o for o in q.outputs if o.type=="RGBA"][0]
    def mf(s,f,a,b): q=s.n("ShaderNodeMix",data_type="FLOAT"); s.put(q.inputs[0],f); s.put(q.inputs[2],a); s.put(q.inputs[3],b); return q.outputs[0]
    def noise(s,v,sc,det=4.,ro=.55,dist=0.): q=s.n("ShaderNodeTexNoise"); s.put(q.inputs["Vector"],v); q.inputs["Scale"].default_value=sc; q.inputs["Detail"].default_value=det; q.inputs["Roughness"].default_value=ro; q.inputs["Distortion"].default_value=dist; return q.outputs[0]
    def mapv(s,v,sc,rot=(0,0,0)): q=s.n("ShaderNodeMapping"); s.put(q.inputs[0],v); q.inputs["Scale"].default_value=sc; q.inputs["Rotation"].default_value=rot; return q.outputs[0]
def group():
    """Weathering, lightly worn. In: base, roughness, metal, amounts. Out: the same, worn, plus a height for the bump."""
    g=bpy.data.node_groups.new("Light_Weathering","ShaderNodeTree"); I=g.interface
    for n,t,d in(("Base","NodeSocketColor",None),("Roughness","NodeSocketFloat",.4),("Metallic","NodeSocketFloat",0.),("Bare Metal","NodeSocketColor",None),("Edge Wear","NodeSocketFloat",.5),("Grime","NodeSocketFloat",.5),("Dust","NodeSocketFloat",.3),("Scratches","NodeSocketFloat",.4),("Baked AO","NodeSocketFloat",1.)):
        q=I.new_socket(n,in_out="INPUT",socket_type=t); 
        if d is not None: q.default_value=d
    for n,t in(("Base","NodeSocketColor"),("Roughness","NodeSocketFloat"),("Metallic","NodeSocketFloat"),("Height","NodeSocketFloat"),("Clean","NodeSocketFloat")): I.new_socket(n,in_out="OUTPUT",socket_type=t)
    b=B(g); gi=b.n("NodeGroupInput").outputs; go=b.n("NodeGroupOutput").inputs
    pos=b.n("ShaderNodeAttribute",attribute_name="rest_position").outputs["Vector"]; geo=b.n("ShaderNodeNewGeometry")
    big,mid,fine=b.noise(pos,5.,5.),b.noise(pos,38.,6.,.65),b.noise(pos,240.,4.,.6)
    ao=b.n("ShaderNodeAmbientOcclusion",samples=12); ao.inputs["Distance"].default_value=.028; cav=b.m("SUBTRACT",1.,ao.outputs["AO"])
    bv=b.n("ShaderNodeBevel",samples=6); bv.inputs["Radius"].default_value=.0032; dp=b.n("ShaderNodeVectorMath",operation="DOT_PRODUCT"); b.put(dp.inputs[0],bv.outputs[0]); b.put(dp.inputs[1],geo.outputs["Normal"]); cv=b.m("MULTIPLY",b.m("SUBTRACT",1.,dp.outputs["Value"]),b.ss(ao.outputs["AO"],.55,.85))
    edge=b.ss(b.m("ADD",cv,b.m("MULTIPLY",b.m("SUBTRACT",mid,.5),.16)),.035,.075); pt=None
    edge=b.m("MULTIPLY",edge,b.ss(big,.34,.52)); chips=b.m("MULTIPLY",b.ss(b.noise(pos,95.,3.,.5,.4),.735,.755),b.ss(big,.52,.66))
    wear=b.m("MULTIPLY",b.m("MAXIMUM",edge,b.m("MULTIPLY",chips,.8)),gi["Edge Wear"],cl=True)
    # hairline scratches in three directions, only here and there
    scr=None
    for k,(rot,sc) in enumerate((((.3,.2,.5),(1.,1.,34.)),((1.1,.4,-.6),(30.,1.,1.)),((-.5,.9,.2),(1.,38.,1.)))):
        q=b.ss(b.noise(b.mapv(pos,sc,rot),26.+7*k,2.,.4),.735,.75); q=b.m("MULTIPLY",q,b.ss(b.noise(pos,9.+k,2.),.54,.66)); scr=q if scr is None else b.m("MAXIMUM",scr,q)
    scr=b.m("MULTIPLY",scr,gi["Scratches"],cl=True)
    streak=b.noise(b.mapv(pos,(1.,1.,.10)),55.,3.); gr=b.m("MULTIPLY",b.m("MULTIPLY",b.ss(cav,.30,.85),b.m("ADD",.45,b.m("MULTIPLY",streak,.9))),gi["Grime"],cl=True)
    nz=b.n("ShaderNodeSeparateXYZ"); b.put(nz.inputs[0],geo.outputs["Normal"]); pz=b.n("ShaderNodeSeparateXYZ"); b.put(pz.inputs[0],pos)
    low=b.ss(pz.outputs[2],.55,.02); up=b.ss(nz.outputs[2],.35,.95); du=b.m("MULTIPLY",b.m("MULTIPLY",b.m("ADD",b.m("MULTIPLY",up,.55),b.m("MULTIPLY",low,.55)),b.ss(b.m("ADD",mid,b.m("MULTIPLY",big,.6)),.62,1.05)),gi["Dust"],cl=True)
    c=b.mix(b.m("MULTIPLY",b.ss(big,.42,.72),.30),gi["Base"],(.42,.40,.37,1),"MULTIPLY")
    c=b.mix(b.m("MULTIPLY",scr,.35),c,(.62,.62,.62,1)); c=b.mix(wear,c,gi["Bare Metal"]); c=b.mix(gr,c,(.030,.026,.021,1)); c=b.mix(du,c,(.30,.265,.215,1)); b.put(go["Base"],c)
    r=b.m("ADD",gi["Roughness"],b.m("ADD",b.m("MULTIPLY",b.m("SUBTRACT",mid,.5),.34),b.m("MULTIPLY",b.m("SUBTRACT",big,.5),.30))); r=b.m("ADD",r,b.m("MULTIPLY",scr,.14)); r=b.mf(wear,r,.30); r=b.mf(gr,r,.78); r=b.mf(du,r,.85); b.put(go["Roughness"],b.m("MINIMUM",b.m("MAXIMUM",r,.06),1.))
    m=b.mf(wear,gi["Metallic"],1.); m=b.mf(b.m("MAXIMUM",gr,du),m,0.); b.put(go["Metallic"],m)
    b.put(go["Height"],b.m("ADD",b.m("MULTIPLY",wear,-.00006),b.m("ADD",b.m("MULTIPLY",scr,-.00002),b.m("MULTIPLY",b.m("ADD",gr,du),b.m("MULTIPLY",fine,.00003))))); b.put(go["Clean"],b.m("SUBTRACT",1.,b.m("MAXIMUM",wear,b.m("MAXIMUM",gr,du)),cl=True)); return g
G=group()
GROOVE={"Armor_Paint_Light":1.}  # panel lines: the baked line thresholded to a clean edge, cut in by the bump instead of the soft baked normal
def build(name,tint,rough,metal,wear,grime,dust,scr,bare=(.56,.55,.53,1),coat=0.,coat_r=.08,surf="paint",maps=.75,spec=.5,aniso=0.):
    m=bpy.data.materials[name]; nt=m.node_tree; nt.nodes.clear(); b=B(nt); out=b.n("ShaderNodeOutputMaterial"); p=b.n("ShaderNodeBsdfPrincipled"); b.put(out.inputs[0],p.outputs[0])
    uv=b.n("ShaderNodeUVMap",uv_map="UVMap").outputs[0]; T={}
    for k in IM: t=b.n("ShaderNodeTexImage",image=IM[k],interpolation="Cubic"); b.put(t.inputs[0],uv); T[k]=t.outputs[0]
    sp=b.n("ShaderNodeSeparateColor"); b.put(sp.inputs[0],T["orm"]); pos=b.n("ShaderNodeAttribute",attribute_name="rest_position").outputs["Vector"]
    # the baked colour carries panel lines and tone; the pigment comes from here
    bw=b.n("ShaderNodeRGBToBW"); b.put(bw.inputs[0],T["col"]); ref={"Armor_Paint_Light":.62,"Armor_Paint_Dark":.054,"Armor_Paint_Grey":.31,"Frame_BareMetal":.12,"Rubber_Cable":.022,"Fastener_Steel":.02,"Chrome_Piston":.42}.get(name,.3)
    rel=b.m("MINIMUM",b.m("DIVIDE",bw.outputs[0],ref),1.12); rel0=rel; line=b.m("MULTIPLY",b.ss(rel,.62,.50),GROOVE.get(name,0.)); rel=b.mf(maps,1.,b.m("MAXIMUM",rel,.72)) if name in GROOVE else b.mf(maps,1.,rel); sc=b.n("ShaderNodeVectorMath",operation="SCALE"); sc.inputs[0].default_value=tint; b.put(sc.inputs["Scale"],rel); base=sc.outputs[0]
    ro=b.m("ADD",rough,b.m("MULTIPLY",b.m("SUBTRACT",sp.outputs[1],.38),.35)); w=b.n("ShaderNodeGroup"); w.node_tree=G
    for k,v in(("Base",base),("Roughness",ro),("Metallic",metal),("Bare Metal",bare),("Edge Wear",wear),("Grime",grime),("Dust",dust),("Scratches",scr),("Baked AO",sp.outputs[0])): b.put(w.inputs[k],v)
    b.put(p.inputs["Base Color"],b.mix(line,w.outputs["Base"],(.012,.012,.013,1))); b.put(p.inputs["Roughness"],w.outputs["Roughness"]); b.put(p.inputs["Metallic"],w.outputs["Metallic"]); p.inputs["Specular IOR Level"].default_value=spec
    if coat: b.put(p.inputs["Coat Weight"],b.m("MULTIPLY",w.outputs["Clean"],coat)); p.inputs["Coat Roughness"].default_value=coat_r; p.inputs["Coat IOR"].default_value=1.5
    nm=b.n("ShaderNodeNormalMap",uv_map="UVMap"); b.put(nm.inputs["Color"],T["nor"]); nm.inputs["Strength"].default_value=.35 if name in GROOVE else .8
    if surf=="paint":   h=b.m("ADD",b.m("MULTIPLY",b.noise(pos,420.,2.,.5),.000016),b.m("MULTIPLY",b.noise(pos,1500.,2.,.6),.000005))                       # orange peel and pigment grain
    elif surf=="cast":  h=b.m("ADD",b.m("MULTIPLY",b.noise(pos,900.,3.,.7),.000022),b.m("MULTIPLY",b.noise(b.mapv(pos,(1.,12.,1.)),500.,2.),.000010))          # machined, slightly grained
    elif surf=="rubber":
        wv=b.n("ShaderNodeTexVoronoi",feature="F1"); b.put(wv.inputs["Vector"],pos); wv.inputs["Scale"].default_value=520.; wv.inputs["Randomness"].default_value=.25; h=b.m("ADD",b.m("MULTIPLY",wv.outputs[0],-.00010),b.m("MULTIPLY",b.noise(pos,700.,3.),.00003))
    else: h=b.m("MULTIPLY",b.noise(pos,300.,2.),.000002)
    bp=b.n("ShaderNodeBump"); bp.inputs["Strength"].default_value=1.; bp.inputs["Distance"].default_value=1.; b.put(bp.inputs["Height"],b.m("ADD",b.m("ADD",h,w.outputs["Height"]),b.m("MULTIPLY",b.ss(rel0,.80,.50) if name in GROOVE else 0.,-.0007))); b.put(bp.inputs["Normal"],nm.outputs[0]); b.put(p.inputs["Normal"],bp.outputs[0])
    if coat: b.put(p.inputs["Coat Normal"],nm.outputs[0])
    if aniso: p.inputs["Anisotropic"].default_value=aniso
    return m,b,p
build("Armor_Paint_Light",(.40,.402,.392),.43,.0,.95,.9,.6,.8,coat=.12,coat_r=.22)
build("Armor_Paint_Dark",(.030,.033,.038),.42,.0,.85,.6,.5,.6,coat=.25,coat_r=.16)
build("Armor_Paint_Grey",(.17,.18,.19),.38,.0,.8,.7,.45,.6,coat=.3,coat_r=.14)
build("Frame_BareMetal",(.30,.30,.305),.34,1.,.5,.8,.3,.5,bare=(.62,.61,.60,1),surf="cast",aniso=.35)
build("Fastener_Steel",(.36,.355,.345),.30,1.,.4,.55,.1,.2,bare=(.6,.6,.58,1),surf="cast",maps=.35)
build("Chrome_Piston",(.80,.80,.81),.07,1.,.0,.25,.0,.12,surf="smooth",maps=0.)
build("Rubber_Cable",(.018,.018,.019),.72,.0,.0,.40,.30,.0,surf="rubber",maps=.6,spec=.35)
# optics: dark glass over a faint, deep light
def optics():
    m=bpy.data.materials["Optics_Glass"]; nt=m.node_tree; nt.nodes.clear(); b=B(nt); out=b.n("ShaderNodeOutputMaterial"); p=b.n("ShaderNodeBsdfPrincipled"); b.put(out.inputs[0],p.outputs[0]); pos=b.n("ShaderNodeAttribute",attribute_name="rest_position").outputs["Vector"]
    p.inputs["Base Color"].default_value=(.004,.005,.007,1); p.inputs["Roughness"].default_value=.32; s=b.n("ShaderNodeSeparateXYZ"); b.put(s.inputs[0],pos); ax=b.m("ABSOLUTE",s.outputs[0]); v=b.n("ShaderNodeCombineXYZ"); b.put(v.inputs[0],b.m("SUBTRACT",ax,EYE[0])); b.put(v.inputs[1],b.m("MULTIPLY",b.m("SUBTRACT",s.outputs[2],EYE[2]),1.35)); l=b.n("ShaderNodeVectorMath",operation="LENGTH"); b.put(l.inputs[0],v.outputs[0]); r=l.outputs["Value"]
    ring=b.m("ADD",b.ss(b.m("ABSOLUTE",b.m("SUBTRACT",r,.0105)),.0014,.0004),b.m("ADD",b.m("MULTIPLY",b.ss(r,.0050,.0015),1.6),b.m("MULTIPLY",b.ss(r,.030,.004),.10))); hx=b.n("ShaderNodeTexVoronoi",feature="DISTANCE_TO_EDGE"); b.put(hx.inputs["Vector"],pos); hx.inputs["Scale"].default_value=620.; hx.inputs["Randomness"].default_value=0.
    e=b.m("MULTIPLY",ring,b.ss(hx.outputs[0],.02,.12,.35,1.)); p.inputs["Emission Color"].default_value=(.42,.78,1.,1); p.inputs["Emission Strength"].default_value=0.   # not eyes: plain dark openings, no light
    g=bpy.data.materials.new("Optics_Cover"); g.use_nodes=True; q=[x for x in g.node_tree.nodes if x.type=="BSDF_PRINCIPLED"][0]; q.inputs["Base Color"].default_value=(.10,.13,.16,1); q.inputs["Roughness"].default_value=.03; q.inputs["IOR"].default_value=1.52; q.inputs["Transmission Weight"].default_value=1.; q.inputs["Coat Weight"].default_value=1.; q.inputs["Coat Roughness"].default_value=.02; return g
op=bpy.data.objects["Suit_Optics"]; dg=bpy.context.evaluated_depsgraph_get(); s=bpy.context.scene; hit=[]
for x in(-1,1):
    for zz in(1.585,1.6,1.615,1.63):
        for xx in(.045,.055,.065,.075):
            ok,loc,n,i,o,_=s.ray_cast(dg,Vector((x*xx,-1,zz)),Vector((0,1,0)))
            if ok and o.name=="Suit_Optics": hit.append((abs(loc.x),loc.y,loc.z))
print("EYE seen",len(hit),np.mean(hit,axis=0) if hit else None); EYE=np.mean(hit,axis=0) if hit else (.058,-.12,1.61); cover=optics()
gl=op.copy(); gl.data=op.data.copy(); gl.name="Suit_Optics_Cover"; op.users_collection[0].objects.link(gl); gl.data.materials.clear(); gl.data.materials.append(cover)
import bmesh; bm=bmesh.new(); bm.from_mesh(gl.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if not(f.calc_center_median().y<-.055 and 1.55<f.calc_center_median().z<1.68)],context="FACES"); [bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),plane_co=(sx*.046,0,0),plane_no=(sx,0,0),clear_inner=False) for sx in(-1,1)]; bmesh.ops.delete(bm,geom=[f for f in bm.faces if abs(f.calc_center_median().x)<.046],context="FACES"); bm.to_mesh(gl.data); bm.free(); gl.data.polygons.foreach_set("material_index",[0]*len(gl.data.polygons))
dm=gl.modifiers.new("Gap","DISPLACE"); dm.strength=.0014; dm.mid_level=0.; gl.modifiers.move(len(gl.modifiers)-1,1); sd=gl.modifiers.new("Glass_Thickness","SOLIDIFY"); sd.thickness=.0012; gl.modifiers.move(len(gl.modifiers)-1,2)
# palm thrusters: dark steel cup, a faint glow in the middle
m,b,p=build("Thruster_Emission",(.10,.10,.105),.38,1.,.3,.5,.0,.2,surf="cast",maps=.3); th=bpy.data.objects["Suit_Thrusters"]; P=np.array([v.co for v in th.data.vertices]); print("THR",P.min(0),P.max(0)); c=P[P[:,0]>0].mean(0)
pos=b.n("ShaderNodeAttribute",attribute_name="rest_position").outputs["Vector"]; ab=b.n("ShaderNodeVectorMath",operation="MULTIPLY"); b.put(ab.inputs[0],pos); ab.inputs[1].default_value=(1,1,1); s3=b.n("ShaderNodeSeparateXYZ"); b.put(s3.inputs[0],pos); cv=b.n("ShaderNodeCombineXYZ"); b.put(cv.inputs[0],b.m("SUBTRACT",b.m("ABSOLUTE",s3.outputs[0]),float(c[0]))); b.put(cv.inputs[1],b.m("SUBTRACT",s3.outputs[1],float(c[1]))); b.put(cv.inputs[2],b.m("SUBTRACT",s3.outputs[2],float(c[2]))); ln=b.n("ShaderNodeVectorMath",operation="LENGTH"); b.put(ln.inputs[0],cv.outputs[0]); p.inputs["Emission Color"].default_value=(.45,.75,1.,1); b.put(p.inputs["Emission Strength"],b.ss(ln.outputs["Value"],.0085,.003,0.,3.))
os.chdir(D+"work"); exec(open("c3.py").read())
bpy.ops.wm.save_as_mainfile(filepath=D+"suit_cinematic.blend"); print("OK2",[m.name for m in bpy.data.materials])
