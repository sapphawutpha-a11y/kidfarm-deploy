# Browser smoke test for Phase 2 (Playwright). Run: python tests/smoke.py [out_dir]
import sys, pathlib, json
from playwright.sync_api import sync_playwright
import os
ROOT=pathlib.Path(__file__).resolve().parent.parent
URL=(ROOT/'index.html').as_uri()+'?canvas'
OUT=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'tests'/'shots'; OUT.mkdir(parents=True, exist_ok=True)
CHROME=os.environ.get('CHROME_PATH','/opt/pw-browsers/chromium-1228/chrome-linux64/chrome')
errors=[]
def J(pg, code): return pg.evaluate(code)
def clear(pg):
    pg.evaluate("()=>{let i=0; while(MPG.UI.dialogQueue && i++<50) MPG.UI.advanceDialog(); if(MPG.UI.modalOpen) MPG.UI.closeModal(); while(MPG.UI.dialogQueue && i++<100) MPG.UI.advanceDialog();}")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME) if os.path.exists(CHROME) else p.chromium.launch()
    pg=b.new_page(viewport={'width':1280,'height':760})
    pg.on('pageerror',lambda e:errors.append('pageerror: '+str(e)))
    pg.on('console',lambda m: m.type=='error' and errors.append('console: '+m.text))
    pg.goto(URL); pg.wait_for_timeout(800)
    pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(1500)
    for _ in range(5): pg.keyboard.press('Space'); pg.wait_for_timeout(120)
    # forest wild sprite
    J(pg,"()=>{const s=MPG.Ctl.s; s.time.min=8*60; s.wild=[{id:50,type:'hom',fav:'crop_morning_glory',spot:0},{id:51,type:'niao',fav:'ore',spot:1},{id:52,type:'berry',fav:'fish',spot:2}]; s.inv.crop_morning_glory=3; s.inv.ore_copper=2; s.inv.fish_nil=1; MPG.Ctl.scene.spirits.syncWild(); MPG.Ctl.scene.placePlayer(60,7,'out'); MPG.Ctl.scene.player.face={x:0,y:-1};}")
    pg.wait_for_timeout(600); pg.screenshot(path=str(OUT/'03_forest.png'))
    pg.keyboard.press('Space'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'04_wild_panel.png'))
    pg.click('[data-give]'); pg.wait_for_timeout(200)
    # befriend others via sim directly
    J(pg,"()=>{const C=MPG.Ctl,S=MPG.Sim,s=C.s; for (const id of [51,52]) {const w=s.wild.find(x=>x.id===id); const r=S.befriend(s,id,S.findFavItem(s,w.fav)); C.scene.spirits.create(r.sp,'follow',C.scene.player.x,C.scene.player.y);} C.scene.spirits.syncWild(); MPG.UI.refreshSquad();}")
    print('spirits', J(pg,"()=>MPG.Ctl.s.spirits.map(x=>x.type)"), 'followers', J(pg,"()=>MPG.Ctl.scene.spirits.followers().length"))
    # walk with followers
    pg.keyboard.down('ArrowDown'); pg.wait_for_timeout(900); pg.keyboard.up('ArrowDown'); pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT/'05_followers.png'))
    # fields: plant & throw hom
    J(pg,"""()=>{const C=MPG.Ctl,S=MPG.Sim,s=C.s; for(let x=3;x<=6;x++){S.till(s,x,14,true); s.inv.seed_morning_glory=10; S.plant(s,x,14,'morning_glory'); s.fields[x+',14'].watered=false;} s.fields['3,14'].crop.ripe=true; C.scene.placePlayer(5,12,'out'); C.scene.spirits.teleportFollowers(C.scene.player.x,C.scene.player.y); C.after();}""")
    pg.wait_for_timeout(400)
    J(pg,"()=>{const sc=MPG.Ctl.scene; sc.spirits.selType='hom'; sc.spirits.throwTo(5*16+8, 14*16+8); sc.spirits.selType='berry'; sc.spirits.throwTo(4*16+8,14*16+8);}")
    pg.wait_for_timeout(5500); pg.screenshot(path=str(OUT/'06_working.png'))
    print('fields', J(pg,"()=>Object.entries(MPG.Ctl.s.fields).map(([k,f])=>k+(f.watered?'W':'-')+(f.crop?(f.crop.ripe?'R':'g'):'x'))"), 'mg', J(pg,"()=>MPG.Ctl.s.inv.crop_morning_glory"), 'xp', J(pg,"()=>MPG.Ctl.s.spirits.map(x=>x.xp)"))
    clear(pg)
    # whistle
    pg.keyboard.press('KeyF'); pg.wait_for_timeout(300)
    print('after whistle followers', J(pg,"()=>MPG.Ctl.scene.spirits.followers().length"))
    clear(pg)
    # mouse click throw into pond (non-berry) and berry
    J(pg,"()=>{MPG.Ctl.scene.placePlayer(16,20,'out'); MPG.Ctl.scene.spirits.teleportFollowers(MPG.Ctl.scene.player.x,MPG.Ctl.scene.player.y); MPG.Ctl.scene.spirits.selType='berry'}")
    pg.wait_for_timeout(500)
    pg.mouse.click(640, 300); pg.wait_for_timeout(1200)
    print('modes', J(pg,"()=>[...MPG.Ctl.scene.spirits.ents.values()].map(e=>MPG.Ctl.s.spirits.find(x=>x.id===e.id).type+':'+e.mode)"))
    pg.screenshot(path=str(OUT/'07_pond.png'))
    pg.keyboard.press('KeyF'); pg.wait_for_timeout(300)
    clear(pg)
    # coop tasks
    J(pg,"()=>{const C=MPG.Ctl,s=C.s; s.nest.push({breed:'native',grade:'B',fertile:false}); C.scene.placePlayer(27,46,'coop'); C.scene.spirits.teleportFollowers(C.scene.player.x,C.scene.player.y); C.after(); C.scene.spirits.selType='hom';}")
    pg.wait_for_timeout(500)
    J(pg,"()=>MPG.Ctl.scene.spirits.throwTo(24*16, 44*16+10)")
    pg.wait_for_timeout(7000)
    print('coop: trough', J(pg,"()=>MPG.Ctl.s.coop.trough"), 'nest', J(pg,"()=>MPG.Ctl.s.nest.length"), 'eggs', J(pg,"()=>MPG.Sim.eggCount(MPG.Ctl.s)"))
    pg.screenshot(path=str(OUT/'08_coop.png'))
    pg.keyboard.press('KeyF'); pg.wait_for_timeout(300)
    clear(pg)
    # carry chicken
    J(pg,"()=>{const C=MPG.Ctl,s=C.s,c=s.chickens[0]; C.toolIdx=0; C.onChicken(c); C.onChicken(c);}")
    print('carrying', J(pg,"()=>MPG.Ctl.s.player.carrying"))
    J(pg,"()=>{MPG.Ctl.scene.placePlayer(14,24,'out'); MPG.Ctl.scene.player.face={x:0,y:1};}"); pg.wait_for_timeout(400)
    clear(pg); pg.screenshot(path=str(OUT/'09_carry.png'))
    pg.keyboard.press('Space'); pg.wait_for_timeout(200)
    print('placed', J(pg,"()=>{const c=MPG.Ctl.s.chickens[0];return [c.place,c.px,c.py,MPG.Ctl.s.player.carrying]}"))
    clear(pg)
    # mine
    J(pg,"()=>{MPG.Ctl.scene.placePlayer(72,5,'out'); MPG.Ctl.scene.player.face={x:0,y:-1}}"); pg.wait_for_timeout(300)
    pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(500); pg.keyboard.up('ArrowUp'); pg.wait_for_timeout(800)
    print('mine', J(pg,"()=>[MPG.Ctl.scene.room, MPG.Ctl.scene.mine && MPG.Ctl.scene.mine.rocks.length]"))
    pg.screenshot(path=str(OUT/'10_mine.png'))
    # throw niao at rocks
    J(pg,"()=>{const sc=MPG.Ctl.scene; sc.spirits.selType='niao'; const r=sc.mine.rocks[0]; sc.spirits.throwTo(r.x*16+8, r.y*16+20);}")
    pg.wait_for_timeout(5000)
    print('rocks left', J(pg,"()=>MPG.Ctl.scene.mine.rocks.length"), 'inv', J(pg,"()=>Object.entries(MPG.Ctl.s.inv).filter(([k])=>/ore|stone|gem/.test(k))"))
    # force chest + carry
    J(pg,"""()=>{const sc=MPG.Ctl.scene; sc.enterMine(4); if(!sc.mine.chest){const img=sc.add.image(56*16,50*16,'chest').setOrigin(0.5,1); const label=sc.add.text(img.x,img.y-20,'0/3',{fontSize:'8px'}).setOrigin(0.5); sc.mine.chest={img,label,done:false};} sc.placePlayer(55,48,'mine'); sc.spirits.whistle(); for(const e of sc.spirits.ents.values()){e.mode='follow';} sc.spirits.teleportFollowers(sc.player.x,sc.player.y);}""")
    pg.wait_for_timeout(300)
    J(pg,"()=>{const sc=MPG.Ctl.scene,ch=sc.mine.chest; for(const t of ['niao','hom','berry']){sc.spirits.selType=t; sc.spirits.throwTo(ch.img.x, ch.img.y-4);} }")
    pg.wait_for_timeout(1500); pg.screenshot(path=str(OUT/'11_chest.png'))
    pg.wait_for_timeout(5000)
    print('chest', J(pg,"()=>MPG.Ctl.scene.mine.chest? 'still':'delivered'"), 'money', J(pg,"()=>MPG.Ctl.s.player.money"))
    # break all rocks via hammer to find ladder
    J(pg,"()=>{const sc=MPG.Ctl.scene; while(sc.mine.rocks.length){sc.hitRock(sc.mine.rocks[0],99,false);} }")
    print('ladder', J(pg,"()=>MPG.Ctl.scene.mine.ladderPos"))
    J(pg,"()=>MPG.Ctl.scene.nextFloor()"); pg.wait_for_timeout(800)
    print('floor', J(pg,"()=>MPG.Ctl.scene.mine.floor"), 'deepest', J(pg,"()=>MPG.Ctl.s.mine.deepest"))
    pg.keyboard.press('Escape') ; pg.wait_for_timeout(100)
    clear(pg)
    # fishing minigame
    J(pg,"()=>{MPG.Ctl.scene.placePlayer(57,23,'out'); MPG.Ctl.scene.player.face={x:-1,y:0}; MPG.Ctl.toolIdx=7;}"); pg.wait_for_timeout(300)
    pg.keyboard.press('Space'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT/'12_fish_wait.png'))
    # auto-play: wait for bite, press, then press when in zone
    import time
    for i in range(400):
        st = J(pg,"()=>{const m=document.querySelector('#modal .fish'); if(!m) return 'none'; const msg=m.querySelector('[data-msg]').textContent; const z=m.querySelector('.fz'), n=m.querySelector('.fn'); return msg+'|'+z.style.left+'|'+z.style.width+'|'+n.style.left;}")
        if st=='none': break
        msg,zl,zw,nl=st.split('|')
        if 'กดเลย' in msg: pg.keyboard.press('Space')
        elif 'กดตอน' in msg and nl:
            z0=float(zl[:-1]); w=float(zw[:-1]); n=float(nl[:-1])
            if z0+1 < n < z0+w-1: pg.keyboard.press('Space'); pg.wait_for_timeout(60)
            if i==120: pg.screenshot(path=str(OUT/'13_fish_reel.png'))
        pg.wait_for_timeout(15)
    print('fish', J(pg,"()=>Object.entries(MPG.Ctl.s.inv).filter(([k])=>k.startsWith('fish_'))"), J(pg,"()=>MPG.Ctl.s.stats.fishCaught"))
    clear(pg)
    # NPC panel + talk + gift + kitchen + siamsi
    J(pg,"()=>{MPG.Ctl.s.time.min=11*60; MPG.Ctl.s.time.day=2;}"); pg.wait_for_timeout(200)
    J(pg,"()=>{MPG.Ctl.scene.npcs.reset(MPG.Ctl.s); MPG.Ctl.openNpc('vet')}"); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT/'14_npc.png'))
    pg.click('[data-a="talk"]'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'15_talk.png'))
    for _ in range(3): pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    J(pg,"()=>{const s=MPG.Ctl.s; MPG.Sim.addEgg(s,{breed:'native',grade:'C',fertile:false},4); MPG.Ctl.openKitchen();}"); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT/'16_kitchen.png'))
    pg.click('[data-k="khai_jiao"]'); pg.wait_for_timeout(200)
    print('dish', J(pg,"()=>MPG.Ctl.s.inv.dish_khai_jiao"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    J(pg,"()=>MPG.Ctl.service('smith')"); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'17_smith.png')); pg.keyboard.press('Escape')
    J(pg,"()=>MPG.Ctl.openSiamsi()"); pg.wait_for_timeout(200); pg.click('[data-go]'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT/'18_siamsi.png'))
    for _ in range(3): pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    J(pg,"()=>MPG.Ctl.openMenu('squad')"); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'19_menu_squad.png')); pg.keyboard.press('Escape')
    J(pg,"()=>MPG.Ctl.openMenu('friends')"); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'20_menu_friends.png')); pg.keyboard.press('Escape')
    clear(pg)
    # marriage flow
    J(pg,"()=>{const s=MPG.Ctl.s; s.inv.ring=1; s.npc.cook.aff=1000; MPG.Sim.propose(s,'cook');}")
    J(pg,"()=>MPG.Ctl.sleep(false)"); pg.wait_for_timeout(1300)
    pg.screenshot(path=str(OUT/'21_morning.png'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    for _ in range(6): pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    print('spouse', J(pg,"()=>MPG.Ctl.s.spouse"))
    J(pg,"()=>{MPG.Ctl.s.time.min=7*60;}"); pg.wait_for_timeout(1500)
    pg.screenshot(path=str(OUT/'22_house_spouse.png'))
    # save / continue
    J(pg,"()=>MPG.Ctl.save(true)"); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(800); pg.click('#tContinue'); pg.wait_for_timeout(1500)
    print('reload', J(pg,"()=>[MPG.Ctl.s.spouse, MPG.Ctl.s.spirits.length, MPG.Ctl.scene.spirits.ents.size]"))
    # mobile
    m=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    m.on('pageerror',lambda e:errors.append('mobile: '+str(e)))
    m.goto(URL); m.wait_for_timeout(800); m.click('#tNew'); m.click('#tStart'); m.wait_for_timeout(1500); m.evaluate("()=>{let i=0; while(MPG.UI.dialogQueue && i++<50) MPG.UI.advanceDialog(); const s=MPG.Ctl.s; s.spirits.push({id:9,type:'hom',stage:2,xp:120,happy:90},{id:10,type:'berry',stage:1,xp:40,happy:90}); MPG.Ctl.scene.spirits.sync(); for(const e of MPG.Ctl.scene.spirits.ents.values()) e.mode='follow';}")
    m.evaluate("()=>{MPG.Ctl.scene.placePlayer(9,11,'out'); MPG.UI.refreshHUD()}"); m.wait_for_timeout(500)
    m.screenshot(path=str(OUT/'23_mobile.png'))
    b.close()
print('ERRORS', json.dumps(errors, ensure_ascii=False, indent=1))
sys.exit(1 if errors else 0)
