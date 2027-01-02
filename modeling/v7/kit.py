import bpy,math,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import maximum_filter,gaussian_filter
V=np.array
rad=np.radians
def sp(*a):
    a=np.array(a,float)
    if len(a)==1: return lambda x:np.full_like(np.asarray(x,float),a[0])
    return PchipInterpolator(np.linspace(0,1,len(a)),a)
def sm(x,a,b):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
class Kit:
    def __init__(s):
        bpy.ops.wm.open_mainfile(filepath='/home/claude/w/cur.blend')
        s.sc=bpy.context.scene
        s.body=[o for o in s.sc.objects if o.type=='MESH' and len(o.data.vertices)>500][0]
        s.arm=[o for o in s.sc.objects if o.type=='ARMATURE'][0]
        for o in list(s.sc.objects):
            if o.type in('LIGHT','CAMERA') or (o.type=='MESH' and o!=s.body): bpy.data.objects.remove(o)
        me=s.body.data;gn=[g.name for g in s.body.vertex_groups]
        mw=s.body.matrix_world
        s.co=[mw@v.co for v in me.vertices]
        dom=[]
        for v in me.vertices:
            g=max(v.groups,key=lambda g:g.weight) if v.groups else None
            dom.append(gn[g.group] if g else '')
        s.faces=[tuple(p.vertices) for p in me.polygons];s.fd=[dom[f[0]] for f in s.faces]
        s.bv={};s.mats={};s.plates=[]
    def J(s,n): return V(s.arm.matrix_world@s.arm.data.bones[n].head_local)
    def tree(s,bones):
        k=tuple(bones)
        if k not in s.bv: s.bv[k]=BVHTree.FromPolygons(s.co,[f for f,d in zip(s.faces,s.fd) if d in bones])
        return s.bv[k]
    # charts: return origin,dir arrays for (a,t)
    def cyl(s,A,B,front=(0,-1,0),out=(1,0,0)):
        A,B=V(A,float),V(B,float);ax=(B-A)/np.linalg.norm(B-A)
        f=V(front,float);f-=ax*f.dot(ax);f/=np.linalg.norm(f);o=np.cross(ax,f);
        if o.dot(V(out,float))<0:o=-o
        def ch(a,t):
            a=rad(a)[...,None];return A+(B-A)*t[...,None],np.cos(a)*f+np.sin(a)*o
        return ch,False
    def zcyl(s,c=(0,0)):   # t = absolute z
        def ch(a,t):
            a=rad(a)[...,None];o=np.zeros(t.shape+(3,));o[...,0]=c[0];o[...,1]=c[1];o[...,2]=t
            return o,np.sin(a)*V([1,0,0])-np.cos(a)*V([0,1,0])
        return ch,False
    def sph(s,C):          # a azimuth(0 front,90 out), t elevation
        C=V(C,float)
        def ch(a,t):
            a,t=rad(a)[...,None],rad(t)[...,None]
            return np.broadcast_to(C,a.shape[:-1]+(3,)),np.cos(t)*(np.sin(a)*V([1,0,0])-np.cos(a)*V([0,1,0]))+np.sin(t)*V([0,0,1])
        return ch,True
    def hsph(s,C):         # a = lateral, t = over the top (0 front,90 top,180 back)
        C=V(C,float)
        def ch(a,t):
            a,t=rad(a)[...,None],rad(t)[...,None]
            return np.broadcast_to(C,a.shape[:-1]+(3,)),np.cos(a)*(-np.cos(t)*V([0,1,0])+np.sin(t)*V([0,0,1]))+np.sin(a)*V([1,0,0])
        return ch,True
    def plate(s,name,*a,**kw):
        if name in s.skip: return
        if name in s.over and not kw.pop('_x',0):
            n=dict(zip(('chart','hit','bone','L','R','bot','top','h'),a));n.update(kw);n.update(s.over[name]);return s._plate(name,**n)
        return s._plate(name,*a,**kw)
    skip=();over={}
    def _plate(s,name,chart,hit,bone,L,R,bot,top,h,mat='paint',th=.007,lip=.004,lw=.006,deg=3,pc=97,sig=7,nu=170,nv=170,mirror=True,mx=5,stripe=False,cuts=()):
        ch=chart[0];g=lambda n:(lambda x:x+.13*-np.sin(2*np.pi*x))(np.linspace(0,1,n));u,v=np.meshgrid(g(nu),g(nv))
        L,R,bot,top=[f if callable(f) else sp(*np.atleast_1d(f)) for f in(L,R,bot,top)]
        a=L(v)*(1-u)+R(v)*u;t=bot(u)*(1-v)+top(u)*v
        o,d=ch(a,t);tr=s.tree(hit);r=np.full(u.shape,np.nan)
        for i in range(0,nv,2):
            for j in range(0,nu,2):
                p=V(o[i,j])+d[i,j]*.45;q=tr.ray_cast(Vector(p),Vector(-d[i,j]),.45)
                if q[0] is not None:r[i:i+2,j:j+2]=.45-q[3]
        bad=np.isnan(r)
        if bad.all(): print('MISS',name);return
        if bad.any():
            from scipy.ndimage import distance_transform_edt as E
            ix=E(bad,return_distances=False,return_indices=True);r=r[tuple(ix)]
        r=gaussian_filter(maximum_filter(r,mx,mode='nearest'),2,mode='nearest')
        U,W_=2*u-1,2*v-1;B_=np.stack([U**i*W_**j for i in range(deg+1) for j in range(deg+1-i)],-1).reshape(-1,(deg+1)*(deg+2)//2)
        c_,*_=np.linalg.lstsq(B_,r.ravel(),rcond=None);fit=(B_@c_).reshape(r.shape)
        r=fit+min(max(np.percentile(r-fit,pc),0),.02)
        H=h(u,v) if callable(h) else np.full_like(u,h)
        P0=o+d*(r+H)[...,None]
        du=np.linalg.norm(np.diff(P0,axis=1),axis=-1);dv=np.linalg.norm(np.diff(P0,axis=0),axis=-1)
        cu=np.concatenate([np.zeros((nv,1)),np.cumsum(du,1)],1);cv=np.concatenate([np.zeros((1,nu)),np.cumsum(dv,0)],0)
        e=np.minimum(np.minimum(cu,cu[:,-1:]-cu),np.minimum(cv,cv[-1:]-cv))
        q=np.clip(1-e/lw,0,1)
        rr=r+H-lip*(1-np.sqrt(np.maximum(1-q**2,0)))
        msk=np.zeros_like(u)
        for (u0,v0,u1,v1,w0,w1) in cuts:
            i0=np.array([np.interp(.5,[0,1],[0,1])]);w0,w1=w0*1.5,w1*1.5;
            f=lambda uu,vv:P0[np.argmin(np.abs(v[:,0]-vv)),np.argmin(np.abs(u[0]-uu))]
            a0,a1=f(u0,v0),f(u1,v1);L_=a1-a0;t_=np.clip(((P0-a0)@L_)/(L_@L_),0,1);D=np.linalg.norm(P0-a0-t_[...,None]*L_,axis=-1)
            msk=np.maximum(msk,1-sm(D-(w0+(w1-w0)*t_),-.001,.001))
        rr=rr-.007*msk
        P=o+d*rr[...,None]
        Q=o+d*(rr-th)[...,None]
        nv_,nu_=u.shape;n=nu_*nv_
        idx=np.arange(n).reshape(nv_,nu_);F=[]
        A,B,C,D=idx[:-1,:-1].ravel(),idx[:-1,1:].ravel(),idx[1:,1:].ravel(),idx[1:,:-1].ravel()
        F+=list(zip(A,B,C,D));F+=list(zip(D+n,C+n,B+n,A+n))
        ring=np.concatenate([idx[0,:],idx[1:,-1],idx[-1,-2::-1],idx[-2:0:-1,0]]);r2=np.roll(ring,-1)
        F+=list(zip(r2,ring,ring+n,r2+n))
        W=np.concatenate([P.reshape(-1,3),Q.reshape(-1,3)])
        for side in ((1,-1) if mirror else (1,)):
            X=W*V([side,1,1]);b=bone+('_l' if side>0 else '_r') if bone+'_l' in s.arm.data.bones else bone
            me=bpy.data.meshes.new(name);me.from_pydata(X.tolist(),[],[tuple(int(k) for k in f) for f in F]);
            import bmesh;bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
            me.shade_smooth();at=me.attributes.new('rx','FLOAT','POINT');at.data.foreach_set('value',(X[:,0] if stripe else np.full(len(X),9.)).astype(np.float32));me.set_sharp_from_angle(angle=rad(38))
            ob=bpy.data.objects.new(name,me);s.sc.collection.objects.link(ob);me.materials.append(s.mats[mat])
            if len(cuts):
                me.materials.append(s.mats['under']);fm=(msk[:-1,:-1]+msk[1:,1:]+msk[1:,:-1]+msk[:-1,1:]).ravel()/4>.55
                mi=np.zeros(len(me.polygons),int);mi[:len(fm)]=fm;me.polygons.foreach_set('material_index',mi.astype(np.int32))
            g=ob.vertex_groups.new(name=b);g.add(list(range(len(W))),1,'REPLACE')
            m=ob.modifiers.new('a','ARMATURE');m.object=s.arm;s.plates.append(ob)
    def mat(s,n,col,metal=0,rough=.3,coat=0,emit=0,stripe=None):
        m=bpy.data.materials.new(n);m.use_nodes=True;nt=m.node_tree;b=[x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0]
        b.inputs['Base Color'].default_value=(*col,1);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough
        b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.04
        if emit:b.inputs['Emission Color'].default_value=(*col,1);b.inputs['Emission Strength'].default_value=emit
        if stripe:
            N=nt.nodes;K=nt.links;at=N.new('ShaderNodeAttribute');at.attribute_name='rx'
            ab=N.new('ShaderNodeMath');ab.operation='ABSOLUTE';K.new(at.outputs['Fac'],ab.inputs[0])
            cm=N.new('ShaderNodeMath');cm.operation='COMPARE';cm.inputs[1].default_value=stripe[0];cm.inputs[2].default_value=stripe[1];K.new(ab.outputs[0],cm.inputs[0])
            mx=N.new('ShaderNodeMix');mx.data_type='RGBA';mx.inputs[6].default_value=(*col,1);mx.inputs[7].default_value=(*stripe[2],1);K.new(cm.outputs[0],mx.inputs[0]);K.new(mx.outputs[2],b.inputs['Base Color'])
        s.mats[n]=m;return m
    def studio(s,bgc=(.035,.037,.042)):
        sc=s.sc;w=sc.world;nt=w.node_tree;bg=[n for n in nt.nodes if n.type=='BACKGROUND'][0]
        bg.inputs[0].default_value=(*bgc,1);bg.inputs[1].default_value=1
        def area(loc,tgt,e,sx,sy,c=(1,1,1)):
            l=bpy.data.lights.new('a','AREA');l.shape='RECTANGLE';l.energy=e;l.size=sx;l.size_y=sy;l.color=c
            o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();o.parent=s.rig;o.visible_camera=False
        s.rig=bpy.data.objects.new('rig',None);sc.collection.objects.link(s.rig)
        area((0,-.6,3.6),(0,0,1),75,1.2,2.6)
        area((-2.6,-2.2,1.5),(0,0,1.),60,.5,2.8,(1,.97,.93))
        area((2.9,-1.3,1.3),(0,0,1.),38,.35,2.8,(.85,.93,1))
        area((2.2,2.6,1.9),(0,0,1.1),95,.6,2.6,(.9,.95,1))
        area((-2.2,2.6,1.9),(0,0,1.1),80,.6,2.6)
        area((0,-4,.6),(0,0,.9),25,3,1)
        me=bpy.data.meshes.new('fl');me.from_pydata([(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)],[],[(0,1,2,3)])
        f=bpy.data.objects.new('floor',me);sc.collection.objects.link(f);me.materials.append(s.mat('floor',(.2,.2,.2),0,.7));s.floor=f;f.is_shadow_catcher=True;sc.render.film_transparent=True;sc.render.image_settings.color_mode='RGBA'
        c=bpy.data.cameras.new('c');s.cam=bpy.data.objects.new('c',c);sc.collection.objects.link(s.cam);sc.camera=s.cam
        r=sc.render;r.engine='CYCLES';sc.cycles.use_denoising=True;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.cycles.max_bounces=5
    def shot(s,path,ang,tgt=(0,0,.93),dist=6.5,hgt=1.0,lens=85,res=(700,1000),spp=32,turn=True):
        a=rad(ang);T=Vector(tgt);p=Vector((tgt[0]+dist*math.sin(a),tgt[1]-dist*math.cos(a),hgt));s.cam.location=p
        s.cam.rotation_euler=(T-p).to_track_quat('-Z','Y').to_euler();s.cam.data.lens=lens
        s.rig.rotation_euler=(0,0,a*.85 if turn else 0)
        r=s.sc.render;r.resolution_x,r.resolution_y=res;s.sc.cycles.samples=spp;r.filepath=path;bpy.ops.render.render(write_still=True)
        back(path)
def sheet(files,out,w=2000):
    from PIL import Image
    a=[Image.open(f).convert('RGB') for f in files];o=Image.new('RGB',(sum(x.width for x in a),a[0].height));x=0
    for i in a:o.paste(i,(x,0));x+=i.width
    o.resize((w,int(o.height*w/o.width))).save(out)

def back(path,c0=(196,199,203),c1=(104,109,116)):
    from PIL import Image
    im=Image.open(path).convert('RGBA');w,h=im.size;y,x=np.mgrid[0:h,0:w]
    q=np.clip(np.hypot((x/w-.5)*1.0,(y/h-.42)*.95)/.75,0,1)[...,None]**1.4
    g=(V(c0)*(1-q)+V(c1)*q);a=np.asarray(im).astype(float);al=a[...,3:]/255
    Image.fromarray((a[...,:3]*al+g*(1-al)).clip(0,255).astype('uint8')).save(path)


import json,struct
from mathutils import Matrix,Quaternion
def rg(p):
    d=open(p,'rb').read();n=struct.unpack('<I',d[12:16])[0];return json.loads(d[20:20+n]),d[28+n:]
R0='/home/claude/dl/exosuit-simulator/'
def acc(j,b,i):
    a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']];c={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
    ty={5126:'<f4',5122:'<i2',5120:'i1'}[a['componentType']];o=bv.get('byteOffset',0)+a.get('byteOffset',0)
    x=np.frombuffer(b,ty,a['count']*c,o).reshape(-1,c).astype(float)
    return x if ty=='<f4' else x/(32767 if ty=='<i2' else 127)
def anim(k,clip,frame):
    A=k.arm
    if A.animation_data:A.animation_data_clear()
    if not hasattr(k,'g'):k.g=rg(R0+'public/models/suit.glb')[0];k.mg=rg(R0+'motion/suit_motions_all.glb')
    N=k.g['nodes'];par={c:i for i,n in enumerate(N) for c in n.get('children',[])};ix={n.get('name'):i for i,n in enumerate(N)}
    def loc(n,t=None,r=None):
        t=n.get('translation',(0,0,0)) if t is None else t;r=n.get('rotation',(0,0,0,1)) if r is None else r
        return Matrix.Translation(Vector(t))@Quaternion((r[3],r[0],r[1],r[2])).normalized().to_matrix().to_4x4()
    ov={}
    if clip:
        j,b=k.mg;an=[a for a in j['animations'] if a['name']==clip][0]
        T=max(acc(j,b,s['input']).max() for s in an['samplers'])*frame
        for c in an['channels']:
            sm_=an['samplers'][c['sampler']];t=acc(j,b,sm_['input']).ravel();y=acc(j,b,sm_['output']);p=c['target']['path']
            if p=='scale':continue
            q=int(np.clip(np.searchsorted(t,T)-1,0,max(len(t)-2,0)));w=np.clip((T-t[q])/(t[min(q+1,len(t)-1)]-t[q]+1e-9),0,1);y0,y1=y[q],y[min(q+1,len(t)-1)]
            if p=='rotation' and y0@y1<0:y1=-y1
            ov.setdefault(j['nodes'][c['target']['node']]['name'],{})['t' if p=='translation' else 'r']=y0*(1-w)+y1*w
    def glob(i,f,c):
        if i not in c:c[i]=(glob(par[i],f,c) if i in par else Matrix())@f(i)
        return c[i]
    rc,pc={},{};C=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
    D={n:C@glob(i,lambda i:loc(N[i],**ov.get(N[i].get('name'),{})),pc)@glob(i,lambda i:loc(N[i]),rc).inverted()@C.inverted() for n,i in ix.items()}
    A.matrix_world=Matrix()
    for b in A.pose.bones:
        M=b.bone.matrix_local;Dp=D[b.parent.name] if b.parent else Matrix();b.matrix_basis=M.inverted()@Dp.inverted()@D[b.name]@M
    bpy.context.view_layer.update()
    e=k.body.evaluated_get(bpy.context.evaluated_depsgraph_get());bb=e.data
    c=np.zeros(len(bb.vertices)*3);bb.vertices.foreach_get('co',c);m=V(e.matrix_world);c=c.reshape(-1,3)@m[:3,:3].T+m[:3,3];return c.min(0),c.max(0)
