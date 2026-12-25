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
    pg.goto(URL,wait_until='domcontentloaded',timeout=120000); pg.wait_for_timeout(3000); pg.evaluate("()=>document.querySelector('#tNew').click()"); pg.wait_for_timeout(300); pg.evaluate("()=>document.querySelector('#tStart').click()"); pg.wait_for_timeout(3000)
    pg.add_script_tag(content=W); pg.evaluate("()=>QA.clearUI()")
    pg.evaluate("()=>{const s=MPG.Ctl.s;s.player.money=1e5;MPG.Sim.buyBarn(s);MPG.Sim.endDay(s);s.time.min=7*60;MPG.Ctl.scene.onNewDay();MPG.Ctl.after();MPG.Ctl.scene.placePlayer(26,12,'out')}")
    out={}
    for name,(x,y) in [('barn_front_in_pasture',[26,6]),('carpenter_front',[29,17]),('hayfield_gate',[27,21]),('hayfield_inside',[30,24]),('hayfield_far_corner',[32,28])]:
        pg.evaluate("()=>{MPG.Ctl.s.player.stamina=100}")
        out[name]=pg.evaluate(f"()=>QA.walkTo({x},{y},60000)"); print(name,out[name],flush=True)
    pg.evaluate("()=>QA.walkTo(26,6,60000)")
    pg.evaluate("()=>{const sc=MPG.Ctl.scene;sc.player.face={x:0,y:-1};sc.player.dir=1}")
    pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(900); pg.keyboard.up('ArrowUp'); pg.wait_for_timeout(900)
    room=pg.evaluate("()=>MPG.Ctl.scene.room"); print('enter barn ->',room)
    for name,(x,y) in [('barn_floor_left',[69,47]),('barn_floor_right',[76,48]),('barn_exit',[72,49])]:
        out[name]=pg.evaluate(f"()=>QA.walkTo({x},{y},60000)"); print(name,out[name],flush=True)
    pg.keyboard.down('ArrowDown'); pg.wait_for_timeout(900); pg.keyboard.up('ArrowDown'); pg.wait_for_timeout(900)
    room2=pg.evaluate("()=>MPG.Ctl.scene.room"); print('exit barn ->',room2)
    b.close()
print('FAILED',[k for k,v in out.items() if not v.get('ok')]+([] if room=='barn' and room2=='out' else ['door']),'ERR',errs)
