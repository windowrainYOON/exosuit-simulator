from g import *
ORDER=['helm','helmback','ear','crest','neck','collar','chest','pec','pecin','chestside','rib','belly','backup','backlow','spine','shoulder','shoulderpl','upper','upperfront','upperside','elbow','fore','foretop','forepl','hand','pelvis','hip','butt','thigh','thighfront','thighside','thighback','knee','shin','shinfront','calf','instep','toe','heel','disc']
C5=tex('v5_col.png'); lin=np.where(C5<=.04045,C5/12.92,((C5+.055)/1.055)**2.4)@[.2126,.7152,.0722]; T3=P[F]; ar=np.linalg.norm(np.cross(T3[:,1]-T3[:,0],T3[:,2]-T3[:,0]),axis=1)/2; cen=T3.mean(1)
def med(f): v=lin[f]; w=ar[f]; o=np.argsort(v); return v[o][np.searchsorted(np.cumsum(w[o]),w.sum()/2)]
out=np.zeros((len(P),4),np.uint8); 
for q,k in used.items():
    f=np.nonzero(fi==q)[0]; vs=np.unique(F[f]); out[vs,0]=ORDER.index(k)+1; out[vs,1]=round(np.sqrt(max(med(f),.27 if cl[q]==1 and k!='helm' else 0))*255)
assert len(np.intersect1d(np.unique(F[np.isin(fi,list(used))]),np.unique(F[~np.isin(fi,list(used))])))==0
h=fi==320; e=h&(np.abs(cen[:,0])>.086)&(np.hypot(cen[:,2]-.03,cen[:,1]-1.67)<.043); print('ear faces',e.sum(),'ear ref',med(e),'helm ref',med(h&~e))
open('parts.bin','wb').write(out.tobytes()); print(len(P),len(out.tobytes()),len(ORDER)); json.dump(ORDER,open('order.json','w')); print({k:round(sum(ar[fi==q].sum() for q in G[k])*1e4) for k in G})
