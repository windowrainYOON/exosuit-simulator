import sys; sys.path.insert(0,'.')
import bpy; bpy.ops.wm.open_mainfile(filepath='final.blend'); from view import *
setup(20)
for k,a in dict(c1=((.75,-1.7,1.6),(0,-.03,1.45),1100,1100,100),c2=((1.1,-1.3,.85),(.13,-.03,.72),900,1100,95),c3=((-.9,1.7,1.5),(0,.03,1.3),1100,1100,85)).items(): shot(f'z_{k}.jpg',*a)
