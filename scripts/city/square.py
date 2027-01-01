"""Times Square (user, 2027-01-01): where the screens hang, the pictures on them, the crowd.
python3 scripts/city/square.py <ts.json> <ads.png>   -> public/city/square.json, ads.webp, ads-low.webp, crowd.bin.gz
ts.json: outlines of the 256 m tiles -2..1 x 4..8, read with readTile (scripts/city/square_dump.ts.txt, copy it to src/x.test.ts and run it with vitest).
ads.png: scripts/city/square_ads.py (html in a browser; every name on it is made up). Needs shapely, pillow, bpy (the crowd: public/sky/people.bin.gz made small)."""
import json,math,random,sys,gzip,struct
import numpy as np
from shapely.geometry import Polygon,Point,LineString; from shapely.strtree import STRtree
random.seed(11); d=json.load(open(sys.argv[1])); PC=[]; OUT='public/city/'
for p in d['pieces']:
    g=Polygon(list(zip(p['r'][0][::2],p['r'][0][1::2])))
    if not g.is_valid: g=g.buffer(0)
    c=g.centroid
    if -210<c.x<130 and 1440<c.y<2110 and p['top']>7: PC.append((g,p['top'],p['min'],p['r'][0]))
T=STRtree([p[0] for p in PC])
def free(a,b,y):
    l=LineString([a,b]); return not any(PC[i][1]>y and PC[i][2]<y and PC[i][0].intersects(l) for i in T.query(l))
def inside(x,z,y): q=Point(x,z); return any(PC[i][1]>y+.5 and PC[i][2]<y and PC[i][0].contains(q) for i in T.query(q))
AX=lambda z:-62 if z<1600 else -45 if z<1760 else -35 # middle of the open space
walls=[]
for g,top,mn,r in PC:
    n=len(r)//2; P=[(r[2*i],r[2*i+1]) for i in range(n)]
    for i in range(n):
        a,b=P[i],P[(i+1)%n]; L=math.dist(a,b)
        if L<3.2: continue
        t=((b[0]-a[0])/L,(b[1]-a[1])/L); m=((a[0]+b[0])/2,(a[1]+b[1])/2); nn=(t[1],-t[0])
        if g.contains(Point(m[0]+nn[0]*.4,m[1]+nn[1]*.4)): nn=(-nn[0],-nn[1])
        x,z=m
        if not(1505<z<1995) or not(-135<x<22): continue
        facing=nn[0]*(1 if AX(z)>x else -1); ns=abs(nn[1])>.8
        if not ns and facing<.35: continue
        if ns and not((nn[1]>0 and z<1605) or (nn[1]<0 and z>1900)): continue
        if ns and not(-112<x<-20): continue
        slim=abs(x+27)<14 and 1925<z<1985; cap=104 if slim else 62 if L>5 else 40; y=5.2; lo=None; runs=[] # slim: the tower at the south end, screens all the way up
        while y<min(top-1.2,cap)+2.9:
            ok=y<min(top-1.2,cap) and not inside(x+nn[0]*1.2,z+nn[1]*1.2,y) and free((x+nn[0]*1.3,z+nn[1]*1.3),(x+nn[0]*19,z+nn[1]*19),y)
            if ok and lo is None: lo=y
            if not ok and lo is not None: runs.append((lo,y)); lo=None
            y+=1.5
        if lo is not None: runs.append((lo,min(top-1.2,cap)))
        for lo,hi in runs:
            if hi-lo>=3.5: walls.append(dict(a=a,b=b,n=nn,L=L,lo=lo,hi=hi,slim=slim))
bag={'w':[],'s':[],'t':[]}
def nxt(k):
    if not bag[k]: bag[k]=list(range(8 if k=='t' else 16)); random.shuffle(bag[k])
    return bag[k].pop()
S=[]
def raw(ax,az,bx,bz,y0,y1,nx,nz,kind,i,crop):
    if (bx-ax)*nz-(bz-az)*nx<0: ax,az,bx,bz=bx,bz,ax,az # from left to right as one reads it from the street
    S.append([round(v,2) for v in (ax,az,bx,bz,y0,y1)]+['wst'.index(kind),i]+[round(v,4) for v in crop])
def put(e,u0,u1,y0,y1,off):
    w,h=u1-u0,y1-y0
    if w<1.6 or h<1.6: return
    q=w/h; kind='w' if q>1.45 else 's' if q>.7 else 't'; A={'w':2,'s':1,'t':.5}[kind]; i=nxt(kind); c=[0,0,1,1]
    if q>A: k=A/q; c[1]=(1-k)*.5; c[3]=k
    else: k=q/A; c[0]=(1-k)*(.1 if kind=='w' else .5); c[2]=k
    p=lambda u:[e['a'][j]+(e['b'][j]-e['a'][j])*u/e['L']+e['n'][j]*off for j in(0,1)]; raw(*p(u0),*p(u1),y0,y1,*e['n'],kind,i,c)
def fill(e):
    L,lo,hi=e['L'],e['lo'],e['hi']
    if e['slim']:
        y=max(lo,9)
        while y<hi-5: h=min(random.choice((8,11,14,19)),hi-y); put(e,.5,L-.5,y,y+h-.9,.7); y+=h
        return
    hi=min(hi,46); y=lo+.2
    while y<hi-3:
        h=min(random.choice((6,8,10,13,17)) if y>8 else random.choice((4.5,6,9)),hi-y); x=.4
        while x<L-2:
            w=min(h*random.choice((.5,.55,1,1.1,2,2.1,2.6)),L-.4-x)
            if L-.4-x-w<3: w=L-.4-x
            if random.random()<.82*(1 if y<34 else .7): put(e,x,x+w-.5,y,y+h-.6,random.choice((.5,.8,1.1)))
            x+=w
        y+=h
random.seed(22)
for e in sorted(walls,key=lambda e:-e['L']*(e['hi']-e['lo'])): fill(e)
flat=len(S)
# the two round corners, a picture wrapped round each: middle, radius, from..to (deg), height, which wide picture
for cx,cz,r,a0,a1,y0,y1,i in((5,1922,8.9,95,285,7,20,0),(5,1922,8.9,95,285,20.6,37,9),(-80,1707.5,12.6,-82,82,9,20,10),(-80,1707.5,12.6,-82,82,20.6,37,1)):
    N=16
    for k in range(N):
        q=lambda t:math.radians(a0+(a1-a0)*t); p=lambda t:(cx+math.cos(q(t))*r,cz+math.sin(q(t))*r); m=q((k+.5)/N); raw(*p(k/N),*p((k+1)/N),y0,y1,math.cos(m),math.sin(m),'w',i,[1-(k+1)/N,0,1/N,1])
json.dump({'flat':flat,'signs':S},open(OUT+'square.json','w'),separators=(',',':')); print('signs',flat,len(S))
from PIL import Image
im=Image.open(sys.argv[2]).convert('RGB'); im.resize((3072,3072),Image.LANCZOS).save(OUT+'ads.webp',quality=82,method=6); im.resize((2048,2048),Image.LANCZOS).save(OUT+'ads-low.webp',quality=82,method=6)
# ---- the crowd: the six passengers, arms down (and one arm up), few triangles
import bpy
from mathutils import Vector
b=gzip.open('public/sky/people.bin.gz').read(); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); D=4+n; M=[]
def arm(v,j,w,ax,deg):
    a=np.radians(deg)[...,None] if np.ndim(deg) else np.radians(deg)*np.ones((len(v),1)); a=a*w[:,None]; p=v-j; ax=np.array(ax,float); c,s=np.cos(a),np.sin(a); return p*c+np.cross(ax,p)*s+ax*(p@ax)[:,None]*(1-c)+j
for pose in(0,1):
    for P in h['who']:
        g=lambda i,t,k,c:np.frombuffer(b,t,c*k,D+P['at'][i]).reshape(c,k); v=g(0,'<i2',3,P['v'])/1e4; f=g(1,'<u2',3,P['t']).astype(int); col=g(3,np.uint8,3,P['v'])/255.; si,sw=g(4,np.uint8,4,P['v']),g(5,np.uint8,4,P['v'])/255.; J=np.array(P['joints'])
        for b0,sg in((5,-1),(11,1)):
            w=(sw*((si>=b0)&(si<b0+3))).sum(1); v=arm(v,J[b0],w,(0,0,1),sg*36)
            fore=(sw*((si>b0)&(si<b0+3))).sum(1); el=arm(J[b0+1][None],J[b0],np.ones(1),(0,0,1),sg*36)[0]
            if pose and b0==5: v=arm(v,el,fore,(1,0,0),-118) # looks at something in his hand
            else: v=arm(v,el,fore,(1,0,0),-14)
        me=bpy.data.meshes.new('p'); me.from_pydata(v.tolist(),[],f.tolist()); at=me.color_attributes.new('c','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype('f4').ravel())
        o=bpy.data.objects.new('p',me); bpy.context.scene.collection.objects.link(o); w=o.modifiers.new('w','WELD'); w.merge_threshold=.004; m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,620/len(f)); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
        V=np.array([q.co for q in e.vertices]); F=np.array([t.vertices[:] for t in e.loop_triangles]); Nn=np.array([q.normal for q in e.vertices]); A=e.color_attributes['c']; c=np.array([x.color[:3] for x in A.data]); M.append((V,Nn,c,F)); print(pose,len(V),len(F))
blob=bytearray(struct.pack('<I',len(M)))
for V,Nn,c,F in M:
    blob+=struct.pack('<II',len(V),len(F)*3)
    for a in((V*8000).round().astype('<i2'),(Nn*127).round().astype(np.int8),(np.clip(c,0,1)*255).round().astype(np.uint8),F.astype('<u2')): q=a.tobytes(); blob+=q+b'\0'*((4-len(q)%4)%4)
gzip.GzipFile(OUT+'crowd.bin.gz','wb',9,mtime=0).write(bytes(blob)); import os; print({k:os.path.getsize(OUT+k) for k in('square.json','ads.webp','ads-low.webp','crowd.bin.gz')})
