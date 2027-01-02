# a plate with straight sides, sharp corners and a flat cut chamfer; collected first, unwrapped together, then written out
import numpy as np
from scipy.spatial import cKDTree
def border(F,n):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);fc=np.tile(np.arange(len(F)),3);lc=np.repeat([0,1,2],len(F));k=np.sort(e,1);k=k[:,0].astype(np.int64)*n+k[:,1];_,i,c=np.unique(k,return_index=True,return_counts=True);m=i[c==1];return e[m],fc[m],lc[m]
def square(p,nr,t,D=.0075):
    """takes the rounding out of the last millimetres before the edge: the face runs on flat to where it is cut"""
    u=np.unique(t);bd,_,_=border(t,len(p));b=np.unique(bd)
    if len(b)<3:return p,nr
    d=cKDTree(p[b]).query(p[u])[0];D=min(D,.42*d.max());ins=(d>=D)&(d<D*1.7)
    if ins.sum()<6:return p,nr
    q=u[ins];m=d<D;v=u[m];dd,ix=cKDTree(p[q]).query(p[v],k=min(4,len(q)));w=1/(dd+1e-4);w/=w.sum(1,keepdims=True);ni=(nr[q[ix]]*w[...,None]).sum(1);pi=(p[q[ix]]*w[...,None]).sum(1);ni/=np.linalg.norm(ni,axis=1,keepdims=True)+1e-9
    ok=(ni*nr[v]).sum(1)>.15;h=((p[v]-pi)*ni).sum(1);p=p.astype(float).copy();nr=nr.astype(float).copy();s=np.clip(1.25*(1-d[m]/D),0,1);up=np.clip(-h,0,.0035)*s*ok;p[v]+=ni*up[:,None];nn=nr[v]*(1-s*ok)[:,None]+ni*(s*ok)[:,None];nr[v]=nn/(np.linalg.norm(nn,axis=1,keepdims=True)+1e-9);return p,nr
def rdp(X,tol):
    keep=np.zeros(len(X),bool);keep[[0,-1]]=True;st=[(0,len(X)-1)]
    while st:
        a,b=st.pop()
        if b-a<2:continue
        d=X[b]-X[a];L=np.linalg.norm(d);Y=X[a+1:b]-X[a];r=np.linalg.norm(Y-np.outer(np.clip(Y@d/(L*L+1e-12),0,1),d),axis=1);i=r.argmax()
        if r[i]>tol:keep[a+1+i]=True;st+=[(a,a+1+i),(a+1+i,b)]
    return np.where(keep)[0]
def straight(P,bd,tol):
    """the outline as straight sides between corners"""
    nx={};[nx.setdefault(a,b) for a,b in bd];seen=set();P=P.copy();corner=set()
    for s in list(nx):
        if s in seen:continue
        lp=[s];seen.add(s);x=nx[s]
        while x in nx and x not in seen:lp.append(x);seen.add(x);x=nx[x]
        if x!=s or len(lp)<5:corner.update(lp);continue
        X=P[lp];i=int(np.linalg.norm(X-X.mean(0),axis=1).argmax());lp=lp[i:]+lp[:i];X=P[lp+[lp[0]]];per=np.linalg.norm(np.diff(X,axis=0),axis=1).sum();k=rdp(X,min(tol,per*.012))
        for a,b in zip(k[:-1],k[1:]):
            d=X[b]-X[a];L2=d@d+1e-12
            for j in range(a+1,b):
                t=np.clip((X[j]-X[a])@d/L2,0,1);P[lp[j]]=X[a]+t*d
        kk=k[:-1]
        for h,i in enumerate(kk):
            a=X[i]-X[kk[h-1]];b=X[k[h+1]]-X[i];c=a@b/(np.linalg.norm(a)*np.linalg.norm(b)+1e-12)
            if c<.88:corner.add(lp[i])
    return P,corner
