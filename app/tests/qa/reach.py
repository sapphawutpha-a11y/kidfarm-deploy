import pathlib, json, sys
import os
CH={"executable_path":os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[2]
URL=(ROOT/'index.html').as_uri()+'?canvas'
W=open(pathlib.Path(__file__).with_name('walker.js')).read()
# (name, standing tile)
SPOTS=[('far_west_beach',[3,32]),('back_east',[70,32]),('house_door_out',[5,5]),('bin_front',[7,5]),('granary_front',[9,9]),('coop_door',[13,5]),('pasture_gate_in',[20,7]),
 ('field',[6,12]),('pond_edge',[19,16]),('shop_door',[36,7]),('clinic_front',[43,8]),('smith_front',[49,8]),('restaurant_front',[36,18]),
 ('tent_front',[42,18]),('siamsi_front',[48,18]),('bridge_east',[57,11]),('fisher_spot',[57,19]),('forest_w1',[60,7]),('forest_w5',[61,20]),
 ('forest_w7',[70,16]),('forest_w9',[71,26]),('phosop_front',[66,25]),('mine_path',[72,5]),('beach',[30,32]),('beach_east',[70,32]),('far_west_beach',[3,32])]
with sync_playwright() as p:
    b=p.chromium.launch(**CH)
    pg=b.new_page(viewport={'width':1100,'height':700}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(600); pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(1500)
    pg.add_script_tag(content=W); pg.evaluate("()=>QA.clearUI()")
    pg.evaluate("()=>{MPG.Ctl.s.time.min=7*60}")
    r=pg.evaluate("()=>QA.walkTo(6,50)"); print('to house door', r)
    pg.wait_for_timeout(800)
    res={}
    for name,(x,y) in SPOTS:
        pg.evaluate("()=>{MPG.Ctl.s.time.min=8*60; MPG.Ctl.s.player.stamina=100}")
        r=pg.evaluate(f"()=>QA.walkTo({x},{y},60000)")
        res[name]=r; print(name, r, flush=True)
    b.close()
print('FAILED', [k for k,v in res.items() if not v.get('ok')]); print('ERR', errs)
