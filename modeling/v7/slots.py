import bpy,pickle,re,numpy as np
from scipy.spatial import cKDTree
R='/home/claude/dl/exosuit-simulator/';Q=pickle.load(open('/home/claude/w/plates.pkl','rb'))
Q=[q for q in Q if q['c_full'][0]>-.004 and q['kind'] not in('hand','disc')]
S,N=[],[]
T=[cKDTree(q['hb']) for q in Q]
for i,a in enumerate(Q):
    for k,b in enumerate(Q):
        if k<=i or (a['lo']-.006>b['hi']).any() or (b['lo']-.006>a['hi']).any():continue
        if {a.get('jet'),b.get('jet')}&{'rib0','rib1','rib2','hatch','calfin','calfout'} :continue          # not on a plate that swings open
        d,ix=T[k].query(a['hb']);m=(d<.0042)&(d>.0006);na,nb=a['hn'][m],b['hn'][ix[m]];g=(na*nb).sum(1)>.5
        pa,pb=a['hb'][m][g],b['hb'][ix[m]][g];step=np.abs(((pb-pa)*na[g]).sum(1))<.0018;S.append((pa[step]+pb[step])/2);N.append(na[g][step])
S,N=np.concatenate(S),np.concatenate(N);K=cKDTree(S);print('seam points',len(S))
src=open(R+'src/reactors.ts').read();import subprocess
orig=subprocess.run(['git','show','HEAD:src/reactors.ts'],cwd=R,capture_output=True,text=True).stdout
A=orig.index('export const SLOTS');B=orig.index('/** Rings in the hollows');txt=orig[A:B];DIR={'x':np.array([1,0,0.]),'z':np.array([0,0,1.]),'-z':np.array([0,0,-1.])}
from mathutils.bvhtree import BVHTree
from mathutils import Vector
Z=np.load('/home/claude/w/body.npz');BV=BVHTree.FromPolygons(Z['P'].tolist(),Z['F'].tolist())
def sits(p,u,d,half,w):
    side=np.cross(u,d);side/=np.linalg.norm(side);h=[]
    for t in(-.92,-.45,0,.45,.92):
        for z_ in(-1.6,1.6):
            q=p+u*half*t+side*w*z_;r=BV.ray_cast(Vector(q+d*.05),Vector(-d),.10)
            if r[0] is None or abs(r[3]-.05)>.0085:return False
    # as the game measures it: along the plane's own normal
    return True
out=[];taken=[]
for m in re.finditer(r"(\w+): \{ from: '(-?\w)', a: \[([^\]]+)\], b: \[([^\]]+)\]([^}]*)\}",txt):
    nm,fr,a,b,ex=m.groups();a,b=np.array(eval(a)),np.array(eval(b));d=DIR[fr];i2=2 if fr=='x' else 0;c=(a+b)/2;half=min(np.linalg.norm(a-b)/2,.022);once='once' in ex;half=.011 if once else half;ww=.0036 if once else .0052
    f=(N@d)>.62;s=S[f];uv=s[:,[i2,1]]
    if once:f2=(np.abs(s[:,0])<.02);s,uv=s[f2],uv[f2]
    dist=np.linalg.norm(uv-c,axis=1);o=np.argsort(dist);ok=None
    for q in o[:6000:2]:
        if dist[q]>.11:break
        p=s[q]
        if once:p=p*[0,1,1]
        if any(np.linalg.norm(p-t)<(r+half)*.95+.010 for t,r in taken):continue
        if not once and fr!='x' and p[0]<half+.008 and not p[0]>.02:continue
        w=s[np.linalg.norm(s-p,axis=1)<half+.004]
        if len(w)<8:continue
        v=w-w.mean(0);_,sv,Vt=np.linalg.svd(v,full_matrices=False);u=Vt[0];t=(w-p)@u
        if not once and (t.max()<half or t.min()>-half):continue
        res=np.abs(v-np.outer(v@u,u)).max()
        if res>(.0075 if once else .0026):continue
        cov=np.histogram(t,bins=8,range=(-half,half))[0]
        if (cov==0).sum()>(3 if once else 0):continue
        if once and abs(u[0])<.85:continue
        if not sits(p if once else w[np.argmin(np.abs(t))],u,d,half,ww):continue
        ok=(p if once else w[np.argmin(np.abs(t))],u,dist[q]);break
    if ok is None:print('NO PLACE',nm);continue
    p,u,dd=ok;taken.append((p,half));taken.append((p*[-1,1,1],half));e0,e1=p+u*half*.92,p-u*half*.92
    if once:e0[0],e1[0]=-.011,.011;e0[1]=e1[1]=p[1]
    f4=lambda e:[round(float(e[i2]),4),round(float(e[1]),4)];out.append(f"{nm}: {{ from: '{fr}', a: {f4(e0)}, b: {f4(e1)}{', once: true, w: 0.0036' if once else ''} }}");print(nm,'moved',round(dd*1000),'mm',p.round(3))
new='export const SLOTS: Record<string, Slot> = {\n'+''.join('  '+', '.join(out[i:i+2])+',\n' for i in range(0,len(out),2))+'};\n'
src=orig[:A]+new+orig[B:]
# rings in the joint discs that the drawing has
P2=pickle.load(open('/home/claude/w/plates.pkl','rb'));rg={}
for nm,y0,x0,r in(('knee',.512,.20,.0125),('elbow',1.194,.35,.0085),('ankle',.101,.215,.009)):
    q=min((q for q in P2 if q['kind']=='disc'),key=lambda q:np.hypot(q['c_full'][1]-y0,q['c_full'][0]-x0));n=q['N'].mean(0);n/=np.linalg.norm(n);print('ring',nm,q['c_full'].round(3),n.round(2));rg[nm]=(q,n,r)
rs=', '.join(f"{k}: [{q['hi'][0]-.0012:.4f}, {q['c_full'][2]:.4f}, {q['c_full'][1]:.4f}, {r}]" for k,(q,n,r) in rg.items() if n[0]>.97)
src=re.sub(r"export const RINGS = \{.*?\};","export const RINGS: Record<string, number[]> = { "+rs+" };",src,count=1);open(R+'src/reactors.ts','w').write(src)
