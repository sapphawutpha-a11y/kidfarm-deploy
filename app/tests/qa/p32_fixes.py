import os
import pathlib, json
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[2]; URL=(ROOT/'index.html').as_uri()+'?canvas'
W=open(ROOT/'tests/qa/walker.js').read(); O=str(pathlib.Path(__file__).with_name('shots'))+'/'; pathlib.Path(O).mkdir(exist_ok=True)
def L(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {})); errs=[]
    m=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    m.on('pageerror',lambda e:errs.append(str(e))); m.on('console',lambda x: x.type=='error' and errs.append(x.text))
    m.goto(URL); m.wait_for_timeout(2500); m.click('#tNew'); m.click('#tStart'); m.wait_for_timeout(3500)
    m.add_script_tag(content=W); E=m.evaluate
    E("()=>QA.clearUI()"); m.wait_for_timeout(300); m.screenshot(path=O+'u_house.png')
    def walk(x,y):
        r=E(f"()=>QA.walkTo({x},{y})"); 
        if not r.get('ok'): L('WALK FAIL',x,y,r)
    def push(dx,dy,ms=350):
        box=m.query_selector('#joyBase').bounding_box(); cx,cy=box['x']+box['width']/2,box['y']+box['height']/2
        E(f"()=>{{const b=document.getElementById('joyBase');const ev=(t,x,y)=>b.dispatchEvent(new PointerEvent(t,{{pointerId:5,clientX:x,clientY:y,bubbles:true}}));ev('pointerdown',{cx},{cy});ev('pointermove',{cx+dx*30},{cy+dy*30});}}")
        m.wait_for_timeout(ms); E("()=>document.getElementById('joyBase').dispatchEvent(new PointerEvent('pointerup',{pointerId:5,bubbles:true}))")
    # eggs: walk to coop, stand under nest, push up into wall, tap A
    E("()=>{MPG.Ctl.s.time.min=7*60}")
    walk(8,50); walk(7,51); m.wait_for_timeout(900); walk(13,5); m.wait_for_timeout(900)
    E("()=>{const s=MPG.Ctl.s; s.nest.push({breed:'native',grade:'B',fertile:false},{breed:'native',grade:'A',fertile:false}); MPG.Ctl.scene.refreshWorld(); MPG.Ctl.selectTool(0);}")
    walk(21,46); push(0,-1,500)
    L('player y in tile', E("()=>{const p=MPG.Ctl.scene.player;return [p.y, p.y-46*16, MPG.Ctl.scene.targetTile()]}"))
    m.tap('#tAct'); m.wait_for_timeout(300)
    L('eggs collected', E("()=>[MPG.Sim.eggCount(MPG.Ctl.s), MPG.Ctl.s.nest.length, MPG.Ctl.s.story.chapter]"))
    m.screenshot(path=O+'u_eggs.png'); E("()=>QA.clearUI()")
    # shop at 09:30
    E("()=>{MPG.Ctl.s.time.min=9*60+30}")
    walk(24,51); walk(24,52); m.wait_for_timeout(900); walk(36,7); push(0,-1,700); m.wait_for_timeout(900)
    L('room', E("()=>MPG.Ctl.scene.room"))
    walk(43,47); push(0,-1,500)
    L('shop dbg', E("()=>{const sc=MPG.Ctl.scene,p=sc.player;const t=sc.targetTile();return {pos:[p.x,p.y,Math.floor(p.x/16),Math.floor((p.y-3)/16)],face:p.face,t, it:sc.map.interact[t.tx+','+t.ty], npc:(sc.npcs.at(t.px,t.py)||{}).id, pha:sc.npcs.list.find(n=>n.id==='pha').img.x+','+sc.npcs.list.find(n=>n.id==='pha').img.y}}"))
    E('()=>QA.clearUI()'); m.wait_for_timeout(200); L('pre', E("()=>[MPG.UI.isBlocking(), MPG.UI.modalOpen, !!MPG.UI.dialogQueue, MPG.Input.actionQueued, MPG.Ctl.sleeping]")); m.tap('#tAct'); m.wait_for_timeout(50); L('post', E("()=>[MPG.Input.actionQueued, MPG.UI.modalOpen, !!MPG.UI.dialogQueue]")); m.wait_for_timeout(300); L('toasts', E("()=>QA.toasts()"), 'dlg', E("()=>document.querySelector('#dialog .text')?.textContent"))
    L('pha panel', E("()=>document.querySelector('#modal h2')?.textContent"), 'svc enabled', E("()=>{const b=document.querySelector('#modal [data-a=\"svc\"]');return b?!b.disabled:null}"))
    if E("()=>!!document.querySelector('#modal [data-a=\"svc\"]')"):
        m.tap('#modal [data-a="svc"]'); m.wait_for_timeout(300)
    L('shop open', E("()=>document.querySelector('#modal h2')?.textContent"), E("()=>document.querySelectorAll('#modal [data-buy]').length"))
    E("()=>QA.clearUI()")
    walk(41,46); push(1,0,400); m.tap('#tAct'); m.wait_for_timeout(300)
    L('side counter', E("()=>document.querySelector('#modal h2')?.textContent")); E("()=>QA.clearUI()")
    # joystick threshold
    box=m.query_selector('#joyBase').bounding_box(); cx,cy=box['x']+box['width']/2,box['y']+box['height']/2
    res=[]
    for f in (0.9,1.0,1.3,1.6):
        r=E(f"()=>{{const b=document.getElementById('joyBase');const ev=(t,x,y)=>b.dispatchEvent(new PointerEvent(t,{{pointerId:6,clientX:x,clientY:y,bubbles:true}}));ev('pointerdown',{cx},{cy});ev('pointermove',{cx}+42*{f},{cy});const s=MPG.Input.isSprinting();ev('pointerup',0,0);return s}}")
        res.append((f,r))
    L('run at radius x', res)
    # hub
    m.tap('#hHub'); m.wait_for_timeout(300); m.screenshot(path=O+'u_hub.png')
    L('hub items', E("()=>[...document.querySelectorAll('#hubPop button')].map(b=>b.id+':'+(b.querySelector('.hl')||{}).textContent)"))
    m.tap('#hBag'); m.wait_for_timeout(300); L('bag via hub', E("()=>document.querySelector('#modal h2')?.textContent"), 'hub closed', E("()=>document.getElementById('hubPop').classList.contains('hidden')"))
    E("()=>QA.clearUI()")
    E("()=>{MPG.Ctl.scene.placePlayer(8,12,'out')}"); m.wait_for_timeout(600)
    E("()=>MPG.UI.toast('ทดสอบแจ้งเตือน')"); m.wait_for_timeout(200); m.screenshot(path=O+'u_farm.png')
    L('marker visible (hand)', E("()=>MPG.Ctl.scene.targetMarker.visible"))
    E("()=>{MPG.Ctl.selectTool(1); const p=MPG.Ctl.scene.player; p.face={x:0,y:1};}"); m.wait_for_timeout(200)
    L('marker visible (hoe on field)', E("()=>MPG.Ctl.scene.targetMarker.visible"))
    b.close()
L('ERRS', errs)
