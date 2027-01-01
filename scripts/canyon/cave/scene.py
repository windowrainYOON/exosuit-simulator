import bpy,sys,os,math,numpy as np,random
from mathutils import Vector,Matrix
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from plan import *
SHOT=sys.argv[1] if len(sys.argv)>1 else ''; STYLE=sys.argv[2] if len(sys.argv)>2 else 'dark'; OUT=sys.argv[3] if len(sys.argv)>3 else f'r_{SHOT}.png'; Q=float(sys.argv[4]) if len(sys.argv)>4 else 1
random.seed(3); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; C=bpy.data.collections; TEX='public/canyon/'
from PIL import Image as PI
import tempfile; TMP=os.path.join(tempfile.gettempdir(),'cave'); os.makedirs(TMP,exist_ok=True)
if not os.path.exists(TMP+'/rc.png'):
    a=PI.open(TEX+'rock-a.webp').convert('RGB')
    for i,n in enumerate(('ra','rb','rc')): a.crop((0,1024*i,1024,1024*i+1024)).save(f'{TMP}/{n}.png')
def mat(n,col,rough=.6,metal=0,emit=None,es=1,img=None,scale=.2,bump=0,tint=None,noise=0):
    m=bpy.data.materials.get(n)
    if m: return m
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=es
    if img or noise:
        g=t.nodes.new('ShaderNodeTexCoord'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,)*3; t.links.new(g.outputs['Object'],mp.inputs['Vector'])
        if img:
            k=t.nodes.new('ShaderNodeTexImage'); k.image=bpy.data.images.load(os.path.join(TMP,img)); k.projection='BOX'; k.projection_blend=.3; t.links.new(mp.outputs['Vector'],k.inputs['Vector']); mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; t.links.new(k.outputs['Color'],mx.inputs[6]); mx.inputs[7].default_value=(*(tint or (1,1,1)),1); t.links.new(mx.outputs[2],b.inputs['Base Color']); src=k.outputs['Color']
        else:
            k=t.nodes.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value=1; k.inputs['Detail'].default_value=8; t.links.new(mp.outputs['Vector'],k.inputs['Vector']); r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(*[c*(1-noise) for c in col],1); r.color_ramp.elements[1].color=(*[min(1,c*(1+noise)) for c in col],1); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.65; t.links.new(k.outputs['Fac'],r.inputs['Fac']); t.links.new(r.outputs['Color'],b.inputs['Base Color']); src=k.outputs['Fac']
        if bump: bp=t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.12; t.links.new(src,bp.inputs['Height']); t.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
hi=STYLE=='hi'; wood_=STYLE=='wood'; dk=STYLE=='dark'; KEEP=False
ROCK=mat('rock',(.4,.25,.17),.93,img='ra.png',scale=.16,bump=.9,tint=(1.95,1.42,1.12) if not hi else (1.35,1.28,1.25)); GRAV=mat('grav',(.3,.2,.14),.95,img='rc.png',scale=.28,bump=.5,tint=(1.9,1.45,1.15))
STEEL=mat('steel',(.16,.17,.19),.42,.9,scale=9,noise=.1); DARK=mat('dark',(.045,.05,.055),.5,.6); ORANGE=mat('orange',(.62,.19,.04),.5,.1,scale=14,noise=.07); WHITE=mat('white',(.62,.62,.6),.5,.05,scale=14,noise=.05); GREEN=mat('green',(.1,.17,.12),.6,.1,scale=14,noise=.08); BLUE=mat('blue',(.05,.13,.24),.5,.1,scale=14,noise=.08)
WOOD=mat('wood',(.27,.14,.065),.72,scale=5,noise=.45,bump=.25); PLANK=mat('plank',(.33,.19,.095),.7,scale=3,noise=.4,bump=.25); CRATE=mat('crate',(.4,.27,.14),.8,scale=4,noise=.3,bump=.2); CLOTH=mat('cloth',(.1,.14,.2),.95,scale=9,noise=.25); CLOTH2=mat('cloth2',(.36,.1,.06),.95,scale=9,noise=.25); CONC=mat('conc',(.3,.28,.26),.85,scale=2,noise=.2,bump=.2); PANEL=mat('panel',(.13,.14,.16),.35,.5,scale=2,noise=.12)
LW=mat('lw',(.5,.48,.42),.4,emit=None if dk else (1,.62,.3),es=28); LC=mat('lc',(.45,.5,.55),.4,emit=None if dk else (.5,.78,1),es=14); LB=mat('lb',(0,0,0),emit=(.1,.5,1),es=7); SCR=mat('scr',(.01,.012,.015),.15,emit=None if dk else (.03,.22,.42),es=1.1); RED=mat('red',(.3,0,0),emit=(1,.05,.02),es=22); SON=mat('son',(0,0,0),emit=(.03,.3,.5),es=2.2); SCR2=mat('scr2',(.01,.012,.015),.15,emit=None if dk else (.55,.16,.02),es=1); HOLO=mat('holo',(0,0,0),emit=(.05,.42,1),es=1.6); LEAF=mat('leaf',(.16,.11,.05) if dk else (.06,.16,.04),.8,scale=6,noise=.5); SOIL=mat('soil',(.07,.045,.03),.95)
WATER=mat('water',(.01,.05,.06),.04,.0); WATER.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.8
FRAME=WOOD if wood_ else STEEL
P=lambda u,v,h=0:(u,-v,h)
def add(me,m):
    o=bpy.data.objects.new('o',me); sc.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def raw(v,f,m,smooth=False):
    me=bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float,q)) for q in v] if not isinstance(v,np.ndarray) else v.tolist(),[],f.tolist() if isinstance(f,np.ndarray) else f); 
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return add(me,m)
CUBE=([(x,y,z) for x in(-.5,.5) for y in(-.5,.5) for z in(-.5,.5)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
def box(u,v,h,su,sv,sh,m,yaw=0,tilt=0,bev=0):
    "h = bottom; yaw deg clockwise from above"
    o=raw(CUBE[0],CUBE[1],m); o.scale=(su,sv,sh); o.location=P(u,v,h+sh/2); o.rotation_euler=(0,math.radians(tilt),-math.radians(yaw))
    if bev: o.data=o.data.copy(); b=o.modifiers.new('b','BEVEL'); b.width=bev/min(su,sv,sh) if 0 else bev; b.segments=2; o.data.transform(Matrix.Diagonal((su,sv,sh,1))); o.scale=(1,1,1)
    return o
def cyl(u,v,h,r,H,m,r2=None,n=24,smooth=True,ax=None):
    r2=r if r2 is None else r2; a=[2*math.pi*i/n for i in range(n)]; V=[(r*math.cos(t),r*math.sin(t),0) for t in a]+[(r2*math.cos(t),r2*math.sin(t),H) for t in a]; F=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n))[::-1],tuple(range(n,2*n))]
    o=raw(V,F,m); o.location=P(u,v,h)
    if smooth:
        for p in o.data.polygons[:n]: p.use_smooth=True
    if ax=='u': o.rotation_euler=(0,math.pi/2,0)
    if ax=='v': o.rotation_euler=(math.pi/2,0,0)
    return o
def ring(u,v,h,r,w,H,m,n=64,a0=0,a1=360):
    A=[math.radians(a0+(a1-a0)*i/n) for i in range(n+1)]; V=[];F=[]
    for t in A:
        for q,z in((r,0),(r+w,0),(r+w,H),(r,H)): V.append((q*math.cos(t),q*math.sin(t),z))
    for i in range(n):
        for k in range(4): a=i*4+k;b=i*4+(k+1)%4; F.append((a,b,b+4,a+4))
    F+=[(0,1,2,3),(n*4+3,n*4+2,n*4+1,n*4)]; o=raw(V,F,m); o.location=P(u,v,h); return o
def tube(pts,r,m,n=8):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=2; s=cu.splines.new('POLY'); s.points.add(len(pts)-1)
    for q,p in zip(s.points,pts): q.co=(*P(*p),1)
    o=bpy.data.objects.new('t',cu); sc.collection.objects.link(o); cu.materials.append(m); return o
def light(u,v,h,e,col=(1,.66,.36),r=.15,kind='POINT',spot=None,to=None,keep=False):
    if dk and not keep: return
    l=bpy.data.lights.new('l',kind); l.energy=e; l.color=col
    if kind!='AREA': l.shadow_soft_size=r
    else: l.size=r
    o=bpy.data.objects.new('l',l); sc.collection.objects.link(o); o.location=P(u,v,h)
    if spot: l.spot_size=math.radians(spot); l.spot_blend=.5
    if to: o.rotation_euler=(Vector(P(*to))-Vector(P(u,v,h))).to_track_quat('-Z','Y').to_euler()
    return o
WARM=(1,.71,.44); COOL=(.62,.82,1)
def lantern(u,v,h,e=60,drop=.5):
    c=LC if hi else LW
    if drop: tube([(u,v,h),(u,v,h+drop)],.012,DARK)
    cyl(u,v,h-.13,.09,.2,c,n=12); cyl(u,v,h+.07,.17,.05,DARK,.05,n=12); light(u,v,h-.3,e,COOL if hi else WARM,.12)
def garland(a,b,n,sag=.9,e=22):
    pts=[]
    for i in range(33):
        t=i/32; pts.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t-sag*4*t*(1-t)))
    tube(pts,.015,DARK)
    for i in range(1,n+1):
        p=pts[round(32*i/(n+1))]; cyl(p[0],p[1],p[2]-.2,.07,.14,LW,n=10); 
        if i%2: light(p[0],p[1],p[2]-.4,e*2,WARM,.1)
def portal(u,v,yaw,w,h,sign=None):
    "frame across a passage; yaw = the way through"
    a=math.radians(yaw); d=(math.cos(a),math.sin(a)); s=(-d[1],d[0]); t=.34 if not wood_ else .3
    for k in(-1,1): box(u+s[0]*k*w/2,v+s[1]*k*w/2,0,.5,t,h,FRAME,yaw); hi and box(u+s[0]*k*(w/2-.19)-d[0]*.0,v+s[1]*k*(w/2-.19),.3,.06,.04,h-.5,LC,yaw)
    box(u,v,h,.55,w+t*(3.2 if wood_ else 1),t,FRAME,yaw)
    if wood_:
        for k in(-1,1): o=box(u+s[0]*k*(w/2-.55),v+s[1]*k*(w/2-.55),h-.75,.2,.2,1.15,WOOD,yaw); o.rotation_euler=(k*math.radians(45),0,-a)
    else:
        for k in(-1,1): box(u+s[0]*k*(w/2-.3),v+s[1]*k*(w/2-.3),h-.34,.4,.5,.34,STEEL,yaw)
    if sign: 
        o=box(u-d[0]*.32,v-d[1]*.32,h+.02,.06,w*.55,.34,sign,yaw)
def crate(u,v,h,s,yaw=0,m=None):
    m=m or CRATE; box(u,v,h,s,s,s,m,yaw,bev=.02); a=math.radians(yaw)
    if m is CRATE:
        for z in(.02,s-.12): box(u,v,h+z,s+.05,s+.05,.1,WOOD,yaw)
def container(u,v,h,m,yaw=0,L=6):
    a=math.radians(yaw); box(u,v,h,L,2.4,2.5,m,yaw,bev=.03); n=int(L/.3)
    for i in range(n):
        q=-L/2+.25+(L-.5)*i/(n-1)
        for k in(-1,1): box(u+math.cos(a)*q-math.sin(a)*k*1.22,v+math.sin(a)*q+math.cos(a)*k*1.22,h+.15,.14,.06,2.2,m,yaw)
def suit(u,v,yaw,h=0):
    if not C.get('suitc'):
        b4=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath='/home/claude/drones/public/models/suit.glb'); C.new('suitc'); k=C['suitc']
        for o in set(bpy.data.objects)-b4:
            for c in o.users_collection: c.objects.unlink(o)
            if o.name.startswith('Icosphere'): continue
            k.objects.link(o)
    e=bpy.data.objects.new('s',None); e.instance_type='COLLECTION'; e.instance_collection=C['suitc']; sc.collection.objects.link(e); e.location=P(u,v,h); e.rotation_euler=(0,0,-math.radians(yaw)+math.pi/2); return e
def shell():
    d=np.load(TMP+'/shell.npz'); v=d['v'].copy(); v[:,1]*=-1; raw(v,d['f'][:, ::-1],ROCK,True)
    for lx in range(1): raw([(-16,-76,0),(128,-76,0),(128,54,0),(-16,54,0)],[(0,1,2,3)],GRAV)
def deck(u,v,su,sv,yaw=0,m=None): box(u,v,0,su,sv,.05,m or (PANEL if hi else PLANK if wood_ else CONC),yaw)
def chair(u,v,yaw,m=CLOTH):
    if dk and random.random()<.45:
        a=math.radians(yaw+random.uniform(-60,60)); u+=random.uniform(-.5,.5); v+=random.uniform(-.5,.5); box(u,v,0,.08,.5,.5,m,yaw); box(u-.3*math.cos(a),v-.3*math.sin(a),.0,.5,.5,.06,m,yaw+20); return
    a=math.radians(yaw); box(u,v,.42,.5,.5,.08,m,yaw); box(u-math.cos(a)*.24,v-math.sin(a)*.24,.5,.06,.5,.5,m,yaw); cyl(u,v,0,.05,.42,STEEL); cyl(u,v,0,.25,.04,STEEL)
def bench(u,v,L,yaw=0): box(u,v,.4,L,.45,.07,WOOD,yaw); a=math.radians(yaw); [box(u+math.cos(a)*k*L*.38,v+math.sin(a)*k*L*.38,0,.1,.4,.4,STEEL,yaw) for k in(-1,1)]
def plant(u,v,h=0,s=1):
    cyl(u,v,h,.38*s,.5*s,CONC,.45*s); 
    for i in range(26):
        t=random.random()*6.28; l=random.uniform(.5,1.1)*s; e=random.uniform(.5,1.3); p=(u,v,h+.5*s); q=(u+math.cos(t)*l*math.cos(e),v+math.sin(t)*l*math.cos(e),h+.5*s+l*math.sin(e)); w=.09*s; n=(-math.sin(t)*w,math.cos(t)*w)
        mid=tuple((a+b)/2 for a,b in zip(p,q)); raw([P(*p),P(mid[0]+n[0],mid[1]+n[1],mid[2]+.08),P(*q),P(mid[0]-n[0],mid[1]-n[1],mid[2]+.08)],[(0,1,2,3)],LEAF)
def cam(frm,to,lens=22):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); sc.collection.objects.link(o); o.location=P(*frm); o.rotation_euler=(Vector(P(*to))-Vector(P(*frm))).to_track_quat('-Z','Y').to_euler(); sc.camera=o; c.clip_end=5000
def render(w=1000,h=562,spp=40,exp=0):
    sc.render.engine='CYCLES'; y=sc.cycles; y.device='CPU'; y.samples=int(spp*Q); y.use_denoising=True; y.denoiser='OPENIMAGEDENOISE'; y.max_bounces=5; y.diffuse_bounces=3; y.glossy_bounces=2; y.sample_clamp_indirect=4; y.use_light_tree=True
    sc.render.resolution_x=int(w*min(1,Q**.5)); sc.render.resolution_y=int(h*min(1,Q**.5)); sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=exp; sc.render.filepath=os.path.abspath(OUT); sc.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
def world(col,s):
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*col,1); w.node_tree.nodes['Background'].inputs[1].default_value=s
# ------------------------------------------------ what stands in the rooms
def plaza():
    deck_=PANEL if hi else None; u0,v0=62,0
    ring(u0,v0,0,3.6,.55,.55,CONC); cyl(u0,v0,.02,3.6,.34,WATER,n=48); ring(u0,v0,0,4.15,3.2,.05,PANEL if hi else PLANK if wood_ else CONC)
    for i,(a,r,s) in enumerate([(0,0,1.25),(70,.9,.8),(190,1.0,.95),(300,.8,.7)]): # rock in the pool
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=s,location=P(u0+r*math.cos(math.radians(a)),v0+r*math.sin(math.radians(a)),.35)); o=bpy.context.object; o.scale=(1,.85,1.25 if i==0 else .8); o.data.materials.append(mat('wet',(.2,.15,.12),.5,img='rb.png',scale=.5,bump=.6,tint=(.9,.72,.6)))
        for q in o.data.vertices: q.co*=1+.16*math.sin(q.co.x*5+i)*math.cos(q.co.y*6+q.co.z*4)
    for a in (20,65,110,160,205,250,295,340): plant(u0+5.1*math.cos(math.radians(a)),v0+5.1*math.sin(math.radians(a)),0,1.05)
    for a in (42,132,228,318): bench(u0+6.9*math.cos(math.radians(a)),v0+6.9*math.sin(math.radians(a)),2.2,a+90)
    light(u0,v0,9.6,1500 if dk else 9500,(.7,.86,1) if dk else (1,.9,.74),.35,'SPOT',52,(u0,v0,0),True); cyl(u0,v0,9.9,1.3,.1,mat('sky',(1,1,1),emit=(.75,.88,1),es=3 if dk else 9),n=32); [light(u0+12*math.cos(q),v0+10*math.sin(q),7.2,700,WARM if not hi else COOL,1.5) for q in(.4,1.6,2.8,3.9,5.2)]
    b=mat('beam',(1,1,1)); t=b.node_tree; t.nodes.clear(); ou=t.nodes.new('ShaderNodeOutputMaterial'); mx=t.nodes.new('ShaderNodeMixShader'); tr=t.nodes.new('ShaderNodeBsdfTransparent'); em=t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value=(.6,.8,1,1) if dk else (1,.88,.7,1); em.inputs[1].default_value=.5; mx.inputs[0].default_value=.055; t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(em.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],ou.inputs[0]); cyl(u0,v0,.4,3.6,8.8,b,1.5,n=48).visible_shadow=False
    for a in range(0,360,45): garland((u0+1.4*math.cos(math.radians(a)),v0+1.4*math.sin(math.radians(a)),8.6),(u0+17.5*math.cos(math.radians(a)),v0+15*math.sin(math.radians(a)),5.4),5,1.1) if not hi else None
    if hi:
        ring(u0,v0,8.1,8,.5,.25,STEEL); ring(u0,v0,8.06,8.1,.3,.05,LC)
        for a in range(0,360,45): light(u0+8.2*math.cos(math.radians(a)),v0+8.2*math.sin(math.radians(a)),7.9,330,COOL,.6)
        for a in range(0,360,30):
            if a in(0,90,180,270): continue
            c,s=math.cos(math.radians(a)),math.sin(math.radians(a)); box(u0+19*c,v0+16*s,0,.5,.5,7,STEEL,a); box(u0+18.7*c,v0+15.7*s,.4,.06,.1,5.5,LC,a)
    # stalls and tables round the edge
    for i,a in enumerate((32,58,122,148,212,238,302,328)):
        c,s=math.cos(math.radians(a)),math.sin(math.radians(a)); u,v=u0+14.6*c,v0+12.3*s
        if i%2==0:
            m=(CLOTH2,ORANGE,CLOTH,GREEN)[i//2]; box(u,v,0,.9,3.2,1,WOOD if not hi else STEEL,a); box(u,v,1,1.05,3.4,.06,PLANK if not hi else PANEL,a)
            for k in(-1,1): cyl(u-s*k*1.6-c*.5,v+c*k*1.6-s*.5,0,.05,2.9,FRAME); cyl(u-s*k*1.6+c*1,v+c*k*1.6+s*1,0,.05,2.5,FRAME)
            box(u+c*.2,v+s*.2,2.7,2.1,3.7,.06,m,a,10); lantern(u,v,2.35,55,.3)
            for k in range(5): box(u-s*(k-2)*.6,v+c*(k-2)*.6,1.06,.35,.4,random.uniform(.15,.4),random.choice([CRATE,GREEN,WHITE,ORANGE]),a+random.uniform(-8,8))
        else:
            cyl(u,v,0,.06,.74,STEEL); cyl(u,v,.74,.62,.05,PLANK if not hi else WHITE); [chair(u+1.0*math.cos(q),v+1.0*math.sin(q),math.degrees(q)+180,random.choice([CLOTH,CLOTH2])) for q in(.4,2.5,4.5)]; lantern(u,v,1.0,16,0)
    for (u,v,y,w,h,s) in [(42,1,180,7.4,5.2,ORANGE),(62.5,16.8,90,6.8,5.2,ORANGE),(81.8,4,14,4.4,3.7,BLUE),(62,-16.4,-90,4.5,3.4,GREEN)]: portal(u,v,y+180,w,h,s)
def store():
    for v in (43,49.5,56,62.5):
        for u in (50,58.5,67,75.5):
            if v==43 and u in(58.5,67): continue
            for du in(-3.8,0,3.8):
                for dv in(-.6,.6): box(u+du,v+dv,0,.12,.12,5.6,ORANGE if not wood_ else WOOD)
            for h in(.15,1.85,3.55,5.25):
                box(u,v,h,7.9,1.35,.1,STEEL if not wood_ else PLANK); x=-3.5
                while x<3.3:
                    s=random.choice((.7,.9,1.1,1.2))
                    if random.random()<.86: box(u+x+s/2,v+random.uniform(-.08,.08),h+.1,s*.94,1.05,random.uniform(.55,1.4),random.choice([CRATE,CRATE,CRATE,WHITE,GREEN,BLUE,DARK]),0,bev=.02)
                    x+=s+.08
    for (u,v,h,m) in[(85.5,61,0,BLUE),(85.5,61,2.5,ORANGE),(85.5,57.5,0,GREEN),(86,43.5,0,WHITE)]: container(u,v,h,m)
    for v in(39.2,65.3): box(66,v,7.6,50,.35,.5,ORANGE)
    box(60,52.2,8.1,1,26.6,.8,ORANGE); box(60,50,7.6,1.5,1.8,.55,STEEL); tube([(60,50,7.6),(60,50,5.9)],.03,DARK); crate(60,50,4.55,1.3,15)
    for u in range(46,91,9):
        for v in(46.3,52.8,59.3): box(u,v,8.2,1.6,.5,.12,DARK); box(u,v,8.16,1.5,.4,.04,LC if hi else mat('lh',(1,1,1),emit=(1,.86,.66),es=20)); light(u,v,8,620,COOL if hi else (1,.84,.62),.5)
    # a loader and loose crates in the aisle
    u,v=57,53.3; box(u,v,.35,1.9,1.15,.75,ORANGE,0,bev=.05); box(u-.6,v,1.1,.7,1.1,.5,DARK); [cyl(u+a,v+.66*b-.1,.32,.32,.2,DARK,ax='v') for a in(-.65,.65) for b in(-1,1)]; [box(u+1.15,v+.4*k,.1,.12,.12,2.9,STEEL) for k in(-1,1)]; [box(u+1.8,v+.35*k,.14,1.2,.12,.06,STEEL) for k in(-1,1)]; [cyl(u+x,v+y*.5,1.1,.03,1.2,DARK) for x in(-.9,.45) for y in(-1,1)]; box(u-.2,v,2.3,1.5,1.15,.06,DARK); crate(u+1.85,v,.2,1.1)
    for (a,b,s,y) in[(66,54.1,1.2,8),(67.5,53.9,.9,30),(50.5,51.4,1,-12),(51.6,51.2,.8,20)]:
        if s: crate(a,b,0,s,y)
    crate(66,54.1,1.2,.8,25); portal(64,38.6,90,6.6,5.2,ORANGE); portal(90,49,0,5.6,4.6,BLUE)
def relief(u,v,h,r):
    from hmap import at; n=34; xs=np.linspace(-1,1,n); V=[];F=[]
    for i,a in enumerate(xs):
        for j,b in enumerate(xs): V.append((a*r,-b*r,(float(at(222+a*420,-200+b*420)))/420*r*1.15+.02))
    I=lambda i,j:i*n+j
    F=[(I(i,j),I(i+1,j),I(i+1,j+1),I(i,j+1)) for i in range(n-1) for j in range(n-1) if math.hypot(xs[i],xs[j])<.97]
    m=mat('relief',(.02,.1,.18),.4,emit=(.05,.38,.8),es=.55); o=raw(V,F,m); o.location=P(u,v,h); w=raw(V,F,HOLO); w.location=P(u,v,h+.006); k=w.modifiers.new('w','WIREFRAME'); k.thickness=.007; light(u,v,h+1.5,70,(.3,.65,1),.6)
def hall():
    u,v=105,13; cyl(u,v,0,1.15,.7,DARK,1.3,n=48); cyl(u,v,.7,2.15,.14,WOOD if not hi else WHITE,n=64); ring(u,v,.84,1.75,.05,.03,LB); relief(u,v,.86,1.65)
    for i in range(12):
        a=math.radians(i*30+15); chair(u+3.05*math.cos(a),v+3.05*math.sin(a),math.degrees(a)+180,CLOTH)
    for k,(r,h) in enumerate(((5.1,.35),(6.6,.7))):
        for a0,a1 in((-62,62),(118,242)): ring(u,v,0,r,1.5,h,CONC if not wood_ else PLANK,40,a0,a1); ring(u,v,h,r+.75,.5,.42,WOOD if not hi else STEEL,40,a0+3,a1-3); ring(u,v,h-.07,r-.02,.03,.04,LW if not hi else LC,40,a0,a1)
    ring(u,v,4.5,2.6,.35,.18,DARK); ring(u,v,4.47,2.66,.23,.04,LW if not hi else LC)
    for i in range(3): a=math.radians(i*120+30); tube([(u+2.75*math.cos(a),v+2.75*math.sin(a),4.6),(u+2.2*math.cos(a),v+2.2*math.sin(a),6.3)],.02,DARK)
    for i in range(8): a=math.radians(i*45); light(u+2.75*math.cos(a),v+2.75*math.sin(a),4.35,60,COOL if hi else (1,.78,.52),.3)
    for a in(-90,90): c=math.radians(a)
    for i,(du,w) in enumerate(((-2.9,1.9),(-.8,1.9),(1.3,1.9))): box(u+6.8,v+du+.9,2.3,.08,w,1.15,DARK); box(u+6.75,v+du+.9,2.36,.03,w-.1,1.03,SCR if i!=1 else SCR2)
    for a in(40,140,220,320): lantern(u+8.1*math.cos(math.radians(a)),v+8.1*math.sin(math.radians(a)),3.1,55,0)
def bed():
    u,v=61,-41.5; deck(u,v,6.2,5.9)
    for k in(-1,1):
        x=u+k*2.35; box(x,v-1.2,0,.9,2.05,.35,WOOD if not hi else WHITE)
        for h in(.35,1.55):
            box(x,v-1.2,h,.95,2.1,.07,FRAME); box(x,v-1.2,h+.07,.86,2,.16,WHITE,bev=.04); box(x,v-.95,h+.2,.9,1.5,.06,CLOTH2 if k<0 else CLOTH,bev=.02); box(x,v-2.0,h+.22,.6,.36,.11,WHITE,bev=.04)
        for a in(-.46,.46):
            for b in(-2.22,-.18): box(x+a,v+b,0,.07,.07,2.25,FRAME)
        for q in range(4): box(x-k*.48,v-.3,.5+q*.35,.05,.45,.05,FRAME)
        box(x,v+1.35,0,.9,1.7,1.95,GREEN if not hi else WHITE,bev=.02); box(x-k*.46,v+1.35,.1,.02,.02,1.75,DARK); [box(x-k*.47,v+1.35+.15*q,1,.03,.04,.18,STEEL) for q in(-1,1)]
    box(u,v-2.25,.74,2,.6,.05,WOOD if not hi else WHITE); [box(u+k*.9,v-2.25,0,.06,.55,.74,FRAME) for k in(-1,1)]; chair(u+.1,v-1.45,-90); box(u-.35,v-2.35,.79,.55,.05,.36,DARK); box(u-.35,v-2.32,.81,.51,.03,.31,SCR); cyl(u+.6,v-2.3,.79,.1,.03,DARK); cyl(u+.6,v-2.3,.82,.012,.36,DARK); cyl(u+.6,v-2.3,1.1,.13,.13,LW,.06); light(u+.6,v-2.2,1.05,16,WARM,.08); plant(u+.0,v-2.45,.79,.25)
    box(u,v-.2,.05,2.3,2.2,.02,CLOTH2); box(u,v-2.55,1.55,1.7,.25,.04,WOOD); [box(u-.7+q*.17,v-2.55,1.59,.05+.04*random.random(),.18,.2+.1*random.random(),random.choice([CLOTH,CLOTH2,GREEN,WHITE,ORANGE])) for q in range(8)]
    lantern(u,v,2.3,75,.35); light(u,v+1.5,2.4,30,WARM,.4)
def mess():
    u,v=101,-30
    for a in(-4.5,0,4.5):
        for b in(-2.2,2.6): box(u+a,v+b,.72,2.6,.95,.07,PLANK if not hi else WHITE); [box(u+a+k*1.1,v+b,0,.08,.7,.72,STEEL) for k in(-1,1)]; bench(u+a,v+b-.8,2.5); bench(u+a,v+b+.8,2.5); lantern(u+a,v+b,2.5,65,1.0)
def shop():
    u,v=112,44; cyl(u,v,0,2,.18,STEEL,n=48); ring(u,v,.18,1.75,.08,.03,LC); (craft(u,v,.55,20,3),box(u,v,.18,.5,.5,.37,STEEL)) if 1 else None
    for k in(-1,1): box(u+1.0,v+k*2.1,0,.45,.45,3.1,ORANGE,bev=.03); tube([(u+1.0,v+k*2.1,2.9),(u+.6,v+k*1.5,2.5),(u+.25,v+k*.75,1.75)],.07,STEEL); cyl(u+1.0,v+k*2.1,2.8,.2,.25,DARK)
    ring(u,v,3.5,1.9,.25,.16,DARK); ring(u,v,3.47,1.95,.14,.04,LC); [light(u+1.9*math.cos(a),v+1.9*math.sin(a),3.3,75,COOL,.3) for a in(0,1.57,3.14,4.71)]
    for k in(-1,1): box(u-.5,v+k*6.2,.88,5,.95,.08,STEEL); [box(u-.5+q*2.3,v+k*6.2,0,.1,.85,.88,ORANGE) for q in(-1,1)]; [box(u-.5+random.uniform(-2.2,2.2),v+k*6.2+random.uniform(-.3,.3),.96,random.uniform(.15,.5),.25,random.uniform(.06,.3),random.choice([ORANGE,DARK,WHITE,BLUE]),random.uniform(0,90)) for _ in range(9)]; box(u-.5,v+k*6.9,1.5,4.6,.06,1.3,DARK); light(u-.5,v+k*5.8,3,120,WARM,.4)
    for i in range(3): box(u+5.5,v-2.4+i*2.4,1.2,.08,2.1,1.25,DARK); box(u+5.44,v-2.4+i*2.4,1.27,.03,1.98,1.1,SCR if i!=2 else SCR2)
    box(u+5.1,v,.75,.9,7,.07,STEEL)
def craft(u,v,h,yaw=0,done=4):
    a0=math.radians(yaw); box(u,v,h+.35,1.5,.8,.4,WHITE,yaw,bev=.08); box(u+.55*math.cos(a0),v+.55*math.sin(a0),h+.42,.5,.6,.24,DARK,yaw,bev=.05)
    for i in range(4):
        a=a0+math.radians(45+90*i); x,y=u+1.25*math.cos(a),v+1.25*math.sin(a); tube([(u+.4*math.cos(a),v+.4*math.sin(a),h+.55),(x,y,h+.6)],.05,STEEL)
        if i<done: ring(x,y,h+.5,.55,.07,.16,ORANGE,32); cyl(x,y,h+.48,.09,.16,DARK); [box(x,y,h+.6,1.04,.07,.02,DARK,yaw+q) for q in(20,140,260)]
    for k in(-1,1): box(u,v+k*.3,h,.9,.06,.35,STEEL,yaw)
def siren(u,v,h,e=90): cyl(u,v,h,.11,.16,RED,.07,n=14); light(u,v,h-.12,e*.5,(1,.1,.05),.12,keep=True)
def lamp(frm,to,e=2600,a=46): light(*frm,e*2.4,(.9,.95,1),.06,'SPOT',a+20,to,True)
def mess_(us,n,seed=1):
    q=random.Random(seed); (a,b,c,d)=us
    for _ in range(n):
        u,v=q.uniform(a,b),q.uniform(c,d); k=q.random()
        if k<.4: o=box(u,v,0,.5,.4,.3,q.choice([CRATE,GREEN,WHITE]),q.uniform(0,90),q.choice([0,0,70]))
        elif k<.8: box(u,v,.005,.3,.21,.004,WHITE,q.uniform(0,180))
        else: tube([(u,v,.03),(u+.4,v+.2,.03),(u+.6,v-.2,.03),(u+1.1,v+.1,.03)],.015,DARK)
def control():
    u,v=30,-15
    for r in range(2):
        box(u-.3-r*2.6,v,.74+.0*r,1,5.2-.6*r,.07,STEEL); box(u-.3-r*2.6,v,0,.7,5.0-.6*r,.74,DARK)
        for i in range(4): q=v-1.9+i*1.27; o=box(u-.05-r*2.6,q,.95,.05,1.05,.62,DARK,0,-12); o=box(u-.085-r*2.6,q,.99,.03,.96,.54,SCR if (i+r)%3 else SCR2,0,-12); chair(u-1.35-r*2.6,q,0) if r==0 or i%2 else None
    for i in range(3): box(u+4.6,v-3+i*3,1.3,.1,2.85,1.9,DARK); box(u+4.53,v-3+i*3,1.38,.03,2.7,1.74,(SCR,HOLO,SCR2)[i] if i!=1 else SCR)
    light(u+2.5,v,2.3,80,(.4,.7,1),1); light(u-2,v,3.1,70,WARM,.4)
def entry():
    portal(13,0,0,7.6,5.4,ORANGE); portal(43,1,0,7.4,5,None)
    for u,v in((16,-3),(16,3),(24,1.6),(25,8.3),(33,0.2),(34,6.2)): lantern(u,v,2.9,70,0)
    for k in(-1,1): box(14.2,k*3.0,0,.3,1.9,5.2,STEEL); 
ALL=dict(plaza=plaza,store=store,hall=hall,bed=bed,mess=mess,shop=shop,control=control,entry=entry)
if __name__=='__main__':
    world((.03,.035,.05),.25)
    if SHOT=='gate':
        from hmap import at; site=(222,-240,200.); f=at(site[0],site[1]); from plan import world as W2
        u=np.concatenate([np.arange(-420,-60,8.),np.arange(-60,70,.5),np.arange(70,760,9.)]); v=np.concatenate([np.arange(-620,-50,9.),np.arange(-50,50,.5),np.arange(50,620,9.)]); UU,VV=np.meshgrid(u,v,indexing='ij'); X,Z=W2(UU,VV,site)
        from scipy.ndimage import map_coordinates,gaussian_filter; from hmap import H,cell
        h=map_coordinates(H,[Z/cell+1061,X/cell+1080],order=3,mode='mirror')-f; rng=np.random.default_rng(2)
        rock=np.clip((np.hypot(np.gradient(map_coordinates(H,[Z/cell+1061,X/cell+1080],order=1),u,axis=0),np.gradient(map_coordinates(H,[Z/cell+1061,X/cell+1080],order=1),v,axis=1))-.35)/.6,0,1)
        nz=sum(a*(lambda q:q/q.std())(gaussian_filter(rng.standard_normal(h.shape),s)) for s,a in((9,.7),(4,.4),(1.5,.15))); q=h/5.5; fr=q-np.floor(q); e=np.where(fr<.5,8*fr**4,1-8*(1-fr)**4); h=h+((e-fr)*2.3+nz)*rock+.05*nz*(1-rock)
        pad=np.clip((np.hypot(UU+14,VV)-11)/9,0,1); h=h*pad+(1-pad)*0; gate=sd_way([(-14,0),(12,0),(25,5)],8,UU,VV); cut=(gate<.2)&(h<6.6)&(UU>-4); keep=~cut; h=np.where((gate<.2)&(UU<=6)&(h<6.6),0,h)
        nu,nv=h.shape; I=np.arange(nu*nv).reshape(nu,nv); q=np.stack([I[:-1,:-1],I[1:,:-1],I[1:,1:],I[:-1,1:]],-1); k=(keep[:-1,:-1]&keep[1:,:-1]&keep[1:,1:]&keep[:-1,1:])|((h[:-1,:-1]<.5)&(h[1:,1:]<.5)&(UU[:-1,:-1]<8)); raw(np.stack([UU,-VV,h],-1).reshape(-1,3),q[k],ROCK,True); raw([(-16,-4.6,.03),(20,-4.6,.03),(20,4.6,.03),(-16,4.6,.03)],[(0,1,2,3)],CONC)
        d=np.load(TMP+'/shell.npz'); vv=d['v'].copy(); ff=d['f']; ok=vv[ff][:,:,0].min(1)>5; vv[:,1]*=-1; raw(vv,ff[ok][:, ::-1],ROCK,True); raw([(4,-20,0),(60,-20,0),(60,20,0),(4,20,0)],[(0,1,2,3)],GRAV)
        # gate house in the rock face
        for k in(-1,1): box(6.3,k*4.55,0,5.5,1.1,6.6,CONC,bev=.08); box(3.5,k*4.1,.4,.06,.12,5.4,LW); light(2.6,k*3.6,3,160,WARM,.5)
        box(6.3,0,6.1,5.8,10.4,1.1,CONC,bev=.08); box(4.2,0,5.75,1.2,8.2,.4,STEEL); [box(6.9,k*3.2,0,.3,2.2,5.9,ORANGE,bev=.03) for k in(-1,1)]; light(9,0,5.3,700,WARM,.6); light(16,1,5,500,WARM,.6)
        cyl(-16,0,0,7.5,.12,CONC,n=64); ring(-16,0,.12,6.3,.25,.02,WHITE); ring(-16,0,.12,3,.2,.02,ORANGE); [cyl(-16+7.1*math.cos(a),7.1*math.sin(a),.12,.09,.12,LC,n=10) for a in np.arange(0,6.28,.5236)]; crate(-3,7.5,0,1.3,20); crate(-4.6,7.9,0,1,50); container(-3,-10.5,0,GREEN,8); [lantern(-7,k*5.6,2.4,90,0) or cyl(-7,k*5.6,0,.05,2.5,STEEL) for k in(-1,1)]; suit(-16,0,0,.12)
        entry(); world((.34,.42,.62),.55); s=bpy.data.lights.new('s','SUN'); s.energy=3.4; s.color=(1,.68,.42); s.angle=.02; o=bpy.data.objects.new('s',s); sc.collection.objects.link(o); a=math.radians(200); dx,dz=math.sin(a),math.cos(a); L=(-.89863,.29237,.32708); uu=L[0]*dx+L[2]*dz; vv_=L[0]*-dz+L[2]*dx; o.rotation_euler=Vector((uu,-vv_,L[1]+.12)).to_track_quat('Z','Y').to_euler()
        cam((-37,9,5.5),(6,-1,6.5),24); render(1200,675,80,.35)
    else:
        shell(); {'plaza':lambda:(plaza(),entry()),'store':store,'hall':hall,'bed':bed,'mess':mess,'shop':shop,'control':control}[SHOT]()
        if dk: world((.1,.13,.19),1)
        if SHOT=='plaza':
            mess_((46,58,-8,9),26); mess_((58,72,-13,13),18,2); siren(43,-3.2,4.4,150); siren(62.5,16.2,5.7,200); siren(81.3,1.2,4.5,120); suit(50.5,3.2,-12); dk and lamp((50.9,3.1,1.45),(64,-2.5,1.6),3200,50); cam((45.2,5.2,2.3),(64,-1.5,2.7),19); render(exp=.5*dk)
        if SHOT=='store': mess_((46,66,51,54.6),16); siren(89.3,46.0,5.2,160); siren(89.3,58,7,160); suit(50.5,52.6,0); dk and lamp((50.9,52.6,1.45),(70,53,1.5),4200,42); cam((44.6,52.4,3.1),(70,53,2.1),18); render(exp=.5*dk)
        if SHOT=='hall': mess_((98,112,7,19),14); suit(99.4,15.6,-20); siren(108,21.6,4.3,70); light(105,13,2.2,60,(.3,.65,1),.5,keep=True); dk and lamp((99.8,15.5,1.45),(107,10.5,1),900,48); cam((96.9,16.9,2.4),(106.5,12,1.3),18); render(exp=.5*dk)
        if SHOT=='bed': mess_((59,63,-44.5,-39.5),9); dk and lamp((61.5,-38.9,1.5),(60.7,-43.6,.9),420,62); cam((61.3,-38.55,1.75),(60.9,-44,1.05),15); render(exp=.4*dk)
        if SHOT=='shop':
            mess_((104,118,39,49),22); craft(106.8,48.6,0,70,2); craft(117.5,38.3,0,10,4); siren(104.5,49.5,3.6,110); box(117.43,41.6,1.27,.03,1.98,1.1,SON); light(117,41.6,1.8,40,(.2,.6,1),.5,keep=True); suit(106.2,41.3,18); dk and lamp((106.6,41.4,1.45),(112.6,44.3,1),1300,50); cam((103.3,40.2,2.15),(112.5,44.4,1.3),18); render(exp=.5*dk)
        if SHOT=='mess': cam((92.8,-24.6,2.4),(103,-31.5,1.2),18); render()
        if SHOT=='control': cam((24.6,-12.2,2.1),(33,-15.8,1.5),17); render()
