import sys;sys.path.insert(0,'/home/claude/w')
from kit import *;import kit,ln
from shapely.geometry import Polygon,LineString,Point
import shapely
from scipy.spatial import Delaunay,cKDTree
from scipy.ndimage import grey_closing,gaussian_filter,map_coordinates
C=.01
def tab(*p): p=np.array(p,float);return PchipInterpolator(p[:,0]*C,p[:,1]*C)
Wt=tab((78,9),(83,12.4),(86,15),(89,15.9),(94,16),(98,16.3),(101,16.7),(103,16.5),(106.6,15.7),(108,15.1),(111,14.7),(114.5,14.5),(116.5,15),(118,16),(121.5,17.6),(125,19.2),(128,19.7),(131,19.6),(135,18.9),(140,18),(145,16.6),(149,15.5),(153,14))
Ft=tab((78,10),(83,14.2),(86,15.4),(89,16.3),(92,16.8),(98,16.7),(104,16.9),(110,17),(116,17.3),(119,17.5),(122,17.5),(125,17.8),(128,17.6),(131,17.9),(134,17.4),(137,16.5),(140,15),(143,12.9),(146,11),(149,8.6),(153,7))
Bt=tab((78,5),(83,6.9),(86,9),(89,10.1),(92,10.4),(95,10.1),(98,9.4),(101,8.6),(104,7.9),(107,7.5),(113,7.7),(116,8.3),(119,9.3),(122,10.4),(125,11.7),(128,12.9),(131,13.7),(134,14.2),(139,14.5),(143,14.2),(146,13.2),(149,11.8),(153,9.3))
YC=.008;PX=2.08
def surf(a,z):
    z=np.clip(z,.78,1.53);W,F,B=Wt(z),Ft(z)+YC,Bt(z)-YC
    s,c=np.sin(a),np.cos(a);D=np.where(c>0,F,B);r=(np.abs(s/W)**PX+np.abs(c/D)**PX)**(-1/PX)
    return np.stack([r*s,YC-r*c,z],-1)
def nrm(a,z):
    e=1e-3;u=surf(a+e,z)-surf(a-e,z);v=surf(a,z+e)-surf(a,z-e);n=np.cross(u,v);n/=np.linalg.norm(n,axis=-1,keepdims=True);return n*np.sign((n*(surf(a,z)-V([0,YC,0])*1-np.stack([0*z,0*z,z],-1))).sum(-1))[...,None]
def ang(x,z,back):   # angle on the ring whose projected |x| is given
    x=np.minimum(x,Wt(np.clip(z,.78,1.53))*.9995);z=np.clip(z,.78,1.53);W=Wt(z);D=np.where(back,Bt(z)-YC,Ft(z)+YC)
    y=D*(1-(x/W)**PX)**(1/PX);return np.arctan2(x,np.where(back,-y,y))
# --- line field straight from the drawing
EX={'f':[(0,.35,80,164),(12.2,15.6,141.4,149),(9.5,12.3,146.3,149)],'b':[(0,.35,80,164),(3.5,9.2,143.2,146.2),(10.3,16.5,143.4,145.3),(10.6,13.6,82,92.5),(3,12,90,91.2)],'s':[]}
RES=1500
def field(view):
    if view=='s':
        y=np.arange(-.20,.16,1/RES);z=np.arange(1.64,.80,-1/RES);X,Z=np.meshgrid(y,z);I=map_coordinates(ln.im,[ln.Y0-Z*ln.S,(1802.1)*ln.K+X*ln.S],order=3);x0=-.20
    else: I=ln.half(view)[0];x0=0
    I=gaussian_filter(I,.7);d=grey_closing(I,size=(11,11))-I;d=np.clip((d-16)/60,0,1)
    for a,b,c,e in EX[view]:
        i0,i1=int((1.64-e*C)*RES),int((1.64-c*C)*RES);d[max(i0,0):i1,int((a*C-x0)*RES):int((b*C-x0)*RES)]=0
    return gaussian_filter(d,.9),x0
FL={v:field(v) for v in 'fbs'}
def G(view,x,z):
    f,x0=FL[view];return map_coordinates(f,[(1.64-z)*RES,(x-x0)*RES],order=1,mode='constant')
def lines(a,z,P):
    f=np.cos(a)>0;x=np.abs(P[...,0]);ed=x/Wt(np.clip(z,.78,1.53))
    g=np.where(f,G('f',x,z),G('b',x,z))*(1-np.where(z>1.17,sm(ed,.90,.95),sm(ed,.95,.99)))
    w=sm(ed,.72,.80)*(P[...,1]<-.03)*(z<1.165)*(z>1.0);return g*(1-w)+w*G('s',P[...,1],z)
# --- seams followed along the ink between the ends read off the drawing
STROKE={'f':[
 [(16.9,141.4),(14.6,141.2),(8,137),(5.9,131),(5.3,128),(4,125.2),(3.9,124.0)],
 [(1.5,144.9),(2.3,145.1),(3.7,146.35),(9.8,147.2),(10.5,146.9),(14.7,145.5),(16.2,144.6)],[(10.35,148.9),(10.5,146.9)],
 [(0,131.9),(2.5,129.8),(5,128.7),(9,127.9),(12,127.75),(15,129.6),(18.2,132.8),(19.4,134.0)],
 [(11.1,127.7),(9.5,125.5),(8.1,123.2),(7.2,121.9)],
 [(9.2,119.6),(9.6,120.6),(13.4,124.7)],[(16.6,127.7),(17.9,130.6),(18.2,132.8)],[(17.6,124.0),(19.3,126.3)],[(14.3,121.5),(12.1,119.4),(10.7,117.4)],
 [(0,119.7),(3.9,119.7),(6.2,122.6),(7.0,123.8)],[(0,98.7),(2.8,99.0),(4.8,101.0),(7.4,104.6)],
 [(3.9,96.4),(4.3,95.8),(6.6,93.2),(7.4,92.0)],[(10.1,102.2),(10.1,99),(10.1,95.9)],[(12.9,98.3),(13.2,100.2),(13.9,102.2),(15.9,104.9)]],
 'h':[[(0,155.6),(1.05,155.6),(2.0,154.2),(2.6,153.0)]],
 'l':[[(10.2,86.6),(13.5,88.6),(17.3,90.6),(18.6,91.4)],[(17.2,90.5),(17.0,86.5),(16.7,82.0),(16.6,80.6)]],
 'b':[
 [(4.7,149.6),(4.8,148.7),(2.8,143.4),(3.7,140.2),(4.4,139.8)],[(4.7,139.9),(4.3,139.7),(2.3,138.1),(0,138.1)],[(3.9,139.6),(3.6,139),(2.5,133.8),(1.9,131.8),(0,131.8)],
 [(4.7,139.8),(3.5,133.8),(2.8,127.9),(2.5,125.9)],[(3.5,133.8),(2.4,133.7)],[(10.4,146.8),(7.4,142.8),(4.7,139.8)],
 [(10.0,131.2),(10.5,129.3),(13.3,125.2),(17.2,121.6),(18.2,120.6)],[(8.3,120.4),(8.7,121.0),(13.3,125.2)],[(11.5,117.6),(15.4,122.9)],[(17.4,134.6),(18.3,135.2),(19.3,135.8)],[(5.7,123.0),(7.4,125.6),(9.6,129.6),(10.1,131.0)],
 [(6.0,102.0),(7.0,101.1),(10,99.7),(14.3,95.8),(15.4,94.9)],[(10.2,99.7),(12,102.9),(15.9,104.9)]]}
def strokes(view):
    from skimage.graph import route_through_array
    from scipy.ndimage import distance_transform_edt,gaussian_filter1d
    I=gaussian_filter(ln.half('f' if view in 'lh' else view)[0],.8);n,m=I.shape;cost=2.+np.clip(I-25,0,230)/9.;M=np.ones((n,m),bool)
    for S_ in STROKE[view]:
        px=[(int(np.clip((1.64-z*C)*RES,0,n-1)),int(np.clip(x*C*RES,0,m-1))) for x,z in S_];path=[]
        for a,b in zip(px[:-1],px[1:]):
            r0,r1=max(min(a[0],b[0])-14,0),min(max(a[0],b[0])+15,n);c0,c1=max(min(a[1],b[1])-14,0),min(max(a[1],b[1])+15,m)
            q,_=route_through_array(cost[r0:r1,c0:c1],(a[0]-r0,a[1]-c0),(b[0]-r0,b[1]-c0),fully_connected=True,geometric=True);path+=[(i+r0,j+c0) for i,j in q]
        p=np.array(path,float);p=gaussian_filter1d(p,5,axis=0,mode='nearest');p[0],p[-1]=px[0],px[-1]
        for a,b in zip(p[:-1],p[1:]):
            for t_ in np.linspace(0,1,4):
                y,x=a+(b-a)*t_;M[int(np.clip(round(y),0,n-1)),int(np.clip(round(x),0,m-1))]=0
    d=distance_transform_edt(M)/RES;return np.clip(1.5*np.exp(-(d/.0013)**2),0,1),0
FS={v:strokes(v) for v in 'fblh'}
def Gs(view,x,z):
    f,x0=FS[view];return map_coordinates(f,[(1.64-z)*RES,(x-x0)*RES],order=1,mode='constant')
def seams(a,z,P):
    f=np.cos(a)>0;x=np.abs(P[...,0]);ed=x/Wt(np.clip(z,.78,1.53));g=np.where(f,Gs('f',x,z),Gs('b',x,z))
    # under the arm, where the sheet shows nothing, the front line simply runs on to meet the back line
    yy=P[...,1]-YC;ln_=np.interp(yy,[-.045,-.035,.035,.045],[1.263,1.262,1.214,1.213]);e=(np.abs(yy)<.047)&(z>1.17)&(x>.15)
    split=(z>1.17)&(z<1.47)&(x>.13);sp_=split*np.clip(1.5*np.exp(-((P[...,1]-.014)/.0013)**2),0,1)   # front and back shell part under the arm
    lo2=(np.abs(yy)<.068)&(z<1.17)&(x>.14);e=e|lo2;ln_=np.where(z<1.17,1.0495,ln_)
    g=np.maximum(g,0);return np.maximum(sp_,np.maximum(g*(1-sm(ed,.985,.997)),e*np.clip(1.5*np.exp(-((z-ln_)/.0013)**2),0,1)))
# --- contours (cm)
def poly(p,sym=False):
    p=np.array(p,float)*C
    if sym:p=np.vstack([p,(p*[-1,1])[::-1]])
    return Polygon(p).buffer(0)
def rnd(P,r): r*=C;return P.buffer(-r).buffer(2*r).buffer(-r)
c1=lambda x:PchipInterpolator(V([0,.6,2.2,5,8,11,14.5,18,20])*C,V([134.9,133.6,131.7,131.0,130.5,130.4,133.1,136.3,138])*C)(np.clip(x,0,.2))
c2=lambda x:PchipInterpolator(V([0,1,2.5,5,9,12,15,18,20])*C,V([131.9,131.1,129.8,128.7,127.9,127.75,129.6,132.6,134.5])*C)(np.clip(x,0,.2))
VENT=[poly([(13.3,124.6),(14.5,126.8),(16.9,128),(16.1,125.3),(14.9,124.5)]),poly([(14.1,121.3),(15,122.9),(17.9,124.2),(17.1,122),(15.6,121.3)])]
SCAP=poly([(10.5,146.0),(8.2,143.0),(6.7,140),(6.6,137.6),(7.8,134.2),(9.3,131.2),(10.4,130.9),(18.1,135.9),(17.5,139),(16.4,143),(15.3,147.2)])
SLIT=poly([(11.0,129.9),(11.5,131.0),(17.8,134.9),(17.3,132.6),(15.3,130.2),(13.2,129.2)])
LOW=poly([(8.9,121.0),(13.3,125.1),(17.2,121.5),(14.9,116.7),(13,117.2)])
A12=poly([(0,113.55),(4,113.6),(5.2,114.3),(8.4,117.8),(9.5,119.3),(8.6,121.2),(7,122.9),(4.6,124.3),(0,124.9)],1)
A3=poly([(0,106.4),(4,106.5),(5.3,107.4),(6.9,109.6),(8.1,112.2),(8.5,114.8),(7.6,116.3),(5.5,114.1),(4.1,113.1),(.5,113.1),(0,112.7)],1)
A4=poly([(0,96.8),(3,97.3),(5,99.1),(6.6,102.2),(7.5,107),(6.9,109.0),(5.3,107),(4.1,106.0),(0,105.9)],1)
KEY=poly([(0,143.1),(1.25,143.1),(1.9,145.5),(1.7,146.6),(0,146.6)],1)
def sdP(P,x,z):
    X=np.stack([np.asarray(x).ravel(),np.asarray(z).ravel()],1);b=np.array(P.bounds)+[-.03,-.03,.03,.03];o=np.full(len(X),-.03)
    m=(X[:,0]>b[0])&(X[:,0]<b[2])&(X[:,1]>b[1])&(X[:,1]<b[3])
    if m.any():
        q=shapely.points(X[m]);d=shapely.distance(P.exterior,q);o[m]=np.where(shapely.contains(P,q),d,-d)
    return o.reshape(np.shape(x))
def rndedge(d,r=.0028,h=.0028): q=np.clip(1-d/r,0,1);return -h*(1-np.sqrt(np.maximum(1-q*q,0)))
class T(Kit):
    def __init__(s):
        super().__init__()
        with bpy.data.libraries.load('/home/claude/w/v3.blend') as (a,b): b.objects=[n for n in a.objects if n.startswith('Suit')]
        o=[x for x in b.objects if x and x.type=='MESH'][0];s.sc.collection.objects.link(o);s.old=s.body;s.body=o;o.parent=None;o.matrix_world=Matrix() if False else o.matrix_world
        for m in o.modifiers:
            if m.type=='ARMATURE':m.object=s.arm
    def add(s,name,X,F,w,mat='plate',attr=None):
        me=bpy.data.meshes.new(name);me.from_pydata(X.tolist(),[],F.tolist());me.shade_smooth();me.set_sharp_from_angle(angle=rad(42))
        at=me.attributes.new('gr','FLOAT','POINT');at.data.foreach_set('value',(attr if attr is not None else np.zeros(len(X))).astype(np.float32))
        ob=bpy.data.objects.new(name,me);s.sc.collection.objects.link(ob);me.materials.append(s.mats[mat])
        if isinstance(w,str):ob.vertex_groups.new(name=w).add(list(range(len(X))),1,'REPLACE')
        else:
            for b,ww in w.items():
                g=ob.vertex_groups.new(name=b)
                for i in np.nonzero(ww>.01)[0]:g.add([int(i)],float(ww[i]),'REPLACE')
        m=ob.modifiers.new('a','ARMATURE');m.object=s.arm;s.plates.append(ob);return ob
    def grid(s,name,P,N,H,bone,gr,th=.005,closed=False,mat='plate',flip=False):
        n,m=P.shape[:2];O=P+N*H[...,None];I=P+N*(H-th)[...,None];k=n*m;ix=np.arange(k).reshape(n,m)
        if closed:ix=np.c_[ix,ix[:,:1]]
        q=np.stack([ix[:-1,:-1],ix[:-1,1:],ix[1:,1:],ix[1:,:-1]],-1).reshape(-1,4);F=[q,q[:,::-1]+k]
        es=[ix[0],ix[-1][::-1]]+([] if closed else [ix[:,-1],ix[:,0][::-1]])
        for e in es:F.append(np.stack([e[1:],e[:-1],e[:-1]+k,e[1:]+k],-1))
        F=np.concatenate(F);X=np.concatenate([O.reshape(-1,3),I.reshape(-1,3)])
        c=O[n//2,m//2];nn=np.cross(O[n//2,m//2+1]-c,O[n//2+1,m//2]-c)
        if nn@N[n//2,m//2]<0:F=F[:,::-1]
        w=bone if isinstance(bone,str) else bone(X)
        return s.add(name,X,F,w,mat,np.concatenate([gr.ravel(),np.zeros(k)]))
    def piece(s,name,P,back,H,bone,res=.0016,th=.005,mirror=False,mat='plate',useG=True,rr=.0028,base=None,r0=.12):
        P=rnd(P,r0);pts=[]
        for off,st in((0,.0012),(.0006,.0012),(.0014,.0013),(.0024,.0015),(.0036,.0016)):
            q=P.buffer(-off)
            for g in getattr(q,'geoms',[q]):
                if g.is_empty:continue
                n=max(int(g.exterior.length/st),8);pts.append(np.array([g.exterior.interpolate(i/n,normalized=True).coords[0] for i in range(n)]))
        nb=len(pts[0]);x0,z0,x1,z1=P.bounds;gx,gz=np.meshgrid(np.arange(x0,x1,res),np.arange(z0,z1,res));gx[::2]+=res/2
        Q=np.stack([gx.ravel(),gz.ravel()],1);q=shapely.points(Q);Q=Q[shapely.contains(P.buffer(-.0045),q)];U=np.vstack(pts+[Q])
        D=Delaunay(U).simplices;c=U[D].mean(1);D=D[shapely.contains(P,shapely.points(c))]
        x,z=U[:,0],U[:,1];a=ang(np.abs(x),z,back)*np.where(x<0,-1,1);S,N=(surf(a,z),nrm(a,z)) if base is None else base(x,z);d=shapely.distance(P.exterior,shapely.points(U))
        g=(Gs('b' if back else 'f',np.abs(x),z) if useG else 0*x);h=H(x,z,d)+rndedge(d,rr,rr)-.0016*g
        X=np.vstack([S+N*h[:,None],S+N*(h-th)[:,None]]);k=len(U)
        e1,e2=np.cross(X[D[:,1]]-X[D[:,0]],X[D[:,2]]-X[D[:,0]]),N[D[:,0]];fl=(e1*e2).sum(1)<0;D[fl]=D[fl][:,::-1]
        from collections import Counter
        E=np.concatenate([D[:,[0,1]],D[:,[1,2]],D[:,[2,0]]]);key=Counter(map(tuple,np.sort(E,1)));bd=np.array([e for e in E if key[tuple(sorted(e))]==1])
        side=np.concatenate([np.stack([bd[:,1],bd[:,0],bd[:,0]+k],1),np.stack([bd[:,1],bd[:,0]+k,bd[:,1]+k],1)])
        F=np.concatenate([D,D[:,::-1]+k,side]);gr=np.r_[g,0*g]
        for sd in((1,-1) if mirror else(1,)):
            b=bone if not mirror or not isinstance(bone,str) or bone+'_l' not in s.arm.data.bones else bone+('_l' if sd>0 else '_r')
            XX=X*V([sd,1,1]);s.add(name,XX,F if sd>0 else F[:,::-1],b if isinstance(b,str) else b(XX),mat,gr)
    def skin(s,const=False):
        me=s.src.data;gn=[g.name for g in s.src.vertex_groups]
        if not hasattr(s,'kd'):
            use=('chest','spine','hips');s.sc3=[];s.sw=[];M=s.src.matrix_world
            for v in me.vertices:
                w={gn[g.group]:g.weight for g in v.groups if gn[g.group] in use};t=sum(w.values())
                if t>.95:s.sc3.append(M@v.co);s.sw.append([w.get(u,0)/t for u in use])
            s.sw=V(s.sw);s.kd=cKDTree(V(s.sc3))
        def f(X):
            d,i=s.kd.query(X,k=24);w=s.sw[i].mean(1)
            if const:w=np.broadcast_to(w.mean(0),w.shape)
            return {u:w[:,j] for j,u in enumerate(('chest','spine','hips'))}
        return f
def curve(front,back,n):
    """z as a function of angle (-pi..pi) from contour points (x,z) in cm, front then back"""
    A,Z=[],[]
    for pts,b in((front,False),(back,True)):
        p=np.array(pts,float)*C;A+=list(ang(p[:,0],p[:,1],b));Z+=list(p[:,1])
    A,Z=V(A),V(Z);o=np.argsort(A,kind='stable');A,Z=A[o],Z[o];A=np.maximum.accumulate(A+np.arange(len(A))*1e-6)
    return lambda a:np.interp(np.abs(a),A,Z)
def fibre(q,l,w):
    '''bundles running along l, side by side along q; returns height 0..1 and valley darkness'''
    q=q/w+.22*np.sin(l/.019+q/w*1.9)+.04*np.sin(l/.0075+q/w*3.1);f=2*(q-np.floor(q))-1;r=np.sqrt(np.maximum(1-f*f,0));st=.5+.5*np.cos(2*np.pi*q*5)
    return r+.09*st*r,np.clip(1-r,0,1)**1.5
def build(k):
    n,m=430,1100;a=np.linspace(-np.pi,np.pi,m,endpoint=False);v=np.linspace(0,1,n);v=v-.10*np.sin(2*np.pi*v)
    # ---- rib cage: one shell front to back
    up=curve([(0,142.9),(1.35,142.9),(2.0,145.3),(3.8,147.1),(7,147.9),(10.3,148.5),(13,148.4),(14.5,147.9),(15.9,143.8),(17.9,137),(18.9,133.4)],[(18.9,133.4),(17.9,137),(16.6,142.5),(15.6,147.2),(10.3,146.4),(7.5,147.7),(5.1,149.1),(4.0,151.2),(0,151.2)],m)
    lo=curve([(0,124.45),(3,124.3),(5,123.6),(7,122.3),(9,120.1),(11,117.8),(12.4,116.9),(14,117),(15.4,117.8)],[(15.3,117.8),(14.6,117),(13.0,117.1),(11,118.6),(8.8,120.9),(6,123.5),(3.6,125.7),(2.6,126.4),(0,126.4)],m)
    gs=lambda y,w:gaussian_filter(y,w,mode='wrap')
    U,L=gs(up(a),1.5),gs(lo(a),5);k.top=up;A=np.broadcast_to(a,(n,m));Z=L+(U-L)*v[:,None];P=surf(A,Z);N=nrm(A,Z);x=np.abs(P[...,0]);f=np.cos(A)>0
    d=np.minimum(np.minimum((Z-L),(U-Z))*.85,.05)
    t=np.clip((Z-c2(x))/(c1(x)-c2(x)),0,1.6);H=np.where(f,-.0075*(1-np.minimum(t,1))-.0025*np.exp(-np.maximum(c2(x)-Z,0)/.012)*(Z<c2(x)),0)
    H+=f*(.0042*(1-sm(np.abs(Z-L),.006,.018)))            # lip of the arch
    g=seams(A,Z,P);
    dk=np.zeros_like(x)
    for q in VENT:
        s=np.where(f,sdP(q,x,Z),-1);H-=.011*sm(s,-.0006,.007);dk=np.maximum(dk,sm(s,.0005,.002));g*=1-sm(s,-.003,0)
    s=np.where(~f,sdP(SLIT,x,Z),-1);H-=.010*sm(s,-.0006,.006);dk=np.maximum(dk,sm(s,.0005,.002))
    for q in(SCAP,):
        s=np.where(~f,sdP(q,x,Z),-1);H-=.0115*sm(s,-.0012,.0006);dk=np.maximum(dk,sm(s,-.0008,.0002));g*=1-sm(s,-.004,-.001)
    H-=.0016*g;H+=rndedge(d,.0032,.0032)
    k.grid('ribcage',P,N,H,'chest',np.maximum(g,dk),th=.006,closed=True)
    # ---- moving plates, each on its own drawn outline
    sc=SCAP.buffer(-.0011);bev=LineString([(.104,1.309),(.181,1.359)])
    def hs(x,z,d):
        q=shapely.distance(bev,shapely.points(np.stack([np.abs(x),z],1)));return .0035-.0055*(1-sm(q,.0,.010))
    k.piece('scapula',sc,True,hs,'airbrake_main',mirror=True,useG=False)
    0 and k.piece('lowflap',LOW.buffer(-.0009),True,lambda x,z,d:0*x,'airbrake_low',mirror=True)
    k.piece('key',KEY,False,lambda x,z,d:-.001+0*x,'chest',useG=False)
    # ---- abdomen
    for nm,q in(('ab12',A12),('ab3',A3),('ab4',A4)):
        k.piece(nm,q,False,lambda x,z,d:-.0035+.0035*np.clip(1-np.maximum(np.abs(x)-.038,0)/.035,0,1)-.002,k.skin(True))
    # ---- waist under it
    n2=300;v2=np.linspace(0,1,n2)[:,None];U,L=gs(lo(a),2)+.012,np.full(m,.985);Z=L+(U-L)*v2;A=np.broadcast_to(a,(n2,m));P=surf(A,Z);N=nrm(A,Z);g=lines(A,Z,P)
    bk=(np.cos(A)<0)*(np.abs(P[...,0])<.093)
    H=np.where(bk,-.005,-.0095);H=gaussian_filter(H,3);mus=~bk*1.;mus=gaussian_filter(mus,4)
    aa=np.abs(A);q=Z-.055*(1-np.exp(-np.maximum(aa-.45,0)/.45))-.05*np.maximum(aa-1.7,0);fh,fv=fibre(q,aa*.14,.0120)
    H=H-.0027*g+mus*(fh*.0032-.001);g=np.maximum(g,mus*fv*.8)
    w_=k.grid('waist',P,N,H,k.skin(),g,th=.003,closed=True,mat='muscle')
    w_.data.materials.append(k.mats['plate']);bb=bk[:-1];mi=np.zeros(len(w_.data.polygons),np.int32);mi[:bb.size]=bb.ravel();w_.data.polygons.foreach_set('material_index',mi)
    # ---- flank: the drawn lames, each tucked under the one above
    Wz=lambda z:np.clip(z,.9,1.5)
    def Aang(v,u,z):
        u,z=u*C,z*C
        if v=='f':return float(ang(V(u),V(z),False))
        if v=='b':return float(ang(V(u),V(z),True))
        D=(Bt(z)-YC) if u>YC else (Ft(z)+YC);y=min(abs(u-YC)/D,.9999);return float(np.arctan2(Wt(z)*(1-y**PX)**(1/PX),-(u-YC)))
    def cv(p):
        q=sorted((Aang(*w),w[2]*C) for w in p);a_=V([x[0] for x in q]);a_=np.maximum.accumulate(a_+np.arange(len(a_))*1e-4);f=PchipInterpolator(a_,V([x[1] for x in q]))
        return lambda t:gaussian_filter(f(np.clip(t,a_[0],a_[-1])),0)
    B1=cv([('f',9.6,107.6),('f',10.4,110.0),('f',12.0,111.9),('s',-6,113.0),('s',-2.8,113.3),('b',14.2,112.3),('b',11.6,111.2),('b',10.0,109.0),('b',9.4,107.2)])
    B0=cv([('f',10.5,112.6),('f',11.6,114.2),('f',13.6,115.6),('s',-6,114.9),('s',-2,116.1),('b',14.4,115.9),('b',11.6,115.2),('b',10.2,114.0),('b',9.4,112.9)])
    B2=cv([('f',8.9,103.4),('f',10.3,104.6),('f',11.6,107.0),('s',-5.5,110.1),('s',-3.5,110.4),('b',14.3,109.3),('b',11.6,108.7),('b',9.4,106.6)])
    lof=lambda t:gs(lo(a),5)[np.clip(np.searchsorted(a,np.clip(np.abs(t),0,3.14)),0,m-1)]
    T0=lambda t:lof(t)+.009
    Bb=lambda t:upb(np.abs(t))-.010
    upb=curve([(0,96.3),(3.2,96.7),(5.3,98.7),(6.5,100.5),(10,101.7),(13,104.4),(15,106.5)],[(15,106.7),(12.5,106.0),(9.9,105.0),(7,103.4),(6.3,101.2),(4.6,98.6),(3.0,96.0),(2.2,95.5),(0,95.3)],m)
    cV2=tab((98,8.0),(102.5,8.3),(106,8.6),(110,9.3),(114,10.5),(118,12.3),(122,13.5));cV1=tab((98,6.7),(103,7.1),(106,7.55),(110,8.25),(114,9.1),(118,10.4),(122,11.6))
    as_=lambda z:ang(cV2(z)+.0011,z,False);ae_=lambda z:ang(np.full_like(z,.0945),z,True)
    def lame(nm,lo_,hi_,g0,g1,tuck):
        nn,mm=150,330;e=lambda q:(lambda x:x-.12*np.sin(2*np.pi*x))(np.linspace(0,1,q));u,w=np.meshgrid(e(mm),e(nn));Z=np.full(u.shape,1.1)
        for _ in range(25):
            A=as_(Z)*(1-u)+ae_(Z)*u;l_,h_=lo_(A)+g0,hi_(A)+g1;Z=.5*Z+.5*(l_+(np.maximum(h_,l_+.004)-l_)*w)
        P=surf(A,Z);N=nrm(A,Z);cu=np.cumsum(np.linalg.norm(np.diff(P,axis=1,prepend=P[:,:1]),axis=-1),1);cv_=np.cumsum(np.linalg.norm(np.diff(P,axis=0,prepend=P[:1]),axis=-1),0);d=np.minimum(np.minimum(cu,cu[:,-1:]-cu),np.minimum(cv_,cv_[-1:]-cv_))
        g=0*Z;H=-.0018-.0064*sm(cv_/np.maximum(cv_[-1:],1e-6),.0,1.)*tuck+rndedge(d,.003,.003)-.0014*g
        for sd in(1,-1):k.grid(nm,P*V([sd,1,1]),N*V([sd,1,1]),H,k.skin(True),g,th=.004)
    lame('flank0',B0,T0,.0013,0,1.);lame('flank1',B1,B0,.0013,.006,1.);lame('flank2',B2,B1,.0013,.006,1.);lame('flank3',Bb,B2,0,.006,1.)
    # the upright band beside the abdomen, cut where it is drawn cut
    for i,(z0,z1) in enumerate(((.985,1.060),(1.064,1.122),(1.126,1.200))):
        zz_=np.linspace(0,1,14);lft=[(cV1(z0+(z1-z0)*t)+.0010,z0+(z1-z0)*t) for t in zz_];rgt=[(cV2(z0+.004+(z1-z0)*t)-.0010,z0+.004+(z1-z0)*t) for t in zz_]
        k.piece('band%d'%i,Polygon(lft+rgt[::-1]).buffer(0),False,lambda x,z,d:-.0048+0*x,k.skin(True),mirror=True,useG=False,r0=.06)
    # ---- pelvis
    up=curve([(0,96.3),(3.2,96.7),(5.3,98.7),(6.5,100.5),(10,101.7),(13,104.4),(15,106.5)],[(15,106.7),(12.5,106.0),(9.9,105.0),(7,103.4),(6.3,101.2),(4.6,98.6),(3.0,96.0),(2.2,95.5),(0,95.3)],m)
    lw=curve([(0,83.1),(1.8,83.2),(3.0,84),(4.2,86),(5.6,89),(7.6,93),(10,96.3),(13,98.9),(16,100.8)],[(16,100.8),(15.2,99.4),(14.3,97),(14.7,93),(15,89.5),(14.5,87),(12.4,84.8),(9,83.5),(5,82.9),(0,82.8)],m)
    U,L=gs(up(a),1.5),gs(lw(a),2);Z=L+(U-L)*v[:,None];A=np.broadcast_to(a,(n,m));P=surf(A,Z);N=nrm(A,Z)
    e=np.gradient(L,a);d=np.minimum(Z-L,U-Z)*.8;g=seams(A,Z,P);H=-.0016*g+rndedge(d,.003,.003)
    k.grid('pelvis',P,N,H,'hips',g,th=.006,closed=True)
    # sacrum spine plates follow the drawn back: centre piece
    SAC=poly([(0,95.6),(2.2,95.8),(3.0,96.4),(4.6,99),(5.9,101.3),(4.2,102.6),(2.9,101.0),(1.6,101),(0,101)],1)
    k.piece('sacrum',SAC,True,lambda x,z,d:.0008+0*x,'hips')
    # ---- neck, its own ring with the drawn cords and vertebra plates
    Wn=tab((143,12.9),(147,12.2),(149,11.2),(150.6,10.1),(152,9.2),(153.5,8.35),(155,7.6),(157,7.0),(160,6.75),(165,6.7));Fn=tab((143,9.6),(146,9.3),(148,8.4),(150,7.75),(152,8.2),(154,8.9),(156,9.3),(158,9.1),(160,8.3),(162.5,7.2),(165,6.4));Bn=tab((143,12.6),(147,11.9),(149,11.2),(151,10.1),(153,8.3),(155,6.85),(158,5.5),(161,5.0),(165,4.8))
    n3,m3=300,520;a3=np.linspace(-np.pi,np.pi,m3,endpoint=False)
    def sn(A,Z):
        s_,c_=np.sin(A),np.cos(A);D=np.where(c_>0,Fn(Z)+.01,Bn(Z)-.01);r=(np.abs(s_/Wn(Z))**2.05+np.abs(c_/D)**2.05)**(-1/2.05);return np.stack([r*s_,.01-r*c_,Z],-1)
    Z=np.linspace(1.445,1.625,n3)[:,None]*np.ones(m3);A=np.broadcast_to(a3,(n3,m3));P=sn(A,Z);N=np.cross(np.gradient(P,axis=1),np.gradient(P,axis=0));N/=np.linalg.norm(N,axis=-1,keepdims=True);N*=np.sign((N*(P-V([0,.01,0])*1)*[1,1,0]).sum(-1))[...,None]
    x=np.abs(P[...,0]);ed=x/Wn(Z);sd_=sm(ed,.72,.82);gf=G('f',x,Z)*(1-sm(Z,1.530+.25*np.maximum(x-.03,0),1.537+.25*np.maximum(x-.03,0)));gb=G('b',x,Z)*(1-sm(Z,1.60,1.61));gl=G('s',P[...,1],Z)*(1-sm(Z,1.545,1.56))
    fh,fv=fibre(np.abs(A)*.07+.35*(Z-1.5)*np.where(np.abs(A)<1.,-.6,.5),Z,.0085);g=fv*.85
    me=k.src.data;gn=[q.name for q in k.src.vertex_groups];M=k.src.matrix_world;cs,ws=[],[]
    for q in me.vertices:
        w={gn[t.group]:t.weight for t in q.groups};tt=w.get('neck',0)+w.get('chest',0)+w.get('head',0);c_=M@q.co
        if tt>.95 and abs(c_.x)<.1 and c_.z>1.44 and w.get('neck',0)>.02:cs.append(c_[:]);ws.append([w.get(b,0)/tt for b in('chest','neck','head')])
    print('neck skin',len(cs));kd=cKDTree(V(cs));ws=V(ws)
    def nw(X):
        w=ws[kd.query(X,k=16)[1]].mean(1);t_=1-sm(X[:,2],1.46,1.50);w=w*(1-t_)[:,None]+t_[:,None]*[1,0,0];return {b:w[:,j] for j,b in enumerate(('chest','neck','head'))}
    k.grid('neck',P,N,.0024*fh-.0040,nw,g,th=.003,closed=True,mat='muscle')
    RM=.066
    def nb(x,z):
        aa=x/RM;e=1e-3;p=sn(aa,z);N=np.cross(sn(aa+e,z)-sn(aa-e,z),sn(aa,z+e)-sn(aa,z-e));N/=np.linalg.norm(N,axis=-1,keepdims=True);return p,N*np.sign((N*(p-V([0,.01,0]))*[1,1,0]).sum(-1))[...,None]
    def an(v,u,z):            # drawn point -> angle round the neck
        u,z=u*C,z*C;W=Wn(z)
        if v=='s':
            D=(Bn(z)-.01) if u>.01 else (Fn(z)+.01);y=min(abs(u-.01)/D,.9999);x=W*(1-y**2.05)**(1/2.05);return np.arctan2(x,-(u-.01))
        x=min(u/W,.9999);D=(Bn(z)-.01) if v=='b' else Fn(z)+.01;y=D*(1-x**2.05)**(1/2.05);return np.arctan2(x*W,y if v=='f' else -y)
    def npoly(pts,c=0):
        q=V([[an(v,u,z)*RM,z*C] for v,u,z in pts])
        if c:q[:,0]-=np.pi*RM;q=np.vstack([q,(q*[-1,1])[::-1]])
        return Polygon(q).buffer(0)
    def cw(X):
        w=nw(X);return {b:np.full(len(X),v.mean()) for b,v in w.items()}
    bb=lambda x,z:nb(x+np.pi*RM,z)
    for i,p in enumerate(([(0,162.4),(1.4,162.4),(2.1,161.5),(3.0,161.5),(2.95,159.8),(2.3,159.8),(1.5,160.7),(0,160.7)],
              [(0,160.1),(1.45,160.1),(2.2,159.1),(3.05,159.1),(3.2,157.1),(2.25,157.1),(1.45,157.95),(0,157.95)],
              [(0,157.25),(1.4,157.25),(2.15,156.3),(3.3,156.3),(3.75,154.0),(2.4,154.0),(1.5,154.95),(0,154.95)],
              [(0,154.2),(1.6,154.2),(2.6,153.1),(3.85,153.1),(4.4,151.6),(3.4,151.45),(0,151.45)])):
        k.piece('vert%d'%i,npoly([('b',*q) for q in p],1),True,lambda x,z,d:.0052+.0016*np.clip(1-np.abs(x)/.02,0,1)+0*x,cw,base=bb,useG=False,r0=.05,res=.0013)
    for i,p in enumerate(([('b',3.45,161.6),('s',3.3,161.9),('s',.1,161.2),('s',-.6,160.6),('s',-.9,158.5),('s',1,159.2),('s',3.3,159.75),('b',3.5,159.6)],
              [('b',3.55,159.25),('s',3.3,159.4),('s',1,158.8),('s',-1.0,157.9),('s',-1.9,155.4),('s',0,156.6),('s',2.2,157.2),('b',3.75,156.85)],
              [('b',3.85,156.45),('s',2.2,156.8),('s',0,156.15),('s',-2.1,154.8),('s',-3.0,152.0),('s',-.5,153.4),('s',2.5,154.4),('b',4.3,153.9)])):
        k.piece('nside%d'%i,npoly(p),True,lambda x,z,d:.0030+0*x,cw,mirror=True,base=nb,useG=False,r0=.06,res=.0013)
    # the two cords each side and the plates between them
    a1=PchipInterpolator([1.46,1.47,1.51,1.55,1.58,1.625],np.radians([12,15,23,36,45,58]));a2=PchipInterpolator([1.46,1.475,1.51,1.54,1.57,1.625],np.radians([24,30,43,58,71,86]))
    for cf,r in((a1,.0036),(a2,.0040)):
        z=np.linspace(1.463,1.62,120);p,N=nb(cf(z)*RM,z);p=p+N*.0025;T_=np.gradient(p,axis=0);T_/=np.linalg.norm(T_,axis=1,keepdims=True);B=np.cross(T_,N);th=np.linspace(0,2*np.pi,28,endpoint=False)
        tw=r*(1+.10*np.cos(5*(th[None]+z[:,None]*55)));O=p[:,None]+tw[...,None]*(np.cos(th)[None,:,None]*N[:,None]+np.sin(th)[None,:,None]*B[:,None]);NN=O-p[:,None];NN/=np.linalg.norm(NN,axis=-1,keepdims=True)
        for sd in(1,-1):k.grid('cord',O*V([sd,1,1]),NN*V([sd,1,1]),np.zeros(O.shape[:2]),nw,np.zeros(O.shape[:2]),th=.0015,closed=True,mat='soft')
    zz=[(1.478,1.499),(1.503,1.524),(1.528,1.549),(1.553,1.574),(1.578,1.600)]
    for i,(z0,z1) in enumerate(zz):
        q=[];n_=8
        for t_ in np.linspace(0,1,n_):
            z=z0+.014*t_;q.append(((a1(z)+.085)*(1-t_)*RM+(a2(z)-.085)*t_*RM,z))
        for t_ in np.linspace(1,0,n_):
            z=z1+.014*t_;z=min(z,1.62);q.append(((a1(z)+.085)*(1-t_)*RM+(a2(z)-.085)*t_*RM,z))
        k.piece('nfront%d'%i,Polygon(q).buffer(0),False,lambda x,z,d:.0004+0*x,cw,mirror=True,base=nb,useG=False,r0=.04,res=.0013,mat='soft')
    # ---- shoulder yoke over the trapezius (moving flap)
    t_=np.linspace(0,1,7)
    fr=V([(8.6,-3.2,154.3),(9.4,-4.8,152.3),(10.6,-5.9,150.6),(13.4,-6.0,149.2),(16.1,-5.2,148.3)])*C
    rg=V([(7.6,3.0,155.1),(9.8,3.0,154.4),(12.2,3.0,153.2),(14.8,2.9,151.8),(17.0,2.6,150.4)])*C
    bkp=V([(4.3,9.6,153.3),(5.2,11.7,149.5),(10.3,12.6,146.9),(13.3,11.6,147.6),(16.2,9.4,148.5)])*C
    u=np.linspace(0,1,150);q=np.linspace(0,1,5);e=[PchipInterpolator(q,w)(u) for w in(fr,rg,bkp)];vv=np.linspace(0,1,170)[:,None,None]
    B0,B1,B2=(1-vv)**2,2*vv*(1-vv),vv**2;md=e[1]*2-.5*(e[0]+e[2]);P=B0*e[0]+B1*md+B2*e[2];N=np.cross(np.gradient(P,axis=1),np.gradient(P,axis=0));N/=np.linalg.norm(N,axis=-1,keepdims=True);N*=np.sign(N[85,75,2])
    cu=np.cumsum(np.linalg.norm(np.diff(P,axis=1,prepend=P[:,:1]),axis=-1),1);cv=np.cumsum(np.linalg.norm(np.diff(P,axis=0,prepend=P[:1]),axis=-1),0);d=np.minimum(np.minimum(cu,cu[:,-1:]-cu),np.minimum(cv,cv[-1:]-cv))
    H=rndedge(d,.003,.003)
    for sd,b in((1,'airbrake_l'),(-1,'airbrake_r')):k.grid('yoke',P*V([sd,1,1]),N*V([sd,1,1]),H,b,0*H,th=.005)
def mats(k):
    def pm(nm,col,ro,me,dark):
        m=bpy.data.materials.new(nm);m.use_nodes=True;nt=m.node_tree;b=[x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0];a=nt.nodes.new('ShaderNodeAttribute');a.attribute_name='gr'
        x=nt.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.inputs[6].default_value=(*col,1);x.inputs[7].default_value=(*dark,1);nt.links.new(a.outputs['Fac'],x.inputs[0]);nt.links.new(x.outputs[2],b.inputs['Base Color']);b.inputs['Roughness'].default_value=ro;b.inputs['Metallic'].default_value=me;k.mats[nm]=m
    pm('plate',(.56,.57,.59),.40,.88,(.05,.052,.056));pm('soft',(.29,.295,.305),.42,.8,(.02,.02,.022))
    pm('muscle',(.125,.128,.137),.42,.5,(.008,.008,.009))
    pm('steel',(.16,.165,.175),.32,.9,(.03,.03,.03));pm('chrome',(.80,.81,.83),.12,1,(.5,.5,.5))
    # limbs: v3 shape and its drawn seams, same metal
    o=k.src.data.materials[0];m=o.copy();k.src.data.materials[0]=m;nt=m.node_tree;b=[x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0];col=[x for x in nt.nodes if x.type=='TEX_IMAGE' and x.image.name.startswith('col')][0]
    bw=nt.nodes.new('ShaderNodeRGBToBW');nt.links.new(col.outputs[0],bw.inputs[0]);mr=nt.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=.09;mr.inputs[2].default_value=.30;nt.links.new(bw.outputs[0],mr.inputs[0])
    for inp,lo_,hi in(('Base Color',(.13,.134,.142),(.56,.57,.59)),):
        x=nt.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.inputs[6].default_value=(*lo_,1);x.inputs[7].default_value=(*hi,1);nt.links.new(mr.outputs[0],x.inputs[0]);nt.links.new(x.outputs[2],b.inputs[inp])
    for inp,v in(('Metallic',.88),('Roughness',.40)):
        for l in list(b.inputs[inp].links):nt.links.remove(l)
        b.inputs[inp].default_value=v
def lum(ob):
    """mean atlas brightness per face"""
    me=ob.data;im=[x.image for x in me.materials[0].node_tree.nodes if x.type=='TEX_IMAGE' and x.image.name.startswith('col')][0];w,h=im.size;px=np.empty(w*h*4,np.float32);im.pixels.foreach_get(px);px=px.reshape(h,w,4)[...,:3].mean(-1)
    uv=np.empty(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2);l=px[(uv[:,1]%1*h).astype(int)%h,(uv[:,0]%1*w).astype(int)%w]
    return V([l[p.loop_start:p.loop_start+p.loop_total].mean() for p in me.polygons])
def cut(ob,keep):
    import bmesh;bm=bmesh.new();bm.from_mesh(ob.data);bm.faces.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(~keep)[0]],context='FACES');bm.to_mesh(ob.data);bm.free()
def dom(ob):
    gn=[g.name for g in ob.vertex_groups];d=[gn[max(v.groups,key=lambda g:g.weight).group] if v.groups else '' for v in ob.data.vertices];return V([d[p.vertices[0]] for p in ob.data.polygons]),V([(ob.matrix_world@p.center)[:] for p in ob.data.polygons])
def lining(k):
    import bmesh
    o=k.src;L=lum(o);D,c=dom(o)
    no=V([d.startswith(('hand','index','middle','ring','pinky','thumb','toe','head','neck')) for d in D])
    pad=(L<.55)&(np.abs(c[:,0])>.252)&(np.abs(c[:,0])<.358)&(c[:,2]>1.12)&(c[:,2]<1.235)&(c[:,1]<.035)
    sel=((L<.30)|pad|(np.char.startswith(D.astype(str),'elbow_half')&(L<.6)))&~no&~(np.char.startswith(D.astype(str),'shin')&(c[:,2]<.36)&(c[:,2]>.18))&~(np.char.startswith(D.astype(str),'foot')&(c[:,2]<.055))
    k.full=o.data.copy();n=o.copy();n.data=o.data.copy();n.name='lining';k.sc.collection.objects.link(n);cut(n,sel);cut(o,~sel)
    k.linw=[g.name for g in n.vertex_groups]
    bm=bmesh.new();bm.from_mesh(n.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
    inner=[v for v in bm.verts if not v.is_boundary]
    bm.verts.ensure_lookup_table();nv=len(bm.verts);P0=V([v.co[:] for v in bm.verts]);E_=V([(e.verts[0].index,e.verts[1].index) for e in bm.edges]);inn=V([not v.is_boundary for v in bm.verts])
    from scipy.sparse import coo_matrix,diags
    A_=coo_matrix((np.ones(2*len(E_)),(np.r_[E_[:,0],E_[:,1]],np.r_[E_[:,1],E_[:,0]])),(nv,nv)).tocsr();A_=diags(1/np.maximum(np.asarray(A_.sum(1)).ravel(),1))@A_
    for _ in range(160):
        for f_ in(.55,-.575):P0=P0+inn[:,None]*f_*(A_@P0-P0)
    Mw=np.array(o.matrix_world);G_=P0@Mw[:3,:3].T+Mw[:3,3]
    gl=bm.verts.layers.deform.active;ci=o.vertex_groups['chest'].index;wc=V([v[gl].get(ci,0) for v in bm.verts]);a_=np.arctan2(G_[:,0],-(G_[:,1]-YC));z_=np.clip(G_[:,2],.9,1.53);S_=surf(a_,z_);rs=np.hypot(S_[:,0],S_[:,1]-YC);rv=np.hypot(G_[:,0],G_[:,1]-YC)
    hit=(wc>.5)&(G_[:,2]>1.17)&(G_[:,2]<k.top(a_)+.012)&(rv>rs-.011);sc_=np.where(hit,(rs-.011)/rv,1);G_[:,0]*=sc_;G_[:,1]=YC+(G_[:,1]-YC)*sc_
    P0=(G_-Mw[:3,3])@np.linalg.inv(Mw[:3,:3]).T
    for v_,p_ in zip(bm.verts,P0):v_.co=p_
    lc=n.copy();lc.data=bpy.data.meshes.new('lincoarse');bm.to_mesh(lc.data);lc.vertex_groups.clear();[lc.vertex_groups.new(name=q_) for q_ in k.linw];bm.to_mesh(lc.data);k.lc=lc
    for _ in range(4):
        e=[e for e in bm.edges if e.calc_length()>.0021]
        if not e or len(bm.verts)>420000:break
        bmesh.ops.subdivide_edges(bm,edges=e,cuts=1,use_grid_fill=True)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    for _ in range(3):bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.normal_update();bm.to_mesh(n.data);bm.free();me=n.data
    M=np.array(n.matrix_world);N0=len(me.vertices);co=np.empty(N0*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3);no_=np.empty(N0*3);me.vertices.foreach_get('normal',no_);no_=no_.reshape(-1,3)
    X=co@M[:3,:3].T+M[:3,3];gn=[g.name for g in n.vertex_groups];B=V([gn[max(v.groups,key=lambda g:g.weight).group] if v.groups else '' for v in me.vertices]);B=np.char.replace(np.char.replace(B.astype(str),'_l',''),'_r','')
    x=np.abs(X[:,0]);Y=np.stack([x,X[:,1],X[:,2]],1);q=np.zeros(N0);l=np.zeros(N0);w=np.full(N0,.0125)
    def limb(m,A,Bb,R,sl):
        A,Bb=V(A,float),V(Bb,float);T_=(Bb-A)/np.linalg.norm(Bb-A);f=V([0,-1.,0]);f-=T_*f.dot(T_);f/=np.linalg.norm(f);g=np.cross(T_,f);r=Y[m]-A;t=r@T_;th=np.arctan2(r@g,r@f);q[m]=th*R+sl*t*np.where(np.cos(th)>0,1,-1);l[m]=t
        n_=max(round(2*np.pi*R/w[m][0]),1);w[m]=2*np.pi*R/n_
    sh,el,wr,hp,kn,ak=[k.J(j+'_l') for j in('upper_arm','forearm','hand','thigh','shin','foot')]
    z=X[:,2];mu=np.isin(B,['chest','arm_half','pauldron','upper_arm','shoulder','spine'])&(z>1.28)
    fan=V([.262,1.325]);r=np.hypot(x-fan[0],z-fan[1]);q[mu]=(np.arctan2(z-fan[1],fan[0]-x)*.105)[mu];l[mu]=r[mu]
    m=np.isin(B,['hips','hip_half','thigh'])&(z>.70);limb(m,(.135,.0,1.03),(.070,.0,.80),.105,.10)
    m=(z<.70)&(z>.30);limb(m,(hp+[0,0,0])*.5+kn*.5,ak*.5+kn*.5,.050,.0)
    m=(z<=.30);limb(m,kn,ak,.036,.0)
    m=~mu&(x>.20)&(z>el[2])&(z<1.30);limb(m,sh,el,.040,.0);m=~mu&(x>.20)&(z>1.06)&(z<=el[2]);limb(m,el,wr,.040,.0)
    m=(x>.33)&(z<=1.06)&(z>.86);limb(m,el,wr,.027,.0)
    h,vv=fibre(q,l,w);co2=co+no_*(h*.0031-.0024)[:,None];me.vertices.foreach_set('co',co2.ravel());me.shade_smooth()
    at=me.attributes.new('gr','FLOAT','POINT');at.data.foreach_set('value',(vv*.9).astype(np.float32));me.materials.clear();me.materials.append(k.mats['muscle']);me.polygons.foreach_set('material_index',np.zeros(len(me.polygons),np.int32));me.update();print('LINING',N0);k.lin=n
def knees(k):
    import bmesh,scipy.sparse as sp_
    from scipy.sparse.csgraph import connected_components
    o=k.old;D,c=dom(o);fd=[tuple(p.vertices) for p in o.data.polygons];key={};ids=[key.setdefault(tuple(np.round(v.co,5)),len(key)) for v in o.data.vertices]
    E=V([(ids[f[0]],ids[j]) for f in fd for j in f[1:]]);_,lab=connected_components(sp_.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(len(key),len(key))),False);fl=V([lab[ids[f[0]]] for f in fd])
    keep=np.zeros(len(fd),bool);kind=np.zeros(len(fd),np.int32)
    pin=V([('Knee_Piston' in d) for d in D]);keep|=pin;kind[pin]=V([2 if d.startswith('pin_b') else 1 for d in D[pin]])
    for l in np.unique(fl[(c[:,2]>.42)&(c[:,2]<.62)&~pin]):
        q=fl==l;a_,b_=c[q].min(0),c[q].max(0)
        if a_[2]>.38 and b_[2]<.66 and q.sum()<101 and np.abs(c[q][:,0]).max()<.208 and not D[q][0].startswith('kneecap') and np.ptp(c[q][:,2])>.015 and np.ptp(c[q][:,0])>.011:
            keep|=q;kind[q]=3 if (q.sum()==76) else 0
    keep&=~((kind==0)&(c[:,2]>.600)&(c[:,1]<.03))
    n=o.copy();n.data=o.data.copy();n.name='kneemech';n.hide_render=False;k.sc.collection.objects.link(n);n.data.materials.clear()
    for m in('muscle','steel','chrome','plate'):n.data.materials.append(k.mats[m])
    n.data.polygons.foreach_set('material_index',kind);n.data.update();cut(n,keep);n.data.shade_smooth();n.data.set_sharp_from_angle(angle=rad(35))
    D,c=dom(k.lin);cut(k.lin,~((c[:,2]>.415)&(c[:,2]<.625)));print('KNEE',keep.sum())
def aim(k):
    B=k.arm.pose.bones
    for a in [b.name for b in B if b.name.startswith('pin_a_')]:
        b='pin_b_'+a[6:];A_,Bb=B[a],B[b];pa,pb=A_.matrix.translation.copy(),Bb.matrix.translation.copy();r0=Bb.bone.matrix_local.translation-A_.bone.matrix_local.translation;L_=r0.length;dst=(pb-pa)
        for x,sg,lim in((A_,1,.5),(Bb,-1,1.0)):
            M=x.matrix.to_3x3().normalized();R0=x.bone.matrix_local.to_3x3().normalized();cur=M@R0.inverted()@(r0*sg);q=cur.rotation_difference(dst*sg).to_matrix();f=min(1,dst.length/L_/lim);h=x.matrix.translation.copy()
            x.matrix=Matrix.Translation(h)@(q@M).to_4x4()@Matrix.Scale(f,4)
    bpy.context.view_layer.update()
def make():
    k=T();k.src=k.body;mats(k);build(k)
    L=lum(k.src);D,c=dom(k.src);tor=np.isin(D,['chest','spine','hips','neck','arm_half_l','arm_half_r','hip_half_l','hip_half_r'])
    print('lum hist',np.percentile(L[tor],[5,25,50,75,95]))
    an=np.arctan2(c[:,0],-(c[:,1]-YC));under=(D=='chest')&(c[:,2]<k.top(an)-.055)
    nk=(D=='chest')&(np.abs(c[:,0])<.105)&(c[:,2]>1.43)
    keep=~under&~nk&~(tor&(L>.30)) & ~((D=='spine')|((D=='chest')&(c[:,2]<1.20))|((D=='hips')&(c[:,2]>1.02))) & (D!='neck') & ~((D=='head')&(L<.30)&((c[:,2]<1.572)|((c[:,2]<1.585)&(c[:,1]>-.09))))
    cut(k.src,keep)
    k.old.hide_render=True;lining(k);knees(k)
    th,ph=np.meshgrid(np.linspace(0,2*np.pi,60,endpoint=False),np.linspace(.02,np.pi-.02,40));N_=np.stack([np.sin(ph)*np.cos(th),np.sin(ph)*np.sin(th),np.cos(ph)],-1)
    k.grid('inner',N_*[.066,.088,.085]+[0,-.045,1.663],N_,np.zeros(th.shape),'head',np.ones(th.shape),th=.002,closed=True,mat='muscle')
    for i in range(len(k.old.material_slots)):k.old.material_slots[i].material=k.mats['soft']
    k.studio();kit.back.__defaults__=((205,207,210),(128,132,138));return k
P=dict(brake=('Airbrake_Hold',.5,145),run=('Run',.2,62),cruise=('Cruise_Idle',.5,60),aim=('Palm_Hold_L',.5,-25),fly=('Cruise_Brake_Loop',.5,130),up=('Hover_Up',.5,28))
def pose(k,p,path,res=(700,900),spp=12,dist=5,lens=85,ang=None):
    c,f,a=P[p];lo,hi=anim(k,c,f);aim(k);m=(lo+hi)/2;k.floor.location.z=lo[2]-(0 if p in('run','brake') else .3);k.rig.location=(m[0],m[1],m[2]-.95)
    k.shot(path,a if ang is None else ang,tgt=tuple(m),dist=dist,hgt=m[2]+.15,res=res,spp=spp,lens=lens)
if __name__=='__main__':
    k=make();W='/home/claude/w/u_'
    V_=(('0',25,(.02,0,1.50),1.6),('1',155,(.02,0,1.54),1.6),('2',78,(.03,0,1.10),1.7),('3',35,(.05,0,1.15),2.2),('4',140,(.03,0,1.12),1.9),('5',168,(.10,0,.52),1.25))
    for n_,a,t,d in V_:k.shot(W+n_+'.png',a,tgt=t,dist=d,hgt=t[2]+.05,lens=85,spp=14,res=(650,650))
    from PIL import Image
    o=Image.new('RGB',(1950,1300))
    for i in range(6):o.paste(Image.open(W+f'{i}.png').convert('RGB'),(650*(i%3),650*(i//3)))
    o.save('/home/claude/w/u.png')
    print('CLOSE',flush=True)
    anim(k,'Run',.2);aim(k)
    for i_,(b_,a_) in enumerate((('shin_r',150),('shin_l',120),('shin_r',100))):
        h_=k.arm.pose.bones[b_].head;k.rig.location=(h_.x,h_.y,0);k.shot(f'/home/claude/w/kf{i_}.png',a_,tgt=tuple(h_),dist=1.3,hgt=h_.z+.1,spp=14,res=(650,650))
    o=Image.new('RGB',(1950,650))
    for i_ in range(3):o.paste(Image.open(f'/home/claude/w/kf{i_}.png').convert('RGB'),(650*i_,0))
    o.save('/home/claude/w/kf.png');k.rig.location=(0,0,0);anim(k,None,0)
    if len(sys.argv)<2:sys.exit()
    W='/home/claude/w/z_'
    for s,a in(('q',35),('f',0),('s',-90),('b',180)):k.shot(W+s+'.png',a,tgt=(0,0,.9),dist=14 if s!='q' else 5.2,hgt=.9 if s!='q' else 1.05,lens=212 if s!='q' else 85,spp=40 if s=='q' else 22,res=(1100,1450) if s=='q' else (900,1200))
    for p,a in(('brake',145),('run',62),('cruise',62),('up',28)):pose(k,p,W+p+'.png',res=(900,1000),spp=18,dist=5.0,ang=a)
    print('TRIS',2*sum(len(p.data.polygons) for p in k.plates),len(k.lin.data.polygons),'ALLDONE')
