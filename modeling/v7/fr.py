import sys,base64,time,json
from playwright.sync_api import sync_playwright
def page(p,qs=''):
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page(viewport=dict(width=800,height=600));g.set_default_timeout(600000);g.on('console',lambda m:print('LOG',m.text[:600]) if m.type in('error','warning') and 'ReadPixels' not in m.text and '404' not in m.text else None);g.on('pageerror',lambda e:print('ERR',str(e)[:400]));g.goto('http://127.0.0.1:5199/exosuit-simulator/film.html'+qs);g.wait_for_function('window.go!==undefined');g.evaluate('()=>window.go');return b,g
def grab(g,f):d=g.evaluate("()=>document.getElementById('c').toDataURL('image/jpeg',.95)");open(f,'wb').write(base64.b64decode(d.split(',')[1]))
if __name__=='__main__':
    with sync_playwright() as p:
        b,g=page(p,sys.argv[3] if len(sys.argv)>3 else '')
        for i,t in enumerate(eval(sys.argv[1])):
            a=time.time();print(t,g.evaluate('([t,n])=>window.film(t,n)',[t,int(sys.argv[2])]),round(time.time()-a,1),flush=True);grab(g,f'/home/claude/w/F_{i}.jpg')
        b.close()
