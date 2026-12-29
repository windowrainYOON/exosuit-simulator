"""Joins the detail, lays out one new atlas and bakes colour, AO/roughness/metal and normal from a procedural material (Cycles)."""
import bpy, math, sys, time, numpy as np
from mathutils import Vector
RES=int(sys.argv[1]); SPP=int(sys.argv[2]); bpy.ops.wm.open_mainfile(filepath='detail.blend')
su=bpy.data.objects['Suit']; de=bpy.data.objects['Detail']; me=su.data; sc=bpy.context.scene
print('uv',[u.name for u in me.uv_layers]); U1=me.uv_layers[0].name
# colour blocking of the plates that exist already: island -> zone (0 = as it was)
exec(open('parts.py').read().split("# islands (welded)")[1].split("nr=np.zeros_like")[0],{**globals(),'np':np,'co':np.array([v.co for v in me.vertices]),'tri':np.array([tuple(p.vertices) for p in me.polygons])},(L:={}) ) if False else None
co=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); tri=np.array([tuple(p.vertices) for p in me.polygons])
_,inv=np.unique(np.round(co*2e4).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); par=list(range(inv.max()+1))
def fnd(x):
    while par[x]!=x: par[x]=par[par[x]]; x=par[x]
    return x
for a,b,c in inv[tri]:
    a,b,c=fnd(a),fnd(b),fnd(c); par[b]=a; par[c]=a
isl=np.array([fnd(x) for x in inv[tri[:,0]]]); cen=co[tri].mean(1); z=np.zeros(len(tri)); rnd=np.random.default_rng(4); val=np.zeros(len(tri))
def pick(p,zone,both=True):  # the island nearest to a point (left side), and its mirror image
    for s in ((1,-1) if both else (1,)):
        i=np.argmin(((cen-np.array([p[0]*s,p[1],p[2]]))**2).sum(1)); z[isl==isl[i]]=zone
for k in np.unique(isl): val[isl==k]=rnd.random()
def eyes():  # the lenses: what is seen through the eye openings from the front
    from mathutils.bvhtree import BVHTree
    B=BVHTree.FromPolygons([Vector(c) for c in co],[tuple(x) for x in tri])
    for s in (1,-1):
        for x,zz in ((.058,1.615),(.062,1.60),(.055,1.60)):
            q=B.ray_cast(Vector((s*x,-1,zz)),Vector((0,1,0)))
            f=isl==isl[q[2]]; print('lens',s,x,zz,'tris',f.sum(),'depth',round(q[0].y,3),'size',np.ptp(co[tri[f]].reshape(-1,3),axis=0).round(3))
            if f.sum()<400: z[f]=6
pick((0,-.16,1.235),2); pick((.19,.05,.045),2); pick((.10,-.10,1.485),2); pick((.12,-.12,1.01),5); pick((.145,-.115,.50),5); pick((.10,-.0,1.52),5); pick((.19,-.16,.03),5); eyes()
at=me.attributes.new('zone','FLOAT','FACE'); at.data.foreach_set('value',z.astype('f'))
a2=me.attributes.new('rnd','FLOAT','FACE'); a2.data.foreach_set('value',val.astype('f'))
d2=de.data; b2=d2.attributes.new('rnd','FLOAT','FACE'); b2.data.foreach_set('value',np.full(len(d2.polygons),.5,'f')); d2.uv_layers.new(name=U1)
n1=len(me.polygons)
for l in (me,d2): u=l.uv_layers.new(name='UV2'); l.uv_layers.active=u; 
q=np.empty(len(me.loops)*2,'f'); me.uv_layers[U1].data.foreach_get('uv',q); me.uv_layers['UV2'].data.foreach_set('uv',q)
bpy.ops.object.select_all(action='DESELECT'); vl=bpy.context.view_layer
de.select_set(True); vl.objects.active=de; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.0,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
d2.materials.clear(); d2.materials.append(me.materials[0])
su.select_set(True); vl.objects.active=su; bpy.ops.object.join(); me=su.data; print('joined',len(me.polygons),[u.name for u in me.uv_layers])
me.uv_layers.active=me.uv_layers['UV2']; me.uv_layers['UV2'].active_render=True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); t=time.time(); bpy.ops.uv.pack_islands(rotate=True,rotate_method='ANY',shape_method='CONCAVE',margin_method='FRACTION',margin=1.6/2048); bpy.ops.object.mode_set(mode='OBJECT'); print('pack',time.time()-t)
u=np.empty(len(me.loops)*2,'f'); me.uv_layers['UV2'].data.foreach_get('uv',u); u=u.reshape(-1,3,2); ar=np.abs((u[:,1,0]-u[:,0,0])*(u[:,2,1]-u[:,0,1])-(u[:,2,0]-u[:,0,0])*(u[:,1,1]-u[:,0,1])).sum()/2; print('atlas used %.0f%%'%(ar*100),u.min(),u.max())
# cleaned old normal map: the grooves were cut without antialiasing
from PIL import Image, ImageFilter
Image.open('nor.png').convert('RGB').filter(ImageFilter.GaussianBlur(1.3)).save('nor_s.png'); Image.open('col.png').convert('RGB').resize((2048,2048),Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6)).save('col_s.png'); Image.open('orm.png').convert('RGB').resize((2048,2048),Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6)).save('orm_s.png')
m=bpy.data.materials.new('Bake'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); K=nt.links.new
def N(t,**k):
    x=nt.nodes.new(t)
    for a,b in k.items(): setattr(x,a,b)
    return x
def inp(x,i,v):
    s=x.inputs[i]
    if hasattr(v,'links') or isinstance(v,bpy.types.NodeSocket): K(v,s)
    else: s.default_value=v
def M(op,a,b=0.,c=None,clamp=False):
    x=N('ShaderNodeMath',operation=op,use_clamp=clamp); inp(x,0,a); inp(x,1,b)
    if c is not None: inp(x,2,c)
    return x.outputs[0]
def ss(v,a,b): x=N('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP'); inp(x,0,v); inp(x,1,a); inp(x,2,b); return x.outputs[0]
def mix(f,a,b): 
    x=N('ShaderNodeMix',data_type='RGBA'); inp(x,0,f); s=[i for i in x.inputs if i.type=='RGBA']; inp(x,list(x.inputs).index(s[0]),a); inp(x,list(x.inputs).index(s[1]),b); return [o for o in x.outputs if o.type=='RGBA'][0]
def mixf(f,a,b): return M('ADD',M('MULTIPLY',a,M('SUBTRACT',1.,f)),M('MULTIPLY',b,f))
def tex(p,cs): x=N('ShaderNodeTexImage'); x.image=bpy.data.images.load('//'+p); x.image.colorspace_settings.name=cs; uv=N('ShaderNodeUVMap',uv_map=U1); K(uv.outputs[0],x.inputs[0]); return x
G=lambda v:(v,v,v,1) if not isinstance(v,tuple) else (*v,1)
pos=N('ShaderNodeTexCoord').outputs['Object']
def noise(sc_,det=3.,rough=.55,st=None):
    x=N('ShaderNodeTexNoise'); x.inputs['Scale'].default_value=sc_; x.inputs['Detail'].default_value=det; x.inputs['Roughness'].default_value=rough
    if st: mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=st; K(pos,mp.inputs[0]); K(mp.outputs[0],x.inputs['Vector'])
    else: K(pos,x.inputs['Vector'])
    return x.outputs[0]
zn=N('ShaderNodeAttribute',attribute_name='zone').outputs['Fac']; rn=N('ShaderNodeAttribute',attribute_name='rnd').outputs['Fac']
def isz(k): return M('COMPARE',zn,float(k),.4)
oc=tex('col_s.png','sRGB'); oo=tex('orm_s.png','Non-Color'); on_=tex('nor_s.png','Non-Color')
bw=N('ShaderNodeRGBToBW'); K(oc.outputs[0],bw.inputs[0]); lum=bw.outputs[0]; sp=N('ShaderNodeSeparateColor'); K(oo.outputs[0],sp.inputs[0])
old=M('MAXIMUM',isz(0),isz(6)); z6=isz(6); light=ss(lum,.16,.42); dark=M('SUBTRACT',1.,ss(lum,.05,.075))   # painted armour / soft parts, the rest is mechanical
z1,z2,z3,z4,z5=[isz(k) for k in(1,2,3,4,5)]; det=M('SUBTRACT',1.,old)
# recoloured existing plates keep their grooves: zone applies where the old map was light
hasuv=ss(M('ABSOLUTE',N('ShaderNodeUVMap',uv_map=U1).outputs[0]),0,1e-6)
white=M('MAXIMUM',M('MULTIPLY',old,light),z1); soft=M('MULTIPLY',old,dark); mech=M('SUBTRACT',old,M('ADD',M('MULTIPLY',old,light),soft),clamp=True)
bev=N('ShaderNodeBevel',samples=8); bev.inputs['Radius'].default_value=.0022; geo=N('ShaderNodeNewGeometry'); dt=N('ShaderNodeVectorMath',operation='DOT_PRODUCT'); K(bev.outputs[0],dt.inputs[0]); K(geo.outputs['Normal'],dt.inputs[1])
curv=M('SUBTRACT',1.,dt.outputs['Value']); ao=N('ShaderNodeAmbientOcclusion',samples=12); ao.inputs['Distance'].default_value=.035; aov=ao.outputs['AO']; ao2=N('ShaderNodeAmbientOcclusion',samples=8); ao2.inputs['Distance'].default_value=.006; aos=ao2.outputs['AO']
n1_,n2_,n3_=noise(9.,4.),noise(70.,5.,.65),noise(260.,3.)
convex=ss(aos,.65,.92); wear=M('MULTIPLY',M('MULTIPLY',ss(M('ADD',curv,M('MULTIPLY',M('SUBTRACT',n2_,.5),.10)),.02,.062),convex),ss(n1_,.30,.58)); wear=M('MULTIPLY',wear,M('ADD',white,M('ADD',z2,z5),clamp=True))
chip=M('MULTIPLY',ss(n2_,.70,.73),M('MULTIPLY',ss(n1_,.55,.7),M('ADD',white,M('ADD',z2,z5),clamp=True)))
scr=M('MAXIMUM',ss(noise(60.,2.,.5,(1.,9.,.35)),.69,.72),ss(noise(55.,2.,.5,(7.,1.,.5)),.71,.74))
col=mix(mech,G(.0),G((.115,.12,.128))); 
var=M('ADD',.93,M('ADD',M('MULTIPLY',rn,.15),M('MULTIPLY',M('SUBTRACT',n1_,.5),.10)))
def tint(c): 
    x=N('ShaderNodeVectorMath',operation='SCALE'); x.inputs[0].default_value=c; K(var,x.inputs['Scale']); return x.outputs[0]
col=mix(white,col,tint((.60,.615,.63))); col=mix(soft,col,G((.021,.022,.025))); col=mix(z2,col,tint((.050,.054,.062))); col=mix(z3,col,G((.018,.019,.021))); col=mix(z4,col,G((.42,.43,.45))); col=mix(z5,col,tint((.30,.315,.335)))
col=mix(z6,col,G((.006,.007,.009)))
line=M('MULTIPLY',M('MULTIPLY',old,light),M('SUBTRACT',1.,ss(lum,.30,.50))); col=mix(M('MULTIPLY',line,.8),col,G((.03,.031,.034)))
col=mix(M('MAXIMUM',wear,M('MULTIPLY',chip,.75)),col,G((.50,.50,.49))); grime=M('MULTIPLY',M('SUBTRACT',1.,ss(aov,.25,.85)),M('ADD',.55,M('MULTIPLY',n2_,.5))); col=mix(M('MULTIPLY',grime,.72,clamp=True),col,G((.020,.019,.018)))
metal=mixf(soft,.86,.0); metal=mixf(z3,metal,.7); metal=mixf(white,metal,.62); metal=mixf(z2,metal,.55); metal=mixf(M('MAXIMUM',wear,chip),metal,1.); metal=mixf(M('MULTIPLY',grime,.7,clamp=True),metal,.1)
rough=mixf(white,.42,.33); rough=mixf(soft,rough,.74); rough=mixf(z2,rough,.40); rough=mixf(z4,rough,.2); rough=mixf(z5,rough,.36)
rough=mixf(z6,rough,.10); rough=M('ADD',rough,M('ADD',M('MULTIPLY',M('SUBTRACT',n1_,.5),.22),M('MULTIPLY',M('SUBTRACT',n3_,.5),.10))); rough=M('ADD',rough,M('MULTIPLY',scr,.16)); rough=mixf(wear,rough,.26); rough=M('ADD',rough,M('MULTIPLY',grime,.35),clamp=True)
nm=N('ShaderNodeNormalMap',uv_map=U1); K(on_.outputs[0],nm.inputs['Color']); K(M('MULTIPLY',old,1.),nm.inputs['Strength'])
bn=N('ShaderNodeBevel',samples=8); bn.inputs['Radius'].default_value=.0011; K(nm.outputs[0],bn.inputs['Normal'])
vo=N('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE'); vo.inputs['Scale'].default_value=330.; vo.inputs['Randomness'].default_value=.0; K(pos,vo.inputs['Vector'])
soft=M('MULTIPLY',soft,M('SUBTRACT',1.,z6)); hgt=M('ADD',M('MULTIPLY',M('MULTIPLY',soft,ss(vo.outputs[0],.0,.25)),.00035),M('ADD',M('MULTIPLY',M('MAXIMUM',wear,chip),-.00016),M('MULTIPLY',M('MULTIPLY',n3_,white),.000012)))
bp=N('ShaderNodeBump'); bp.inputs['Strength'].default_value=1.; bp.inputs['Distance'].default_value=1.; K(hgt,bp.inputs['Height']); K(bn.outputs[0],bp.inputs['Normal'])
cc=N('ShaderNodeCombineColor'); K(M('MULTIPLY',ss(aov,.0,.95),mixf(old,1.,sp.outputs[0])),cc.inputs[0]); K(M('MAXIMUM',rough,.16),cc.inputs[1]); K(metal,cc.inputs[2])
out=N('ShaderNodeOutputMaterial'); em=N('ShaderNodeEmission'); bs=N('ShaderNodeBsdfPrincipled'); K(bp.outputs[0],bs.inputs['Normal'])
me.materials.clear(); me.materials.append(m); me.polygons.foreach_set('material_index',np.zeros(len(me.polygons),int))
sc.render.engine='CYCLES'; sc.cycles.samples=SPP; sc.cycles.use_denoising=False; sc.render.bake.margin=10; sc.render.bake.margin_type='EXTEND'
bpy.ops.object.select_all(action='DESELECT'); su.select_set(True); vl.objects.active=su
for a in bpy.data.objects:
    if a.type=='ARMATURE': a.data.pose_position='REST'
imgs={}
for nme,srcs,typ,cs in (('col',col,'EMIT','sRGB'),('orm',cc.outputs[0],'EMIT','Non-Color'),('nor',None,'NORMAL','Non-Color')):
    im=bpy.data.images.new('n_'+nme,RES,RES,float_buffer=False); im.colorspace_settings.name=cs; tn=N('ShaderNodeTexImage'); tn.image=im; nt.nodes.active=tn
    if srcs is not None: K(srcs,em.inputs[0]); K(em.outputs[0],out.inputs[0])
    else: K(bs.outputs[0],out.inputs[0])
    t=time.time(); bpy.ops.object.bake(type=typ,use_clear=True); im.filepath_raw=f'//n_{nme}.png'; im.file_format='PNG'; im.save(); print('bake',nme,round(time.time()-t)); imgs[nme]=im
# final material: what the game gets
f=bpy.data.materials.new('SuitMat'); f.use_nodes=True; q=f.node_tree; b=[x for x in q.nodes if x.type=='BSDF_PRINCIPLED'][0]
def ti(im): x=q.nodes.new('ShaderNodeTexImage'); x.image=im; return x
q.links.new(ti(imgs['col']).outputs[0],b.inputs['Base Color']); o=ti(imgs['orm']); s=q.nodes.new('ShaderNodeSeparateColor'); q.links.new(o.outputs[0],s.inputs[0]); q.links.new(s.outputs[1],b.inputs['Roughness']); q.links.new(s.outputs[2],b.inputs['Metallic'])
nmn=q.nodes.new('ShaderNodeNormalMap'); q.links.new(ti(imgs['nor']).outputs[0],nmn.inputs['Color']); q.links.new(nmn.outputs[0],b.inputs['Normal'])
me.materials.clear(); me.materials.append(f); me.uv_layers.remove(me.uv_layers[U1])
bpy.ops.wm.save_as_mainfile(filepath='final.blend')
