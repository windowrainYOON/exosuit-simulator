# game.pkl (the cut suit) -> public/models/suit.glb, suit-parts.bin.gz, src/jetplates.json
import pickle,json,struct,gzip,re,io,sys,numpy as np
import meshoptimizer as mo
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image
R='/home/claude/dl/exosuit-simulator/';SRC=sys.argv[1] if len(sys.argv)>1 else '/home/claude/w/suit_v6.glb'
D=pickle.load(open('/home/claude/w/game.pkl','rb'));ax=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1)
f=open(SRC,'rb').read();n=struct.unpack('<I',f[12:16])[0];j=json.loads(f[20:20+n]);BIN=f[28+n:]
names=[j['nodes'][i]['name'] for i in j['skins'][0]['joints']];NI={b:i for i,b in enumerate(names)}
src=open(R+'src/paint.ts').read();PL=re.findall(r"'(\w+)'",src[src.index('PLATES = ['):src.index('] as const')])
def acc(k,dt,c):
    a=j['accessors'][k];v=j['bufferViews'][a['bufferView']];st=v.get('byteStride') or np.dtype(dt).itemsize*c;o=v.get('byteOffset',0)+a.get('byteOffset',0);return np.ndarray((a['count'],c),dt,BIN,o,(st,np.dtype(dt).itemsize)).copy()
oldP=acc(0,'<f4',3);oldk=np.frombuffer(gzip.decompress(open('/home/claude/w/parts_v6.bin.gz','rb').read()),'u1').reshape(-1,2)[:,0];used=oldk>0;KT=cKDTree(oldP[used]);OK=oldk[used]
THICK=.005
def simp(P,F,err,cnt=0,opt=4):
    P=np.ascontiguousarray(P,np.float32);I=F.astype(np.uint32).ravel().copy();out=np.zeros_like(I);k=mo.simplify(out,I,P,target_index_count=cnt,target_error=err,options=opt);F=out[:k].reshape(-1,3).astype(int);u,F=np.unique(F,return_inverse=True);return u,F.reshape(-1,3)
def norms(P,F):
    N=np.zeros_like(P,dtype=float);m=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    for i in range(3):np.add.at(N,F[:,i],m)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def top4(W,B):
    W=np.asarray(W,float);B=list(B)
    if W.shape[1]<4:B+=[B[0]]*(4-W.shape[1]);W=np.c_[W,np.zeros((len(W),4-W.shape[1]))]
    ix=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,ix,1);w[w<.02]=0;w/=w.sum(1,keepdims=True)+1e-9;q=np.round(w*255).astype(int);q[:,0]+=255-q.sum(1);m=np.array([NI[b] for b in B]);J=m[ix];J[q==0]=0;return J.astype(np.uint8),q.astype(np.uint8)
class Out:
    def __init__(s):s.P,s.N,s.U,s.J,s.W,s.F,s.K=[],[],[],[],[],[],[];s.n=0
    def add(s,P,N,U,J,W,F,k=0):
        s.P.append(P);s.N.append(N);s.U.append(U);s.J.append(J);s.W.append(W);s.F.append(F+s.n);s.K.append(np.full(len(P),k));a=s.n;s.n+=len(P);return [a,len(P)]
    def cat(s):return [np.concatenate(x) for x in(s.P,s.N,s.U,s.J,s.W,s.F,s.K)]
def box(P,N,s=.32):
    a=np.abs(N);k=a.argmax(1);return np.where((k==0)[:,None],P[:,[2,1]],np.where((k==1)[:,None],P[:,[0,2]],P[:,[0,1]]))/s
SUIT,MECH,LIN=Out(),Out(),Out();PANELS=[]
def plate(p,nr,t,w,b,kind=None,err=.00035,name=''):
    """one armour plate: few triangles, a rounded edge and its wall"""
    t=t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,2]!=t[:,0])];u,F=simp(p,t,err)
    if len(F)<2:return None
    P,N=p[u].astype(float),nr[u].astype(float);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9;W=np.asarray(w[u],float);m=(np.asarray(w[::max(len(w)//400,1)],float)).mean(0)
    if np.abs(W-m).max()<.3:W=np.tile(m,(len(u),1))
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);bad=(fn*N[F].sum(1)).sum(1)<0;F=F[~bad] if bad.mean()<.5 else F[:,::-1]
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);ky=np.sort(e,1);ky=ky[:,0]*len(P)+ky[:,1];_,ii,ct=np.unique(ky,return_index=True,return_counts=True);bd=e[ii[ct==1]]
    d=P[bd[:,1]]-P[bd[:,0]];L=np.linalg.norm(d,axis=1,keepdims=True)+1e-9;d/=L;O=np.zeros_like(P);o0=np.cross(d,N[bd[:,0]]);o1=np.cross(d,N[bd[:,1]]);np.add.at(O,bd[:,0],o0);np.add.at(O,bd[:,1],o1);ln=np.linalg.norm(O,axis=1,keepdims=True);O=np.where(ln>1e-6,O/(ln+1e-9),0);bv=np.unique(bd);mit=np.clip(2/np.maximum(ln[bv],1e-3),1,1.7)
    sz=np.ptp(P,axis=0);r=min(.0018,np.sort(sz)[1]*.12);I=P.copy();I[bv]-=O[bv]*r*mit;mp=np.full(len(P),-1);mp[bv]=np.arange(len(bv));n0=len(P);nb=len(bv)
    th=min(THICK,np.sort(sz)[1]*.3);E=P[bv]-N[bv]*r*.42;B=P[bv]-N[bv]*th;nE=N[bv]+O[bv]*1.1;nE/=np.linalg.norm(nE,axis=1,keepdims=True);a,c=mp[bd[:,0]],mp[bd[:,1]]
    F2=np.concatenate([F,np.c_[bd[:,1],bd[:,0],n0+a],np.c_[bd[:,1],n0+a,n0+c],np.c_[n0+c,n0+a,n0+nb+a],np.c_[n0+c,n0+nb+a,n0+nb+c]]);Q=np.concatenate([I,E,B]);NN=np.concatenate([N,nE,O[bv]]);WW=np.concatenate([W,W[bv],W[bv]]);J,q=top4(WW,b);G,GN=ax(Q),ax(NN)
    if kind is None:
        kind=kind_of(name,b[int(m.argmax())],ax(p[np.unique(t)].mean(0)),G.min(0),G.max(0))
    rg=SUIT.add(G,GN,box(G,GN),J,q,F2,PL.index(kind)+1);
    # its inner face: fewer triangles, the same border; plate number 0 = unpainted
    shut=kind in('helm','helmback','ear','crest','toe') or max(np.ptp(P,axis=0))<.035;IP=P-N*th;u3,F3=simp(IP,F,.0022,opt=5);g3,n3=ax(IP[u3]),ax(-N[u3]);J3,q3=top4(W[u3],b);rb=None if shut else SUIT.add(g3,n3,box(g3,n3),J3,q3,F3[:,::-1],0)
    e2=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);k2=np.sort(e2,1);k2=k2[:,0].astype(np.int64)*len(p)+k2[:,1];_,i2,c2=np.unique(k2,return_index=True,return_counts=True);hb=np.unique(e2[i2[c2==1]]);rec=dict(hb=ax(p[hb]),hn=ax(nr[hb]),name=name,kind=kind,c=G[:n0].mean(0),lo=G.min(0),hi=G.max(0),rg=rg,rb=rb,tri=len(F2)+len(F3),P=G[:n0],N=GN[:n0],bd=ax(p[u][bv]),bone=b[int(m.argmax())],edge=[G[bd[:,0]],G[bd[:,1]]],full=p[np.unique(t)]);PANELS.append(rec);return rec
def half(x):   # outward faces only
    return x
JT={k:np.array(v) for k,v in D['J'].items()}
AXIS=dict(thigh=('thigh','shin'),shin=('shin','foot'),upper_arm=('upper_arm','forearm'),lip_up=('upper_arm','forearm'),forearm=('forearm','hand'),slide_fore=('forearm','hand'),forearm_cover=('forearm','hand'),forearm_twist=('forearm','hand'),pauldron=('upper_arm','upper_arm'),kneecap=('thigh','shin'))
def outer(q):
    b=q['b'][int(np.asarray(q['w'][::50],float).mean(0).argmax())];k,sd=b[:-2],b[-2:]
    if k not in AXIS:return q['t']
    a,e=JT[AXIS[k][0]+sd],JT[AXIS[k][1]+sd];p=q['p'].astype(float);t=q['t'];c=p[t].mean(1);d=e-a;L=d@d
    u=np.clip(((c-a)@d)/L,0,1)[:,None] if L>1e-9 else np.zeros((len(c),1));r=c-(a+u*d);r/=np.linalg.norm(r,axis=1,keepdims=True)+1e-9;nn=q['n'][t].mean(1);keep=(nn*r).sum(1)>-.25;return t[keep]
def kind_of(src,bone,c,lo,hi):
    x,y,z=abs(c[0]),c[1],c[2];b=bone[:-2] if bone[-2:] in('_l','_r') else bone
    if b=='head':return 'ear' if x>.085 and y>1.64 else 'helm' if z>.1 and (y<1.56 or (x<.02 and y<1.72)) else 'crest' if y>1.755 and x<.03 else 'helmback'
    if b=='pauldron':return 'shoulderpl' if y<1.41 and hi[1]-lo[1]>.05 else 'shoulder'
    if b=='upper_arm':return 'disc' if y<1.2 and hi[0]-lo[0]<.03 and hi[1]-lo[1]<.06 else 'upperside' if z<-.055 and x>.29 else 'upper'
    if b=='lip_up':return 'upperfront'
    if b=='forearm_cover':return 'forepl'
    if b=='slide_fore':return 'foretop'
    if b in('forearm','forearm_twist'):return 'elbow' if y>1.12 and z<-.085 else 'foretop' if y>1.1 else 'fore'
    if src=='ribcage':
        if z>0:return 'collar' if y>1.465 else 'pec' if x>.11 and y>1.33 else 'chest' if y>1.38 else 'pecin' if x<.09 else 'rib'
        return 'spine' if x<.02 else 'backup' if y>1.28 and x<.13 else 'backlow' if x<.125 else 'chestside'
    if src in('ab12','ab3','ab4'):return 'belly'
    if src=='waist':return 'spine' if x<.03 else 'chestside'
    if src in('pelvis','sacrum'):return 'butt' if z<-.06 else 'pelvis' if x<.09 and z>0 else 'hip'
    if b=='kneecap':return 'knee'
    if b=='thigh':
        if y<.56 and hi[0]-lo[0]<.03:return 'disc'
        if max(hi[0]-lo[0],hi[1]-lo[1])<.075 and z>-.02:return 'thigh'
        return 'thighside' if x>.18 else 'thighfront' if z>.1 else 'thighback' if z<.0 else 'thigh'
    if b=='shin':
        if y<.14 and hi[0]-lo[0]<.03:return 'disc'
        return 'shinfront' if z>.045 and x<.19 else 'shin'
    if b=='toe':return 'toe'
    if b=='foot':return 'heel' if z<-.03 else 'instep' if y>.07 else 'disc' if hi[0]-lo[0]<.035 else 'toe'
    return 'hand'
for q in D['panels']:
    q['t']=outer(q)
    if len(q['t'])<20:continue
    if q['src']=='pelvis':   # the thin torn strip behind the hip: cut off on a clean line
        p=q['p'].copy();zl=.970;lowv=(np.abs(p[:,0])>.118)&(p[:,1]>.012)&(p[:,2]<zl);q['t']=q['t'][~lowv[q['t']].all(1)];m=np.unique(q['t']);m=m[lowv[m]];p[m,2]=zl;q['p']=p
        if len(q['t'])<20:continue
    p=q['p'];a=np.cross(p[q['t'][:,1]]-p[q['t'][:,0]],p[q['t'][:,2]]-p[q['t'][:,0]]);area=np.linalg.norm(a,axis=1).sum()/2
    if area<1.3e-4:continue
    plate(p,q['n'],q['t'],q['w'],q['b'],name=q['src'],err=.0004 if q['src']=='part0' else .0009 if q['src'] in('part6','part7') else .0009)
KIND=dict(yoke='collar',scapula='backup',key='chest',flank0='chestside',flank1='chestside',flank2='chestside',flank3='chestside',band0='belly',band1='belly',band2='belly',vert0='neck',vert1='neck',vert2='neck',vert3='neck',nside0='neck',nside1='neck',nside2='neck')
def mech(P,F,N,W,B,sw,err=None,cnt=0):
    if err:u,F=simp(P,F,err,cnt);P,N,W=P[u],N[u],W[u]
    J,q=top4(W,B);MECH.add(ax(P.astype(float)),ax(N),np.tile([[(sw+.5)/8,.5]],(len(P),1)),J,q,F)
def smoothn(x):
    i,w=np.unique(np.round(x['p']*2e4).astype(int),axis=0,return_index=True,return_inverse=True)[1:];w=w.ravel();F=w[x['t']];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0])];P=x['p'][i].astype(np.float32);return P,F,norms(P.astype(float),F),x['w'][i]
for x in D['pieces']:
    nm=x['name'].split('.')[0];P,F,N,W=smoothn(x)
    if nm=='neck':
        A=np.abs(np.arctan2(P[:,0],-(P[:,1]-.01)));u,F=simp(P,F,.0018);J,q=top4(W[u],x['b']);LIN.add(ax(P[u].astype(float)),ax(N[u]),np.c_[P[u][:,2]/.15,A[u]*.07/.0085/8],J,q,F)
    elif nm in('cord','inner'):mech(P,F,N,W,x['b'],1 if nm=='cord' else 3,.0007 if nm=='cord' else .003)
    else:plate(P,N,F,W,x['b'],KIND.get(nm,'neck'),name=nm,err=.00022 if nm.startswith('flank') else .0005)
for x in D['waist']:
    P,F,N,W=smoothn(x);fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);c=P[F].mean(1)-[0,.008,0];c[:,2]=0;F=F[(fn*c).sum(1)>0];u,F=simp(P,F,.0015);P,N,W=P[u],norms(P[u].astype(float),F),W[u]
    aa=np.abs(np.arctan2(P[:,0],-(P[:,1]-.008)));q_=P[:,2]-.055*(1-np.exp(-np.maximum(aa-.45,0)/.45))-.05*np.maximum(aa-1.7,0);J,q=top4(W,x['b']);LIN.add(ax(P.astype(float)),ax(N),np.c_[aa*.14/.15,q_/.012/8],J,q,F)
for x in D['under']:
    P,F,N,W=smoothn(x);mech(P,F,N,W,x['b'],0 if 0 else 3,.0026 if x['name']=='limb_under' else .0030)
# the knee's works: straps, housing, rod, links
for x in D['knee']:
    for m,sw in((0,0),(1,0),(2,2),(3,1)):
        t=x['t'][x['m']==m]
        if not len(t):continue
        u,t=np.unique(t,return_inverse=True);P,F,N,W=smoothn(dict(p=x['p'][u],t=t.reshape(-1,3),w=x['w'][u]));mech(P,F,N,W,x['b'],sw)
# the lining with its fibres (same directions as in the picture model)
x=D['lin'];P,F,N,W=smoothn(x);J_=D['J'];B=np.array([b[:-2] if b[-2:] in('_l','_r') else b for b in x['b']])[W.argmax(1)];Y=P.astype(float).copy();Y[:,0]=np.abs(Y[:,0]);z=Y[:,2];xx=Y[:,0];nP=len(P);qv=np.zeros(nP);lv=np.zeros(nP);wrap=np.zeros(nP)
def limb(m,A,Bb,Rr,sl):
    A,Bb=np.array(A,float),np.array(Bb,float);T=(Bb-A)/np.linalg.norm(Bb-A);f_=np.array([0,-1.,0]);f_-=T*f_.dot(T);f_/=np.linalg.norm(f_);g=np.cross(T,f_);r=Y[m]-A;t=r@T;th=np.arctan2(r@g,r@f_);nb=max(round(2*np.pi*Rr/.0125/8),1);qv[m]=th/(2*np.pi)*nb+sl*t/.1;lv[m]=t;wrap[m]=nb
el,wr,sh,hp,kn,ak=[np.array(J_[k+'_l']) for k in('forearm','hand','upper_arm','thigh','shin','foot')];mu=np.isin(B,['chest','arm_half','pauldron','upper_arm','shoulder','spine'])&(z>1.28);r=np.hypot(xx-.262,z-1.325);qv[mu]=(np.arctan2(z-1.325,.262-xx)*.105/.1)[mu];lv[mu]=r[mu];wrap[mu]=2*np.pi*1.05
limb(np.isin(B,['hips','hip_half','thigh'])&(z>.70),(.135,0,1.03),(.070,0,.80),.105,.10);limb((z<.70)&(z>.30),hp*.5+kn*.5,ak*.5+kn*.5,.050,0);limb(z<=.30,kn,ak,.036,0);limb(~mu&(xx>.20)&(z>el[2])&(z<1.30),sh,el,.040,0);limb(~mu&(xx>.20)&(z>1.06)&(z<=el[2]),el,wr,.040,0);limb((xx>.33)&(z<=1.06)&(z>.86),el,wr,.027,0)
fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);C=F.ravel();U=np.c_[lv[C]/.15,qv[C]];T3=U.reshape(-1,3,2);sp=wrap[F].max(1);hi=T3[:,:,1].max(1);jump=(hi-T3[:,:,1].min(1))>sp*.5
T3[:,:,1]+=np.where(jump[:,None]&(T3[:,:,1]<hi[:,None]-sp[:,None]*.5),sp[:,None],0);ky=np.c_[C,np.round(T3.reshape(-1,2)*4096).astype(int)];_,i,inv=np.unique(ky,axis=0,return_index=True,return_inverse=True);v=C[i];J,q=top4(W[v],x['b']);LIN.add(ax(P[v].astype(float)),ax(N[v]),T3.reshape(-1,2)[i],J,q,inv.ravel().reshape(-1,3))
# ---- lining behind the hip, between the side and the seat plate (it was open there)
def hipfill():
    global LIN
    L=ax(np.array([0,0,0.])) ;A0=np.radians(np.arange(-92,-7,4.));Z0=np.arange(.872,1.0,.008);lp=np.concatenate(LIN.P)
    butt=[q for q in PANELS if q['name'] in('sacrum','pelvis') and q['c'][2]<0]
    for sd in(1,-1):
        R=np.full((len(Z0),len(A0)),np.nan);pk=[lp*[sd,1,1]]+[(q['P']-q['N']*.009)*[sd,1,1] for q in butt]
        for o,pts in enumerate([pk[0],np.concatenate(pk[1:])]):
            pts=pts[(pts[:,0]>.0)&(pts[:,0]<.185)&(pts[:,2]<.03)];a=np.arctan2(pts[:,2],pts[:,0]-.07);r=np.hypot(pts[:,2],pts[:,0]-.07);tree=cKDTree(np.c_[pts[:,1]/.012,a/.09])
            for i,z in enumerate(Z0):
                for k,g in enumerate(A0):
                    h=tree.query_ball_point([z/.012,g/.09],1)
                    if h and (o==1 or (g>-.55)):R[i,k]=np.median(r[h]) if o else np.percentile(r[h],85)-.001
        for i in range(len(Z0)):
            ok=~np.isnan(R[i])
            R[i]=np.interp(A0,A0[ok],R[i][ok]) if ok.sum()>3 else np.nan
        ok=~np.isnan(R[:,0]);
        for k in range(len(A0)):R[:,k]=np.interp(Z0,Z0[ok],R[ok,k])
        R=gaussian_filter(R,1.0,mode='nearest');Z,A_=np.meshgrid(Z0,A0,indexing='ij');V=np.stack([sd*(.07+R*np.cos(A_)),Z,R*np.sin(A_)],-1).reshape(-1,3);n=len(A0);F=[]
        for i in range(len(Z0)-1):
            for k in range(n-1):a=i*n+k;F+=[[a,a+1,a+n],[a+1,a+n+1,a+n]]
        F=np.array(F);N=norms(V,F);
        if (N*(V-[sd*.07,0,0])*[1,0,1]).sum()<0:F=F[:,::-1];N=-N
        J,q=top4(np.ones((len(V),1)),['hips']);LIN.add(V,N,np.c_[Z.ravel()/.15,A_.ravel()*.10/.0125/8],J,q,F)
for O in(MECH,LIN):   # loose ends left round that opening
    a=0
    for i in range(len(O.P)):
        P=O.P[i];n_=len(P);F=O.F[i]-a;b=(np.abs(P[:,0])>.098)&(np.abs(P[:,0])<.172)&(P[:,1]>.886)&(P[:,1]<.985)&(P[:,2]<-.012);m=b[F].all(1)
        if m.any():
            print('hip ends','MECH' if O is MECH else 'LIN',i,int(m.sum()))
            O.F[i]=F[~m]+a
        a+=n_
hipfill()
# ---- names for the plates that the game moves, both sides
def find(kind_src,c,side):
    c=np.array(c)*[side,1,1];return min((q for q in PANELS if q['name'].startswith(kind_src)),key=lambda q:np.linalg.norm(q['c_full']-c))
for q in PANELS:q['c_full']=ax(q['full'].mean(0))
MOVE=dict(rib0=('ribcage',(.114,1.253,.128),'chest',.80,[(.122,1.277,1),(.180,1.325,1)],'rib'),rib1=('ribcage',(.165,1.273,.051),'chest',.72,[(.140,1.249,1),(.183,1.310,1)],'rib'),rib2=('ribcage',(.152,1.199,.043),'chest',.66,[(.121,1.194,1),(.184,1.248,1)],'rib'),
 hatch=('ribcage',(.173,1.288,-.053),'chest',1.012,[(.110,1.299,-1),(.176,1.326,-1)],'backlow'),calfin=('part4|part5',(.099,.37,-.014),'shin',.62,[(.147,.440,-1),(.088,.445,-1)],'calf'),calfout=('part4|part5',(.205,.38,-.048),'shin',.62,[(.153,.440,-1),(.212,.450,-1)],'calf'))
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
_m=MECH.cat();UB=BVHTree.FromPolygons(_m[0].tolist(),_m[5].tolist())
J=[]
for nm,(sr,c,bn,ang,ends,kd) in MOVE.items():
    for sd in(1,-1):
        cc=np.array(c)*[sd,1,1];cand=[q for q in PANELS if re.match(sr,q['name'])];q=min(cand,key=lambda q:np.linalg.norm(q['c_full']-cc));assert np.linalg.norm(q['c_full']-cc)<.012,(nm,sd,np.linalg.norm(q['c_full']-cc));V=ax(q['full'])
        e=[]
        for X,Yy,s in ends:
            m=V[:,2]*s>-.01;t=V[m];e.append(t[np.argmin((t[:,0]-X*sd)**2+(t[:,1]-Yy)**2)])
        a=e[1]-e[0];w=np.linalg.norm(a);a/=w;pv=(e[0]+e[1])/2;mid=q['c_full'];nn=q['N'].mean(0);nn-=a*(nn@a);nn/=np.linalg.norm(nn);d=mid-pv;d-=a*(d@a);d/=np.linalg.norm(d)
        if np.cross(a,d)@nn<0:a=-a
        q['kind']=kd;K0=q['rg'];SUIT.K[[i for i,_ in enumerate(SUIT.K) if sum(len(k) for k in SUIT.K[:i])==K0[0]][0]][:]=PL.index(kd)+1
        # the mouth of the nozzle: on the dark body below the plate, this far down from the hinge
        s_,bb,cap=dict(rib0=(.036,.0102,.016),rib1=(.040,.0102,.016),rib2=(.040,.0102,.016),hatch=(.062,.0106,.018),calfin=(.100,.0099,.014),calfout=(.100,.0099,.014))[nm];o_=pv+d*s_;t_=q['tri'];PV=q['P'];
        if nm[0]=='c':o_=np.array([sd*(.156+(-.034 if nm=='calfin' else .034)),pv[1]-.088,-.085])
        i_=np.argmin(np.linalg.norm(PV-(a*((PV-o_)@a)[:,None]+o_)-0*PV,axis=1)*0+np.linalg.norm(PV-o_,axis=1));o_=PV[i_];nk=nn
        if nm[0]=='c':nk=q['N'][i_]/np.linalg.norm(q['N'][i_])
        r_=UB.ray_cast(Vector((o_+nk*.004).tolist()),Vector((-nk).tolist()),.08);dp=(r_[3]-.004) if r_[0] is not None else .03;mouth=o_-nk*min(max(dp-bb*.85,-.002),cap);print('   under',round(dp*1000,1),'mm')
        J.append(dict(mouth=np.round(mouth,4).tolist(),name=nm,side=sd,on='chest' if bn=='chest' else bn+('_l' if sd>0 else '_r'),axis=np.round(a,4).tolist(),pivot=np.round(pv,4).tolist(),normal=np.round(nn,4).tolist(),noz=np.round(pv+d*.016-nn*.004,4).tolist(),width=round(float(w),4),angle=ang,verts=[q['rg'],q['rb']]));q['jet']=nm;print(nm,sd,'mid drop',(d@[0,1,0]).round(2),'w',round(w,3),'n',nn.round(2),q['bone'])
# ---- struts that carry the back flaps: root on the chest, tip on the flap, so they pull out as the flap opens (no new code or bone)
def strut(S,Q,bn,r=.0058):
    S,Q=np.array(S,float),np.array(Q,float);d=(Q-S)/np.linalg.norm(Q-S);a=np.cross(d,[0,1,0.]);a/=np.linalg.norm(a);b=np.cross(d,a);th=np.arange(12)*np.pi/6;c=np.cos(th)[:,None]*a+np.sin(th)[:,None]*b
    def tube(rings,sw):
        PP=np.concatenate([p+c*q for p,q,_ in rings]);NN=np.tile(c,(len(rings),1));W=np.concatenate([np.tile([[1-w,w]],(12,1)) for *_,w in rings]);f=[]
        for k in range(len(rings)-1):
            for i in range(12):x,y=k*12+i,k*12+(i+1)%12;f+=[[x,y,x+12],[y,y+12,x+12]]
        f=np.array(f);n_=np.cross(PP[f[:,1]]-PP[f[:,0]],PP[f[:,2]]-PP[f[:,0]]);f=f if (n_*NN[f[:,0]]).sum()>0 else f[:,::-1];J,q=top4(W,['chest',bn]);MECH.add(PP,NN,np.tile([[(sw+.5)/8,.5]],(len(PP),1)),J,q,f)
    tube([(S,r,0),(S*.02+Q*.98,r,1)],2);L=np.linalg.norm(Q-S);tube([(Q-d*.016,.0005,1),(Q-d*.015,r*1.5,1),(Q-d*.002,r*1.9,1),(Q+d*.004,r*1.9,1)],1)
for bn,ps in(('airbrake_main',[((.100,1.455,-.045),(.112,1.435)),((.100,1.375,-.040),(.120,1.365))]),('airbrake',[((.110,1.480,-.020),(.100,1.515))])):
    for sd,sf in((1,'_l'),(-1,'_r')):
        q=max((q for q in PANELS if q['bone']==bn+sf),key=lambda q:q['tri'])
        for S,(X,Yy) in ps:
            m=q['P'][:,2]<-.03 if bn=='airbrake' else q['P'][:,2]<9;V=q['P'][m];i=np.argmin((V[:,0]-X*sd)**2+(V[:,1]-Yy)**2);strut(np.array(S)*[sd,1,1],V[i]-q['N'][m][i]*(.009 if bn!="airbrake" else .0055),bn+sf)
pickle.dump([{k:v for k,v in q.items() if k!='full'} for q in PANELS],open('/home/claude/w/plates.pkl','wb'))
SP,SN,SU,SJ,SW_,SF,SK=SUIT.cat();MP,MN,MU,MJ,MW,MF,_=MECH.cat();LP,LN,LU,LJ,LW,LF,_=LIN.cat();print('plates',len(PANELS),'suit tris',len(SF),'verts',len(SP),'mech',len(MF),'lining',len(LF))
np.savez('/home/claude/w/body.npz',P=SP,F=SF)
# ---- textures
def webp(a,q=88):
    b=io.BytesIO();Image.fromarray(a).save(b,'WEBP',quality=q,method=6);return b.getvalue()
def png(a):
    b=io.BytesIO();Image.fromarray(a).save(b,'PNG');return b.getvalue()
rng=np.random.default_rng(4);S=512;nz=lambda s:(lambda a:(a-a.mean())/a.std())(gaussian_filter(rng.standard_normal((S,S)),s,mode='wrap'))
g8=lambda l:255*np.where(l<=.0031308,12.92*l,1.055*np.clip(l,0,None)**(1/2.4)-.055)
base=.56*(1+.028*nz(26)+.016*nz(6));pc=np.repeat(g8(base)[...,None],3,-1)*[1,1.003,1.012];po=np.stack([np.full((S,S),255.),255*np.clip(.40+.028*nz(18)+.022*nz(2.2),.2,.7),np.full((S,S),.88*255)],-1);h=nz(1.6)*.05+nz(9)*.25
nrm=lambda h,k:(lambda gx,gy:(lambda v:(v/np.linalg.norm(v,axis=-1,keepdims=True)*.5+.5)*255)(np.stack([-gx*k,gy*k,np.ones_like(h)],-1)))((np.roll(h,-1,1)-np.roll(h,1,1))/2,(np.roll(h,-1,0)-np.roll(h,1,0))/2)
pn=nrm(h,.10)
yy,xx2=np.mgrid[0:S,0:S]/S;qq=yy*8+.20*np.sin(2*np.pi*(xx2+yy*2))+.05*np.sin(2*np.pi*(3*xx2+yy*5));fr=2*(qq-np.floor(qq))-1;rr=np.sqrt(np.maximum(1-fr*fr,0));hh=rr+.07*(.5+.5*np.cos(2*np.pi*qq*5))*rr;ln_=nrm(hh,11.);al=np.clip(1-rr,0,1)**1.5;lc=np.repeat(g8(.115*(1-.9*al)+.004)[...,None],3,-1)*[.98,1,1.05];lo=np.stack([255*(1-.75*al),np.full((S,S),.47*255),np.full((S,S),.35*255)],-1)
c8=lambda a:a.clip(0,255).round().astype(np.uint8)
# ---- file
ims=[('col',webp(c8(pc))),('nor',webp(c8(pn),90)),('orm',webp(c8(po))),('lcol',webp(c8(lc))),('lnor',webp(c8(ln_),90)),('lorm',webp(c8(lo)))]
ob=[BIN[j['bufferViews'][i['bufferView']].get('byteOffset',0):][:j['bufferViews'][i['bufferView']]['byteLength']] for i in j['images'] if i['name'] in('mcol','morm')];ibm=acc(j['skins'][0]['inverseBindMatrices'],'<f4',16)
out=[];views=[];accs=[];off=0
def view(b,target=None,stride=None):
    global off;v=dict(buffer=0,byteOffset=off,byteLength=len(b))
    if target:v['target']=target
    if stride:v['byteStride']=stride
    b+=b'\0'*(-len(b)%4);out.append(b);off+=len(b);views.append(v);return len(views)-1
def A(x,typ,ct,target=None,norm=False,stride=None,mm=False,count=None):
    a=dict(bufferView=view(x.tobytes(),target,stride),componentType=ct,count=count or len(x),type=typ)
    if norm:a['normalized']=True
    if mm:a['min']=x.min(0).tolist();a['max']=x.max(0).tolist()
    accs.append(a);return len(accs)-1
def prim(P,N,U,Jn,W,F,mat,rep):
    qn=np.zeros((len(N),4),np.int8);N=N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-9);qn[:,:3]=np.round(N*127);at=dict(POSITION=A(np.round(P,5).astype('<f4'),'VEC3',5126,34962,mm=True),NORMAL=A(qn,'VEC3',5120,34962,True,4),TEXCOORD_0=A(U.astype('<f4'),'VEC2',5126,34962) if rep else A(np.round(np.clip(U,0,1)*65535).astype('<u2'),'VEC2',5123,34962,True),JOINTS_0=A(Jn.astype(np.uint8),'VEC4',5121,34962),WEIGHTS_0=A(W.astype(np.uint8),'VEC4',5121,34962,True));big=len(P)>65535
    return dict(attributes=at,indices=A(F.ravel().astype('<u4' if big else '<u2'),'SCALAR',5125 if big else 5123,34963,count=F.size),material=mat)
j['meshes'][0]['primitives']=[prim(SP,SN,SU,SJ,SW_,SF,0,1),prim(MP,MN,MU,MJ,MW,MF,1,0),prim(LP,LN,LU,LJ,LW,LF,2,1)];j['skins'][0]['inverseBindMatrices']=A(ibm.astype('<f4'),'MAT4',5126)
j['samplers']=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497),dict(magFilter=9728,minFilter=9728,wrapS=33071,wrapT=33071)]
j['images']=[dict(name=n_,mimeType='image/webp',bufferView=view(b)) for n_,b in ims]+[dict(name=n_,mimeType='image/png',bufferView=view(bytes(b))) for n_,b in zip(('mcol','morm'),ob)]
j['textures']=[dict(sampler=0,extensions={'EXT_texture_webp':{'source':i}}) for i in range(6)]+[dict(sampler=1,source=6),dict(sampler=1,source=7)]
M=lambda n_,c,o,nn=None,occ=False,ds=True:dict(name=n_,doubleSided=ds,pbrMetallicRoughness=dict(baseColorTexture=dict(index=c),metallicRoughnessTexture=dict(index=o)),**({'normalTexture':dict(index=nn)} if nn is not None else {}),**({'occlusionTexture':dict(index=o)} if occ else {}))
j['materials']=[M('Suit',0,2,1),M('Mechanism',6,7),M('Lining',3,5,4,True)];j['asset']['generator']='suit v7';j['accessors']=accs;j['bufferViews']=views;j['buffers']=[dict(byteLength=off)];s=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();s+=b' '*(-len(s)%4);Dd=b''.join(out)
open(R+'public/models/suit.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(Dd))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(Dd),b'BIN\0')+Dd);print('MB',round((28+len(s)+len(Dd))/1e6,2))
open(R+'public/models/suit-parts.bin.gz','wb').write(gzip.compress(np.c_[SK,np.where(SK>0,round(np.sqrt(.56)*255),0)].astype('u1').tobytes(),9,mtime=0));json.dump(J,open(R+'src/jetplates.json','w'),separators=(',',':'))
from collections import Counter
print(Counter(q['kind'] for q in PANELS));T=Counter()
for q in PANELS:T[q['kind']]+=q['tri']
print(T)
