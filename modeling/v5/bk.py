# bake the worn materials into the model's own atlas: colour and roughness / metal (EMIT passes), no thickness or bevel
import bpy,os,numpy as np
W=os.path.expanduser("~/Developer/suit-blender/work/"); sc=bpy.context.scene; D=bpy.data
pf=bpy.context.preferences.addons["cycles"].preferences; pf.compute_device_type="METAL"; pf.get_devices(); [setattr(d,"use",True) for d in pf.devices]
sc.render.engine="CYCLES"; sc.cycles.device="GPU"; sc.cycles.samples=48; sc.cycles.use_denoising=False
g=D.objects.get("Suit_Optics_Cover"); g and D.objects.remove(g)
obs=[D.objects[n] for n in("Suit","Suit_Fasteners","Suit_Rubber","Suit_Optics","Suit_Thrusters")]
for o in obs:
    for m in o.modifiers:
        if m.type in("SOLIDIFY","BEVEL"): m.show_viewport=m.show_render=False
q=[n for n in D.materials["Optics_Glass"].node_tree.nodes if n.type=="BSDF_PRINCIPLED"][0]; q.inputs["Roughness"].default_value=.8
bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active=obs[0]
mats={s.material for o in obs for s in o.material_slots if s.material}; S=2048
for tag,cs in(("col","sRGB"),("rm","Non-Color")):
    im=D.images.new("bk_"+tag,S,S,alpha=True,float_buffer=False); im.colorspace_settings.name=cs; im.pixels.foreach_set(np.zeros(S*S*4,"f"))
    for m in mats:
        nt=m.node_tree; p=[n for n in nt.nodes if n.type=="BSDF_PRINCIPLED"][0]; out=[n for n in nt.nodes if n.type=="OUTPUT_MATERIAL"][0]; e=nt.nodes.new("ShaderNodeEmission")
        def src(k,sock):
            i=p.inputs[k]
            if i.links: nt.links.new(i.links[0].from_socket,sock)
            else:
                v=i.default_value; sock.default_value=v if not hasattr(v,"__len__") else tuple(v)
        if tag=="col": src("Base Color",e.inputs[0])
        else: c=nt.nodes.new("ShaderNodeCombineColor"); c.inputs[0].default_value=0; src("Roughness",c.inputs[1]); src("Metallic",c.inputs[2]); nt.links.new(c.outputs[0],e.inputs[0])
        nt.links.new(e.outputs[0],out.inputs[0]); t=nt.nodes.new("ShaderNodeTexImage"); t.image=im; [setattr(n,"select",False) for n in nt.nodes]; t.select=True; nt.nodes.active=t
    bpy.ops.object.bake(type="EMIT",margin=0,use_clear=False,use_selected_to_active=False)
    a=np.empty(S*S*4,"f"); im.pixels.foreach_get(a); a=a.reshape(S,S,4); print("BAKED",tag,"cover",float((a[...,3]>.5).mean()),a[a[...,3]>.5].mean(0).round(3)); im.filepath_raw=W+"bk_"+tag+".png"; im.file_format="PNG"; im.save()
