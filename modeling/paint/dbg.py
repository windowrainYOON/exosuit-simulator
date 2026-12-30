from isl import *
import pickle,sys; sys.path.insert(0,'/home/claude/fs')
rows=pickle.load(open('rows.pkl','rb')); 
cl=np.zeros(len(rows),int)
for r in rows: 
    L,M=r[3],r[4]; mx=max(r[8]); cl[r[0]]=0 if mx<.0085 else 1 if L>.62 else 2 if L>.47 and M>.25 else 3 if L>.21 and .3<M<.72 else 4 if L>.21 else 5
from numpy import array
import colorsys
def pal(q,c):
    h=(q*.618)%1; return colorsys.hsv_to_rgb(h,*{1:(.55,1),2:(.9,.8),3:(1,.5)}.get(c,(0,.12)))
col=np.array([pal(r[0],cl[r[0]]) for r in rows]); np.save('cl.npy',cl)
T3=P[F]; n=np.cross(T3[:,1]-T3[:,0],T3[:,2]-T3[:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12; cen=T3.mean(1)
def ras(yaw,box,W,facecol,lab=None):
    # simple z buffer
    c,s=np.cos(yaw),np.sin(yaw); R=np.array([[c,0,-s],[0,1,0],[s,0,c]]); V=P@R.T; x0,x1,y0,y1=box; k=W/(x1-x0); H=int((y1-y0)*k); Z=np.full((H,W),-9.); I=np.full((H,W),-1); 
    A=V[F]; X=(A[...,0]-x0)*k; Y=(y1-A[...,1])*k; zz=A[...,2]
    for i in range(len(F)):
        xa,ya=X[i],Y[i]; l,r=int(max(0,np.floor(xa.min()))),int(min(W-1,np.ceil(xa.max()))); t,b=int(max(0,np.floor(ya.min()))),int(min(H-1,np.ceil(ya.max())))
        if l>r or t>b: continue
        d=(ya[1]-ya[2])*(xa[0]-xa[2])+(xa[2]-xa[1])*(ya[0]-ya[2])
        if abs(d)<1e-9: continue
        gx,gy=np.meshgrid(np.arange(l,r+1)+.5,np.arange(t,b+1)+.5); u=((ya[1]-ya[2])*(gx-xa[2])+(xa[2]-xa[1])*(gy-ya[2]))/d; v=((ya[2]-ya[0])*(gx-xa[2])+(xa[0]-xa[2])*(gy-ya[2]))/d; w=1-u-v; m=(u>=-1e-6)&(v>=-1e-6)&(w>=-1e-6); z=u*zz[i,0]+v*zz[i,1]+w*zz[i,2]; sub=Z[t:b+1,l:r+1]; m&=z>sub; sub[m]=z[m]; I[t:b+1,l:r+1][m]=i
    N=n@R.T; sh=.35+.65*np.abs(N[:,2]); im=np.ones((H,W,3)); m=I>=0; im[m]=(facecol[I[m]]*sh[I[m]][:,None]); return Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)),I
if __name__=='__main__':
    from PIL import ImageDraw
    fc=col[fi]
    for name,box,W in (('full',(-.55,.55,0,1.85),620),('up',(-.33,.33,1.15,1.85),900)):
        ims=[]
        for yaw in (0,np.pi/2,np.pi):
            im,I=ras(yaw,box,W,fc); d=ImageDraw.Draw(im); 
            for q in np.unique(fi[I[I>=0]]):
                ys,xs=np.nonzero((I>=0)&(fi[np.maximum(I,0)]==q)); 
                if len(xs)>(350 if name=='full' else 900) and cl[q] in(1,2,3): k=np.argmin((xs-np.median(xs))**2+(ys-np.median(ys))**2); d.text((xs[k]-6,ys[k]-5),str(q),fill=(255,255,255),stroke_width=1,stroke_fill=(0,0,0))
            ims.append(im)
        w=Image.new('RGB',(sum(i.width for i in ims),ims[0].height)); x=0
        for i in ims: w.paste(i,(x,0)); x+=i.width
        w.save(f'/tmp/d_{name}.png')
