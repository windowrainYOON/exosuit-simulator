import sys,os,time
sys.path.insert(0,'/home/claude/w')
from fr import page,grab
from playwright.sync_api import sync_playwright
os.makedirs('/home/claude/w/fq',exist_ok=True);N=int(26.55*24)
for attempt in range(6):
    todo=[i for i in range(N) if not os.path.exists(f'/home/claude/w/fq/{i:04d}.jpg')]
    if not todo:break
    try:
        with sync_playwright() as p:
            b,g=page(p);a=time.time()
            for n,i in enumerate(todo):
                g.evaluate('([t,n])=>window.film(t,n)',[i/24,4]);grab(g,f'/home/claude/w/fq/{i:04d}.jpg')
                if n%20==19:print(i,round((time.time()-a)/(n+1),2),'s/frame',flush=True)
            b.close()
    except Exception as e:print('again',str(e)[:200],flush=True)
print('DONE',flush=True)
