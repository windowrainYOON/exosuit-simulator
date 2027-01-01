# Puts the new plates (build.py) into public/models/suit.glb, its paint bytes and src/jetplates.json. Old vertices keep their numbers; new ones come behind them.
import json,struct,gzip,io,re,sys,numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter,minimum_filter
b=open('modeling/jets/suit_v5.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); BIN=b[28+n:]; bv=[bytes(BIN[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]) for v in j['bufferViews']]
Z=np.load(sys.argv[1],allow_pickle=True); parts=list(Z['parts']); N0=j['accessors'][0]['count']; NV=int(Z['nv'])
P=np.frombuffer(bv[0],'<f4').reshape(-1,3); N=np.frombuffer(bv[1],'i1').reshape(-1,4)[:,:3]/127.; UV=np.frombuffer(bv[2],'<u2').reshape(-1,2)/65535.; J=np.frombuffer(bv[3],'u1').reshape(-1,4); W=np.frombuffer(bv[4],'u1').reshape(-1,4); paint=np.frombuffer(gzip.decompress(open('modeling/jets/parts_v5.bin.gz','rb').read()),'u1').reshape(-1,2)
names=[j['nodes'][i]['name'] for i in j['skins'][0]['joints']]; chest=names.index('chest'); src=open('src/paint.ts').read(); PL=re.findall(r"'(\w+)'",src[src.index('PLATES = ['):src.index('] as const')]); main,acc=PL.index('rib')+1,PL.index('backlow')+1
# the cut old armour
T=Z['tri']; T=T[Z['tm']==0]; cp,co=Z['cp'],Z['co']; A,B,C=(P[co[:,i]].astype(float) for i in range(3)); e1,e2,w=B-A,C-A,cp-A; d11=(e1*e1).sum(1); d12=(e1*e2).sum(1); d22=(e2*e2).sum(1); d1=(w*e1).sum(1); d2=(w*e2).sum(1); D=d11*d22-d12**2+1e-20; v=(d22*d1-d12*d2)/D; u=(d11*d2-d12*d1)/D; K=np.clip(np.c_[1-u-v,v,u],0,1); K/=K.sum(1)[:,None]
mix=lambda a:(a[co]*K[:,:,None]).sum(1); near=co[np.arange(len(co)),K.argmax(1)]; nP,nN,nUV,nJ,nW,nPt=[cp],[mix(N)],[mix(UV)],[J[near]],[W[near]],[paint[near]]
T=np.where(T>=NV,T-NV+N0,T); assert T.max()<N0+len(cp); tris=[T]
# a clean, evenly worn piece of each colour in the picture, for the new plates
img=np.asarray(Image.open(io.BytesIO(bv[13])).convert('RGB'))/255.; lin=np.where(img<=.04045,img/12.92,((img+.055)/1.055)**2.4); lum=lin@[.2126,.7152,.0722]; H=lum.shape[0]; S=4; m=lum.reshape(H//S,S,H//S,S).mean((1,3)); idx=np.frombuffer(bv[5],'<u4').reshape(-1,3)
from matplotlib.path import Path
def window(ids,size):
    ok=np.zeros(m.shape,bool)
    for t in idx[np.isin(paint[idx[:,0],0],ids)]:
        q=UV[t]*(H//S); lo=np.floor(q.min(0)).astype(int); hi=np.ceil(q.max(0)).astype(int)+1; g=np.stack(np.meshgrid(np.arange(lo[0],hi[0]),np.arange(lo[1],hi[1])),-1).reshape(-1,2); k=Path(q).contains_points(g+.5,radius=.8)|Path(q).contains_points(g+.5,radius=-.8); g=g[k]; g=g[(g<H//S).all(1)]; ok[g[:,1],g[:,0]]=True
    best=None
    for s in range(size,12,-4):
        full=minimum_filter(uniform_filter(ok.astype(float),3),s,mode='constant')>.6; mean=uniform_filter(m,s); var=uniform_filter(m*m,s)-mean**2; sc=np.where(full,np.sqrt(np.maximum(var,0))/mean,9); i=np.unravel_index(sc.argmin(),sc.shape); print('window',s,'spread',round(float(sc[i]),3),i)
        if best is None and sc[i]<.42: best=s,i
    s,i=best; return np.array([i[1],i[0]])/(H//S),s/(H//S)*.92,np.median(m[i[0]-s//3:i[0]+s//3,i[1]-s//3:i[1]+s//3])
accid=[i+1 for i,p in enumerate(PL) if p in('backup','backlow','thigh','thighfront','upper')]; redid=[i+1 for i,p in enumerate(PL) if p in('rib','chest','chestside','pec','shin','calf','butt','pelvis','hip','shoulder','fore','knee','thighside','spine')]
WIN={'main':window(redid,80),'accent':window(accid,64)}; dk=np.flatnonzero(paint[:,0]==0); dl=m[np.clip((UV[dk][:,1]*(H//S)).astype(int),0,H//S-1),np.clip((UV[dk][:,0]*(H//S)).astype(int),0,H//S-1)]; duv=UV[dk[np.argsort(dl)[len(dl)//6]]]; print(WIN,'dark',duv)
base=N0+len(cp); jets=[]; runs={}
for q in parts:
    for sg in (1,-1):
        p=q['p']*[sg,1,1]; nn=q['n']*[sg,1,1]; t=q['t'][:,::sg]; k=str(q['kind'])
        if k=='dark': uv=np.tile(duv,(len(p),1)); pt=np.zeros((len(p),2),'u1')
        else:
            c,s,l=WIN[k]; th=np.arctan2(np.abs(p[:,0]),np.abs(p[:,2]))*.13; z=p[:,1]; x0=(.10,1.28) if p[:,2].mean()>0 else (.10,1.30); uv=c+np.clip(np.c_[th-x0[0],-(z-x0[1])]/.17,-.5,.5)*s; pt=np.tile(np.array([main if k=='main' else acc,round(np.sqrt(l)*255)],'u1'),(len(p),1))
        nP.append(p); nN.append(nn); nUV.append(uv); nJ.append(np.tile(np.array([chest,0,0,0],'u1'),(len(p),1))); nW.append(np.tile(np.array([255,0,0,0],'u1'),(len(p),1))); nPt.append(pt); tris.append(t+base)
        if str(q['name'])!='bay': runs.setdefault((str(q['name']),sg),[]).append([int(base),len(p)])
        if 'axis' in q: f=np.array([sg,1,1]); jets.append(dict(name=str(q['name']),side=sg,on='chest',axis=np.round(q['axis']*f*sg,4).tolist(),pivot=np.round(q['pivot']*f,4).tolist(),normal=np.round(q['normal']*f,4).tolist(),noz=np.round(q['noz']*f,4).tolist(),width=round(float(q['width']),4),angle=round(float(q['angle']),3)))
        base+=len(p)
for x in jets: x['verts']=runs[(x['name'],x['side'])]
cat=lambda a,L,t:np.concatenate([a,*[np.asarray(x) for x in L]]).astype(t)
P2=cat(P,nP,'<f4'); nr=np.concatenate(nN); nr/=np.linalg.norm(nr,axis=1)[:,None]+1e-9; N2=np.concatenate([np.frombuffer(bv[1],'i1').reshape(-1,4),np.c_[np.round(nr*127),np.zeros(len(nr))].astype('i1')]); U2=np.concatenate([np.frombuffer(bv[2],'<u2').reshape(-1,2),np.round(np.clip(np.concatenate(nUV),0,1)*65535).astype('<u2')]); I=np.concatenate(tris).astype('<u4')
used=np.zeros(len(P2),bool); used[I.ravel()]=True; print('verts',N0,'->',len(P2),'tris',len(idx),'->',len(I),'unused',(~used).sum())
bv[0]=P2.tobytes(); bv[1]=N2.tobytes(); bv[2]=U2.tobytes(); bv[3]=cat(J,nJ,'u1').tobytes(); bv[4]=cat(W,nW,'u1').tobytes(); bv[5]=I.tobytes()
for i in range(5): j['accessors'][i]['count']=len(P2)
j['accessors'][0]['min']=P2.min(0).tolist(); j['accessors'][0]['max']=P2.max(0).tolist(); j['accessors'][5]['count']=I.size; out=b''
for v,d in zip(j['bufferViews'],bv): v['byteOffset']=len(out); v['byteLength']=len(d); out+=d+b'\0'*(-len(d)%4)
j['buffers'][0]['byteLength']=len(out); js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open('public/models/suit.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(out))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(out),b'BIN\0')+out)
open('public/models/suit-parts.bin.gz','wb').write(gzip.compress(np.concatenate([paint,*nPt]).astype('u1').tobytes(),9,mtime=0))
old=[x for x in json.load(open('src/jetplates.json')) if x['name'].startswith('calf')]
for x in old:
    if 'angle' not in x: pv,mi,ax=(np.array(x[k]) for k in('pivot','mid','axis')); d=mi-pv; d-=ax*(d@ax); d/=np.linalg.norm(d); nn=np.array(x['normal']); x.update(noz=np.round(pv+d*.016-nn*.002,4).tolist(),width=.05,angle=.8)
json.dump(old+jets,open('src/jetplates.json','w'),separators=(',',':'))
