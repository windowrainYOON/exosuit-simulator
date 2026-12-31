import numpy as np,shlex
def load(p):
    L=open(p,encoding='latin1').read().split('\n'); i=[0]; out=[]; mats=[]
    while not L[i[0]].startswith('OBJECT'):
        if L[i[0]].startswith('MATERIAL'): t=shlex.split(L[i[0]]); mats.append((t[1],tuple(map(float,t[3:6])),float(t[-1])))
        i[0]+=1
    def obj(off,path):
        i[0]+=1; name='';tex=None;loc=np.zeros(3);V=[];S=[];R=np.eye(3); rep=(1,1)
        while True:
            t=L[i[0]].split(' ',1); k=t[0]; a=t[1] if len(t)>1 else ''; i[0]+=1
            if k=='name': name=a.strip().strip('"')
            elif k=='texture': tex=a.strip().strip('"')
            elif k=='loc': loc=np.array(list(map(float,a.split())))
            elif k=='rot': R=np.array(list(map(float,a.split()))).reshape(3,3)
            elif k=='data': i[0]+=1
            elif k=='numvert':
                n=int(a); V=[list(map(float,L[i[0]+q].split()[:3])) for q in range(n)]; i[0]+=n
            elif k=='numsurf':
                for _ in range(int(a)):
                    fl=int(L[i[0]].split()[1],16); i[0]+=1; m=0
                    if L[i[0]].startswith('mat'): m=int(L[i[0]].split()[1]); i[0]+=1
                    c=int(L[i[0]].split()[1]); i[0]+=1; S.append((fl,m,[tuple(map(float,L[i[0]+q].split())) for q in range(c)])); i[0]+=c
            elif k=='kids':
                o=off+loc; 
                if V: out.append(dict(name=name,path=path,tex=tex,V=np.array(V)@R+o,S=S))
                for _ in range(int(a)):
                    assert L[i[0]].startswith('OBJECT'),L[i[0]]; obj(o,path+'/'+name)
                return
    obj(np.zeros(3),''); return mats,out
if __name__=='__main__':
    m,o=load('fg/Models/747-8i.ac'); print([(q[0],q[2]) for q in m]); tot=0
    for q in o: n=sum(len(s[2])-2 for s in q['S'] if s[0]&15==0); tot+=n; print(q['name'][:26].ljust(26),q['tex'],n,q['V'].min(0).round(1),q['V'].max(0).round(1))
    print(tot)
