# The freight train of the canyon: four old diesel engines and the cars behind them, own designs. x forward, y up, z right; 0 = top of the rail, middle of the car.
# Writes public/canyon/train.bin.gz: u32 length of a JSON head {name: [[at, vertices, indices] near, far, length m]}, then per model planes: position 4 int16 (mm, 0), normal 3 int8 + lamp 0/127, colour 3 u8 + how worn, ao u8 + gloss u8, index u16.
import bpy, bmesh, math, json, sys, numpy as np
from mathutils import Vector as V, Matrix as M
from mathutils.bvhtree import BVHTree
PARTS=[]; FAR=False # FAR: the rough shape for seeing it from a distance
def add(bm,col,gloss=.25,wear=.5,smooth=False,sharp=.6):
    PARTS.append((bm,col,gloss,wear,smooth))
def box(x0,x1,y0,y1,z0,z1,col,b=.02,seg=1,**k):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); 
    for v in bm.verts: v.co=V(((x0+x1)/2+v.co.x*(x1-x0),(y0+y1)/2+v.co.y*(y1-y0),(z0+z1)/2+v.co.z*(z1-z0)))
    b=0 if FAR else min(b,.45*min(x1-x0,y1-y0,z1-z0))
    if b>0: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=b,segments=seg,affect='EDGES',profile=.5)
    add(bm,col,**k); return bm
def cyl(p,q,r,col,n=14,r2=None,b=0,**k):
    if FAR: n=max(5,n//3+1); b=0
    p,q=V(p),V(q); d=q-p; bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=d.length)
    if b: bmesh.ops.bevel(bm,geom=[e for e in bm.edges if len(e.link_faces)==2 and max(len(f.verts) for f in e.link_faces)>4],offset=b,segments=2,affect='EDGES')
    bm.transform(M.Translation((p+q)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4()); add(bm,col,smooth=True,**k); return bm
def loft(rings,col,cap=True,**k):
    bm=bmesh.new(); R=[[bm.verts.new(p) for p in r] for r in rings]; n=len(R[0])
    for a,b in zip(R,R[1:]):
        for i in range(n): 
            try: bm.faces.new((a[i],a[(i+1)%n],b[(i+1)%n],b[i]))
            except ValueError: pass
    if cap: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); add(bm,col,smooth=True,**k); return bm
def section(w,y0,y1,round_,n=10,flat=.0):
    """half width w, from y0 up to y1, roof corner radius round_; closed ring (y,z)"""
    p=[(y0,-w),(y0,w)]; 
    for i in range(n+1): a=i/n*math.pi/2; p.append((y1-round_+math.sin(a)*round_,w-round_+math.cos(a)*round_))
    for i in range(n+1): a=math.pi/2-i/n*math.pi/2; p.append((y1-round_+math.sin(a)*round_,-w+round_-math.cos(a)*round_))
    return p
STEEL,DARK,BLACK,GLASS,WOOD,RUST=(.20,.185,.17),(.085,.08,.078),(.045,.044,.046),(.03,.045,.055),(.30,.20,.12),(.24,.105,.05)
LAMP=(1,.93,.75)
def wheel(x,r=.46,z=.75):
    for s in(-1,1): cyl((x,r,s*(z-.0)),(x,r,s*(z+.13)),r,STEEL,24,gloss=.5,wear=.6); cyl((x,r,s*(z-.03)),(x,r,s*z),r+.03,STEEL,24,gloss=.7,wear=.2); cyl((x,r,s*(z+.13)),(x,r,s*(z+.2)),r*.33,DARK,12)
    cyl((x,r,-z),(x,r,z),.08,DARK,8)
def truck(x,axles=2,base=2.6,r=.46,heavy=False):
    xs=[x+(i-(axles-1)/2)*base/(axles-1) for i in range(axles)]
    for a in xs: wheel(a,r)
    for s in(-1,1):
        z=s*1.02; z0,z1=min(z,z+s*.12),max(z,z+s*.12); y=r+.12
        box(xs[0]-.55,xs[-1]+.55,y+.06,y+.34,z0,z1,DARK,.05,wear=.8); 
        for a in xs: box(a-.22,a+.22,r-.24,r+.24,z0-.02,z1+.05*(s>0),DARK,.05,wear=.8); 
        for a,b in zip(xs,xs[1:]):
            m=(a+b)/2; box(m-.42,m+.42,r-.16,r+.02,z0,z1,DARK,.04,wear=.8)
            for k in(-.24,0,.24): 
                for q in range(5): cyl((m+k,r+.02+q*.055,z+s*.06),(m+k,r+.055+q*.055,z+s*.06),.085,STEEL,8)
        if heavy: 
            for a in xs: cyl((a+.42,r-.05,z+s*.02),(a+.42,r+.25,z+s*.02),.09,DARK,8)
    box(x-.35,x+.35,r+.1,r+.5,-1.0,1.0,DARK,.05)
def coupler(x,s): box(min(x,x+s*.55),max(x,x+s*.55),.78,.98,-.1,.1,DARK,.03); box(min(x+s*.45,x+s*.8),max(x+s*.45,x+s*.8),.72,1.04,-.17,.17,STEEL,.06); cyl((x,.7,.35),(x+s*.5,.45,.3),.035,BLACK,6); cyl((x,.7,-.35),(x+s*.5,.45,-.3),.035,BLACK,6)
def rail(pts,col,r=.022): 
    for a,b in zip(pts,pts[1:]): cyl(a,b,r,col,6,gloss=.3)
def handrail(x0,x1,y,z,h,col,step=1.5):
    n=max(1,round((x1-x0)/step)); 
    for i in range(n+1): x=x0+(x1-x0)*i/n; cyl((x,y,z),(x,y+h,z),.022,col,6)
    cyl((x0,y+h,z),(x1,y+h,z),.024,col,6); cyl((x0,y+h*.5,z),(x1,y+h*.5,z),.016,col,6)
def louvre(x0,x1,y0,y1,z,s,col,n=9):
    box(x0-.04,x1+.04,y0-.04,y1+.04,min(z,z+s*.015),max(z,z+s*.015),col,.0)
    for i in range(n):
        y=y0+(y1-y0)*(i+.5)/n; bm=box(x0,x1,-.012,.012,-.045,.045,DARK if i%1 else col,0); bm.transform(M.Translation((0,y,z+s*.03))@M.Rotation(s*.75,4,'X'))
def grille(x0,x1,y0,y1,z,s,n=None):
    box(x0,x1,y0,y1,min(z,z+s*.012),max(z,z+s*.012),BLACK,0,wear=.1); n=n or int((x1-x0)/.09)
    for i in range(n+1): x=x0+(x1-x0)*i/n; box(x-.012,x+.012,y0,y1,min(z,z+s*.035),max(z,z+s*.035),STEEL,0)
def fan(x,y,r=.62): cyl((x,y,0),(x,y+.16,0),r,DARK,28,b=.02); cyl((x,y+.16,0),(x,y+.175,0),r*.9,BLACK,28,wear=.1); [box(x-r*.88,x+r*.88,y+.17,y+.19,k*r*.3-.012,k*r*.3+.012,STEEL,0) for k in(-2,-1,0,1,2)]
def lamp(x,y,z,r=.16,s=1): cyl((x-s*.22,y,z),(x,y,z),r*1.25,DARK,18); cyl((x,y,z),(x+s*.02,y,z),r,LAMP,18,gloss=.9,wear=0)
def ladder(x,z,y0,y1,col,w=.22,n=None):
    n=n or int((y1-y0)/.32); s=1 if z>0 else -1
    for i in range(n+1): y=y0+(y1-y0)*i/n; cyl((x-w,y,z+s*.07),(x+w,y,z+s*.07),.018,col,6)
    for k in(-w,w): cyl((x+k,y0,z+s*.07),(x+k,y1,z+s*.07),.016,col,6)
def steps(x,z,col,w=.32):
    s=1 if z>0 else -1
    for i,y in enumerate((.42,.76,1.1)): box(x-w,x+w,y,y+.04,min(z,z-s*.26),max(z,z-s*.26),DARK,.0)
    for k in(-w,w): box(x+k-.02,x+k+.02,.42,1.35,min(z,z-s*.28),max(z,z-s*.28),col,0)
def window(x0,x1,y0,y1,z,s,fr=DARK): box(x0-.05,x1+.05,y0-.05,y1+.05,min(z,z+s*.03),max(z,z+s*.03),fr,.01); box(x0,x1,y0,y1,min(z,z+s*.04),max(z,z+s*.04),GLASS,0,gloss=.95,wear=0)
def pilot(x,s,col): # sloping bars in front
    for z in np.linspace(-1.25,1.25,11): cyl((x,1.05,z),(x+s*(.75-.32*abs(z)/1.25),.2,z*.92),.04,col,6,wear=.8)
    box(min(x,x+s*.1),max(x,x+s*.1),1.0,1.2,-1.4,1.4,col,.02); rail([(x+s*(.75-.32*abs(z)/1.25),.2,z*.92) for z in np.linspace(-1.25,1.25,11)],col,.045)

def engine_a(): # round nose
    c,c2,st=(.055,.17,.17),(.60,.52,.36),(.60,.52,.36); L=8.1
    body=section(1.52,1.05,4.42,.75); xs=[-L,-L+.02,4.6]; loft([[(x,y,z) for y,z in body] for x in xs],c,gloss=.45)
    # nose: rings shrink and drop
    rings=[]; 
    for t in np.linspace(0,1,15):
        x=4.6+3.55*math.sin(t*math.pi/2); k=max(0,1-t**2.6)**.5 if t<1 else 0; w=.34+1.18*k**.8; top=3.35-.95*t**1.6 if t>.12 else 3.35; r=[]
        for y,z in section(1,0,1,.55): r.append((x,1.05+max(.02,1)*(y*(top-1.05))*(.55+.45*k)+(1-k)*.35*(0 if y>.0 else 1)*0,z*w))
        rings.append(r)
    loft(rings,c,gloss=.45)
    # cab: raised, sloping windscreen
    loft([[(4.35,y,z) for y,z in section(1.5,3.0,4.42,.72)],[(4.75,y,z) for y,z in section(1.49,3.0,4.40,.72)],[(5.35,y,z) for y,z in section(1.36,3.0,3.55,.3)],[(5.5,y,z) for y,z in section(1.3,3.0,3.32,.2)]],c,gloss=.45)
    for s in(-1,1):
        loft([[(4.84,4.24,s*.06),(4.84,4.24,s*1.02),(5.36,3.50,s*1.16),(5.36,3.50,s*.06)],[(4.90,4.29,s*.06),(4.90,4.29,s*1.02),(5.43,3.54,s*1.16),(5.43,3.54,s*.06)]],GLASS,gloss=.95,wear=0); window(3.75,4.35,3.1,3.72,s*1.5,s); 
        box(2.95,3.5,1.35,3.75,s*1.53-.012,s*1.53+.012,c,.01); window(3.05,3.4,3.1,3.6,s*1.535,s); ladder(2.8,s*1.52,1.2,3.0,STEEL,.02)
        for y0,y1 in((1.62,1.72),(1.86,2.32),(2.46,2.56)): box(-L+.05,4.7,y0,y1,s*1.522-.006,s*1.522+.006,c2,0,gloss=.45)
        for i in range(4): x=-6.3+i*2.35; cyl((x,3.02,s*1.5),(x,3.02,s*1.55),.27,DARK,20); cyl((x,3.02,s*1.54),(x,3.02,s*1.56),.21,GLASS,20,gloss=.95,wear=0)
        grille(-7.7,2.7,3.55,3.95,s*1.49,s,46); steps(3.2,s*1.45,c); box(-2.2,2.4,.42,1.05,s*1.35-.12,s*1.35+.12,DARK,.05); handrail(5.0,5.0,1.2,s*1.44,.01,STEEL)
        lamp(5.6,3.42,s*.95,.07)
    # nose band and lamp
    for y0,y1 in((1.86,2.32),):
        pts=[]; 
    lamp(7.72,2.78,0,.25); cyl((7.0,2.92,0),(7.75,2.80,0),.31,c,20,gloss=.45); lamp(7.86,2.78,0,.24)
    pilot(7.35,1,DARK)
    for x in(-6.6,-5.2,-3.8,-2.4): fan(x,4.38,.52)
    for x in(-.6,.9): box(x-.3,x+.3,4.4,4.62,-.2,.2,DARK,.04)
    for z in(-.14,.14): cyl((4.2,4.42,z),(4.75,4.56,z),.04,(.45,.36,.16),10,r2=.09,gloss=.7)
    box(-L-.05,-L,1.1,3.3,-.42,.42,DARK,.02); cyl((-L,2.5,1.2),(-L-.08,2.5,1.2),.03,STEEL); coupler(-L,-1); coupler(7.6,1); truck(-5.3,2,2.7,.5,True); truck(4.6,2,2.7,.5,True); box(-2.3,2.4,.35,1.0,-1.1,1.1,DARK,.08)

def engine_b(): # hood engine with walkways
    c,c2,r_=(.44,.17,.05),(.10,.105,.11),(.62,.54,.36); L=8.3
    box(-L,L,1.12,1.42,-1.52,1.52,c2,.02,wear=.8); box(-L,L,1.42,1.45,-1.5,1.5,DARK,0)
    # long hood
    for a,b,h in((-7.3,2.7,3.95),(5.2,7.3,3.55)): loft([[(x,y,z) for y,z in section(.92,1.44,h,.2,5)] for x in(a,b)],c,gloss=.4)
    box(2.7,5.2,1.44,4.3,-1.5,1.5,c,.05,gloss=.4); loft([[(x,y,z) for y,z in section(1.62,4.28,4.62,.33,6)] for x in(2.5,5.4)],c2)
    for s in(-1,1):
        window(2.95,3.75,2.95,3.75,s*1.5,s); window(4.05,4.85,2.95,3.75,s*1.5,s); box(2.9,4.9,3.8,3.84,min(s*1.5,s*1.72),max(s*1.5,s*1.72),c2,0)
        for i in range(8): x=-3.4+i*.74; box(x,x+.68,1.75,3.2,s*.92-.012,s*.92+.012,c,.01,gloss=.4); [box(x+.56,x+.6,y,y+.14,s*.93-.02,s*.93+.02,STEEL,0) for y in(1.95,2.85)]
        for i in range(6): louvre(-3.32+i*.74,-2.92+i*.74+.1,2.3,2.8,s*.925,s,c,5)
        grille(-7.1,-4.0,2.15,3.4,s*.92,s,15); box(-L+1.1,L-1.1,1.5,1.62,s*.925-.004,s*.925+.004,r_,0)
        for x in (-7.1,): pass
        box(2.75,5.15,1.75,1.95,s*1.503-.004,s*1.503+.004,r_,0); handrail(-7.2,2.5,1.45,s*1.42,.95,r_); handrail(5.4,7.4,1.45,s*1.42,.95,r_,1.0); steps(-7.9,s*1.5,c2); steps(7.9,s*1.5,c2)
        for x in(-7.55,7.55): cyl((x,.95,s*1.5),(x,2.4,s*1.5),.022,r_,6)
        cyl((-1.4,.85,s*1.25),(1.3,.85,s*1.25),.2,DARK,12); 
    for x,e in((5.2,1),(2.7,-1)):
        for z in(-1.2,.98 if e<0 else -.35,.98) if e>0 else(-1.2,1.0): box(min(x,x+e*.03),max(x,x+e*.03),3.62 if e>0 else 2.9,4.15 if e>0 else 3.9,z,z+(.26 if (e<0 or abs(z)>.5) else .7),GLASS,0,gloss=.95,wear=0)
    for x in(-7.3,7.3):
        s=1 if x>0 else -1; h=3.55 if s>0 else 3.95; [lamp(x+s*.06,h-.42,z,.13,s) for z in(-.17,.17)]; box(min(x,x+s*.03),max(x,x+s*.03),1.6,2.9,-.35,.35,c,.01); handrail(x+s*.85,x+s*.85,1.45,-1.35,.95,r_); 
        for z in(-1.35,-.5,.5,1.35): cyl((x+s*.85,1.45,z),(x+s*.85,2.4,z),.022,r_,6)
        cyl((x+s*.85,2.4,-1.35),(x+s*.85,2.4,-.5),.024,r_,6); cyl((x+s*.85,2.4,.5),(x+s*.85,2.4,1.35),.024,r_,6)
        for k in range(8): z=-1.52+k*.38; box(min(x+s*1.0,x+s*1.012),max(x+s*1.0,x+s*1.012),1.13,1.41,z,z+.19,r_,0)
    fan(-6.4,3.93,.6); fan(-4.9,3.93,.6)
    for x in(-2.2,-.6): cyl((x,3.93,0),(x,4.3,0),.17,DARK,14); 
    box(.3,1.3,3.9,4.12,-.35,.35,DARK,.05); 
    for z in(-.15,.0,.15): cyl((3.9,4.66,z),(4.5,4.7,z),.035,(.45,.36,.16),10,r2=.085,gloss=.7)
    pilot(8.25,1,c2); coupler(L-.1,1); coupler(-L+.1,-1); truck(-5.2,2,2.75,.5,True); truck(5.2,2,2.75,.5,True); loft([[(x,.62+.36*math.sin(a),1.15*math.cos(a)) for a in np.linspace(0,2*math.pi,20,endpoint=False)] for x in(-2.3,2.3)],DARK)

def engine_c(): # box on wheels, rivets, big lamp
    c,c2,r_=(.10,.155,.085),(.09,.085,.08),(.52,.43,.26); L=6.4
    box(-L-.5,L+.5,1.08,1.36,-1.5,1.5,c2,.02,wear=.9); box(-L,L,1.36,3.75,-1.48,1.48,c,.05,gloss=.3)
    roof=[(3.7,-1.6),(3.7,1.6)]+[(3.72+.72*math.cos(a)**.8,1.6*math.sin(a)) for a in np.linspace(math.pi/2,0,9)]+[(3.72+.72*math.cos(a)**.8,-1.6*math.sin(a)) for a in np.linspace(0,math.pi/2,9)][1:]
    loft([[(x,y,z) for y,z in roof] for x in(-L-.25,L+.25)],c2)
    for s in(-1,1):
        for i in range(9): x=-L+.05+i*(2*L-.1)/8; box(x-.045,x+.045,1.4,3.7,s*1.49-.012,s*1.49+.012,c,0); [cyl((x,y,s*1.5),(x,y,s*1.522),.017,c,6) for y in np.arange(1.5,3.7,.16)]
        for x0 in(-L+.35,L-1.15): window(x0,x0+.8,2.55,3.4,s*1.48,s)
        for i in(1,2,3,4,5,6): 
            x0=-L+.2+i*(2*L-.1)/8; (louvre(x0,x0+1.15,1.7,3.35,s*1.485,s,c,14) if i in(2,3,5) else window(x0+.2,x0+.95,2.6,3.35,s*1.48,s))
        box(-L,L,2.32,2.38,s*1.5-.005,s*1.5+.005,r_,0) if False else box(-L,L,1.38,1.46,s*1.49-.005,s*1.49+.005,r_,0)
        steps(-L+.6,s*1.45,c2); steps(L-.6,s*1.45,c2); cyl((-1.8,.8,s*1.2),(1.6,.8,s*1.2),.2,DARK,12)
        for x in(-L-.38,L+.38): cyl((x,1.36,s*1.35),(x,2.4,s*1.35),.025,r_,6)
    for s in(-1,1):
        x=s*L; [box(min(x,x+s*.03),max(x,x+s*.03),2.6,3.42,z,z+w,GLASS,0,gloss=.95,wear=0) for z,w in((-1.25,.75),(.5,.75))]; box(min(x,x+s*.025),max(x,x+s*.025),1.42,3.45,-.36,.36,c,.01); box(min(x,x+s*.04),max(x,x+s*.04),2.65,3.35,-.22,.22,GLASS,0,gloss=.95,wear=0)
        cyl((x+s*.38,2.4,-1.35),(x+s*.38,2.4,-.45),.024,r_,6); cyl((x+s*.38,2.4,.45),(x+s*.38,2.4,1.35),.024,r_,6); [cyl((x+s*.38,1.36,z),(x+s*.38,2.4,z),.02,r_,6) for z in(-.9,-.45,.45,.9)]
    cyl((L+.05,4.28,0),(L+.62,4.28,0),.34,DARK,22,b=.04); cyl((L+.62,4.28,0),(L+.64,4.28,0),.28,LAMP,22,gloss=.9,wear=0); box(L-.1,L+.5,3.85,4.0,-.2,.2,DARK,.02)
    for x in(-3.6,-1.2,1.2): # radiators on the roof: pipes
        for k in range(9): cyl((x-.95,4.5,-.72+k*.18),(x+.95,4.5,-.72+k*.18),.05,STEEL,8)
        for q in(-.95,.95): box(x+q-.06,x+q+.06,4.38,4.6,-.82,.82,DARK,.02)
    for x in(2.9,3.6): cyl((x,4.4,.3),(x,4.95,.3),.13,BLACK,14)
    cyl((4.7,4.42,-.35),(4.7,4.62,-.35),.05,DARK); cyl((4.7,4.62,-.35),(4.7,4.86,-.35),.17,(.42,.33,.14),16,r2=.09,gloss=.75) # bell
    pilot(L+.5,1,c2); coupler(L+.35,1); coupler(-L-.35,-1); truck(-4.1,2,2.5,.5,True); truck(4.1,2,2.5,.5,True); box(-2.2,2.0,.4,1.05,-1.0,1.0,DARK,.06)

def engine_d(): # cab in the middle, two low hoods
    c,c2,r_=(.50,.34,.075),(.13,.135,.13),(.08,.08,.08); L=7.4
    box(-L,L,1.08,1.42,-1.52,1.52,c2,.02,wear=.9)
    for s in(-1,1):
        a,b=sorted((s*1.35,s*6.5)); loft([[(x,y,z) for y,z in section(1.0,1.42,2.95,.34,6)] for x in(a,b)],c,gloss=.35); x=s*6.5; grille_x=x
        box(min(x,x+s*.04),max(x,x+s*.04),1.65,2.6,-.72,.72,BLACK,0,wear=.1); [box(min(x,x+s*.07),max(x,x+s*.07),1.62,2.63,z-.015,z+.015,STEEL,0) for z in np.linspace(-.72,.72,15)]
        lamp(x+s*.02,2.82,0,.0001,s) if False else None; lamp(x-s*.15,3.12,0,.2,s); box(min(x-s*.6,x-s*.1),max(x-s*.6,x-s*.1),2.9,2.98,-.2,.2,DARK,0)
        for z in(-1,1):
            for i in range(5): x0=s*1.6+s*i*.95; p,q=sorted((x0,x0+s*.85)); box(p,q,1.6,2.55,z*1.0-.012,z*1.0+.012,c,.01,gloss=.35); louvre(p+.12,q-.12,1.85,2.35,z*1.005,z,c,6)
            p,q=sorted((s*1.7,s*6.9)); handrail(p,q,1.42,z*1.44,.92,c); steps(s*7.05,z*1.5,c2)
            for x1 in (s*7.3,): cyl((x1,1.42,z*1.4),(x1,2.34,z*1.4),.024,c,6); cyl((x1,2.34,z*1.4),(x1,2.34,z*.55),.024,c,6); cyl((x1,1.42,z*.55),(x1,2.34,z*.55),.024,c,6)
        for x1 in(s*3.0,s*4.0): cyl((x1,2.9,.28),(x1,3.42,.28),.11,BLACK,14)
        fan(s*5.4,2.93,.5); 
        for k in range(9): z=-1.52+k*.36; box(min(s*L,s*(L+.012)),max(s*L,s*(L+.012)),1.1,1.4,z,z+.18,c,0)
        coupler(s*(L-.1),s); truck(s*4.7,2,2.4,.48,True)
    box(-1.45,1.45,1.42,4.15,-1.5,1.5,c,.05,gloss=.35); loft([[(x,y,z) for y,z in section(1.66,4.12,4.55,.4,7)] for x in(-1.7,1.7)],c2)
    for s in(-1,1):
        window(-1.2,-.1,2.85,3.75,s*1.5,s); window(.1,1.2,2.85,3.75,s*1.5,s); box(-1.4,1.4,2.2,2.5,s*1.503-.004,s*1.503+.004,r_,0)
        for z in(-1.3,-.62,.06,.74): box(min(s*1.45,s*1.48),max(s*1.45,s*1.48),3.12,3.85,z,z+.56,GLASS,0,gloss=.95,wear=0)
    for z in(-.12,.12): cyl((.2,4.62,z),(.8,4.66,z),.035,(.45,.36,.16),10,r2=.085,gloss=.7)
    pilot(L,1,c2); box(-2.4,2.4,.42,1.05,-1.2,1.2,DARK,.08)

def under(L,b=4.3): box(-L,L,1.0,1.25,-.22,.22,DARK,.02); truck(-b,2,1.75,.42); truck(b,2,1.75,.42); coupler(L-.05,1); coupler(-L+.05,-1)
def boxcar(c,L=6.2):
    under(L); box(-L,L,1.12,4.0,-1.45,1.45,c,.02,gloss=.12,wear=.9); loft([[(x,y,z) for y,z in((3.96,-1.55),(3.96,1.55),(4.05,1.55),(4.32,0),(4.05,-1.55))] for x in(-L-.08,L+.08)],(.17,.16,.155),wear=.9)
    box(-L-.25,L+.25,4.36,4.4,-.3,.3,WOOD,0); [box(x-.02,x+.02,4.2,4.37,-.28,.28,DARK,0) for x in np.linspace(-L,L,9)]
    for s in(-1,1):
        for i in range(17):
            x=-L+.03+i*(2*L-.06)/16
            if abs(x)>1.15: box(x-.045,x+.045,1.2,3.95,s*1.45-.05,s*1.45+.05,c,.012,wear=.9)
        box(-1.05,1.05,1.3,3.85,s*1.53-.03,s*1.53+.03,c,.01,wear=.9); [box(-1.0,1.0,y,y+.06,s*1.57-.02,s*1.57+.02,c,.01) for y in(1.5,2.1,2.7,3.3,3.7)]; box(-1.9,3.2,3.86,3.94,s*1.54-.04,s*1.54+.04,DARK,0); box(-1.9,3.2,1.2,1.27,s*1.54-.04,s*1.54+.04,DARK,0); box(.75,.82,1.8,3.0,s*1.61-.02,s*1.61+.02,STEEL,0)
        ladder(L-.32,s*1.5,1.2,3.95,STEEL); ladder(-L+.32,s*1.5,1.2,3.95,STEEL); box(-L,L,1.02,1.2,s*1.4-.06,s*1.4+.06,DARK,.01)
    cyl((-L-.12,3.2,.5),(-L-.18,3.2,.5),.28,STEEL,16); cyl((-L-.12,1.1,.5),(-L-.12,4.0,.5),.025,STEEL,6)
def hopper(c,L=6.0):
    under(L,4.5); 
    for s in(-1,1):
        box(-L,L,1.75,3.45,s*1.5-.03,s*1.5+.03,c,.01,gloss=.12,wear=1); box(-L-.02,L+.02,3.42,3.54,s*1.52-.07,s*1.52+.07,c,.02); box(-L,L,1.05,1.3,s*1.42-.08,s*1.42+.08,c,.02)
        for i in range(11): x=-L+.1+i*(2*L-.2)/10; box(x-.05,x+.05,1.3,3.45,s*1.57-.05,s*1.57+.05,c,.012,wear=1)
        box(min(s*(L-.05),s*L),max(s*(L-.05),s*L),1.9,3.45,-1.5,1.5,c,.01,wear=1); [box(min(s*L,s*(L+.09)),max(s*L,s*(L+.09)),1.2,3.45,z-.05,z+.05,c,.01) for z in(-1.0,-.35,.35,1.0)]; ladder(L-.25,s*1.56,1.2,3.4,STEEL,.18); ladder(-L+.25,s*1.56,1.2,3.4,STEEL,.18)
        a=[(s*(L-.05),2.0),(s*2.2,.75),(s*1.5,.75),(s*.25,1.8)]; loft([[(x,y,z) for x,y in a+[(s*(L-.05),2.2),(s*.25,2.2)][:0]] for z in(-1.2,1.2)],c,wear=1)
    bm=bmesh.new(); bmesh.ops.create_grid(bm,x_segments=44,y_segments=11,size=1); R=np.random.default_rng(3)
    for v in bm.verts: x,z=v.co.x,v.co.y; v.co=V((x*(L-.1),3.2+.55*(1-z*z)*(.55+.45*math.sin(x*9.4)**2)*(1 if abs(x)<.97 else .3)+R.normal(0,.05),z*1.44))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); 
    if bm.faces[0].normal.y<0: bmesh.ops.reverse_faces(bm,faces=bm.faces[:])
    add(bm,(.20,.125,.085),gloss=.05,wear=.3)
def tank(c,L=5.9):
    under(L,4.3); n=28; prof=[(-L+.35,.05),(-L+.42,.6),(-L+.6,1.0),(-L+.85,1.2),(-L+1.15,1.28),(L-1.15,1.28),(L-.85,1.2),(L-.6,1.0),(L-.42,.6),(L-.35,.05)]
    loft([[(x,2.65+r*math.cos(a),r*math.sin(a)) for a in np.linspace(0,2*math.pi,n,endpoint=False)] for x,r in prof],c,gloss=.3,wear=.9); cyl((0,3.8,0),(0,4.35,0),.55,c,22,b=.05,gloss=.3); cyl((0,4.35,0),(0,4.45,0),.4,DARK,20)
    for x in(-3.6,-1.4,1.4,3.6): loft([[(x+k,2.65+r*math.cos(a),r*math.sin(a)) for a in np.linspace(0,2*math.pi,n,endpoint=False)] for k,r in((-.05,1.27),(-.05,1.31),(.05,1.31),(.05,1.27))],DARK,cap=False); 
    for x in(-4.3,4.3): box(x-.45,x+.45,1.2,1.75,-1.0,1.0,DARK,.03)
    box(-L,L,1.1,1.25,-1.4,-1.1,DARK,.02); box(-L,L,1.1,1.25,1.1,1.4,DARK,.02); box(-L,-L+.5,1.1,1.25,-1.4,1.4,DARK,.02); box(L-.5,L,1.1,1.25,-1.4,1.4,DARK,.02)
    for s in(-1,1): handrail(-L+.2,L-.2,1.9 if False else 2.55,s*1.42,.03,STEEL,2.8); [cyl((x,1.25,s*1.38),(x,2.58,s*1.42),.02,STEEL,6) for x in(-L+.2,-2.8,2.8,L-.2)]; ladder(0,s*1.36,1.2,3.9,STEEL,.2)
def logs(L=6.4):
    under(L,4.5); box(-L,L,1.05,1.28,-1.45,1.45,(.13,.12,.11),.02,wear=1); box(-L,L,1.28,1.34,-1.4,1.4,WOOD,0,gloss=.05); R=np.random.default_rng(5)
    for a in(-3.15,3.15):
        rows=[6,5,4,3,2]
        for j,n in enumerate(rows):
            for i in range(n):
                r=.225+R.uniform(-.03,.03); z=(i-(n-1)/2)*.47; y=1.36+.23+j*.405; h=R.uniform(-.18,.18); k=R.uniform(.8,1.2); cyl((a-2.95+h,y,z),(a+2.95+h,y+R.uniform(-.02,.02),z),r,(.155*k,.10*k,.062*k),11,r2=r*.88,gloss=.03,wear=.1); 
                for e,f in((a-2.96+h,-1),(a+2.96+h,1)): cyl((e,y,z),(e+f*.015,y,z),r*.86*(1 if f<0 else .88),(.44,.29,.16),11,gloss=.03,wear=.2)
        for x in(-2.0,2.0):
            for s in(-1,1): box(a+x-.06,a+x+.06,1.2,3.4,s*1.46-.05,s*1.46+.05,DARK,.01)
            rail([(a+x,2.9,-1.3),(a+x,3.38,-.6),(a+x,3.52,0),(a+x,3.38,.6),(a+x,2.9,1.3)],STEEL,.018)
def caboose(c,L=4.6):
    under(L+.5,3.0); box(-L-.6,L+.6,1.1,1.3,-1.45,1.45,DARK,.02); box(-L,L,1.3,3.55,-1.42,1.42,c,.02,gloss=.15,wear=.8)
    ro=[(3.5,-1.6),(3.5,1.6),(3.6,1.6),(3.86,.6),(3.9,0),(3.86,-.6),(3.6,-1.6)]; loft([[(x,y,z) for y,z in ro] for x in(-L-.75,L+.75)],(.15,.145,.14)); box(-1.3,1.3,3.7,4.6,-1.0,1.0,c,.03,wear=.8); loft([[(x,y-.0,z*.72) for y,z in[(q+1.05,w) for q,w in ro]] for x in(-1.5,1.5)],(.15,.145,.14))
    for s in(-1,1):
        for x in(-3.6,-1.6,1.0,3.0): window(x,x+.6,2.35,3.1,s*1.42,s,(.45,.38,.26))
        for x in(-.95,.25): window(x,x+.7,4.05,4.45,s*1.0,s,(.45,.38,.26))
        for z in(-.8,.15): box(min(s*1.3,s*1.33),max(s*1.3,s*1.33),4.05,4.45,z,z+.65,GLASS,0,gloss=.9,wear=0)
        for z in(-1.4,-.5,.5,1.4): cyl((s*(L+.55),1.3,z),(s*(L+.55),2.3,z),.022,(.52,.43,.26),6); cyl((s*(L+.55),2.3,z),(s*(L+.55),3.5,z),.02,(.52,.43,.26),6) if abs(z)>1 else 0
        cyl((s*(L+.55),2.3,-1.4),(s*(L+.55),2.3,-.5),.024,(.52,.43,.26),6); cyl((s*(L+.55),2.3,.5),(s*(L+.55),2.3,1.4),.024,(.52,.43,.26),6); steps(L+.35,s*1.45,DARK,.22); steps(-L-.35,s*1.45,DARK,.22); box(min(s*L,s*(L+.03)),max(s*L,s*(L+.03)),1.35,3.2,-.35,.35,(.20,.13,.08),.01)
        for i in range(24): x=-L+.1+i*(2*L-.2)/23; box(x-.006,x+.006,1.32,3.5,s*1.423-.004,s*1.423+.004,tuple(v*.45 for v in c),0)
        lamp(-L-.72,3.2,s*1.2,.07,-1)
    cyl((2.6,3.8,.5),(2.6,4.5,.5),.09,BLACK,10); cyl((2.6,4.5,.5),(2.6,4.6,.5),.16,BLACK,10)
def station():
    w=(.27,.20,.14); box(-7,7,0,.75,-3.2,3.0,WOOD,.02,gloss=.04); 
    for i in range(48): box(-7+i*.2917,-7+i*.2917+.27,.75,.79,-3.2,3.0,tuple(v*(1+.25*math.sin(i*7.3)) for v in WOOD),0,gloss=.04)
    box(-4.6,4.6,.79,3.9,-.4,2.8,w,.02,gloss=.04,wear=.6); [box(-4.62+i*.31,-4.58+i*.31,.8,3.9,-.44,-.40,tuple(v*.6 for v in w),0,gloss=.04) for i in range(31)]
    loft([[(x,y,z) for y,z in((3.75,-3.1),(5.6,1.2),(3.75,3.4),(3.62,3.4),(5.45,1.2),(3.62,-3.1))] for x in(-5.6,5.6)],(.19,.105,.07),gloss=.1)
    for x in(-5.3,-2.6,0,2.6,5.3): box(x-.09,x+.09,.79,3.75,-2.95,-2.77,w,.01); cyl((x,3.0,-2.86),(x+.7,3.7,-2.86),.05,w,6)
    for x in(-3.6,1.9): window(x,x+1.1,1.75,3.0,-.4,-1,(.5,.45,.36))
    box(-.75,.35,.8,2.95,-.46,-.4,(.14,.10,.07),.01); box(-1.7,1.7,4.0,4.55,-3.0,-2.92,(.5,.45,.36),.01); box(3.0,4.4,.79,1.25,-1.3,-.7,WOOD,.02); box(-5.6,-4.8,.79,1.6,-1.9,-1.1,WOOD,.02); box(-4.7,-4.0,.79,1.4,-1.9,-1.2,(.33,.24,.15),.02)
def tower():
    for a in range(8): t=a*math.pi/4; cyl((2.3*math.cos(t),0,2.3*math.sin(t)),(1.9*math.cos(t),6.2,1.9*math.sin(t)),.14,WOOD,8,gloss=.04)
    for y in(2.0,4.2): [cyl((2.2*math.cos(t),y,2.2*math.sin(t)),(2.2*math.cos(t+math.pi/4),y+(1.8 if k else 0),2.2*math.sin(t+math.pi/4)),.07,WOOD,6,gloss=.04) for t in np.arange(8)*math.pi/4 for k in(0,1)]
    cyl((0,6.2,0),(0,6.45,0),2.7,WOOD,24,gloss=.04); n=26
    for i in range(n): t=i/n*2*math.pi; q=(1+.22*math.sin(i*5.1)); cyl((2.32*math.cos(t),6.45,2.32*math.sin(t)),(2.2*math.cos(t),10.2,2.2*math.sin(t)),.29,(.25*q,.165*q,.10*q),8,gloss=.04)
    for y in(6.8,7.6,8.6,9.7): cyl((0,y,0),(0,y+.09,0),2.64-(y-6.45)*.032,RUST,30)
    cyl((0,10.2,0),(0,11.7,0),2.75,(.17,.10,.07),24,r2=.12,gloss=.1); cyl((0,6.9,-2.4),(0,5.4,-4.6),.17,DARK,12)
MODELS={'station':(station,14),'tower':(tower,6),'a':(engine_a,17.6),'b':(engine_b,18.0),'c':(engine_c,15.2),'d':(engine_d,16.4),'box':(lambda:boxcar((.25,.11,.065)),13.6),'hopper':(lambda:hopper((.105,.095,.09)),13.2),'tank':(lambda:tank((.30,.28,.25)),13.0),'logs':(logs,14.0),'caboose':(lambda:caboose((.36,.10,.055)),12.4)}
def bake(name,fn):
    global PARTS; PARTS=[]; fn(); P,N,C,K,I=[],[],[],[],[]; o=0; tv,tf=[],[]
    for bm,col,gloss,wear,smooth in PARTS:
        if FAR and sorted(max(v.co[a] for v in bm.verts)-min(v.co[a] for v in bm.verts) for a in range(3))[1]<.16: bm.free(); continue
        bmesh.ops.triangulate(bm,faces=bm.faces[:])
        for _ in range(0 if FAR else 6):
            e=[e for e in bm.edges if e.calc_length()>.95]
            if not e or min(max(v.co[a] for v in bm.verts)-min(v.co[a] for v in bm.verts) for a in range(3))<.03 and len(bm.verts)<9 and False: break
            if sorted(max(v.co[a] for v in bm.verts)-min(v.co[a] for v in bm.verts) for a in range(3))[1]<.25: break
            bmesh.ops.subdivide_edges(bm,edges=e,cuts=1); bmesh.ops.triangulate(bm,faces=bm.faces[:])
        bm.normal_update(); bm.verts.index_update(); key={}
        for f in bm.faces:
            t=[]
            for v in f.verts:
                n=f.normal.copy()
                if smooth:
                    n=V((0,0,0)); 
                    for g in v.link_faces:
                        if g.normal.dot(f.normal)>.62: n+=g.normal*g.calc_area()
                    n=n.normalized() if n.length>1e-9 else f.normal
                k=(v.index,round(n.x,2),round(n.y,2),round(n.z,2))
                if k not in key: key[k]=len(P); P.append(tuple(v.co)); N.append(tuple(n)); C.append(col); K.append((wear,gloss))
                t.append(key[k])
            I.append(t)
        bm.free()
    P=np.array(P); N=np.array(N); T=BVHTree.FromPolygons(P.tolist(),I); rng=np.random.default_rng(1); D=rng.normal(size=(40,3)); D/=np.linalg.norm(D,axis=1)[:,None]; ao=np.zeros(len(P))
    for i in range(len(P)):
        n=N[i]; d=D+n*1.02; d/=np.linalg.norm(d,axis=1)[:,None]; o=V(P[i]+n*.05); h=0
        for q in d[:26]:
            if q[1]<-.05 and o.y+q[1]*2.2<0: h+=.6; continue
            r=T.ray_cast(o,V(q),2.2)
            if r[0] is not None: h+=1-(r[3]/2.2)**.8*.6
        ao[i]=1-h/26
    srgb=lambda c:np.where(c<.0031308,c*12.92,1.055*c**(1/2.4)-.055); K=np.array(K); pad=lambda b:b+b'\0'*(-len(b)%4); C0=np.array(C); n=len(P); assert n<65536
    lamp=np.array([tuple(c)==LAMP for c in C]); I=np.array(I,'<u2').ravel()
    B=pad(np.c_[np.round(P*1000),np.zeros(n)].astype('<i2').tobytes())+np.c_[np.round(N*127),lamp*127].astype('i1').tobytes()+np.c_[np.round(srgb(np.clip(C0,0,1))*255),np.round(K[:,0]*255)].astype('u1').tobytes()+pad(np.c_[np.round(np.clip(ao,0,1)*255),np.round(K[:,1]*255)].astype('u1').tobytes())+pad(I.tobytes())
    return B,n,len(I)
if __name__=='__main__':
    import gzip
    B=b''; J={}
    for n,(f,L) in MODELS.items():
        J[n]=[]
        for FAR in (False,True): b,nv,ni=bake(n,f); J[n].append([len(B),nv,ni]); B+=b
        J[n].append(L); print(n,[q[2]//3 for q in J[n][:2]],flush=True)
    h=json.dumps(J,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); z=gzip.compress(len(h).to_bytes(4,'little')+h+B,9); open('public/canyon/train.bin.gz','wb').write(z); print(len(z)/1e6,'MB')
