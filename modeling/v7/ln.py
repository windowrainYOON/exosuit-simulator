import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import grey_closing,gaussian_filter,zoom,map_coordinates
im=np.asarray(Image.open('/mnt/user-data/uploads/6583d812-image.png').convert('L')).astype(float)
K=2688/2576;S=721*K;Y0=1378*K
# views: centre px, sign
CX={'f':429.6*K,'b':1165*K}
def half(view,w=.33,z0=.80,z1=1.64,res=1/1500):
    x=np.arange(0,w,res);z=np.arange(z1,z0,-res);X,Z=np.meshgrid(x,z)
    g=lambda s:map_coordinates(im,[Y0-Z*S,CX[view]+s*X*S],order=3)
    return g(1),g(-1)
if __name__=='__main__':
    for v in 'fb':
        a,b=half(v)
        o=Image.fromarray(np.hstack([a,b]).clip(0,255).astype('uint8')).convert('RGB');d=ImageDraw.Draw(o)
        for q in (0,1):
            for i in range(0,34,2):
                X=q*a.shape[1]+i*15;d.line([X,0,X,o.height],fill=(255,0,0) if i%10==0 else (255,190,190));d.text((X+1,2),str(i),fill=(200,0,0))
            for j in range(82,164,2):
                Y=(1.64-j/100)*1500;d.line([q*a.shape[1],Y,q*a.shape[1]+a.shape[1],Y],fill=(0,0,255) if j%10==0 else (190,190,255));d.text((q*a.shape[1]+2,Y),str(j),fill=(0,0,200))
        o.save(f'grid_{v}.png');print(o.size)
