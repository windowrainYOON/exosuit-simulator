"""The cave base in the canyon (user, 2027-01-01: to be searched, not his own; rooms 3-10 m high; only on foot). Rooms and passages; shell.py makes the rock, scene.py what stands in it, pack.py the game's file."""
import numpy as np
# u = into the rock, v = to the right of one who walks in; m. rooms: name, label, kind, (u,v), (hu,hv), height
ROOMS=[('plaza','광장','e',(62,0),(21,18),10),('store','대형 창고','r',(66,52),(26,15),10),('hall','회의장','e',(105,13),(10,10),6.5),('mess','식당과 휴게실','r',(101,-30),(9.5,8),4.5),
 ('shop','슈트 정비실','r',(112,44),(11,9),6.5),('control','관제실','r',(30,-15),(6.5,5.5),4),('power','발전실','r',(29,37),(7,6),5)]
BEDS=[(u,-41.5) for u in (43,52,61,70,79)]+[(u,-26.5) for u in (43,52,73,82)]
for i,(u,v) in enumerate(BEDS): ROOMS.append((f'bed{i+1}',f'{i+1}','r',(u,v),(3.4,3.2),3))
# tunnels: points, width, height
WAYS=[('gate',[(-14,0),(12,0),(25,5),(44,1)],8,6),('a',[(62,14),(64,40)],7,6),('b',[(78,3),(98,10)],4.5,4),('c',[(62,-15),(62,-34)],4.5,3.6),('dorm',[(38.5,-34),(94,-33)],4,3.2),('d',[(103,-24),(106,6)],4,3.6),
 ('e',[(108,21),(110,37)],4.5,4),('f',[(90,49),(103,46)],6,5),('g',[(35,3),(32,-11)],3.5,3.2),('h',[(42,46),(34,40)],4,3.6)]
WAYS+=[(f'door{i+1}',[(u,-34),(u,v)],1.9,2.5) for i,(u,v) in enumerate(BEDS)]
def sd_room(k,c,h,U,V,r=2.2):
    x,y=U-c[0],V-c[1]
    if k=='e': q=np.hypot(x/h[0],y/h[1]); return (q-1)*min(h)
    a,b=np.abs(x)-h[0]+r,np.abs(y)-h[1]+r; return np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-r
def sd_way(P,w,U,V):
    d=np.full(np.shape(U),1e9)
    for (a,b),(c,e) in zip(P,P[1:]):
        t=np.clip(((U-a)*(c-a)+(V-b)*(e-b))/((c-a)**2+(e-b)**2),0,1); d=np.minimum(d,np.hypot(U-a-t*(c-a),V-b-t*(e-b)))
    return d-w/2
SITE=(222,-240,200.) # x, z of the mouth; the way in (deg, 0 = +z)
def world(u,v,s=SITE):
    a=np.radians(s[2]); d=(np.sin(a),np.cos(a)); r=(-d[1],d[0]); return s[0]+d[0]*u+r[0]*v,s[1]+d[1]*u+r[1]*v
