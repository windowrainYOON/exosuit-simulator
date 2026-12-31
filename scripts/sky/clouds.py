"""The sea of clouds as heights, tiles. public/sky/heaps.webp, without loss (a height may not be bent by a picture codec: the clouds broke into blocks, 2027-01-01): r and g: heaps upon heaps, 12 bits (r + g/4080), b: where towers stand. clouds.webp: the same as plain noise for trails and hot air."""
import sys,numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as G
N=1024; r=np.random.default_rng(6); yy,xx=np.mgrid[0:N,0:N]/N
def heaps(n,rad,seed): # overlapping domes, n x n cells
    q=np.random.default_rng(seed); px,py,s=q.random((3,n,n)); s=.45+.55*s; o=np.zeros((N,N)); cx,cy=(xx*n).astype(int),(yy*n).astype(int)
    for a in range(-2,3):
        for b in range(-2,3): i,j=(cx+a)%n,(cy+b)%n; d=np.hypot(cx+a+px[j,i]-xx*n,cy+b+py[j,i]-yy*n); R=rad*s[j,i]; o=np.maximum(o,s[j,i]*np.sqrt(np.maximum(0,1-(d/R)**2)))
    return o
wr=lambda s,sg: (lambda q:(q-q.min())/(q.max()-q.min()))(G(np.random.default_rng(s).random((N,N)),sg,mode='wrap'))
def warp(a,k,s): d1,d2=wr(s,26)-.5,wr(s+1,26)-.5; return a[((yy+k*d1)*N).astype(int)%N,((xx+k*d2)*N).astype(int)%N]
a=warp(heaps(7,1.05,1),.10,20); b=warp(heaps(17,.95,2),.05,30); c=warp(heaps(41,.95,3),.02,40); d=heaps(97,.95,4); e=heaps(190,.95,5)
big=wr(9,70); m=(.25+.75*np.clip(big*1.5-.25,0,1)); h=m*(.50*a+.30*b*(.35+.65*a))+.13*c*(.4+.6*b)+.055*d*(.4+.6*c)+.028*e; h=(h-h.min())/(h.max()-h.min()); h=G(h,.6,mode='wrap')
t=np.clip((wr(50,46)-.70)/.25,0,1)**.8
q=np.round(h*4080).astype(int); hi=np.minimum(q//16,255); Image.fromarray(np.dstack([hi,(q-hi*16)*16,np.round(t*255)]).astype('u1')).save(sys.argv[1]+'/heaps.webp',lossless=True,quality=100,method=6)
Image.fromarray(np.round(np.dstack([h,G(h,14,mode='wrap'),t])*255).astype('u1')).save(sys.argv[1]+'/clouds.webp',quality=90,method=6)
