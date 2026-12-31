"""The jumbo: shape from FlightGear's 747-8 (GPL 2.0+), paint our own, no airline, no maker's marks. python3 jumbo.py <747-8i.ac> <out dir>
out: jumbo.bin (u32 head length, JSON, planes), jumbo-<sheet>-<livery>.webp (rgb paint, alpha = how much bare metal), jumbo-<sheet>-n.webp (seams as bumps)"""
import sys,os,json,numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import ac, bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from PIL import Image,ImageFilter
from scipy.ndimage import gaussian_filter as G, distance_transform_edt, zoom
SRC,OUT=sys.argv[1:3]; mats,objs=ac.load(SRC); SUN=np.array(json.load(open(os.path.dirname(os.path.abspath(__file__))+'/sun.json')))
DROP=('_in','.in','cockpitdoor','lav','fuselage.002','Plane.001','cabinlighting','carpet','beacon','cockpitshell_0_1_1')
P,N,U,K,I=[],[],[],[],[]; n0=0; SHEET={'fuselage.png':0,'wings.png':1,'turbofan.png':2}
tri={0:[],1:[],2:[]}
seen=set()
for o in objs:
    if any(o['name'].endswith(d) or o['name'].startswith(d) for d in DROP) or o['tex']=='cockpit.png': continue
    V=np.c_[o['V'][:,2],o['V'][:,1],-o['V'][:,0]]; T=[]; UV=[]; M=[]
    for fl,m,vs in o['S']:
        if fl&15: continue
        for a in range(1,len(vs)-1): t=(vs[0],vs[a],vs[a+1]); T.append([int(q[0]) for q in t]); UV.append([(q[1],q[2]) for q in t]); M.append(m)
    if not T: continue
    T=np.array(T); UV=np.array(UV); key=(o['name'],len(T),tuple(V.min(0).round(2)));
    if key in seen: continue
    seen.add(key); k=SHEET.get(o['tex'],3); 
    if o['name'].startswith('cabinwindows'): k=4
    elif k==3: k=5 if 'cockpitshell' in o['name'] else 6 if 'intake' in o['name'] else 7
    if o['name'].startswith('blades'): k=8
    X=V[T]; fn=np.cross(X[:,1]-X[:,0],X[:,2]-X[:,0]); ar=np.linalg.norm(fn,axis=1); ok=ar>1e-7; X,fn,ar,UV,T=X[ok],fn[ok],ar[ok],UV[ok],T[ok]; u=fn/ar[:,None]
    # smooth normals under 38 degrees, welded by place
    _,w=np.unique(np.round(X.reshape(-1,3),3),axis=0,return_inverse=True); w=w.reshape(-1,3); by={}
    for f in range(len(w)):
        for c in w[f]: by.setdefault(c,[]).append(f)
    nn=np.zeros_like(X); 
    for f in range(len(w)):
        for c in range(3): g=np.array(by[w[f,c]]); d=u[g]@u[f]; g=g[d>.79]; s=(u[g]*ar[g][:,None]).sum(0); nn[f,c]=s/np.linalg.norm(s)
    if k in tri: tri[k].append((X,nn,UV))
    # split long edges so that light can be baked per corner
    lim=.75 if k in(0,1,2,4) else 9
    q=[(X[f],nn[f],UV[f]) for f in range(len(X))]
    if k!=4:
        while q:
            x,m,t=q.pop(); L=[np.linalg.norm(x[(i+1)%3]-x[i]) for i in range(3)]; j=int(np.argmax(L))
            if L[j]>lim: a,b,c=j,(j+1)%3,(j+2)%3; h=lambda z:(z[a]+z[b])/2; mm=h(m); mm/=np.linalg.norm(mm)+1e-9; q.append((np.array([x[a],h(x),x[c]]),np.array([m[a],mm,m[c]]),np.array([t[a],h(t),t[c]]))); q.append((np.array([h(x),x[b],x[c]]),np.array([mm,m[b],m[c]]),np.array([h(t),t[b],t[c]])))
            else: P.append(x); N.append(m); U.append(t); K.append(k)
    else: P+=list(X); N+=list(nn); U+=list(UV); K+=[k]*len(X)
P,N,U,K=np.array(P).reshape(-1,3),np.array(N).reshape(-1,3),np.array(U).reshape(-1,2),np.repeat(np.array(K),3)
q=np.c_[np.round(P,3),np.round(N,2),np.round(U,4),K]; _,i,inv=np.unique(q,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); P,N,U,K=P[i],N[i],U[i],K[i]; F=inv.reshape(-1,3); print('corners',len(P),'triangles',len(F))
bvh=BVHTree.FromPolygons(P.tolist(),F.tolist()); rng=np.random.default_rng(2); D=rng.normal(size=(64,3)); D/=np.linalg.norm(D,axis=1)[:,None]; ao=np.zeros(len(P)); sun=np.zeros(len(P))
jit=[SUN+rng.normal(0,.012,3) for _ in range(5)]
for a in range(len(P)):
    n=N[a]; o=Vector(P[a]+n*.03); d=D+n*1.02; d/=np.linalg.norm(d,axis=1)[:,None]; h=0
    for r in d[:28]: 
        c=bvh.ray_cast(o,Vector(r),14.)
        if c[0] is not None: h+=1-(c[3]/14)**.7*.8
    ao[a]=1-h/28
    if n@SUN>-.05: sun[a]=np.mean([bvh.ray_cast(o,Vector(j),90.)[0] is None for j in jit])
B=b''.join(x.tobytes()+b'\0'*(-len(x.tobytes())%4) for x in (P.astype('<f4'),np.c_[np.round(N*127),K*8].astype('i1'),U.astype('<f4'),np.round(np.c_[ao,sun]*255).clip(0,255).astype('u1'),F.astype('<u4')))
h=json.dumps(dict(nv=len(P),ni=F.size,lo=P.min(0).tolist(),hi=P.max(0).tolist())).encode(); h+=b' '*(-len(h)%4); open(f'{OUT}/jumbo.bin','wb').write(len(h).to_bytes(4,'little')+h+B); print(P.min(0),P.max(0))

# ---------------------------------------------------------------- paint: every texel knows where on the aircraft it lies
def chart(k,W,H):
    pos=np.full((H,W,3),np.nan,np.float32); nor=np.zeros((H,W,3),np.float32)
    for X,nn,UV in tri[k]:
        for x,m,t in zip(X,nn,UV):
            a=np.c_[t[:,0]*W-.5,(1-t[:,1])*H-.5]; lo=np.maximum(np.floor(a.min(0)).astype(int)-1,0); hi=np.minimum(np.ceil(a.max(0)).astype(int)+2,(W,H)); 
            if (hi<=lo).any(): continue
            gx,gy=np.meshgrid(np.arange(lo[0],hi[0]),np.arange(lo[1],hi[1])); e0,e1=a[1]-a[0],a[2]-a[0]; dt=e0[0]*e1[1]-e0[1]*e1[0]
            if abs(dt)<1e-6: continue
            px,py=gx-a[0,0],gy-a[0,1]; b=(px*e1[1]-py*e1[0])/dt; c=(e0[0]*py-e0[1]*px)/dt; e=.6/max(1,abs(dt)**.5); ins=(b>=-e)&(c>=-e)&(b+c<=1+e); 
            if not ins.any(): continue
            w=np.stack([1-b-c,b,c],-1)[ins]; pos[gy[ins],gx[ins]]=w@x; nor[gy[ins],gx[ins]]=w@m
    miss=np.isnan(pos[...,0]); ix=distance_transform_edt(miss,return_distances=False,return_indices=True); return pos[tuple(ix)],nor[tuple(ix)],~miss
def noise(p,s,seed): # smooth value noise of any coordinates (last axis 2)
    r=np.random.default_rng(seed).random((257,257)); q=p*s; i=np.floor(q).astype(int); f=q-i; f=f*f*(3-2*f); i&=255; a=r[i[...,1],i[...,0]]; b=r[i[...,1],i[...,0]+1]; c=r[i[...,1]+1,i[...,0]]; d=r[i[...,1]+1,i[...,0]+1]; return (a*(1-f[...,0])+b*f[...,0])*(1-f[...,1])+(c*(1-f[...,0])+d*f[...,0])*f[...,1]
fbm=lambda p,s,seed: .5*noise(p,s,seed)+.3*noise(p,s*2.1,seed+1)+.2*noise(p,s*4.3,seed+2)
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); mix=lambda a,b,k: a+(np.asarray(b)-a)*k[...,None]
line=lambda d,w: np.clip(1.25-np.abs(d)/w,0,1) # d m from the middle of a line
C=lambda h: np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
def shared(p,seed):
    x,y,z=p[...,0],p[...,1],p[...,2]; return x,y,z,np.stack([z*.12+3,y+np.abs(x)*.6],-1),np.stack([z,np.arctan2(y-.6,np.abs(x)+.01)*3.2],-1)
def body(livery,W=4096,H=2048):
    p,n,ok=CH[0]; x,y,z,aft,sk=shared(p,1); tail=(z<-24)&(y>5.0); s=np.sign(x)
    LV=LIV[livery]; col=np.broadcast_to(C(LV['top']),p.shape).copy(); metal=np.zeros(z.shape); px=75/ (W*.97)
    # sweeping lines: one curve from under the nose up over the tail
    t=np.clip((33-z)/75,0,1); c1=-1.55+.5*np.sin(t*2.6)+ss(.52,1.05,t)*7.5; edge=lambda c,w=.05: ss(-w,w,c-y)
    if livery=='wave':
        col=mix(col,C(LV['belly']),edge(c1)); col=mix(col,C(LV['mid']),edge(c1+.36)*(1-edge(c1+.08))); col=mix(col,C(LV['hot']),edge(c1+.56)*(1-edge(c1+.46)))
    elif livery=='metal':
        col[:]=C('#c3c6c9'); metal[:]=1; b=((y>1.35)&(y<2.15)&~tail); w=ss(1.32,1.36,y)*(1-ss(2.2,2.24,y))*(~tail); col=mix(col,C(LV['mid']),w); metal=metal*(1-w); w=ss(2.32,2.35,y)*(1-ss(2.46,2.49,y))*(~tail); col=mix(col,C(LV['hot']),w); metal=metal*(1-w); w=ss(3.0,3.3,y)*(~tail); col=mix(col,C(LV['top']),w); metal*=1-w
        w=ss(25,30.5,z)*0+((z>28.2)&(y>2.2)&(np.abs(x)<1.3)); col=mix(col,C('#23262b'),w*1.); metal*=1-w
    else:
        g=ss(-2.4,3.6,y+.10*(z+5)*0+fbm(np.stack([z*.2,y],-1),.6,40)*.5); col=mix(C(LV['belly'])*np.ones(p.shape),C(LV['mid']),1-g); col=mix(col,C(LV['hot']),edge(c1+.05,.04)*(1-edge(c1-.1,.04)))
        r=np.random.default_rng(12); st=np.zeros(z.shape); 
        for _ in range(420):
            a=r.uniform(-40,34); b=r.uniform(-1.5,13); q=r.uniform(.02,.055)*(1+(r.random()>.94)*1.4); st=np.maximum(st,np.clip(1.3-np.hypot(z-a,y-b)/q,0,1)*r.uniform(.4,1)) if (b>c1.min()) else st
        col=mix(col,C('#eef3ff'),st*(y>c1+.4))
    # fin
    f=tail|((z<-24)&(np.abs(x)<.62)&(y>4.6)); u=(z+43)/(18.)+(y-5)*.055
    if livery=='wave': k=lambda c,w: ss(-.012,.012,w-np.abs(u+.05*np.sin(y*.9)-c)); fc=np.broadcast_to(C(LV['belly']),p.shape).copy(); fc=mix(fc,C(LV['mid']),ss(.40,.75,u+.03*np.sin(y))); fc=mix(fc,C(LV['hot']),k(.40,.022)); fc=mix(fc,C('#ffffff'),k(.47,.012)); fc=mix(fc,C(LV['top']),k(.80,.035))
    elif livery=='metal': d=np.hypot(z+36.2,y-9.4); fc=np.broadcast_to(C(LV['mid']),p.shape).copy(); fc=mix(fc,C(LV['hot']),ss(2.05,2.0,d)); fc=mix(fc,C(LV['top']),ss(1.55,1.5,d)); fc=mix(fc,C(LV['mid']),ss(1.55,1.5,d)*(((y-9.4)*1.0+np.abs(((z+36.2)*1.3)%1.2-.6)*.9)<.1)); metal=np.where(f,0,metal)
    else: d=np.hypot(z+36.4,y-9.8); d2=np.hypot(z+35.6,y-10.3); fc=col.copy(); fc=mix(fc,C('#f1e3b4'),ss(2.05,2.0,d)*(1-ss(1.85,1.8,d2)))
    col=np.where(f[...,None],fc,col)
    dirt=np.zeros(z.shape); bump=np.zeros(z.shape); th=np.arctan2(np.abs(x),-(y-.6))*3.25 # m round the skin from the keel
    fus=~tail
    for a in np.arange(-38,33,2.54): # frames where skins meet, not all as clear
        q=.35+.65*noise(np.stack([np.full(z.shape,a),th*.3],-1),.9,7); l=line(z-a,.022+px*.4)*fus; dirt+=l*.20*q; bump-=l
    for a in (1.25,3.0,5.1,7.0,8.7): l=line(th-a,.02+px*.3)*fus*(z<29); dirt+=l*.16; bump-=l
    riv=np.clip(1.2-np.hypot(((z%2.54)-.09),((th%.16)-.08))/.024,0,1)+np.clip(1.2-np.hypot(((z%2.54)-2.45),((th%.16)-.08))/.024,0,1); dirt+=riv*.07*fus; bump+=riv*.5*fus
    for a in np.arange(5.8,14,1.45): l=line(y-a,.02)*f; dirt+=l*.12; bump-=l
    l=line((z+36.9)+(y-5)*.62,.03)*f; dirt+=l*.5; bump-=l*2
    # doors: outline, step, handle
    for zz,yy,w,hh in ((24.2,1.0,1.07,1.93),(10.9,.95,1.07,1.93),(-1.0,.95,1.07,1.93),(-10.6,.95,1.07,1.93),(-26.4,1.1,1.07,1.93),(18.4,3.55,.95,1.6)):
        d=np.maximum(np.abs(z-zz)-w/2,np.abs(y-yy)-hh/2); d=np.where((np.abs(z-zz)>w/2-.18)&(np.abs(y-yy)>hh/2-.18),np.hypot(np.abs(z-zz)-w/2+.18,np.abs(y-yy)-hh/2+.18)-.18,d); l=line(d,.028)*fus; dirt+=l*.75; bump-=l*2; col=mix(col,C('#8f969d'),line(d-.09,.03)*fus*.35); q=(np.abs(z-zz-.2)<.12)&(np.abs(y-yy+.05)<.035)&fus; dirt+=q*.5; q=(np.abs(z-zz)<.13)&(np.abs(y-yy-.45)<.17)&fus; col=mix(col,C('#14181d'),q*1.)
    for zz,yy,w,hh,sd in ((20.6,-1.35,2.6,1.7,-1),(-19.5,-.9,2.6,1.7,-1),(27.6,-1.2,.6,.6,1),(6.,-2.2,1.,.7,0)): d=np.maximum(np.abs(z-zz)-w/2,np.abs(y-yy)-hh/2); l=line(d,.026)*fus*((s==sd)|(sd==0)); dirt+=l*.6; bump-=l*2
    # weather: air runs aft, water runs down; soot under the belly behind the gear, grease at the wing roots
    run=fbm(np.stack([z*.10+7,y*3.0],-1),1.7,21); low=ss(.6,-2.6,y)*fus; dirt+=low*(.03+.22*ss(.42,.8,run))*ss(16,2,z)+low*.05*run; drip=noise(np.stack([z*5.5,y*.5],-1),1,31); dirt+=ss(.72,.98,drip)*.10*ss(1.1,-.6,y)*fus; root=ss(3.2,0,np.abs(y+1.5))*ss(12,2,z)*ss(-20,0,z); dirt+=root*.16*ss(.4,.8,fbm(np.stack([z*.16,y*2.4],-1),1.9,5))*fus; dirt+=ss(-37.5,-40.5,z)*(~f)*.30*run
    col=col*(1-.05*(fbm(sk,.35,3)-.5)[...,None]); pat=np.random.default_rng(4).random((60,20))[np.clip(((z+42)/2.54).astype(int),0,59),np.clip((th/1.9).astype(int),0,19)]; col=col*(1+(pat-.5)[...,None]*(.018+.07*metal[...,None]))
    col=mix(col,C('#3a342e'),np.clip(dirt,0,.92)); 
    q=(z>32.55)&fus; metal=np.where(q,metal*.0,metal) # radome
    save('body',livery,col,metal,ok); return bump,ok
def wing(livery,W=2048,H=2048):
    p,n,ok=CH[1]; x,y,z,aft,sk=shared(p,2); ax=np.abs(x); LV=LIV[livery]; stab=z<-28; col=np.broadcast_to(C('#b9bdc1' if livery!='night' else '#aab0b8'),p.shape).copy(); metal=np.full(z.shape,.25)
    LE=np.where(stab,-31.6-(ax-1)*.78,np.where(ax<11,9.4-(ax-3)*1.02,1.3-(ax-11)*.855)); d=LE-z # m behind the leading edge, about
    TIP=np.where(ax>30.8,1.,0); dirt=np.zeros(z.shape); bump=np.zeros(z.shape)
    w=ss(.55,.45,d)*(~stab)+ss(.4,.3,d)*stab; col=mix(col,C('#d4d6d8'),w); metal=np.maximum(metal,w)
    r=np.random.default_rng(8)
    for a in np.arange(4,34,2.1): l=line(ax-a+.0*z,.022+.012); q=.4+.6*r.random(); dirt+=l*.16*q; bump-=l
    for a in np.arange(1.5,12,1.35): l=line(d-a,.03); dirt+=l*.14; bump-=l
    l=line(d-1.55,.05)*(~stab); dirt+=l*.30; bump-=l*2
    # dark walkway marks and fuel panels between the spars
    for a in np.arange(5.5,27,1.05): q=np.clip(1.2-np.abs(np.hypot((ax-a)/.26,(d-3.1)/.17)-1)*5,0,1)*(~stab); dirt+=q*.22; bump-=q
    run=fbm(np.stack([ax*3.6,z*.16],-1),1.5,61); dirt+=(.02+.22*ss(.46,.82,run))*ss(0,6,d); 
    for a in (11.9,21.1): dirt+=ss(1.4,.0,np.abs(ax-a))*ss(2.5,8,d)*.24*(.5+run)*(~stab)
    pat=r.random((40,40))[np.clip((ax/2.1).astype(int),0,39),np.clip((np.abs(d)/1.35).astype(int),0,39)]; col=col*(1+(pat-.5)[...,None]*.075)
    col=mix(col,C(LV['mid'] if livery!='night' else LV['belly']),TIP*.96); metal=np.where(TIP>0,0,metal); col=mix(col,C('#3a342e'),np.clip(dirt,0,.85)); save('wing',livery,col,metal,ok); return bump,ok
def fan(livery,W=2048,H=2048):
    p,n,ok=CH[2]; x,y,z,aft,sk=shared(p,3); ax=np.abs(x); LV=LIV[livery]; inn=ax<16.5; zc=np.where(inn,6.6,-2.1); d=zc-z; cy=np.where(inn,-2.45,-1.25); cx=np.where(inn,11.9,21.1); rr=np.hypot(ax-cx,y-cy); a=np.arctan2(y-cy,ax-cx)
    base=dict(wave=LV['belly'],metal='#c3c6c9',night=LV['belly'])[livery]; col=np.broadcast_to(C(base),p.shape).copy(); metal=np.full(z.shape,1. if livery=='metal' else 0.); cowl=rr>1.18
    lip=ss(.42,.34,d); col=mix(col,C('#d9dbdd'),lip); metal=np.maximum(metal,lip)
    band=ss(.95,1.0,d)*(1-ss(1.35,1.4,d))*cowl; col=mix(col,C(LV['hot']),band); metal=metal*(1-band)
    dirt=np.zeros(z.shape); bump=np.zeros(z.shape)
    for q in (2.35,2.42,4.95): l=line(d-q,.018)*cowl; dirt+=l*.5; bump-=l
    for q in (np.pi/2,-np.pi/2,.35,np.pi-.35): l=line((np.angle(np.exp(1j*(a-q))))*rr,.016)*cowl; dirt+=l*.35; bump-=l
    core=(~cowl)&(d>4.2); hot=np.broadcast_to(C('#6d655c'),p.shape).copy(); hot=mix(hot,C('#8d6f52'),ss(.4,.8,fbm(np.stack([a*2,z],-1),1.3,9))); hot=mix(hot,C('#4c5160'),ss(.55,.85,fbm(np.stack([a*3,z*2],-1),1.1,19))); col=np.where(core[...,None],hot,col); metal=np.where(core,1,metal)
    pyl=(y-cy>1.55)&(d>2.); col=np.where(pyl[...,None],C('#c6cacd'),col); metal=np.where(pyl,.1,metal)
    run=fbm(np.stack([a*6,z*.35],-1),1.4,71); dirt+=ss(2.4,5.8,d)*.30*ss(.4,.85,run)+ss(5.0,6.6,d)*.25; col=mix(col,C('#2c2723'),np.clip(dirt,0,.85)); save('fan',livery,col,metal,ok); return bump,ok
def save(sheet,livery,col,metal,ok): im=np.dstack([np.clip(col,0,1),np.clip(metal,0,1)*.75+.25]); Image.fromarray(np.round(im*255).astype('u1'),'RGBA').save(f'{OUT}/jumbo-{sheet}-{livery}.webp',quality=90,exact=True)
LIV=dict(wave=dict(top='#f4f5f3',belly='#12324f',mid='#1c8f96',hot='#f08a3c'),metal=dict(top='#f1efe8',belly='#c3c6c9',mid='#a63a24',hot='#e9b04a'),night=dict(top='#1b2747',belly='#141d3a',mid='#2c4a86',hot='#e6c777'))
CH={0:chart(0,4096,2048),1:chart(1,2048,2048),2:chart(2,2048,2048)}
for L in LIV:
    R=[f(L) for f in (body,wing,fan)]
for s,(b,ok) in zip(('body','wing','fan'),R):
    h=G(b,.7); gy,gx=np.gradient(h); k=.55; v=np.dstack([-gx*k,gy*k,np.ones(h.shape)]); v/=np.linalg.norm(v,axis=2)[...,None]; Image.fromarray(np.round((v*.5+.5)*255).astype('u1')).save(f'{OUT}/jumbo-{s}-n.webp',quality=88)
