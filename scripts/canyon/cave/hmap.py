import numpy as np,gzip,struct,json
def load():
    b=gzip.open('public/canyon/height.bin.gz').read(); n,cell,low,step=struct.unpack('<Ifff',b[:16]); lo=np.frombuffer(b,np.uint8,n*n,16).astype(np.int64); hi=np.frombuffer(b,np.uint8,n*n,16+n*n).astype(np.int64); z=lo|(hi<<8); d=np.where(z&1,-((z+1)>>1),z>>1).reshape(n,n)
    q=d.cumsum(0).cumsum(1); return n,cell,(low+q*step)-(low+q[1061,1080]*step)
n,cell,H=load()
from scipy.ndimage import map_coordinates
def at(x,z):
    r=map_coordinates(H,[np.atleast_1d(np.asarray(z,float))/cell+1061,np.atleast_1d(np.asarray(x,float))/cell+1080],order=1,mode='mirror'); return r if np.ndim(x) else float(r[0])
RAIL=np.array(json.load(open('src/canyon/rail.json')))
