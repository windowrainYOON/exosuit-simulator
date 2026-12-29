import numpy as np,json
from PIL import Image
D='/home/claude/fac/ambientcg-materials-facade'; S=1024
lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); srgb=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)
C=[];N=[];info=[]
for f,cells in(('018A',6),('020A',6),('022A',12),('025A',12)):
    rd=lambda m,k: np.asarray(Image.open(f'{D+('-2' if f=='025A' else '')}/Facade{f}/2K-JPG/Facade{f}_2K-JPG_{m}.jpg').convert(k),float)/255
    col,nor,ro=rd('Color','RGB'),rd('NormalGL','RGB'),rd('Roughness','L'); W=2048; cell=W/cells
    glass=(ro<.16).astype(float); px=np.array([glass[:, [int((i+j/64)*cell)%W for i in range(cells)]].mean() for j in range(64)]); py=np.array([glass[[int((i+j/64)*cell)%W for i in range(cells)]].mean() for j in range(64)])
    def gap(p):  # centre of the longest run with no glass in the cell
        z=np.r_[p,p]<.03; best=(0,0); s=None
        for i,b in enumerate(z):
            if b and s is None: s=i
            if (not b) and s is not None: best=max(best,(i-s,s)); s=None
        return (best[1]+best[0]/2)/64, best[0]/64
    (gx,wx),(gy,wy)=gap(px),gap(py)
    # pier centre -> cell edge; window from .30 up (rows count downwards in the picture)
    sx=int(round(gx*cell)); sy=int(round((gy+wy/2)*cell)); sy=int(round(sy-(1-.84)*cell))  # top of the glass at .84 of the storey
    a=lambda x: np.roll(x,(-sy,-sx),(0,1))
    col,nor,ro,glass=a(col),a(nor),a(ro),a(glass); w=int(cell*6) if cells==12 else W
    crop=lambda x: x[:w,:w]
    if cells==12: col,nor,ro,glass=map(crop,(col,nor,ro,glass))
    L=lin(col); wall=(ro>.45)&(glass<.5) if f in('018A','020A') else (ro>.42)&(glass<.5); mean=L[wall].mean(0)
    gl=glass>.5; m=(~gl)&(L[...,2]>L[...,:2].max(-1)*1.1)&(f in('020A',)); L[m]=L[m].mean(-1,keepdims=True)*np.array([1.05,1,.94])
    rs=lambda x: np.asarray(Image.fromarray((np.clip(x,0,1)*255).astype('uint8')).resize((S,S),Image.LANCZOS),float)/255
    C.append(np.dstack([rs(srgb(L)),rs(glass)])); N.append(rs(nor)[...,:2])
    c=S/6; g=C[-1][...,3]; gx=[g[:,int(j/64*c)::int(round(c))][:, :6].mean() for j in range(64)]; gy=[g[int(j/64*c)::int(round(c))][:6].mean() for j in range(64)]
    on=[j/64 for j in range(64) if gx[j]>.2]; ov=[1-j/64 for j in range(64) if gy[j]>.2]
    info.append(dict(f=f,mean=[round(float(v),4) for v in mean],rect=[round(min(on),3),round(max(on)+1/64,3),round(min(ov)-1/64,3),round(max(ov),3)])); print(info[-1])
import sys; out=sys.argv[1]
Image.fromarray((np.vstack([c[...,:3] for c in C])*255+.5).astype('uint8')).save(out+'/facade.webp',quality=82,method=6)
Image.fromarray((np.vstack([np.dstack([n,c[...,3]]) for n,c in zip(N,C)])*255+.5).astype('uint8')).save(out+'/facade-n.webp',quality=82,method=6)
