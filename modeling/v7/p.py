import sys;sys.path.insert(0,'/home/claude/w')
from t import *
import scipy.sparse as ss
from scipy.sparse.csgraph import connected_components,dijkstra
from scipy.ndimage import map_coordinates,gaussian_filter1d
def vnorm(P,F):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);N=np.zeros_like(P)
    for i in range(3):np.add.at(N,F[:,i],n)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def weld(P,tol=2e-5):
    _,i,inv=np.unique(np.round(P/tol).astype(np.int64),axis=0,return_index=True,return_inverse=True);return i,inv.ravel()
def refine(P,F,A,h):
    """split long edges, following the curvature; A = per-vertex attributes"""
    i,w=weld(P);N=vnorm(P[i],w[F])[w]
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15
    # creases keep their straight line
    E=np.sort(np.concatenate([w[F][:,[0,1]],w[F][:,[1,2]],w[F][:,[2,0]]]),1);fi=np.tile(np.arange(len(F)),3);key=E[:,0].astype(np.int64)*len(i)+E[:,1];o=np.argsort(key);k2=key[o];same=np.nonzero(k2[1:]==k2[:-1])[0]
    hard=set();cs=(fn[fi[o[same]]]*fn[fi[o[same+1]]]).sum(1);hk=np.unique(k2[same[cs<.80]]);crease=np.zeros(len(i),bool);crease[(hk//len(i)).astype(int)]=1;crease[(hk%len(i)).astype(int)]=1;cv=crease[w]
    for _ in range(8):
        E=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1);U,inv=np.unique(E[:,0].astype(np.int64)*len(P)+E[:,1],return_inverse=True);a,b=(U//len(P)).astype(int),(U%len(P)).astype(int);L=np.linalg.norm(P[a]-P[b],axis=1);m=L>h
        if not m.any():break
        id_=np.full(len(U),-1);id_[m]=len(P)+np.arange(m.sum());a,b=a[m],b[m];n=N[a]+N[b];n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
        off=((P[b]-P[a])*(N[b]-N[a])).sum(1)/8;off=np.where(cv[a]&cv[b],0,np.clip(off,-.15*L[m],.15*L[m]))*np.where(cv[a]|cv[b],.5,1)
        P=np.vstack([P,(P[a]+P[b])/2+n*off[:,None]]);N=np.vstack([N,n]);A=np.vstack([A,(A[a]+A[b])/2]);cv=np.r_[cv,cv[a]&cv[b]]
        e=id_[inv].reshape(3,-1).T;c=(e>=0).sum(1);out=[F[c==0]]
        q=c==3;f,g=F[q],e[q];out+=[np.c_[f[:,0],g[:,0],g[:,2]],np.c_[g[:,0],f[:,1],g[:,1]],np.c_[g[:,2],g[:,1],f[:,2]],g[:,[0,1,2]]]
        q=c==1;f,g=F[q],e[q];j=np.argmax(g>=0,1);r=np.arange(len(f));x=g[r,j];out+=[np.c_[f[r,j],x,f[r,(j+2)%3]],np.c_[x,f[r,(j+1)%3],f[r,(j+2)%3]]]
        q=c==2;f,g=F[q],e[q];j=np.argmin(g>=0,1);r=np.arange(len(f));p0,p1,p2=f[r,j],f[r,(j+1)%3],f[r,(j+2)%3];x1,x2=g[r,(j+1)%3],g[r,(j+2)%3];out+=[np.c_[p2,x2,x1],np.c_[p0,p1,x1],np.c_[p0,x1,x2]]
        F=np.concatenate(out).astype(np.int64)
    return P,F,A
def wts(ob,bones):
    gn=[g.name for g in ob.vertex_groups];W=np.zeros((len(ob.data.vertices),len(bones)),np.float32);ix={b:i for i,b in enumerate(bones)}
    for v in ob.data.vertices:
        for g in v.groups:
            if gn[g.group] in ix:W[v.index,ix[gn[g.group]]]=g.weight
    return W
def emit(k,name,P,F,W,bones,mat,gr):
    me=bpy.data.meshes.new(name);me.vertices.add(len(P));me.vertices.foreach_set('co',P.astype(np.float32).ravel());me.loops.add(F.size);me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32));me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,F.size,3,dtype=np.int32));me.update(calc_edges=True);me.shade_smooth();me.set_sharp_from_angle(angle=rad(50))
    at=me.attributes.new('gr','FLOAT','POINT');at.data.foreach_set('value',gr.astype(np.float32));ob=bpy.data.objects.new(name,me);k.sc.collection.objects.link(ob);me.materials.append(k.mats[mat])
    Q=np.round(W*40).astype(int)
    for j in np.nonzero(Q.any(0))[0]:
        g=ob.vertex_groups.new(name=bones[j])
        for q in np.unique(Q[:,j]):
            if q:g.add(np.nonzero(Q[:,j]==q)[0].tolist(),q/40,'REPLACE')
    m=ob.modifiers.new('a','ARMATURE');m.object=k.arm;k.cutp.append(ob);return ob
def own_same(old,LB,a,b):
    return True
def panels(k,name,P,F,S,W,bones,d0=.0026,gap=.085,th=.0038,r=.0021,under=True,depth=.0048,bevel=True,dark=.5,minv=45,smooth=0,dS=.0045,keepf=.68,scales=(.0035,.006,.009,.013,.018),kf2=.5,bigw=.0042,its=46):
    """cut the surface along its seams (S: 0 plate .. 1 seam), trim the edges and lay the plates back with a gap"""
    i,w=weld(P);s=np.full(len(i),9.);np.minimum.at(s,w,S);P,W=P[i],W[i];F=w[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0])];n=len(P)
    E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0);L=np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1)+1e-7
    if smooth:
        fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15
        e=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1);ky=e[:,0].astype(np.int64)*n+e[:,1];o_=np.argsort(ky);ky=ky[o_];fi=np.tile(np.arange(len(F)),3)[o_];sm_=np.nonzero(ky[1:]==ky[:-1])[0];fix=np.zeros(n,bool)
        b_=sm_[(fn[fi[sm_]]*fn[fi[sm_+1]]).sum(1)<.55];hk=ky[b_];fix[(hk//n).astype(int)]=1;fix[(hk%n).astype(int)]=1
        uq_,ct_=np.unique(ky,return_counts=True);hk=uq_[ct_==1];fix[(hk//n).astype(int)]=1;fix[(hk%n).astype(int)]=1
        A_=ss.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).tocsr();D_=ss.diags(1/np.maximum(np.asarray(A_.sum(1)).ravel(),1))@A_;P0=P.copy();mv=(~fix)[:,None]
        for it in range(smooth):
            P=P+mv*.6*(D_@P-P)
            if it%2:P=P-mv*.30*(D_@P-P)
        q_=P-P0;ln_=np.linalg.norm(q_,axis=1,keepdims=True);P=P0+q_*np.minimum(1,.0030/(ln_+1e-9))
    N=vnorm(P,F)
    G_=ss.coo_matrix((np.r_[L,L],(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).tocsr();dk=s>dark
    import resource;print('MEM',name,resource.getrusage(resource.RUSAGE_SELF).ru_maxrss//1000,len(P),flush=True)
    def far(src,lim=.03):
        q=np.nonzero(src)[0]
        return dijkstra(G_,indices=q,min_only=True,limit=lim) if len(q) else np.full(n,lim)
    dd=far(dk);dl=far(~dk);big=dk&(far(dk&(dl>bigw),bigw*1.25)<bigw*1.2)     # wide dark fields: openings, not seams
    dd=np.minimum(dd,1);
    def comps(m,mn):
        q=np.nonzero(m)[0];_,l=connected_components(G_[q][:,q],False);g=np.bincount(l)[l]>=mn;return q[g],np.unique(l[g],return_inverse=True)[1]
    q1,l1=comps((~dk)&(dd>dS),minv);full=np.full(n,-1);full[q1]=l1;nl=(l1.max()+1) if len(l1) else 0
    q2,l2=comps((~dk)&(dd>d0),minv)
    if len(q2):
        has=np.zeros(l2.max()+1,bool);has[l2[full[q2]>=0]]=1;ad=~has[l2];
        if ad.any():uu=np.unique(l2[ad],return_inverse=True)[1];full[q2[ad]]=nl+uu;nl+=uu.max()+1
    sub=np.nonzero(full>=0)[0]
    pen=np.where(dk[E[:,0]]|dk[E[:,1]],25,1)*L;G2=ss.coo_matrix((np.r_[pen,pen],(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).tocsr()
    _,_,src=dijkstra(G2,indices=sub,min_only=True,return_predecessors=True);LB=np.where(src>=0,full[np.maximum(src,0)],-1);LB[big]=-1
    def support(LB,nl):
        la,lb_=LB[E[:,0]],LB[E[:,1]];q=(la!=lb_)&(la>=0)&(lb_>=0);pr=np.sort(np.c_[la[q],lb_[q]],1)
        if not len(pr):return np.zeros((0,2),int),np.zeros(0)
        near=(np.minimum(dd[E[q][:,0]],dd[E[q][:,1]])<.0019).astype(float);up,iv=np.unique(pr,axis=0,return_inverse=True);iv=iv.ravel();return up,np.bincount(iv,near)/np.bincount(iv)
    def merge(LB,nl,kf):
        up,fr=support(LB,nl);mg=up[fr<kf]
        if len(mg):_,rt=connected_components(ss.coo_matrix((np.ones(len(mg)),(mg[:,0],mg[:,1])),(nl,nl)),False);LB=np.where(LB>=0,rt[np.maximum(LB,0)],-1);nl=rt.max()+1
        return LB,nl
    LB,nl=merge(LB,nl,keepf)
    # lines that stop short of the next seam: carry the cut on through the narrow bridge that is left
    eF=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1);ky=eF[:,0].astype(np.int64)*n+eF[:,1];uq_,ct_=np.unique(ky,return_counts=True);hk=uq_[ct_==1];free=np.zeros(n,bool);free[(hk//n).astype(int)]=1;free[(hk%n).astype(int)]=1
    for s_ in scales:
        diff=LB[E[:,0]]!=LB[E[:,1]];edge=free|dk;edge[E[diff].ravel()]=1;de=np.minimum(far(edge,.05),.05);keep_=~diff;Gk=ss.coo_matrix((np.ones(keep_.sum()),(E[keep_][:,0],E[keep_][:,1])),(n,n)).tocsr();Gk=Gk+Gk.T
        m=(de>s_)&(LB>=0);q=np.nonzero(m)[0]
        if not len(q):continue
        _,l=connected_components(Gk[q][:,q],False);g=np.bincount(l)[l]>=minv*2;q,l=q[g],np.unique(l[g],return_inverse=True)[1]
        if not len(q):continue
        own=np.zeros(l.max()+1,int);own[l]=LB[q];cnt=np.bincount(own,minlength=nl);multi=cnt[own]>1;sel_=multi[l]
        if not sel_.any():continue
        q,l=q[sel_],np.unique(l[sel_],return_inverse=True)[1];inside=keep_&(LB[E[:,0]]>=0);G3=ss.coo_matrix((np.r_[pen[inside],pen[inside]],(np.r_[E[inside][:,0],E[inside][:,1]],np.r_[E[inside][:,1],E[inside][:,0]])),(n,n)).tocsr()
        _,_,src=dijkstra(G3,indices=q,min_only=True,return_predecessors=True);f2=np.full(n,-1);f2[q]=l;N2=np.where(src>=0,f2[np.maximum(src,0)],-1);old=LB.copy();LB=np.where(N2>=0,nl+N2,LB);n2=nl+l.max()+1
        up,fr=support(LB,n2);mg=[(a_,b_) for (a_,b_),r_ in zip(up,fr) if a_>=nl and b_>=nl and r_<max(kf2,.55 if s_>.02 else 0) and own_same(old,LB,a_,b_)]
        if mg:mg=np.array(mg);_,rt=connected_components(ss.coo_matrix((np.ones(len(mg)),(mg[:,0],mg[:,1])),(n2,n2)),False);LB=np.where(LB>=0,rt[np.maximum(LB,0)],-1)
        u_,LB=np.unique(LB,return_inverse=True);LB=LB.ravel()-(1 if u_[0]<0 else 0);nl=LB.max()+1
    dg=np.asarray((G_>0).sum(1)).ravel();T_=ss.diags(.5/np.maximum(dg,1))@(G_>0).astype(float)+.5*ss.eye(n);T_=T_.tocsr()
    OP,OF,OW,OG=[],[],[],[];base=0;tot=0;FL=LB[F]
    for l in range(nl):
        fm=(FL==l).any(1)
        if not fm.any():continue
        vs=np.unique(F[fm]);
        for _ in range(7):vs=np.unique(np.r_[vs,T_[vs].indices])
        t=T_[vs][:,vs];rs=np.asarray(t.sum(1)).ravel();f=(LB[vs]==l).astype(float)
        for _ in range(its):f=(t@f)/rs
        f=f-.5-gap;loc=np.full(n,-1);loc[vs]=np.arange(len(vs));q=loc[F[(loc[F]>=0).all(1)]];pos=f[q]>0;c=pos.sum(1)
        X=np.c_[P[vs],N[vs],W[vs],s[vs]];tri=[q[c==3]];
        def cutv(a,b):       # point where the trimmed edge crosses a-b
            z=f[a]/(f[a]-f[b]);return X[a]*(1-z)[:,None]+X[b]*z[:,None]
        nx=len(X);ek={};new=[];m1,m2=q[c==1],q[c==2];j1=np.argmax(pos[c==1],1) if len(m1) else np.zeros(0,int);j2=np.argmin(pos[c==2],1) if len(m2) else np.zeros(0,int);r1,r2=np.arange(len(m1)),np.arange(len(m2))
        A_=np.r_[m1[r1,j1],m1[r1,j1],m2[r2,(j2+1)%3],m2[r2,(j2+2)%3]].astype(int);B_=np.r_[m1[r1,(j1+1)%3],m1[r1,(j1+2)%3],m2[r2,j2],m2[r2,j2]].astype(int)
        if len(A_):
            ky=A_.astype(np.int64)*nx+B_;uu,ii,vv=np.unique(ky,return_index=True,return_inverse=True);X=np.vstack([X,cutv(A_[ii],B_[ii])]);vv=vv.ravel()+nx;a1,a2=vv[:len(m1)],vv[len(m1):2*len(m1)];b1,b2=vv[2*len(m1):2*len(m1)+len(m2)],vv[2*len(m1)+len(m2):]
            if len(m1):tri.append(np.c_[m1[r1,j1],a1,a2])
            if len(m2):p1,p2=m2[r2,(j2+1)%3],m2[r2,(j2+2)%3];tri+= [np.c_[p1,p2,b2],np.c_[p1,b2,b1]]
        t_=np.concatenate(tri)
        if len(t_)<30:continue
        uq,t_=np.unique(t_,return_inverse=True);t_=t_.reshape(-1,3);X=X[uq];p=X[:,:3];nn=X[:,3:6];nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9;ww=X[:,6:-1];g=X[:,-1]
        e=np.concatenate([t_[:,[0,1]],t_[:,[1,2]],t_[:,[2,0]]]);ky=np.sort(e,1);ky=ky[:,0].astype(np.int64)*len(p)+ky[:,1];_,ii,ct=np.unique(ky,return_index=True,return_counts=True);bd=e[ii[ct==1]]
        if not len(bd):d=np.full(len(p),.05)
        else:d=cKDTree(p[np.unique(bd)]).query(p)[0]
        if len(bd):       # the cut line runs evenly: no raggedness left from the picture
            nx_={};[nx_.setdefault(int(a_),int(b_)) for a_,b_ in bd];seen=set()
            for st in list(nx_):
                if st in seen:continue
                lp=[st];seen.add(st);c_=nx_[st]
                while c_ not in seen and c_ in nx_:lp.append(c_);seen.add(c_);c_=nx_[c_]
                if len(lp)<24 or c_!=st:continue
                Q_=p[lp];from_=gaussian_filter1d(Q_,4.5,axis=0,mode='wrap');q_=from_-Q_;ln_=np.linalg.norm(q_,axis=1,keepdims=True);p[lp]=Q_+q_*np.minimum(1,.0016/(ln_+1e-9))
            d=cKDTree(p[np.unique(bd)]).query(p)[0]
        k.gp.append(dict(src=name,p=p.astype(np.float32),n=nn.astype(np.float32),t=t_.astype(np.int32),w=ww.astype(np.float16),b=list(bones)))
        g2=np.clip(g,0,1)*sm(d,.0060,.0100);H=rndedge(d,r,r)-.0015*g2
        o=p+nn*H[:,None];bv=np.unique(bd);mp=np.full(len(p),-1);mp[bv]=np.arange(len(bv))+len(p);low=p[bv]-nn[bv]*th
        OP.append(np.vstack([o,low]));OW.append(np.vstack([ww,ww[bv]]).astype(np.float32));OG.append(np.r_[g2,np.full(len(bv),.55)])
        OF.append(np.concatenate([t_,np.c_[bd[:,1],bd[:,0],mp[bd[:,0]]],np.c_[bd[:,1],mp[bd[:,0]],mp[bd[:,1]]]])+base);base+=len(p)+len(bv);tot+=1
    emit(k,name+'_panels',np.vstack(OP),np.concatenate(OF),np.vstack(OW),bones,'plate',np.concatenate(OG))
    if under:emit(k,name+'_under',P-N*depth,F,W,bones,'gap',np.zeros(n))
    print('PANELS',name,tot,'verts',base,flush=True);return tot
def cutall(k):
    k.cutp=[];k.gp=[];bones=[b.name for b in k.arm.data.bones];T0=0
    k.mat('gap',(.016,.017,.019),.3,.55)
    # limbs, hands, feet and face
    o=k.src;cutme=o.data;o.data=k.full;me=o.data;me.calc_loop_triangles();F=np.empty(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',F);F=F.reshape(-1,3);lt=np.empty(F.size,int);me.loop_triangles.foreach_get('loops',lt)
    M=np.array(o.matrix_world);P=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',P);P=P.reshape(-1,3)@M[:3,:3].T+M[:3,3];uv=np.empty(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',uv);UV=np.zeros((len(P),2));UV[F.ravel()]=uv.reshape(-1,2)[lt]
    W=wts(o,bones);tx=np.load('/home/claude/w/tex_col.npy').mean(-1);import gc;from scipy.ndimage import minimum_filter;tw=minimum_filter(tx,3)
    i,w=weld(P);f=w[F];_,cl=connected_components(ss.coo_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,0]],np.r_[f[:,1],f[:,2]])),(len(i),len(i))),False);cf=cl[f[:,0]];nc=cl.max()+1;cc=np.zeros((nc,3));ct=np.bincount(cl,minlength=nc)
    for j in range(3):cc[:,j]=np.bincount(cl,P[i][:,j],nc)/ct
    x,z=cc[:,0],cc[:,2];grp=np.where((z>1.5)&(np.abs(x)<.14),0,np.where((z<.95)&(np.abs(x)<.28),np.where(z<.14,1,2),np.where(z<.95,3,4)))*2+(x>0);grp[grp<2]=0
    sw=lambda b:b[:-2]+('_r' if b.endswith('_l') else '_l') if b[-2:] in('_l','_r') else b
    for gi in np.unique(grp):
        if gi>0 and gi%2==0:continue       # the right side is the left one mirrored
        f=F[grp[cf]==gi];uq,f=np.unique(f,return_inverse=True);f=f.reshape(-1,3);us=np.nonzero(W[uq].any(0))[0];lb=[bones[j] for j in us]
        p_,f_,A=refine(P[uq],f,np.c_[UV[uq],W[uq][:,us]].astype(np.float32),.0019 if gi==0 else .0020 if gi//2 in(1,3) else .0027)
        u=A[:,:2]%1;lu=map_coordinates(tx if gi==0 or gi//2 in(1,3) else tw,[(1-u[:,1])*1024-.5,u[:,0]*1024-.5],order=1,mode='nearest');S=np.clip((.74-lu)/.34,0,1)
        if gi//2==2:S=np.where((np.abs(np.abs(p_[:,0])-.1575)<.0135)&(p_[:,1]>.03)&(p_[:,2]>.262)&(p_[:,2]<.322),0,S)
        if gi//2==2:S=np.maximum(S,(p_[:,1]>.02)*(p_[:,2]>.26)*(p_[:,2]<.50)*np.clip(1.5*np.exp(-((np.abs(p_[:,0])-np.interp(p_[:,2],[.29,.47],[.157,.147]))/.0013)**2),0,1))   # the line drawn down the calf
        if gi//2==2:S=np.maximum(S,Gs('l',np.abs(p_[:,0]),p_[:,2])*(p_[:,1]<-.03)*(p_[:,2]>.807))
        if gi==0:
            S=np.maximum(S,.9*S[cKDTree(p_).query(p_*[-1,1,1])[1]]);ch=(p_[:,1]<-.105)&(p_[:,2]<1.5625)&(np.abs(p_[:,0])<.034);S=np.where(ch,Gs('h',np.abs(p_[:,0]),p_[:,2]),S)
        T0+=panels(k,'part%d'%gi,p_,f_,S,A[:,2:],lb,under=False,bigw=.0042 if gi==0 or gi//2 in(1,3) else .0068,its=46 if gi==0 or gi//2 in(1,3) else 60,kf2=.62 if gi==0 else .36 if gi//2==2 else .45,scales=(.0035,.006,.009,.013,.018) if gi//2!=2 else (.0035,.006,.009,.013,.018,.025,.035,.048,.062),smooth=60 if gi==0 else 24 if gi//2 in(1,3) else 50)
        if gi>0:
            m0=len(k.gp);left=[q for q in k.gp if q['src']=='part%d'%gi]
            for q in left:k.gp.append(dict(src='part%d'%(gi-1),p=q['p']*np.float32([-1,1,1]),n=q['n']*np.float32([-1,1,1]),t=q['t'][:,::-1],w=q['w'],b=[sw(b) for b in q['b']]))
            e_=k.cutp[-1];me_=e_.data.copy();co_=np.empty(len(me_.vertices)*3,np.float32);me_.vertices.foreach_get('co',co_);co_=co_.reshape(-1,3)*[-1,1,1];me_.vertices.foreach_set('co',co_.ravel());me_.flip_normals();o2=e_.copy();o2.data=me_;k.sc.collection.objects.link(o2);k.cutp.append(o2)
            for g_ in o2.vertex_groups:g_.name='~'+sw(g_.name)
            for g_ in o2.vertex_groups:g_.name=g_.name[1:]
        del p_,f_,A;gc.collect()
    o.data=cutme;me=o.data;me.calc_loop_triangles();F=np.empty(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',F);F=F.reshape(-1,3);P=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',P);P=P.reshape(-1,3)@M[:3,:3].T+M[:3,3];W=wts(o,bones)
    iw,w=weld(P);N=vnorm(P[iw],w[F])[w];dm=W[F].sum(1).argmax(1);F=F[~np.isin(np.array(bones)[dm],['chest','arm_half_l','arm_half_r','spine','hips'])];fi_=np.array([b.startswith(('hand','index','middle','ring','pinky','thumb','toe','foot')) for b in bones])[W.argmax(1)];emit(k,'limb_under',P-N*np.where(fi_,.0022,.0055)[:,None],F,W,bones,'gap',np.zeros(len(P)));o.hide_render=True
    # torso shells
    for ob in list(k.plates):
        nm=ob.name.split('.')[0]
        if nm not in('ribcage','pelvis','waist','ab12','ab3','ab4','sacrum'):continue
        me=ob.data;h=len(me.vertices)//2;P=np.empty(h*6);me.vertices.foreach_get('co',P);P=P.reshape(-1,3)[:h];g=np.empty(h*2,np.float32);me.attributes['gr'].data.foreach_get('value',g);g=g[:h];mi=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',mi)
        me.calc_loop_triangles();F=np.empty(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',F);F=F.reshape(-1,3);pi=np.empty(len(F),int);me.loop_triangles.foreach_get('polygon_index',pi);q=(F<h).all(1)
        if nm=='waist':
            q&=mi[pi]==1;late=(ob,mi!=1)
        else:ob.hide_render=True
        F=F[q];uq,F=np.unique(F,return_inverse=True);F=F.reshape(-1,3);W=wts(ob,bones)[:h][uq];us=np.nonzero(W.any(0))[0];W=W[:,us];tb=[bones[j] for j in us]
        if nm=='waist':cut(*late)
        T0+=panels(k,ob.name,P[uq],F,np.clip(g[uq]*1.3,0,1),W,tb,dark=.42,d0=.0024)
    print('TOTAL',T0)
if __name__=='__main__':
    from PIL import Image
    k=make();cutall(k);W='/home/claude/w/v_'
    def grid6(V_,pre,out):
        for i,(a,t,d) in enumerate(V_):k.shot(f'/home/claude/w/{pre}{i}.png',a,tgt=t,dist=d,hgt=t[2]+.03,lens=85,spp=16,res=(650,650))
        o=Image.new('RGB',(1950,1300))
        for i in range(6):o.paste(Image.open(f'/home/claude/w/{pre}{i}.png').convert('RGB'),(650*(i%3),650*(i//3)))
        o.save(out)
    if len(sys.argv)>1 and sys.argv[1]=='x':
        import pickle
        def geo(ob,half=False):
            me=ob.data;n=len(me.vertices);P=np.empty(n*3);me.vertices.foreach_get('co',P);M=np.array(ob.matrix_world);P=P.reshape(-1,3)@M[:3,:3].T+M[:3,3];me.calc_loop_triangles();F=np.empty(len(me.loop_triangles)*3,int);me.loop_triangles.foreach_get('vertices',F);F=F.reshape(-1,3);mi=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',mi);pi=np.empty(len(F),int);me.loop_triangles.foreach_get('polygon_index',pi);B=[b.name for b in k.arm.data.bones];W=wts(ob,B)
            r=dict(name=ob.name,p=P.astype(np.float32),t=F.astype(np.int32),m=mi[pi],w=W.astype(np.float16),b=B)
            if half:q=(F<n//2).all(1);r['t']=r['t'][q];r['m']=r['m'][q];r['p']=r['p'][:n//2];r['w']=r['w'][:n//2]
            return r
        cutn=('ribcage','pelvis','waist','ab12','ab3','ab4','sacrum')
        D=dict(panels=k.gp,pieces=[geo(o,True) for o in k.plates if o.name.split('.')[0] not in cutn],waist=[geo(o,True) for o in k.plates if o.name=='waist'],under=[geo(o) for o in k.cutp if o.name.endswith('_under')],lin=geo(k.lc),knee=[geo(o) for o in k.sc.objects if o.name=='kneemech'],J={b.name:list(k.J(b.name)) for b in k.arm.data.bones})
        pickle.dump(D,open('/home/claude/w/game.pkl','wb'));print('DUMPED',len(k.gp),len(D['pieces']));sys.exit()
    grid6(((0,(0,0,1.58),1.2),(90,(0,0,1.56),1.15),(25,(.03,0,1.36),1.5),(175,(0,0,1.32),1.7),(70,(.05,0,1.12),1.5),(30,(.13,0,.70),1.9)),'v_','/home/claude/w/v.png');print('CLOSE',flush=True)
    if len(sys.argv)>1 and sys.argv[1]=='z':grid6(((30,(.16,-.05,1.42),.75),(20,(.17,-.06,.06),.9),(60,(.40,0,.88),.8),(15,(.13,0,.72),1.3),(60,(.25,0,1.27),1.0),(165,(.25,0,1.2),1.1)),'y_','/home/claude/w/y.png');print('ZDONE');sys.exit()
    if len(sys.argv)>1:
        W='/home/claude/w/z_'
        k.shot('/home/claude/w/u_5.png',168,tgt=(.10,0,.52),dist=1.25,hgt=.57,spp=14,res=(650,650))
        for s,a in(('q',35),('f',0),('s',-90),('b',180)):k.shot(W+s+'.png',a,tgt=(0,0,.9),dist=14 if s!='q' else 5.2,hgt=.9 if s!='q' else 1.05,lens=212 if s!='q' else 85,spp=40 if s=='q' else 22,res=(1100,1450) if s=='q' else (900,1200))
        for q,a in(('brake',145),('run',62),('cruise',62),('up',28)):pose(k,q,W+q+'.png',res=(900,1000),spp=18,dist=5.0,ang=a)
        anim(k,'Run',.2);aim(k);h_=k.arm.pose.bones['shin_l'].head;k.rig.location=(h_.x,h_.y,0);k.shot('/home/claude/w/kf1.png',120,tgt=tuple(h_),dist=1.3,hgt=h_.z+.1,spp=14,res=(650,650))
        print('ALLDONE')
