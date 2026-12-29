import bpy, math, sys, numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw
def setup(spp=12):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=spp; sc.cycles.use_denoising=True; sc.cycles.device='CPU'; sc.render.threads_mode='AUTO'; sc.cycles.max_bounces=3
    sc.view_settings.view_transform='AgX' if False else 'Standard'
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; n=w.node_tree; bg=[x for x in n.nodes if x.type=='BACKGROUND'][0]
    sky=n.nodes.new('ShaderNodeTexGradient'); tc=n.nodes.new('ShaderNodeTexCoord'); mp=n.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,math.pi/2,0); mp.inputs['Location'].default_value=(.5,0,0); mp.inputs['Scale'].default_value=(.5,.5,.5)
    n.links.new(tc.outputs['Generated'],mp.inputs[0]); n.links.new(mp.outputs[0],sky.inputs[0]); cr=n.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=(.05,.06,.07,1); cr.color_ramp.elements[1].color=(.75,.82,.9,1); e=cr.color_ramp.elements.new(.52); e.color=(.32,.35,.38,1)
    n.links.new(sky.outputs[0],cr.inputs[0]); n.links.new(cr.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=.8
    for nm,p,en,s in (('K',(2.2,-3,3.2),220,1.2),('R',(-2.6,2.4,2.8),260,1),('F',(-3,-2.5,1),50,3),('B',(2.5,3,2),120,2)):
        L=bpy.data.lights.new(nm,'AREA'); L.energy=en; L.size=s; o=bpy.data.objects.new(nm,L); sc.collection.objects.link(o); o.location=p; o.rotation_euler=(Vector((0,0,1))-Vector(p)).to_track_quat('-Z','Y').to_euler()
    c=bpy.data.objects.new('Cam',bpy.data.cameras.new('Cam')); sc.collection.objects.link(c); sc.camera=c
    return c
def shot(path,frm,at,w,h,lens=85,ortho=None):
    sc=bpy.context.scene; c=sc.camera; at=Vector(at); c.location=Vector(frm); c.rotation_euler=(at-c.location).to_track_quat('-Z','Y').to_euler(); c.data.lens=lens; c.data.type='ORTHO' if ortho else 'PERSP'
    if ortho: c.data.ortho_scale=ortho
    sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=92; sc.render.filepath=path; bpy.ops.render.render(write_still=True)
def grid(path,x0,x1,z0,z1,flip,step=.02):
    im=Image.open(path).convert('RGB'); d=ImageDraw.Draw(im,'RGBA'); W,H=im.size
    for i in range(math.ceil(x0/step),int(x1/step)+1):
        x=i*step; X=(x-x0)/(x1-x0)*W
        if flip: X=W-X
        d.line((X,0,X,H),fill=(255,60,0,150 if i%5==0 else 50)); 
        if i%5==0: d.text((X+2,2),'%.2f'%x,fill=(200,0,0,255))
    for i in range(math.ceil(z0/step),int(z1/step)+1):
        z=i*step; Y=H-(z-z0)/(z1-z0)*H; d.line((0,Y,W,Y),fill=(0,90,255,150 if i%5==0 else 50))
        if i%5==0: d.text((2,Y+1),'%.2f'%z,fill=(0,0,200,255))
    im.save(path)
