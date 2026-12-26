# Crops and pads the pictures baked by trees.html (ez-tree, MIT) and writes public/city/tree-*.webp. Run where color.png and nrm.png are.
from PIL import Image; import numpy as np; from scipy import ndimage as nd
c=np.asarray(Image.open('color.png').crop((0,0,1024,768)).convert('RGBA')).copy(); n=np.asarray(Image.open('nrm.png').crop((0,0,1024,768)).convert('RGBA')).copy()
m=c[...,3]>127
idx=nd.distance_transform_edt(~m,return_distances=False,return_indices=True)
for a in(c,n): a[...,:3]=a[...,:3][idx[0],idx[1]]
o=c.copy(); Image.fromarray(o,'RGBA').save('tree-color.webp',quality=80,method=6,exact=True)
Image.fromarray(n[...,:3]).save('tree-normal.webp',quality=80,method=6)
Image.fromarray(np.where(m[...,None],c[...,:3],200).astype('uint8')).save('p.jpg')
print(m.mean())
