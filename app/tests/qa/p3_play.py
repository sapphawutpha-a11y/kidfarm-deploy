import os
import pathlib, json
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parents[2]/'index.html').as_uri()+'?canvas'
OUT=pathlib.Path(__file__).with_name('shots'); OUT.mkdir(exist_ok=True); errs=[]
def L(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}))
    pg=b.new_page(viewport={'width':1280,'height':760})
    pg.on('pageerror',lambda e:errs.append('PE '+str(e)[:300])); pg.on('console',lambda m: m.type=='error' and errs.append(m.text[:200]))
    pg.goto(URL); pg.wait_for_timeout(2500); pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(3500)
    E=lambda c: pg.evaluate(c)
    clr="()=>{let i=0;while(MPG.UI.dialogQueue&&i++<30)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}"
    E(clr)
    L('hud buttons', E("()=>['hQuest','hDeco','hAlbum'].map(i=>!!document.getElementById(i))"), 'badge', E("()=>document.getElementById('hQuestN').textContent"))
    # quests board (moved to bell in 4.5)
    pg.click('#hBell'); pg.click('#notifPop [data-open-quests]'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'p_quests.png'))
    L('quests', E("()=>document.querySelectorAll('#modal .row').length")); E(clr)
    # deliver quest at NPC: force a vet quest and give eggs
    E("()=>{const s=MPG.Ctl.s; s.p3.quests=[{id:9,npc:'pha',cat:'eggB',qty:2,money:200,aff:40,done:false}]; MPG.Sim.addEgg(s,{breed:'native',grade:'B',fertile:false},2); s.time.min=10*60; MPG.Ctl.scene.placePlayer(43,47,'shop'); const pl=MPG.Ctl.scene.player; pl.face={x:0,y:-1}; pl.dir=1;}")
    pg.wait_for_timeout(400); pg.keyboard.press('Space'); pg.wait_for_timeout(300)
    btn=pg.query_selector('#modal .btnrow .btn.mint'); L('deliver btn', btn.inner_text() if btn else None)
    pg.screenshot(path=str(OUT/'p_npc_quest.png'))
    if btn: btn.click(); pg.wait_for_timeout(300)
    L('quest done', E("()=>[MPG.Ctl.s.p3.quests[0].done, MPG.Ctl.s.player.money, MPG.Ctl.s.npc.pha.aff]")); E(clr)
    # race
    E("()=>{MPG.Ctl.s.player.money=3000; MPG.Ctl.scene.placePlayer(36,25,'out'); const pl=MPG.Ctl.scene.player; pl.face={x:0,y:-1};}")
    pg.wait_for_timeout(400); pg.keyboard.press('Space'); pg.wait_for_timeout(300)
    L('race panel', E("()=>document.querySelector('#modal h2')?.textContent"))
    pg.screenshot(path=str(OUT/'p_race_pick.png'))
    pg.click('#modal [data-go]'); pg.wait_for_timeout(2600)
    hits=0
    for i in range(500):
        st=E("()=>{const z=document.querySelector('.cheerbar .fz'),n=document.querySelector('.cheerbar .fn'),m=document.querySelector('.race-msg'); if(!z) return null; return [parseFloat(z.style.left),parseFloat(z.style.width),parseFloat(n.style.left||'0'),m.textContent, !!document.querySelector('[data-again]')]}")
        if st is None or st[4]: break
        if st[0]+2<st[2]<st[0]+st[1]-2: pg.keyboard.press('Space'); hits+=1; pg.wait_for_timeout(260)
        if i==60: pg.screenshot(path=str(OUT/'p_race_run.png'))
        pg.wait_for_timeout(12)
    pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'p_race_end.png'))
    L('race result', E("()=>document.querySelector('.race-msg')?.textContent"), 'cheers', hits, 'money', E("()=>MPG.Ctl.s.player.money"))
    E(clr)
    # deco
    E("()=>{MPG.Ctl.s.player.money=5000; MPG.Ctl.scene.placePlayer(14,9,'out'); const pl=MPG.Ctl.scene.player; pl.face={x:1,y:0}; pl.dir=2}")
    pg.evaluate("()=>MPG.Ctl.openDeco()"); pg.wait_for_timeout(300)
    pg.click('#modal [data-buy="deco_sakura"]'); pg.wait_for_timeout(200); pg.click('#modal [data-buy="deco_flower"]'); pg.wait_for_timeout(200)
    pg.screenshot(path=str(OUT/'p_deco_panel.png'))
    pg.click('#modal [data-place="deco_sakura"]'); pg.wait_for_timeout(300)
    pg.keyboard.press('Space'); pg.wait_for_timeout(300)
    L('deco placed', E("()=>JSON.stringify(MPG.Ctl.s.p3.deco)"), E("()=>MPG.Ctl.decoMode"))
    E("()=>{const pl=MPG.Ctl.scene.player; pl.face={x:0,y:1}; pl.dir=0}")
    pg.evaluate("()=>MPG.Ctl.openDeco()"); pg.wait_for_timeout(200); pg.click('#modal [data-place="deco_flower"]'); pg.wait_for_timeout(200); pg.keyboard.press('Space'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT/'p_deco_world.png'))
    # collide with deco
    L('deco solid', E("()=>{const d=MPG.Ctl.s.p3.deco[0];return d?MPG.Ctl.scene.map.solid[d.y][d.x]:null}"))
    # store mode
    pg.evaluate("()=>MPG.Ctl.openDeco()"); pg.wait_for_timeout(200); pg.click('#modal [data-store]'); pg.wait_for_timeout(200); pg.keyboard.press('Space'); pg.wait_for_timeout(200)
    L('after store', E("()=>JSON.stringify(MPG.Ctl.s.p3.deco)"), E("()=>MPG.Sim.invCount(MPG.Ctl.s,'deco_flower')"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(150); L('esc cancels deco', E("()=>MPG.Ctl.decoMode"), E("()=>MPG.UI.modalOpen"))
    E(clr)
    # critters & chatter
    E("()=>{MPG.Ctl.s.time.min=9*60; MPG.Ctl.scene.placePlayer(9,10,'out')}"); pg.wait_for_timeout(1500)
    L('critters', E("()=>{const c=MPG.Ctl.scene.critters;return c?[c.butterflies.length,c.birds.length,!!c.cat,!!c.dog, c.butterflies.filter(b=>b.visible).length]:null}"))
    pg.screenshot(path=str(OUT/'p_critters.png'))
    cat=E("()=>{const c=MPG.Ctl.scene.critters.cat;return [Math.floor(c.x/16),Math.floor((c.y-6)/16)]}")
    E(f"()=>{{const sc=MPG.Ctl.scene; sc.player.x={cat[0]}*16+8-16; sc.player.y={cat[1]}*16+18; sc.player.face={{x:1,y:0}}; const c=sc.critters.cat; c.x=sc.player.x+12; c.y=sc.player.y; c.tx=c.x; c.ty=c.y; sc.critters.cat.wait=99;}}")
    pg.wait_for_timeout(200); pg.keyboard.press('Space'); pg.wait_for_timeout(200); L('pet toast', E("()=>[...document.querySelectorAll('.toast')].map(x=>x.textContent).slice(-1)"))
    # chatter: put vet & cook together near player
    E("()=>{const sc=MPG.Ctl.scene; const v=sc.npcs.list.find(n=>n.id==='vet'), c=sc.npcs.list.find(n=>n.id==='cook'); sc.placePlayer(40,12,'out'); for(const [n,x] of [[v,39],[c,41]]){n.img.setPosition(x*16+8,10*16+14); n.hidden=false; n.img.setVisible(true);} sc.chatT=0; sc.chatCool={}; MPG.Ctl.s.time.min=18*60;}")
    pg.wait_for_timeout(1200); pg.screenshot(path=str(OUT/'p_chatter.png'))
    L('speech bubbles', E("()=>MPG.Ctl.scene.children.list.filter(o=>o.type==='Text'&&o.depth===146500).map(o=>o.text)"))
    # juice: hammer rock in mine
    E("()=>{const sc=MPG.Ctl.scene; sc.placePlayer(72,5,'out'); sc.enterMine(1); sc.placePlayer(51,45,'mine'); const r=sc.mine.rocks[0]; window._r=r; const res=sc.hitRock(r,99,false); window._hs=sc.hitStopUntil>sc.time.now;}")
    L('hitstop', E("()=>window._hs"))
    # album
    E("()=>{MPG.Ctl.openCompendium()}"); pg.wait_for_timeout(400); pg.screenshot(path=str(OUT/'p_album.png'))
    L('album items', E("()=>document.querySelectorAll('#modal [data-cid],#modal .comp-card,#modal .comp-item,#modal button').length"))
    b.close()
L('ERRS', json.dumps(errs[:20], ensure_ascii=False))
