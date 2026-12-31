"""Three small civil jet drones, own designs, unarmed: a parcel jet, a weather jet, a racing jet. Writes public/sky/jets.bin in the format of the canyon's train (scripts/canyon/train.py)."""
import sys,os,json,math,numpy as np; H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H+'/../canyon')
import train as T; from train import box,cyl,loft,section,window,add,GLASS,DARK,STEEL,BLACK,LAMP
Y0=8.
def ell(x,w,h,y=0,z=0,n=24,p=2.4): return [(x,Y0+y+math.copysign(abs(math.sin(a))**(2/p),math.sin(a))*h,z+math.copysign(abs(math.cos(a))**(2/p),math.cos(a))*w) for a in np.linspace(0,2*math.pi,n,endpoint=False)]
def foil(x,c,t,y,z,ny=0,n=9): # section across z (ny: 0 flat wing, 1 upright)
    u=(1-np.cos(np.linspace(0,math.pi,n)))/2; th=5*t*c*(.2969*np.sqrt(u)-.126*u-.3516*u**2+.2843*u**3-.1015*u**4); up=[(x-c*a,b) for a,b in zip(u,th)]; lo=[(x-c*a,-b) for a,b in zip(u[1:-1],th[1:-1])][::-1]
    return [(p,Y0+y+(0 if ny else q),z+(q if ny else 0)) for p,q in up+lo]
def wing(secs,col,**k): loft([foil(*s) for s in secs],col,gloss=.4,wear=.2,**k)
def nozzle(x,y,z,r): cyl((x,Y0+y,z),(x-.34*r/.3,Y0+y,z),r,STEEL,24,r2=r*.8,gloss=.6); cyl((x-.33*r/.3,Y0+y,z),(x-.345*r/.3,Y0+y,z),r*.7,BLACK,24); cyl((x-.2*r/.3,Y0+y,z),(x-.62*r/.3,Y0+y,z),r*.34,(.30,.22,.16),16,r2=.02,gloss=.5)
def intake(x,y,z,r,col): cyl((x,Y0+y,z),(x-.10,Y0+y,z),r,STEEL,24,r2=r*1.06,gloss=.7); cyl((x+.004,Y0+y,z),(x-.02,Y0+y,z),r*.86,BLACK,24); cyl((x+.06,Y0+y,z),(x-.02,Y0+y,z),.02,STEEL,12,r2=r*.3); 
def lamps(z,y,x): cyl((x,Y0+y,z),(x+.05,Y0+y,z),.035,LAMP,8)
def parcel(): # box wing, big door
    a,b,c=(.80,.33,.05),(.83,.82,.78),(.09,.12,.16)
    R=[(2.9,.06,.05,-.05),(2.75,.30,.24,-.04),(2.35,.55,.47,0),(1.6,.72,.66,.05),(.4,.78,.74,.08),(-1.2,.76,.72,.10),(-2.2,.55,.55,.2),(-2.9,.30,.33,.32)]
    loft([ell(x,w,h,y,p=2.9) for x,w,h,y in R],b,gloss=.5,wear=.2); 
    for x0,x1 in((1.72,1.52),(-1.35,-1.5)): f=lambda x:[np.interp(-x,[-r[0] for r in R],[r[i] for r in R])*1.006 for i in(1,2)]+[np.interp(-x,[-r[0] for r in R],[r[3] for r in R])]; loft([ell(x,*f(x),p=2.9) for x in(x0,x1)],a,cap=False,gloss=.5,wear=.2)
    loft([ell(x,w,h,y,p=2.6) for x,w,h,y in((2.36,.42,.16,.32),(2.0,.50,.22,.46),(1.5,.40,.16,.62),(1.25,.2,.04,.70))],GLASS,gloss=.95,wear=0)
    for s in(-1,1):
        q=s*.785; [box(x-.01,x+.01,Y0-.42,Y0+.56,q-.012,q+.012,c,0) for x in(1.0,-.7)]; [box(-.7,1.0,Y0+y-.01,Y0+y+.01,q-.012,q+.012,c,0) for y in(-.42,.56)]; box(.75,.9,Y0+.0,Y0+.06,q-.02,q+.02,DARK,0)
        for k in range(3): box(-.45+k*.42,-.28+k*.42,Y0-.05,Y0+.30,q-.006,q+.006,a,0)
        wing([(1.0,1.35,.12,-.42,s*.5),(.25,.95,.11,-.32,s*2.75)],b); wing([(-1.9,1.1,.11,1.02,s*.0),(-.55,.80,.10,1.02,s*2.75)],b); wing([(.25,.95,.10,-.34,s*2.75,1),(.06,.92,.10,.1,s*2.84,1),(-.4,.84,.10,.75,s*2.84,1),(-.55,.80,.10,1.03,s*2.75,1)],a); lamps(s*2.86,.3,-.05)
        box(-.3,.05,Y0-.93,Y0-.72,s*.42-.05,s*.42+.05,c,.03)
    wing([(-1.5,1.6,.12,.55,0,1),(-1.9,1.1,.11,1.04,0,1)],a)
    loft([ell(x,w,h,y) for x,w,h,y in((.15,.40,.30,.92),(-.4,.46,.36,.98),(-1.6,.44,.36,.98),(-2.5,.32,.30,.92))],a,gloss=.5,wear=.2); intake(.17,.92,0,.33,a); nozzle(-2.5,.92,0,.30)
def weather(): # long wings, probe, two engines at the tail
    a,b,c=(.86,.62,.06),(.84,.85,.84),(.12,.13,.15)
    loft([ell(x,w,h,y,p=2.1) for x,w,h,y in((4.0,.03,.03,0),(3.85,.16,.15,0),(3.3,.32,.33,.02),(2.3,.42,.45,.04),(.5,.44,.46,.04),(-1.4,.40,.42,.06),(-2.8,.24,.27,.14),(-3.7,.08,.10,.22))],b,gloss=.5,wear=.2); cyl((4.0,Y0,0),(5.5,Y0,0),.035,a,8,r2=.018); [cyl((4.35+k*.3,Y0,0),(4.45+k*.3,Y0,0),.036,c,8) for k in range(3)]
    loft([ell(x,w,h,y) for x,w,h,y in((2.75,.2,.10,.36),(2.3,.28,.2,.44),(1.5,.26,.18,.46),(1.1,.1,.05,.46))],GLASS,gloss=.95,wear=0)
    loft([ell(x,.452,.472,.04,p=2.1) for x in(.95,.45)],a,cap=False,gloss=.5,wear=.2); loft([ell(x,.452,.472,.04,p=2.1) for x in(.30,.22)],a,cap=False,gloss=.5,wear=.2)
    for s in(-1,1):
        wing([(.75,1.25,.14,.20,s*.3),(.55,.95,.13,.28,s*2.6),(.15,.42,.11,.52,s*5.6)],b); wing([(.151,.421,.112,.522,s*5.0+0),(.06,.40,.112,.525,s*5.62)],a) if False else None; wing([(.17,.44,.12,.52,s*5.58),(-.1,.36,.11,.80,s*5.85)],a); lamps(s*5.86,.8,-.12)
        wing([(-2.55,.95,.11,.25,s*.12),(-3.25,.55,.10,1.35,s*1.15)],a)
        wing([(-1.2,.7,.12,.32,s*.3),(-1.25,.6,.12,.42,s*.62)],b); loft([ell(x,w,w,.46,s*.86) for x,w in((-.75,.25),(-1.1,.30),(-1.8,.29),(-2.3,.21))],b,gloss=.5,wear=.2); intake(-.72,.46,s*.86,.24,b); nozzle(-2.3,.46,s*.86,.2)
def racer(): # canards, round tail ring
    a,b,c=(.05,.42,.45),(.86,.86,.84),(.85,.13,.33)
    loft([ell(x,w,h,y,p=2.1) for x,w,h,y in((2.6,.02,.02,-.03),(2.3,.13,.10,-.02),(1.6,.28,.22,.02),(.8,.40,.34,.07),(-.2,.46,.42,.10),(-1.2,.42,.41,.10),(-1.9,.33,.33,.10))],a,gloss=.6,wear=.15)
    loft([ell(x,w,h,y) for x,w,h,y in((1.55,.12,.06,.20),(1.1,.22,.17,.30),(.45,.20,.16,.42),(-.2,.08,.04,.50))],GLASS,gloss=.95,wear=0)
    loft([ell(x,.465,.425,.10,p=2.1) for x in(-.05,-.42)],b,cap=False,gloss=.6,wear=.1); nozzle(-1.9,.10,0,.31)
    n=36
    ring=[[(x,Y0+.10+r*math.sin(t),r*math.cos(t)) for t in np.linspace(0,2*math.pi,n,endpoint=False)] for x,r in((-1.2,1.02),(-1.3,1.07),(-1.75,1.06),(-2.2,1.0),(-1.75,.985),(-1.3,.985),(-1.2,1.02))]; loft(ring,c,cap=False,gloss=.6,wear=.1)
    for k in range(4): t=math.pi/4+k*math.pi/2; cyl((-1.55,Y0+.1+.36*math.sin(t),.36*math.cos(t)),(-1.72,Y0+.1+1.0*math.sin(t),1.0*math.cos(t)),.045,b,8); 
    for s in(-1,1):
        wing([(1.75,.5,.10,.0,s*.2),(1.35,.26,.09,.05,s*1.0)],c); wing([(.35,1.55,.09,-.05,s*.35),(-.75,.5,.08,.05,s*2.0)],b); wing([(-.75,.5,.09,.05,s*2.0,1),(-1.05,.28,.09,.42,s*2.08,1)],c); lamps(s*2.03,.05,-.78)
        loft([ell(x,w,h,.02,s*.46) for x,w,h in((.55,.13,.19),(.1,.16,.22),(-.7,.08,.14))],b,gloss=.6,wear=.1); box(.552,.56,Y0-.12,Y0+.16,s*.46-.09,s*.46+.09,BLACK,0)
if __name__=='__main__':
    B=b'';J={}
    for n,f in dict(parcel=parcel,weather=weather,racer=racer).items(): b,nv,ni=T.bake(n,f); J[n]=[len(B),nv,ni]; B+=b; print(n,ni//3)
    h=json.dumps(J).encode(); h+=b' '*(-len(h)%4); open(sys.argv[1]+'/jets.bin','wb').write(len(h).to_bytes(4,'little')+h+B)
