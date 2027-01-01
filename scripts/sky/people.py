# The passengers of the rescue (user, 2027-01-01): bodies from MakeHuman's base mesh, shapes and weights (CC0), dressed here from its helper surfaces, thinned, 17 bones.
# python3 scripts/sky/people.py <makehuman checkout>/makehuman/data  ->  public/sky/people.bin.gz   (needs bpy, numpy)
import bpy,bmesh,sys,json,gzip,struct,numpy as np
D=sys.argv[1]; PREV=sys.argv[2] if len(sys.argv)>2 else None
base=[];groups={};cur=None
for l in open(D+'/3dobjs/base.obj'):
    if l.startswith('v '): base.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): cur=l.split()[1]; groups.setdefault(cur,[])
    elif l.startswith('f '): groups[cur].append([int(x.split('/')[0])-1 for x in l.split()[1:]])
base=np.array(base)
def target(n):
    d=np.zeros_like(base)
    for l in open(f'{D}/targets/macrodetails/{n}.target'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#': d[int(p[0])]=[float(x) for x in p[1:]]
    return d
rig=json.load(open(D+'/rigs/default.mhskel')); wj=json.load(open(D+'/rigs/default_weights.mhw'))['weights']
B=['hips','spine','chest','neck','head']+[f'{b}_{s}' for s in 'lr' for b in('uarm','farm','hand','thigh','shin','foot')]
def of(n):
    s='_l' if n.endswith('.L') else '_r' if n.endswith('.R') else ''; k=n.split('.')[0]
    for p,b in(('upperarm','uarm'),('lowerarm','farm'),('wrist','hand'),('metacarpal','hand'),('finger','hand'),('upperleg','thigh'),('lowerleg','shin'),('foot','foot'),('toe','foot')):
        if k.startswith(p): return b+s
    if k in('root','pelvis','spine05'): return 'hips'
    if k in('spine04','spine03'): return 'spine'
    if k in('spine02','spine01','breast','clavicle','shoulder01'): return 'chest'
    return 'neck' if k.startswith('neck') else 'head'
W=np.zeros((len(base),17))
for n,l in wj.items():
    i=B.index(of(n))
    for v,w in l: W[v,i]+=w
W/=np.maximum(W.sum(1),1e-9)[:,None]
HEAD={'hips':'root','spine':'spine04','chest':'spine02','neck':'neck01','head':'head','uarm':'upperarm01','farm':'lowerarm01','hand':'wrist','thigh':'upperleg01','shin':'lowerleg01','foot':'foot'}
def joint(P,b):
    k,_,s=b.partition('_'); n=HEAD[k]+({'l':'.L','r':'.R'}.get(s,'')); return P[rig['joints'][rig['bones'][n]['head']]].mean(0)
SK=(.60,.40,.29),(.76,.56,.43),(.34,.21,.14),(.68,.48,.35)
# race-sex-age, skin, hair (colour, long), top (colour, kind), shirt, tie, legs (colour, kind), shoes, height
WHO=[('caucasian-male-young',SK[1],((.10,.07,.05),0),((.035,.045,.075),'suit'),(.85,.86,.88),(.35,.04,.05),((.035,.045,.075),'long'),(.03,.025,.02),1.79),
 ('asian-female-young',SK[3],((.02,.018,.018),1),((.72,.66,.55),'blouse'),None,None,((.05,.05,.07),'skirt'),(.04,.03,.03),1.64),
 ('african-male-young',SK[2],((.015,.013,.012),0),((.16,.28,.42),'sweater'),(.8,.8,.8),None,((.30,.25,.17),'long'),(.12,.07,.04),1.83),
 ('caucasian-female-old',SK[1],((.55,.54,.52),1),((.42,.10,.14),'sweater'),(.85,.84,.8),None,((.12,.13,.17),'long'),(.05,.04,.04),1.62),
 ('asian-male-old',SK[3],((.30,.30,.30),0),((.20,.21,.20),'suit'),(.75,.82,.9),(.08,.12,.22),((.20,.21,.20),'long'),(.03,.025,.02),1.70),
 ('african-female-young',SK[0],((.03,.02,.018),1),((.75,.35,.08),'sweater'),None,None,((.07,.12,.24),'long'),(.7,.7,.7),1.70)]
out=[]; meta=[]
def part(P,faces,ratio,grow=0.,cuts=(),hole=None):
    "a piece of the surface, grown along its normals, cut off clean beyond the planes (point, outward way), thinned; hole: (planes, test of a face's middle). -> verts, tris, weights, normals"
    used=sorted({v for f in faces for v in f}); ix={v:i for i,v in enumerate(used)}; m=bpy.data.meshes.new('p'); m.from_pydata([tuple(P[v]) for v in used],[],[[ix[v] for v in f] for f in faces]); m.update(); o=bpy.data.objects.new('p',m); bpy.context.scene.collection.objects.link(o)
    N=np.array([v.normal for v in m.vertices]); g=np.array([grow(P[v],W[v]) if callable(grow) else grow for v in used])
    for i,v in enumerate(m.vertices): v.co=P[used[i]]+N[i]*g[i]
    for b in B: o.vertex_groups.new(name=b)
    for i,v in enumerate(used):
        for k in np.flatnonzero(W[v]>.01): o.vertex_groups[int(k)].add([i],float(W[v][k]),'REPLACE')
    if cuts or hole:
        bm=bmesh.new(); bm.from_mesh(m); al=lambda:bm.verts[:]+bm.edges[:]+bm.faces[:]
        for co,no in cuts: bmesh.ops.bisect_plane(bm,geom=al(),plane_co=co,plane_no=no,clear_outer=True)
        if hole:
            for co,no in hole[0]: bmesh.ops.bisect_plane(bm,geom=al(),plane_co=co,plane_no=no)
            bmesh.ops.delete(bm,geom=[x for x in bm.faces if hole[1](x.calc_center_median())],context='FACES')
        bm.to_mesh(m); bm.free()
    d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; t=o.modifiers.new('t','TRIANGULATE'); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=e.to_mesh(); V=np.array([v.co for v in q.vertices]); NN=np.array([v.normal for v in q.vertices]); w=np.zeros((len(V),17))
    for i,v in enumerate(q.vertices):
        for x in v.groups: w[i,x.group]=x.weight
    T=np.array([p.vertices[:] for p in q.polygons if len(p.vertices)==3]); bpy.data.objects.remove(o); return V,T,w,NN
for who,skin,(hc,long),(tc,tk),shirt,tie,(lc,lk),shoe,tall in WHO:
    r,g,a=who.split('-'); P=base+target(who)+target(f'universal-{g}-{a}-averagemuscle-averageweight'); feet=P[groups['body'][0]][:,1].min(); bodyv=sorted({v for f in groups['body'] for v in f}); lo,hi=P[bodyv][:,1].min(),P[bodyv][:,1].max(); s=tall/(hi-lo); P=(P-[0,lo,0])*s; J=np.array([joint(P,b) for b in B]); J[0]=(J[B.index('thigh_l')]+J[B.index('thigh_r')])/2+[0,.04,0]
    dom=W.argmax(1); nm=[B[i].split('_')[0] for i in dom]; wrist=J[B.index('hand_l')]; el=J[B.index('farm_l')]; neckY=J[3][1]; waist=J[1][1]-.02; ankle=J[B.index('foot_l')][1]
    def along(v): # 0 elbow .. 1 wrist
        p=np.abs(P[v][0]); return (p-abs(el[0]))/(abs(wrist[0])-abs(el[0])) if nm[v]in('farm','hand') else 0
    body,tights=groups['body'],groups['helper-tights']; c=lambda f:P[f].mean(0); L=[]
    headf=[f for f in body if all(nm[v] in('head','neck') or (nm[v]=='chest' and P[v][1]>neckY-.10 and abs(P[v][0])<.11) for v in f)]; handf=[f for f in body if all(nm[v]=='hand' or (nm[v]=='farm' and along(v)>.55) for v in f)]
    hairline=lambda p: p[1]>J[4][1]+.115*tall/1.75 or (p[2]<J[4][2]+.012 and p[1]>J[4][1]+.035)
    eyeY=P[groups['joint-l-eye'][0]].mean(0)
    V,T,w,NN=part(P,headf,.30); col=np.tile(skin,(len(V),1)); 
    for i,p in enumerate(V):
        if abs(p[1]-eyeY[1])<.007 and p[2]>eyeY[2]-.01 and min(abs(p[0]-eyeY[0]),abs(p[0]+eyeY[0]))<.016: col[i]=(.05,.035,.03)
        elif abs(p[1]-eyeY[1]-.020)<.005 and p[2]>eyeY[2] and .012<abs(p[0])<.05: col[i]=np.array(hc)*.6+np.array(skin)*.3
        elif abs(p[0])<.024 and abs(p[1]-(eyeY[1]-.068))<.006 and p[2]>eyeY[2]: col[i]=np.array(skin)*[.85,.55,.5]
    L.append((V,T,w,NN,col))
    hf=[f for f in headf if hairline(c(f))]; L.append((*part(P,hf,.30,.012 if not long else .017),hc))
    if long and 'helper-hair' in groups: # the long hair of the base mesh, cut at the shoulders
        h=[f for f in groups['helper-hair'] if c(f)[1]>neckY-.05 and not (c(f)[2]>J[4][2]+.05 and c(f)[1]<J[4][1]+.11)]; keepW=W.copy(); 
        for f in h:
            for v in f: W[v]=0; W[v,B.index('head')]=1
        L.append((*part(P,h,.25,.0),hc)); W[:]=keepW
    L.append((*part(P,handf,.13),skin))
    top=lambda f: all((nm[v] in('spine','chest','uarm') or (nm[v]=='farm') or (nm[v]=='hips' and True) or nm[v]=='neck' or (nm[v]=='thigh' and P[v][1]>J[0][1]-.16)) for v in f)
    loose={'suit':.016,'sweater':.014,'blouse':.015}[tk]
    def gt(p,wv): return loose+(.010*max(0,min(1,(waist+.05-p[1])/.15)) if tk=='suit' else .004*(p[1]<waist))+.006*wv[B.index('farm_l')]+.006*wv[B.index('farm_r')]
    def wr(sd): h,e=J[B.index('hand_'+sd)],J[B.index('farm_'+sd)]; d=(h-e)/np.linalg.norm(h-e); return h-d*.012,d
    hem=(0,waist-{'suit':.20,'sweater':.11,'blouse':.06}[tk],0); colr=(0,neckY+(.0 if tk=='suit' else .012),.0); sl=[wr('l'),wr('r')]; vy=waist+.05; vt=neckY+.05; slope=.098/(vt-vy)
    hole=([((0,vy,0),(sg,-slope,0)) for sg in(1,-1)]+[((0,0,.02),(0,0,1))],lambda c:c.z>.02 and c.y>vy and abs(c.x)<(c.y-vy)*slope) if tk=='suit' else None
    L.append((*part(P,[f for f in tights if top(f)],.42,gt,[(hem,(0,-1,0)),(colr,(0,1,-.35)),*sl],hole),tc))
    if shirt: # shirt and collar under it, the tie a strip of its own
        sh=[f for f in tights if all(nm[v] in('chest','spine','neck') and abs(P[v][0])<.15 for v in f)]; L.append((*part(P,sh,.35,.007,[((0,waist+.02,0),(0,-1,0)),((0,neckY+.045,0),(0,1,-.45))]),shirt))
        if tie: L.append((*part(P,[f for f in sh if c(f)[2]>.02 and abs(c(f)[0])<.06],.6,.012,[((.020,0,0),(1,-.03,0)),((-.020,0,0),(-1,-.03,0)),((0,waist+.04,0),(0,-1,0)),((0,neckY+.008,0),(0,1,0))]),tie))
    def legs(f): return all(nm[v] in('thigh','shin') or (nm[v]=='hips') or nm[v]=='foot' or nm[v]=='spine' for v in f) and c(f)[1]<waist+.05
    if lk=='long': L.append((*part(P,[f for f in tights if legs(f)],.32,lambda p,wv:.009+.014*max(0,min(1,(J[B.index('shin_l')][1]-p[1])/.3)),[((0,ankle-.035,0),(0,-1,0))]),lc))
    else:
        L.append((*part(P,[f for f in tights if legs(f) and c(f)[1]<J[B.index('shin_l')][1]+.16],.35,.002),tuple(np.array(skin)*.72)))
        L.append((*part(P,groups['helper-skirt'],.4,.006,[((0,J[B.index('shin_l')][1]+.05,0),(0,-1,0))]),lc))
    L.append((*part(P,[f for f in tights if all(nm[v]=='foot' for v in f)],.25,lambda p,wv:.012),shoe))
    n=0; VV=[];TT=[];WW=[];NNN=[];CC=[]
    for V,T,w,NN,col in L: VV.append(V); TT.append(T+n); WW.append(w); NNN.append(NN); CC.append(np.broadcast_to(np.array(col,float),(len(V),3))); n+=len(V)
    V=np.concatenate(VV); T=np.concatenate(TT); w=np.concatenate(WW); N=np.concatenate(NNN); C=np.concatenate(CC); k=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,k,1); ww/=ww.sum(1)[:,None]+1e-9; wb=np.round(ww*255).astype(int); wb[:,0]+=255-wb.sum(1)
    print(who,len(V),len(T),V.min(0).round(2),V.max(0).round(2)); srgb=np.where(C<=.0031308,C*12.92,1.055*np.maximum(C,1e-9)**(1/2.4)-.055)
    off=sum(len(x) for x in out); q=[(V*10000).round().astype('<i2').tobytes(),T.astype('<u2').tobytes(),(N*127).round().astype('i1').tobytes(),(srgb*255).round().astype('u1').tobytes(),k.astype('u1').tobytes(),wb.astype('u1').tobytes()]; at=[]
    for x in q: at.append(sum(len(y) for y in out)); out.append(x+b'\0'*(-len(x)%4))
    meta.append(dict(v=len(V),t=len(T),at=at,joints=J.round(4).tolist()))
h=json.dumps(dict(bones=B,who=meta),separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open('public/sky/people.bin.gz','wb').write(gzip.compress(struct.pack('<I',len(h))+h+b''.join(out),9,mtime=0))
