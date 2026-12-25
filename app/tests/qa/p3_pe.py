import os
import pathlib
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parents[2]/'index.html').as_uri()+'?canvas'
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}))
    for vp,mob in [({'width':1280,'height':760},False),({'width':390,'height':844},True)]:
        pg=b.new_page(viewport=vp,has_touch=mob,is_mobile=mob)
        pg.goto(URL); pg.wait_for_timeout(2500); pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(3500)
        pg.evaluate("()=>{let i=0;while(MPG.UI.dialogQueue&&i++<30)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
        print(vp['width'], pg.evaluate("""()=>['hBag','hFarm','hBook','hMenu'].map(id=>{const e=document.getElementById(id); if(!e) return id+':none'; const r=e.getBoundingClientRect(); const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return id+':'+(e.contains(top)?'OK':'BLOCKED by '+(top&&(top.id||top.tagName)))+' pe='+getComputedStyle(e).pointerEvents+' parentpe='+getComputedStyle(e.parentNode).pointerEvents})"""))
        pg.close()
    b.close()
