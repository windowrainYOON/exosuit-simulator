from plan import *; from scipy.ndimage import gaussian_filter,zoom; from skimage.measure import marching_cubes
S=.35; us=np.arange(-14,127,S); vs=np.arange(-50,73,S); ys=np.arange(-1.05,12.5,S); U,V=np.meshgrid(us,vs,indexing='ij')
def vol():
    g=np.full((len(us),len(vs),len(ys)),9.,np.float32)
    items=[(sd_room(k,c,h,U,V),H,.42*min(h)) for _,_,k,c,h,H in ROOMS]+[(sd_way(P,w,U,V),H,w*.5) for _,P,w,H in WAYS]
    for sd,H,e in items:
        s=np.clip(-sd/e,0,1); top=H*(.5+.5*np.sin(s*np.pi/2)) ; near=sd<4
        for k,y in enumerate(ys):
            f=np.where(near,np.maximum(sd,(y-top)*.85),9.); g[:,:,k]=np.minimum(g[:,:,k],f)
    return g
if __name__=='__main__':
    g=vol(); rng=np.random.default_rng(4); n=np.zeros_like(g)
    for sig,amp in ((9,.55),(3.5,.32),(1.3,.13)):
        q=gaussian_filter(rng.standard_normal(g.shape).astype(np.float32),[sig,sig,sig*.55],mode='wrap'); n+=amp*q/q.std()*.6
    edge=gaussian_filter(np.minimum(g,3),1.1)
    small=np.minimum.reduce([sd_room(k,c,h,U,V) for nm,_,k,c,h,H in ROOMS if nm.startswith('bed')]+[sd_way(P,w,U,V) for nm,P,w,H in WAYS if nm.startswith('door')]); damp=np.clip((small+.5)/3,.25,1)[...,None]
    g=edge+n*damp; v,f,_,_=marching_cubes(g,0.,spacing=(S,S,S)); v+=[us[0],vs[0],ys[0]]; f=f[(v[f][:,:,2].max(1)>-.7)]
    import tempfile,os; np.savez(os.path.join(tempfile.gettempdir(),'cave','shell.npz'),v=v.astype(np.float32),f=f.astype(np.int32)); print(len(v),len(f),v.min(0),v.max(0))
