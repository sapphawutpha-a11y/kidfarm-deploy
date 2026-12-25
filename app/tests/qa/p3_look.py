import os
import pathlib, json, sys
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parents[2]/'index.html').as_uri()+'?canvas'
OUT=pathlib.Path(__file__).with_name('shots'); OUT.mkdir(exist_ok=True); errs=[]
def L(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}))
    pg=b.new_page(viewport={'width':1280,'height':760})
    pg.on('pageerror',lambda e:errs.append('PE '+str(e)[:300])); pg.on('console',lambda m: m.type=='error' and errs.append(m.text[:200]))
    pg.goto(URL); pg.wait_for_timeout(2500); pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(3500)
    pg.evaluate("()=>{let i=0;while(MPG.UI.dialogQueue&&i++<30)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
    shots=sys.argv[1:] or ['house','farm','coop','shop','village','pond']
    P={'house':(8,48,'house'),'farm':(13,7,'out'),'coop':(25,48,'coop'),'shop':(40,46,'shop'),'village':(40,12,'out'),'pond':(20,16,'out'),'forest':(62,9,'out'),'beach':(30,32,'out')}
    for n in shots:
        x,y,r=P[n]; pg.evaluate(f"()=>{{MPG.Ctl.s.time.min=10*60; MPG.Ctl.scene.placePlayer({x},{y},'{r}')}}"); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(OUT/f'{n}.png'))
    b.close()
L('ERRS', errs[:10])
