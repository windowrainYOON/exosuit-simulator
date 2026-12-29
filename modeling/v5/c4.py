# Stage 4: studio, cameras, Cycles.  blender -b in.blend --python c4.py -- out.blend prefix percent spp shots
import bpy,math,sys,os
from mathutils import Vector,Matrix
a=sys.argv[sys.argv.index("--")+1:]; sc=bpy.context.scene; D=bpy.data; W=os.path.expanduser("~/Developer/suit-blender/work/")
for o in D.objects:
    if o.type=="LIGHT": o.hide_render=True; o.hide_viewport=True
C=D.collections.new("Studio_Lighting"); sc.collection.children.link(C); A=D.objects["Armature"]
dg=bpy.context.evaluated_depsgraph_get(); z0=min((D.objects["Suit"].evaluated_get(dg).matrix_world@Vector(c)).z for c in D.objects["Suit"].evaluated_get(dg).bound_box); print("FLOOR",z0)
def aim(o,p,t): o.location=p; o.rotation_euler=(Vector(t)-Vector(p)).to_track_quat("-Z","Y").to_euler()
# seamless backdrop
RG=D.objects.new("Light_Rig",None); RG.empty_display_size=.4; C.objects.link(RG)
v=[];f=[];pr=[(-6,0),(1.6,0)]+[(1.6+1.6*math.sin(t*math.pi/16),1.6-1.6*math.cos(t*math.pi/16)) for t in range(1,9)]+[(3.2,7)]
for y,z in pr: v+=[(-7,y,z+z0-.001),(7,y,z+z0-.001)]
for i in range(len(pr)-1): f.append((2*i,2*i+1,2*i+3,2*i+2))
me=D.meshes.new("Backdrop"); me.from_pydata(v,[],f); me.shade_smooth(); bd=D.objects.new("Backdrop",me); C.objects.link(bd); bd.parent=RG
m=D.materials.new("Backdrop_Dark"); m.use_nodes=True; nt=m.node_tree; b=[n for n in nt.nodes if n.type=="BSDF_PRINCIPLED"][0]; b.inputs["Base Color"].default_value=(.022,.025,.030,1)
nz=nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value=2.2; nz.inputs["Detail"].default_value=8; mr=nt.nodes.new("ShaderNodeMapRange"); mr.inputs[3].default_value=.24; mr.inputs[4].default_value=.48; tc=nt.nodes.new("ShaderNodeTexCoord"); nt.links.new(tc.outputs["Object"],nz.inputs["Vector"]); nt.links.new(nz.outputs[0],mr.inputs[0]); nt.links.new(mr.outputs[0],b.inputs["Roughness"]); me.materials.append(m)
def L(n,p,t,e,sx,sy,c,spread=180):
    l=D.lights.new(n,"AREA"); l.shape="RECTANGLE"; l.size=sx; l.size_y=sy; l.energy=e; l.color=c; l.spread=math.radians(spread); o=D.objects.new(n,l); C.objects.link(o); o.parent=RG; aim(o,p,t); return o
L("Key_Softbox",(2.3,-1.9,2.7),(0,0,1.15),46,.7,1.4,(1,.95,.88),110)
L("Rim_Cool",(-1.7,1.5,1.8),(0,0,1.15),105,.22,2.0,(.60,.79,1),75)
L("Rim_Warm",(1.9,1.35,1.6),(0,0,1.15),62,.20,2.0,(1,.84,.66),75)
L("Top_Strip",(0,.5,3.2),(0,0,1.4),24,1.4,.3,(.92,.96,1),90)
L("Fill",(-2.8,-2.0,1.1),(0,0,1.0),4.5,1.6,2.2,(.70,.84,1))
L("Back_Glow",(0,1.6,.30),(0,3.2,1.7),20,2.2,.25,(.36,.56,.85),130)
w=sc.world; w.use_nodes=True; bg=[x for x in w.node_tree.nodes if x.type=="BACKGROUND"][0]; [w.node_tree.links.remove(l) for l in list(bg.inputs[0].links)]; bg.inputs[0].default_value=(.03,.036,.045,1); bg.inputs[1].default_value=.35
# the openings in the cheeks are not eyes: no glass, no light, matt black
g=D.objects.get("Suit_Optics_Cover"); g and D.objects.remove(g)
q=[n for n in D.materials["Optics_Glass"].node_tree.nodes if n.type=="BSDF_PRINCIPLED"][0]; q.inputs["Roughness"].default_value=.85; q.inputs["Specular IOR Level"].default_value=.12; q.inputs["Coat Weight"].default_value=0.; q.inputs["Emission Strength"].default_value=0.
# standing pose: kept as its own action, the rest pose of the rig is untouched
A.data.pose_position="POSE"
def turn(bn,ax,deg):
    p=A.pose.bones[bn]; h=p.matrix.translation.copy(); p.matrix=Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,ax)@Matrix.Translation(-h)@p.matrix; bpy.context.view_layer.update()
if A.animation_data: A.animation_data.action=None
for bn,ax,g in (("chest","Z",5),("head","Z",14),("head","X",-9),("upper_arm_l","Y",5),("upper_arm_r","Y",-5),("upper_arm_l","X",-6),("forearm_l","X",-22),("upper_arm_r","X",5),("forearm_r","X",-14)): turn(bn,ax,g)
A.animation_data_create(); A.animation_data.action=D.actions.new("Hero_Stance")
for p in A.pose.bones: p.keyframe_insert("rotation_quaternion" if p.rotation_mode=="QUATERNION" else "rotation_euler",frame=1); p.keyframe_insert("location",frame=1)
S=dict(full=((1.75,-5.2,.80),(0,0,.90),(1200,1700),98,5.6),close=((.80,-2.05,1.62),(.03,0,1.40),(1400,1500),90,2.8),back=((-1.25,2.35,1.55),(0,.02,1.18),(1300,1500),75,4.0),knee=((1.35,.80,.62),(.16,.02,.60),(1200,1500),75,4.0))
for k,(p,t,r,ln,fs) in S.items():
    c=D.cameras.new("Cam_"+k); o=D.objects.new("Cam_"+k,c); C.objects.link(o); aim(o,p,t); c.lens=ln; c.dof.use_dof=True; c.dof.aperture_fstop=fs; c.dof.focus_distance=(Vector(t)-Vector(p)).length-(.12 if k!="full" else .05); c["res"]=r
sc.render.engine="CYCLES"; pf=bpy.context.preferences.addons["cycles"].preferences; pf.compute_device_type="METAL"; pf.get_devices(); [setattr(d,"use",True) for d in pf.devices]; sc.cycles.device="GPU"; sc.cycles.samples=int(a[3]); sc.cycles.use_adaptive_sampling=True; sc.cycles.adaptive_threshold=.015; sc.cycles.use_denoising=True; sc.view_settings.view_transform="AgX"; sc.view_settings.look="AgX - High Contrast"; sc.view_settings.exposure=0
f0=math.atan2(-5.2,1.75)
for i,(k,(p,t,rr,ln,fs)) in enumerate(S.items()):
    RG.rotation_euler=(0,0,math.atan2(p[1],p[0])-f0); RG.keyframe_insert("rotation_euler",frame=i+1); mk=sc.timeline_markers.new(k,frame=i+1); mk.camera=D.objects["Cam_"+k]
    for q in A.pose.bones: q.keyframe_insert("rotation_quaternion" if q.rotation_mode=="QUATERNION" else "rotation_euler",frame=i+1)
sc.frame_start=1; sc.frame_end=len(S)
sc.camera=D.objects["Cam_full"]; sc.render.resolution_x,sc.render.resolution_y=S["full"][2]; sc.render.resolution_percentage=100; sc.frame_set(1)
if a[0]!="-": bpy.ops.wm.save_as_mainfile(filepath=a[0],copy=True)
for k in a[4].split(","):
    sc.frame_set(1+list(S).index(k)); sc.camera=D.objects["Cam_"+k]; sc.render.resolution_x,sc.render.resolution_y=S[k][2]; sc.render.resolution_percentage=int(a[2]); sc.render.image_settings.file_format="JPEG"; sc.render.image_settings.quality=93; sc.render.filepath=W+a[1]+"_"+k+".jpg"; bpy.ops.render.render(write_still=True); print("DONE",k)
