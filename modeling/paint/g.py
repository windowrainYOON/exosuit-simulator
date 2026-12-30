from dbg import *
import re
G={ # part: islands (right and left)
 'helm':[320],'crest':[411],'neck':[441,444,446,370,361,343,405,403,406,384],
 'chest':[152],'pec':[185,426],'pecin':[243,445],'chestside':[206,512],'rib':[186],
 'belly':[340,383,348,386,362,382,337,366],
 'collar':[227,461],'backup':[226,458,262,490],'backlow':[463,246,479,285],'spine':[392,391,390,389,388,432,359,434,321,433,332,430,342],
 'shoulder':[75,670],'shoulderpl':[73,717],'upper':[65,687],'upperfront':[70,711],'upperside':[67,722],'elbow':[63,716],'disc':[732,61,86,712,137,681,326,500,111,691,263,569],
 'fore':[16,726],'foretop':[53,715],'forepl':[56,730],
 'pelvis':[301,412],'hip':[208,480,264,518,248,516],'butt':[232,423,229,427,274,447,374],
 'thigh':[123,440],'thighfront':[149,562],'thighside':[119,682],'thighback':[168,529],
 'knee':[153,540,181,558],'shin':[106,499],'shinfront':[179,604],'calf':[125,244,530,657,117,686,170,584],
 'instep':[93,575],'toe':[90,568],'heel':[91,583,138,631]}
G['hand']=[r[0] for r in rows if cl[r[0]]==1 and (r[6].startswith('hand') or r[6].split('_')[0] in('thumb','index','middle','ring','pinky'))]
used={q:k for k,l in G.items() for q in l}
R={r[0]:r for r in rows}
# mirror completeness
for k,l in G.items():
    for q in l:
        c=np.array(R[q][7]); 
        if abs(c[0])>.02:
            m=min(R,key=lambda z:np.linalg.norm(np.array(R[z][7])*[-1,1,1]-c)+abs(R[z][1]-R[q][1])*.01)
            if used.get(m)!=k: print('mirror?',k,q,'->',m,used.get(m))
if __name__=='__main__':
    for r in rows:
        if cl[r[0]] in(1,2,3) and r[0] not in used and r[2]>9: print(r[0],'cl',cl[r[0]],'%.0f'%r[2],r[6],r[7],r[8],'n%d'%r[1])
