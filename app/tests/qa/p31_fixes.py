import os
import pathlib, json, base64
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parents[2]/'index.html').as_uri()+'?canvas'
O=str(pathlib.Path(__file__).with_name('shots'))+'/'; pathlib.Path(O).mkdir(exist_ok=True)
def L(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {})); errs=[]
    m=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    m.on('pageerror',lambda e:errs.append(str(e))); m.on('console',lambda x: x.type=='error' and errs.append(x.text))
    m.goto(URL); m.wait_for_timeout(2500); m.click('#tNew'); m.click('#tStart'); m.wait_for_timeout(3500)
    E=m.evaluate
    E("()=>{let i=0;while(MPG.UI.dialogQueue&&i++<30)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
    data=E("""()=>{const keys=['p_f','p_m','p_cook'];const N=MPG.WALK_FRAMES;const c=document.createElement('canvas');c.width=3*N*76;c.height=keys.length*100;const g=c.getContext('2d');g.fillStyle='#9fd18a';g.fillRect(0,0,c.width,c.height);
      keys.forEach((k,r)=>{for(let d=0;d<3;d++)for(let f=0;f<N;f++){const cv=MPG.SpriteCanvases[`${k}_${d}_${f}`];if(cv)g.drawImage(cv,(d*N+f)*76,r*100);}});return c.toDataURL()}""")
    open(O+'s_sheet.png','wb').write(base64.b64decode(data.split(',')[1]))
    L('run btn visible', E("()=>{const r=document.getElementById('tRun');return !!r && getComputedStyle(r).display!=='none'}"))
    # joystick: drag to edge
    box=m.query_selector('#joyBase').bounding_box(); cx,cy=box['x']+box['width']/2, box['y']+box['height']/2
    E(f"()=>{{const b=document.getElementById('joyBase'); const ev=(t,x,y)=>b.dispatchEvent(new PointerEvent(t,{{pointerId:7,clientX:x,clientY:y,bubbles:true}})); ev('pointerdown',{cx},{cy}); ev('pointermove',{cx}+20,{cy}); window._half=MPG.Input.isSprinting(); ev('pointermove',{cx}+60,{cy}); window._full=MPG.Input.isSprinting(); window._cls=b.className;}}")
    m.wait_for_timeout(300); m.screenshot(path=O+'s_joyrun.png')
    L('half stick run?', E("()=>window._half"), 'full stick run?', E("()=>window._full"), E("()=>window._cls"))
    E(f"()=>{{const b=document.getElementById('joyBase'); b.dispatchEvent(new PointerEvent('pointerup',{{pointerId:7,bubbles:true}}))}}")
    L('after release run?', E("()=>MPG.Input.isSprinting()"))
    # toast dismiss
    E("()=>{MPG.UI.toast('ทดสอบ 1');MPG.UI.toast('ทดสอบ 2');MPG.UI.toast('ทดสอบ 3')}")
    L('toasts count (max 2)', E("()=>document.querySelectorAll('#toasts .toast').length"))
    m.tap('#toasts .toast'); m.wait_for_timeout(400)
    L('after tap', E("()=>document.querySelectorAll('#toasts .toast').length"))
    # hoe action
    E("()=>{const sc=MPG.Ctl.scene; sc.placePlayer(6,12,'out'); sc.player.face={x:0,y:1}; sc.player.dir=0; MPG.Ctl.selectTool(1);}")
    m.wait_for_timeout(500); m.tap('#tAct'); m.wait_for_timeout(110); m.screenshot(path=O+'s_hoe.png')
    L('tool sprite size', E("()=>MPG.Ctl.scene.children.list.filter(o=>o.texture&&/^tool_/.test(o.texture.key)).map(o=>[o.texture.key, Math.round(o.displayWidth), Math.round(o.displayHeight)])"), 'player h', E("()=>Math.round(MPG.Ctl.scene.player.displayHeight)"))
    # dog gone
    L('dog', E("()=>MPG.Ctl.scene.critters? !!MPG.Ctl.scene.critters.dog : 'no critters yet'"))
    # coop trough empty
    E("()=>{const s=MPG.Ctl.s; s.coop.trough=0; MPG.Ctl.scene.placePlayer(24,49,'coop'); MPG.Ctl.scene.refreshWorld();}"); m.wait_for_timeout(800); m.screenshot(path=O+'s_coop_empty.png')
    E("()=>{const s=MPG.Ctl.s; s.coop.trough=1; MPG.Ctl.scene.refreshWorld();}"); m.wait_for_timeout(300); m.screenshot(path=O+'s_coop_full.png')
    # signs
    E("()=>{MPG.Ctl.scene.placePlayer(40,9,'out')}"); m.wait_for_timeout(900); m.screenshot(path=O+'s_signs.png')
    # walk village to see stepping
    E("()=>{MPG.Ctl.scene.placePlayer(40,11,'out')}"); m.wait_for_timeout(300)
    E(f"()=>{{const b=document.getElementById('joyBase'); b.dispatchEvent(new PointerEvent('pointerdown',{{pointerId:8,clientX:{cx},clientY:{cy},bubbles:true}})); b.dispatchEvent(new PointerEvent('pointermove',{{pointerId:8,clientX:{cx}+28,clientY:{cy},bubbles:true}}))}}")
    fr=[]
    for i in range(10): m.wait_for_timeout(70); fr.append(E("()=>MPG.Ctl.scene.player.texture.key"))
    L('walk frames', fr)
    m.screenshot(path=O+'s_walking.png')
    b.close()
L('ERRS', errs)
