# Stage 1: backup, split by function, non-destructive edge finish. Source suit_v4.blend is only read.
import bpy, bmesh, math, os, numpy as np
from mathutils import Vector
from collections import defaultdict
D=os.path.expanduser("~/Developer/suit-blender/"); bpy.ops.wm.open_mainfile(filepath=D+"suit_v4.blend")
sc=bpy.context.scene; su=bpy.data.objects["Suit"]; ar=bpy.data.objects["Armature"]
bc=bpy.data.collections.new("Suit_Backup"); sc.collection.children.link(bc)
ab=ar.copy(); ab.data=ar.data.copy(); ab.name="Armature_Backup"; sb=su.copy(); sb.data=su.data.copy(); sb.name="Suit_Backup_Mesh"; bc.objects.link(ab); bc.objects.link(sb); sb.parent=ab
for m in sb.modifiers:
    if m.type=="ARMATURE": m.object=ab
sb.data.materials[0]=su.data.materials[0].copy(); sb.data.materials[0].name="Suit_Original"; sb.data.materials[0].use_fake_user=True
bc.hide_render=True; bpy.context.view_layer.layer_collection.children["Suit_Backup"].hide_viewport=True; bc.hide_viewport=True
me=su.data; nv=len(me.vertices); co=np.empty(nv*3); me.vertices.foreach_get("co",co); co=co.reshape(-1,3); tri=np.array([tuple(p.vertices) for p in me.polygons])
_,inv=np.unique(np.round(co*2e4).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); par=list(range(inv.max()+1))
def f(x):
    while par[x]!=x: par[x]=par[par[x]]; x=par[x]
    return x
for a,b,c in inv[tri]:
    a,b,c=f(a),f(b),f(c); par[b]=a; par[c]=a
isl=np.array([f(x) for x in inv[tri[:,0]]]); uv=np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get("uv",uv); uv=uv.reshape(-1,3,2).mean(1)
def img(n):
    i=next(x for x in bpy.data.images if x.name.split(".")[0]==n); w,h=i.size; a=np.empty(w*h*4,"f"); i.pixels.foreach_get(a); a=a.reshape(h,w,4); return a[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1),:3]
C,O=img("col"),img("orm"); P=co[tri]; area=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1)/2; cen=P.mean(1); lum=C.mean(1)
emp={n:np.array(bpy.data.objects[n].matrix_world.translation) for n in("thruster_foot_l","thruster_foot_r","thruster_palm_l","thruster_palm_r")}
names=["Armor_Paint_Light","Armor_Paint_Dark","Armor_Paint_Grey","Frame_BareMetal","Rubber_Cable","Optics_Glass","Chrome_Piston","Thruster_Emission","Fastener_Steel"]; cls=np.zeros(len(tri),int); stat=defaultdict(int)
wm=lambda v,w:(lambda o:v[o][np.searchsorted(np.cumsum(w[o]),w.sum()/2)])(np.argsort(v))
for k in np.unique(isl):
    q=isl==k; L=wm(lum[q],area[q]); M=wm(O[q,2],area[q]); s=np.ptp(co[tri[q]].reshape(-1,3),axis=0); c=cen[q].mean(0)
    near=min(np.linalg.norm(c-e) for e in emp.values())
    if s.max()<.0085: t=8
    elif near<.022 and s.max()<.075: t=7
    elif L<.13 and c[2]>1.5 and s.max()>.15 and q.sum()<100: t=5
    elif .06<c[2]<.14 and .12<abs(c[0])<.2 and .025<c[1]<.07 and q.sum()<130 and s.max()<.05 and L>.5 and min(s)<.02: t=6
    elif L>.62: t=0
    elif M<.32: t=4
    elif L>.47: t=2
    elif L>.21 and M<.72: t=1
    else: t=3
    if t==1 and .05<abs(c[0])<.08 and -.09<c[1]<-.06 and 1.48<c[2]<1.52: t=4
    if t in(3,6) and ((abs(c[0])<.14 and c[2]>1.385) or (1.06<c[2]<1.27 and abs(c[0])>.2 and not np.median(s)/s.max()>.85)): t=4
    cls[q]=t; stat[t]+=1
print("CLASS",{names[k]:(v,int((cls==k).sum())) for k,v in stat.items()}); print('NEAR',{n:[(int(k),round(float(np.linalg.norm(cen[isl==k].mean(0)-e))*1000),np.ptp(co[tri[isl==k]].reshape(-1,3),axis=0).round(3).tolist(),int((isl==k).sum())) for k in np.unique(isl) if np.linalg.norm(cen[isl==k].mean(0)-e)<.035] for n,e in emp.items() if n.endswith('_l')}); print('BRIGHT',[(round(float(wm(lum[isl==k],area[isl==k])),2),round(float(wm(O[isl==k,2],area[isl==k])),2),cen[isl==k].mean(0).round(2).tolist()) for k in np.unique(isl) if wm(O[isl==k,2],area[isl==k])>.85][:14]); 0 and print("LUMS",[(round(float(wm(lum[isl==k],area[isl==k])),2),round(float(wm(O[isl==k,2],area[isl==k])),2),int((isl==k).sum())) for k in np.unique(isl)[np.argsort([-area[isl==k].sum() for k in np.unique(isl)])][:28]])
base=me.materials[0]; me.materials.clear()
for n in names: m=base.copy(); m.name=n; me.materials.append(m)
me.polygons.foreach_set("material_index",cls)
np.save(D+"work/cls.npy",cls)
# Split by function: the bevel width of the plates must not be held back by 0.8 mm fastener edges, soft parts get none at all.
bpy.ops.object.select_all(action="DESELECT"); vl=bpy.context.view_layer
def split(slots,name):
    vl.objects.active=su; su.select_set(True); fl=np.isin(np.array([p.material_index for p in su.data.polygons]),slots)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_mode(type="FACE"); bpy.ops.mesh.select_all(action="DESELECT"); bpy.ops.object.mode_set(mode="OBJECT")
    su.data.polygons.foreach_set("select",fl); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.separate(type="SELECTED"); bpy.ops.object.mode_set(mode="OBJECT")
    n=[o for o in bpy.context.selected_objects if o is not su][0]; n.name=name; n.data.name=name; bpy.ops.object.select_all(action="DESELECT"); return n
fa=split([8],"Suit_Fasteners"); so=split([4],"Suit_Rubber"); op=split([5],"Suit_Optics"); th=split([7],"Suit_Thrusters")
# Outline reinforcement, only where few wide facets show against the light: helmet, shoulder caps, joint discs. Curved split, UV and weights interpolated.
def reinforce(o,test,cuts=1):
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); seen=set(); n0=len(bm.faces)
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-5); bm.normal_update(); pick=[]; hit=0
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); vs=[]
        while st:
            x=st.pop(); vs.append(x)
            for e in x.link_edges:
                y=e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        p=np.array([x.co for x in vs]); s=np.ptp(p,axis=0); c=p.mean(0)
        if test(c,s,len(vs)): pick+=vs; hit+=1
    sv=set(pick); ed=[e for e in bm.edges if e.verts[0] in sv and e.calc_length()>.006 and (len(e.link_faces)<2 or e.calc_face_angle(0)<math.radians(32))]
    bmesh.ops.subdivide_edges(bm,edges=ed,cuts=cuts,smooth=.55,smooth_falloff="LINEAR",use_grid_fill=True,use_only_quads=False); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4]); bm.to_mesh(o.data); bm.free(); print("REINFORCE parts",hit,"faces",n0,"->",len(o.data.polygons))
# two ragged little cover plates per side at the temples go (they are in the backup); the crest plate is lifted clear of the rounder helmet
def islands(o):
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); key={}; 
    for v in bm.verts: key.setdefault(tuple(round(x*2e4) for x in v.co),[]).append(v)
    tw={v:g for g in key.values() for v in g}; seen=set(); R=[]
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); vs=[]
        while st:
            x=st.pop(); vs.append(x)
            for y in tw[x]+[e.other_vert(x) for e in x.link_edges]:
                if y not in seen: seen.add(y); st.append(y)
        p=np.array([x.co for x in vs]); R.append((vs,p.mean(0),np.ptp(p,axis=0)))
    return bm,R
bm,R=islands(su); kill=[]
for vs,c,s_ in R:
    if c[2]>1.66 and abs(c[0])>.045 and s_.max()<.075 and .02<s_[2] and min(s_)<.03 and len(vs)>30 and not (np.sort(s_)[1]/s_.max()>.85): kill+=vs; print("DROP",c.round(3),s_.round(3),len(vs))
    elif c[2]>1.72 and abs(c[0])<.01 and s_[0]<.07:
        for v in vs: v.co+=Vector((v.co.x*.02,-.0012,.0014))
        print("CREST",c.round(3),s_.round(3))
bmesh.ops.delete(bm,geom=kill,context="VERTS"); bm.to_mesh(su.data); bm.free()
def round_part(c,s,n):
    head=c[2]>1.55 and s.max()>.12 and n>300; cap=1.38<c[2]<1.46 and abs(c[0])>.2 and s.max()>.13 and n>150; disc=s.min()<.03 and .02<np.median(s)<.09 and np.median(s)/max(s.max(),1e-6)>.85 and n>24
    neck=1.44<c[2]<1.62 and abs(c[0])<.12 and s[2]>.07 and s.max()<.2 and n<200
    return head or cap or disc or neck
reinforce(su,round_part)
for o in (su,fa,so,op,th):
    o.add_rest_position_attribute=True; am=[m for m in o.modifiers if m.type=="ARMATURE"][0]
    w=o.modifiers.new("Weld","WELD"); w.merge_threshold=2e-5
    if o in (su,th):
        sd=o.modifiers.new("Plate_Thickness","SOLIDIFY"); sd.thickness=.0024; sd.offset=-1; sd.use_even_offset=False; sd.use_rim=True; sd.thickness_clamp=.0
    if o is not so and o is not op:
        b=o.modifiers.new("Edge_Bevel","BEVEL"); b.limit_method="ANGLE"; b.angle_limit=math.radians(38); b.width=.0007 if o is not fa else .00018; b.segments=2; b.profile=.6; b.use_clamp_overlap=True; b.miter_outer="MITER_ARC"; b.harden_normals=False
    n=o.modifiers.new("Weighted_Normal","WEIGHTED_NORMAL"); n.weight=60; n.keep_sharp=False; n.mode="FACE_AREA_WITH_ANGLE"
    i=list(o.modifiers).index(am); o.modifiers.move(i,len(o.modifiers)-2)
    if o.data.has_custom_normals:
        vl.objects.active=o; o.select_set(True); bpy.ops.mesh.customdata_custom_splitnormals_clear(); o.select_set(False)
    o.data.shade_smooth(); at=o.data.attributes.get("sharp_edge"); 
    if at: o.data.attributes.remove(at)
dg=bpy.context.evaluated_depsgraph_get()
for o in (su,fa,so,op,th): print("OBJ",o.name,"parent",o.parent.name,"vg",len(o.vertex_groups),"uv",[u.name for u in o.data.uv_layers],"faces",len(o.data.polygons),"->",len(o.evaluated_get(dg).data.polygons),[m.type for m in o.modifiers])
bpy.ops.wm.save_as_mainfile(filepath=D+"suit_cinematic.blend"); print("OK")
