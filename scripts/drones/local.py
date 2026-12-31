"""Drones that belong to one map, own designs, civil, unarmed: canyon: `mapper` (surveys the rock with two ducted rotors), `soarer` (a glider with a bird's wings);
ruined city: `orb` (an old inspection ball of the institute in its ring), `strider` (six arms, two rotors gone, patched). Writes public/models/local.bin (as scripts/sky/jets.py), rotors in the head."""
import sys,os,json,math,numpy as np; H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H+'/../canyon'); sys.path.insert(0,H+'/../sky')
import train as T; from train import box,cyl,loft,rail,GLASS,DARK,STEEL,BLACK,LAMP,RUST
from jets import ell,wing,foil
Y0=8.; ROT={}
def ring(x,y,z,r,h,w,col,n=36,**k): # an upright-axis duct
    P=[(r,-h),(r+w*.6,-h*.9),(r+w,0),(r+w*.7,h*.8),(r+w*.2,h),(r,h*.7),(r,-h)]; loft([[(x+q*math.cos(t),Y0+y+p,z+q*math.sin(t)) for t in np.linspace(0,2*math.pi,n,endpoint=False)] for q,p in P],col,cap=False,**k)
def lamp(x,y,z,r=.04): cyl((x,Y0+y,z),(x+.03,Y0+y,z),r,LAMP,10)
def rotor(n,x,y,z,r): ROT.setdefault(n,[]).append([x,y,z,r]); cyl((x,Y0+y-.07,z),(x,Y0+y+.05,z),max(.05,r*.1),DARK,12)
def mapper():
    a,b,c=(.78,.30,.05),(.70,.62,.48),(.30,.17,.09)
    loft([ell(x,w,h,y,p=2.7) for x,w,h,y in((1.35,.10,.09,-.04),(1.2,.26,.20,-.02),(.75,.40,.33,.02),(-.1,.44,.38,.05),(-.9,.36,.30,.08),(-1.45,.16,.14,.14))],b,gloss=.35,wear=.8)
    loft([ell(x,.452*k,.40*k,.04,p=2.7) for x,k in((.42,.985),(.12,1.0))],a,cap=False,wear=.8); loft([ell(x,w,h,y) for x,w,h,y in((1.24,.12,.05,.10),(1.0,.26,.12,.20),(.62,.24,.10,.30),(.4,.1,.03,.35))],GLASS,gloss=.95,wear=.1)
    box(-1.0,.25,Y0+.40,Y0+.44,-.30,.30,(.03,.04,.09),.01,gloss=.9); [box(-1.0,.25,Y0+.442,Y0+.446,z-.006,z+.006,STEEL,0) for z in(-.15,0,.15)]
    cyl((.95,Y0-.28,0),(.95,Y0-.52,0),.17,DARK,20,b=.02); cyl((.95,Y0-.36,0),(.95,Y0-.44,0),.176,GLASS,20,gloss=.95) # the turning measuring drum
    for s in(-1,1):
        wing([(.42,.75,.16,.16,s*.35),(.36,.62,.16,.20,s*.85)],a); ring(.05,.20,s*1.62,.72,.17,.12,b,wear=.9); ring(.05,.20,s*1.62,.845,.03,.012,a)
        for t in(0,math.pi/2,math.pi,1.5*math.pi): cyl((.05,Y0+.14,s*1.62),(.05+.74*math.cos(t),Y0+.14,s*1.62+.74*math.sin(t)),.028,DARK,8)
        rotor('mapper',.05,.24,s*1.62,.70); wing([(-1.0,.55,.10,.16,s*.15),(-1.15,.38,.10,.62,s*.72)],a); lamp(.86,.20,s*1.62)
        rail([(.55,Y0-.30,s*.24),(.35,Y0-.62,s*.52)],DARK,.03); rail([(-.55,Y0-.26,s*.24),(-.65,Y0-.62,s*.52)],DARK,.03); rail([(.72,Y0-.64,s*.52),(-1.0,Y0-.64,s*.52)],STEEL,.032)
    cyl((-.75,Y0+.35,0),(-.9,Y0+.95,0),.014,STEEL,6)
def soarer():
    a,b,c=(.42,.20,.10),(.72,.55,.36),(.16,.10,.07)
    loft([ell(x,w,h,y,p=2.0) for x,w,h,y in((1.7,.03,.03,-.03),(1.5,.14,.12,-.02),(1.0,.24,.22,.02),(.2,.26,.25,.05),(-.7,.16,.16,.08),(-1.7,.06,.06,.12))],a,gloss=.3,wear=.7); loft([ell(x,w,h,y) for x,w,h,y in((1.45,.07,.04,.08),(1.15,.15,.08,.15),(.75,.12,.05,.23))],GLASS,gloss=.95,wear=.1)
    for s in(-1,1):
        wing([(.55,.95,.13,.12,s*.18),(.50,.88,.12,.30,s*1.3)],b); wing([(.50,.88,.12,.30,s*1.3),(.25,.66,.10,.26,s*2.5)],a)
        for k in range(5): t=k/4; wing([(.18-.16*k,.17,.10,.25,s*2.45),(.02-.27*k,.10,.10,.24+.10*(1-t),s*(3.15-.22*k))],c) # finger feathers
        for k in range(3): box(-.02-.13*k,.08-.13*k,Y0+.262-.004*k,Y0+.272-.004*k,min(s*.35,s*1.2),max(s*.35,s*1.2),(.03,.04,.08),0,gloss=.9)
        wing([(-1.45,.55,.09,.12,s*.05),(-1.65,.42,.09,.16,s*.75)],b); lamp(.27,.30,s*2.5,.03)
    cyl((-1.7,Y0+.12,0),(-1.86,Y0+.12,0),.05,DARK,12); ROT['soarer']=[[-1.84,.12,0,.42,1]]
def orb():
    a,b,c=(.55,.57,.55),(.10,.22,.30),(.30,.24,.10); n=20
    loft([[(x,Y0+r*math.sin(t),r*math.cos(t)) for t in np.linspace(0,2*math.pi,28,endpoint=False)] for x,r in [(.62*math.cos(u),max(.62*math.sin(u),.004)) for u in np.linspace(0,math.pi,n)]],a,wear=1.,gloss=.3)
    for x in(-.18,.18): loft([[(x+d,Y0+q*math.sin(t),q*math.cos(t)) for t in np.linspace(0,2*math.pi,28,endpoint=False)] for d,q in((-.03,.604),(-.02,.625),(.02,.625),(.03,.604))],b,cap=False,wear=1.)
    cyl((.50,Y0+.02,0),(.70,Y0+.02,0),.24,DARK,24,b=.02); cyl((.69,Y0+.02,0),(.705,Y0+.02,0),.17,GLASS,24,gloss=.95); cyl((.70,Y0+.02,0),(.712,Y0+.02,0),.05,LAMP,12); cyl((.52,Y0+.30,.22),(.60,Y0+.32,.24),.05,DARK,12)
    ring(0,.05,0,1.02,.10,.09,a,wear=1.); ring(0,.05,0,1.115,.02,.012,b)
    for k in range(5): t=.3+k*2*math.pi/5; rail([(.55*math.cos(t),Y0+.05,.55*math.sin(t)),(1.03*math.cos(t),Y0+.05,1.03*math.sin(t))],DARK,.03)
    for k in range(3): t=.6+k*2.1; rail([(.40*math.cos(t),Y0-.44,.40*math.sin(t)),(.62*math.cos(t),Y0-.80,.62*math.sin(t)),(.66*math.cos(t),Y0-1.02,.66*math.sin(t))],RUST,.028)
    rail([(-.3,Y0-.5,.1),(-.42,Y0-.8,.16),(-.40,Y0-1.15,.12),(-.5,Y0-1.45,.2)],BLACK,.018); cyl((-.2,Y0+.58,0),(-.32,Y0+1.05,.05),.012,STEEL,6); box(-.36,-.05,Y0+.38,Y0+.56,-.46,-.30,c,.02,wear=1.)
    ROT['orb']=[[0,.05,0,.99]]
def strider():
    a,b,c=(.34,.36,.30),(.45,.16,.07),(.52,.44,.16)
    cyl((0,Y0-.12,0),(0,Y0+.16,0),.46,a,6,r2=.38,b=.03,wear=1.); cyl((0,Y0+.16,0),(0,Y0+.30,0),.26,b,16,b=.03,wear=1.); box(-.30,.34,Y0-.42,Y0-.12,-.22,.22,c,.03,wear=1.); box(-.32,.36,Y0-.30,Y0-.26,-.235,.235,DARK,0)
    for k in range(6):
        t=math.pi/6+k*math.pi/3; q=(math.cos(t),math.sin(t)); L=1.35 if k!=4 else .95; e=(L*q[0],Y0+.10,L*q[1]); rail([(.40*q[0],Y0+.08,.40*q[1]),e],b if k in(1,4) else DARK,.045); rail([(.40*q[0],Y0-.08,.40*q[1]),(L*.92*q[0],Y0+.04,L*.92*q[1])],DARK,.018)
        for j in(.55,.75,.95,1.15):
            if j<L: rail([(j*q[0],Y0+.08,j*q[1]),((j-.1)*q[0],Y0-.05+.05*j,(j-.1)*q[1])],DARK,.012)
        cyl((e[0],Y0+.04,e[2]),(e[0],Y0+.24,e[2]),.085,STEEL if k!=4 else RUST,14,wear=1.)
        if k in(1,4): rail([(e[0],Y0+.2,e[2]),(e[0]+.12*q[1],Y0-.05,e[2]),(e[0]+.05,Y0-.32,e[2]+.06)],BLACK,.013) # rotor gone, a loose wire
        else: rotor('strider',e[0],.27,e[2],.46)
    cyl((.34,Y0-.27,0),(.48,Y0-.27,0),.10,DARK,16,b=.01); cyl((.475,Y0-.27,0),(.485,Y0-.27,0),.075,GLASS,16,gloss=.95); lamp(.36,-.18,.15,.025); box(-.18,.10,Y0+.30,Y0+.33,-.24,.20,(.12,.20,.30),.01,wear=1.) # a bit of tarpaulin
    for s in(-1,1): rail([(.25,Y0-.40,s*.18),(.32,Y0-.72,s*.42)],DARK,.022); rail([(-.22,Y0-.40,s*.18),(-.30,Y0-.72,s*.42)],DARK,.022); rail([(.48,Y0-.74,s*.42),(-.46,Y0-.74,s*.42)],RUST,.024)
if __name__=='__main__':
    B=b'';J={}
    for n,f in dict(mapper=mapper,soarer=soarer,orb=orb,strider=strider).items(): b,nv,ni=T.bake(n,f); J[n]=dict(at=len(B),nv=nv,ni=ni,rotors=ROT[n]); B+=b; print(n,ni//3)
    h=json.dumps(J).encode(); h+=b' '*(-len(h)%4); open(sys.argv[1]+'/local.bin','wb').write(len(h).to_bytes(4,'little')+h+B)
