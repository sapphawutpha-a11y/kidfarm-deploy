"""KidFarm 4.18 playtest (Chromium, 844x390 landscape phone size).
Covers: house layout, TV deco tab, toasts, sell-list scroll, coop (feed / pet / hold / put / nest / walk limit),
white rooster art, field (till / plant / water), fishing, mine, cows & sheep, bicycle, 7 days of sleep.
Run:  python tests/qa/p418_play.py   (env CHROME=/path/to/chrome optional)"""
import os, sys, time, json, glob
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'tests' / 'qa' / 'shots418'; SHOTS.mkdir(exist_ok=True)
CH = os.environ.get('CHROME') or next(iter(glob.glob('/opt/pw-browsers/chromium-*/chrome-linux64/chrome')), None)
res = []
def check(n, c, info=''):
    res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else info, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=2, has_touch=True)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebGL' not in m.text else None)
    pg.goto((ROOT / 'index.html').as_uri() + '?canvas')
    pg.wait_for_function("window.MPG && document.querySelector('#tNew')", timeout=60000)
    pg.evaluate("document.querySelector('#tNew').click()"); time.sleep(0.4)
    pg.evaluate("document.querySelector('#tStart') && document.querySelector('#tStart').click()")
    pg.wait_for_function("MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready", timeout=60000); time.sleep(1)
    E = pg.evaluate
    def clear(): E("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
    def shot(n): pg.screenshot(path=str(SHOTS / (n + '.png')))
    def tool(name): E(f"()=>MPG.Ctl.selectTool(MPG.Ctl.TOOLS.indexOf('{name}'))")
    def use(tx, ty, fx, fy, room):
        px, py = tx * 16 + 8 - fx * 16, (ty - fy) * 16 + 12
        E(f"()=>{{const sc=MPG.Ctl.scene;sc.placePlayer({tx - fx},{ty - fy},'{room}');sc.player.x={px};sc.player.y={py};sc.player.face={{x:{fx},y:{fy}}};sc.doAction(sc.targetTile())}}"); time.sleep(0.25)
    def last_toast(): return E("()=>{const t=document.querySelector('#toasts .toast:last-child');return t?t.className+' | '+t.textContent:''}")
    clear()
    E("()=>{MPG.Ctl.s.time.min=9*60; MPG.Ctl.s.player.money=200000;}")
    check('version 4.18 or later', E("()=>MPG.VERSION").startswith(('Phase 4.1', 'Phase 4.2')))

    # ---------- house
    E("()=>{const o=MPG.Sim.ensureP42(MPG.Ctl.s).owned;for(const id of ['tv','fridge','rug','lamp','fan','aquarium','radio','cookware','rice_cooker','bicycle'])o[id]=true;MPG.Ctl.scene.refreshProps42();MPG.Ctl.scene.placePlayer(7,48,'house')}"); time.sleep(0.6); shot('house')
    lay = E("""()=>{const p=MPG.Ctl.scene.p42,TS=16,o={};for(const [k,im] of Object.entries({tv:p.tv,...p.deco}))if(im&&im.visible)o[k]=[+(im.x/TS).toFixed(2),+((im.y)/TS).toFixed(2)];return o}""")
    check('house: decorations stand inside the house picture (4.23 v3 house: rows 104..111)', all(2 <= v[0] <= 18 and 104 <= v[1] <= 111.05 for v in lay.values()), lay)
    check('house: deco box hidden, no decobox tile', E("()=>!MPG.Ctl.scene.houseProps41.decobox.visible && !Object.values(MPG.Ctl.scene.map.interact).some(o=>o.type==='decobox')"))
    use(4, 49, -1, 0, 'house')
    check('TV opens with 2 tabs', E("()=>MPG.UI.modalOpen && document.querySelectorAll('#modal [data-tv418]').length===2"))
    E("()=>document.querySelector('#modal [data-tv418=\"deco\"]').click()"); time.sleep(0.3)
    check('TV deco tab shows decoration shop', E("()=>MPG.UI.modalOpen && !!document.querySelector('#modal [data-buy]') && !!document.querySelector('#modal [data-tv418=\"tv\"]')"))
    E("()=>document.querySelector('#modal [data-buy]').click()"); time.sleep(0.3)
    check('buying a deco keeps the TV tabs', E("()=>!!document.querySelector('#modal [data-tv418]')"))
    clear()

    # ---------- sell list keeps scroll position
    E("""()=>{const s=MPG.Ctl.s;for(const k of Object.keys(MPG.FISH||{}).slice(0,12))s.inv['fish_'+k]=3;for(const k of ['crop_corn','crop_pumpkin','crop_morning_glory'])s.inv[k]=(s.inv[k]||0)+4;MPG.Ctl.openShip()}"""); time.sleep(0.3)
    sc0 = E("()=>{const b=document.querySelector('#modal .panel .body');b.scrollTop=b.scrollHeight;return b.scrollTop}")
    E("()=>{const bs=[...document.querySelectorAll('#modal [data-one]')];bs[bs.length-1].click()}"); time.sleep(0.2)
    sc1 = E("()=>document.querySelector('#modal .panel .body').scrollTop")
    check('sell list keeps scroll after selling', sc0 > 50 and abs(sc1 - sc0) < 80, (sc0, sc1))
    E("()=>{const st=[...document.querySelectorAll('#modal [data-star]')];st[st.length-1].click()}"); time.sleep(0.2)
    sc2 = E("()=>document.querySelector('#modal .panel .body').scrollTop")
    check('sell list keeps scroll after starring', abs(sc2 - sc0) < 120, (sc0, sc2))
    clear()

    # ---------- coop
    E("""()=>{const s=MPG.Ctl.s,b=s.chickens[0];const add=(br,sex,st,age,x,y)=>{const c=JSON.parse(JSON.stringify(b));c.id=Math.max(...s.chickens.map(c=>c.id))+1;c.name=br+sex;c.breed=br;c.sex=sex;c.stage=st;c.ageDays=age;c.place='coop';c.px=x*16;c.py=y*16;c.pettedToday=false;s.chickens.push(c);};
      add('leghorn','rooster','adult',40,21.5,49.5);add('silkie','rooster','chick',99,22.2,50.3);add('leghorn','hen','adult',40,27,48);
      const sc=MPG.Ctl.scene;sc.rebuildChickens();sc.refreshWorld();sc.placePlayer(21,51,'coop')}"""); time.sleep(0.8); shot('coop_white_roosters')
    a = E("""()=>{const sc=MPG.Ctl.scene;const f=k=>{const im=sc.textures.get(k).getSourceImage(),c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let n=0,o=0,L=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>=110){n++;if(d[i+3]>=250)o++;L+=d[i]+d[i+1]+d[i+2];}return [o/n,L/n/3]};const w=f('roo_leghorn_0'),nat=f('roo_native_0');return w[0]>=nat[0]-0.01 && w[1]>170 ? 1 : JSON.stringify([w,nat])}""")
    check('white rooster: as opaque as the brown one and actually white', a == 1, a)
    tool('feed'); before = E("()=>JSON.stringify(MPG.Ctl.s.trough||MPG.Ctl.s.coop||{})")
    use(23, 48, -1, 0, 'coop'); t1 = last_toast()
    check('feed trough', 'bad' not in t1 and E("()=>JSON.stringify(MPG.Ctl.s.trough||MPG.Ctl.s.coop||{})") != before, t1)
    # pet + hold + put
    tool('hand')
    E("()=>{const s=MPG.Ctl.s,c=s.chickens[0];c.place='coop';c.px=25*16+8;c.py=48*16+10;c.pettedToday=false;MPG.Ctl.scene.rebuildChickens();MPG.Ctl.scene.refreshWorld();}"); time.sleep(0.3)
    face = "()=>{const sc=MPG.Ctl.scene,c=MPG.Ctl.s.chickens[0],sp=sc.chickenSprites.get(c.id);sc.player.x=sp.x-12;sc.player.y=sp.y+1;sc.player.face={x:1,y:0};sc.player.dir=2;}"
    E("()=>MPG.Ctl.scene.placePlayer(24,48,'coop')"); E(face); time.sleep(0.25); E(face)
    lbl = E("()=>document.querySelector('#tAct span').textContent")
    check('action button says pet (ลูบ)', lbl in ('ลูบ', 'Pet'), lbl)
    E(face); E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
    if E("()=>MPG.UI.modalOpen"): E("()=>MPG.Ctl.fishPress&&MPG.Ctl.fishPress()"); time.sleep(0.3)
    check('chicken petted', E("()=>MPG.Ctl.s.chickens[0].pettedToday"), last_toast())
    clear(); E(face); E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
    if E("()=>MPG.UI.modalOpen"): E("()=>MPG.Ctl.fishPress&&MPG.Ctl.fishPress()"); time.sleep(0.3)
    clear(); time.sleep(0.3)
    carrying = E("()=>!!MPG.Ctl.s.player.carrying")
    check('chicken held', carrying, last_toast())
    check('action button says put (วาง)', E("()=>document.querySelector('#tAct span').textContent") in ('วาง', 'Put'))
    cy = E("()=>MPG.Ctl.scene.player.y - MPG.Ctl.scene.carryImg.y")
    check('held chicken at chest level (not above head)', 4 <= cy <= 9, cy)
    shot('coop_carry')
    E("()=>{const sc=MPG.Ctl.scene;sc.player.x=25*16+8;sc.player.y=48*16+12;for(const f of [{x:0,y:1},{x:1,y:0},{x:-1,y:0},{x:0,y:-1}]){if(!MPG.Ctl.s.player.carrying)break;sc.player.face=f;sc.doAction(sc.targetTile())}}"); time.sleep(0.3)
    check('chicken put down', E("()=>!MPG.Ctl.s.player.carrying"), last_toast())
    tb = E("()=>{const r=document.querySelector('#toasts').getBoundingClientRect();return [r.right, r.top, innerWidth]}")
    check('toasts sit top-right', tb[1] < 70 and tb[0] > tb[2] * 0.6, tb)
    # walk up under the nests
    clear(); E("()=>MPG.Ctl.scene.placePlayer(22,48,'coop')")
    pg.keyboard.down('ArrowUp'); time.sleep(1.4); pg.keyboard.up('ArrowUp')
    fy = E("()=>MPG.Ctl.scene.player.y/16")
    check('coop: walking up toward the nest boxes stops at the map wall (4.22: extra feet rule removed, no getting stuck)', 46.0 <= fy < 46.9, fy)
    shot('coop_nest_limit')
    E("()=>{MPG.Ctl.s.nest=MPG.Ctl.s.nest||[];MPG.Ctl.s.nest.push({grade:'C',breed:'native'})}")
    tt = E("()=>{const sc=MPG.Ctl.scene;sc.player.x=22*16+8;sc.player.y=46.8*16+0.5;sc.player.face={x:0,y:-1};const t=sc.targetTile();return [t.tx,t.ty,(sc.map.interact[t.tx+','+t.ty]||{}).type]}")
    E("()=>MPG.Ctl.onObject({type:'nest',i:0})"); time.sleep(0.2); clear()
    check('nest still targeted from the limit line and eggs collect', tt[2] == 'nest' and E("()=>(MPG.Ctl.s.nest||[]).length===0"), (tt, last_toast()))
    # ---------- field
    clear(); E("()=>{MPG.Ctl.s.player.stamina=100}")
    tool('hoe'); use(5, 13, 0, 1, 'out')
    tool('seed'); use(5, 13, 0, 1, 'out')
    tool('can'); use(5, 13, 0, 1, 'out')
    fs = E("()=>JSON.stringify((MPG.Ctl.s.fields||{})['5,13']||(MPG.Ctl.s.field&&MPG.Ctl.s.field['5,13'])||null)")
    check('field: tilled, planted, watered', fs and 'null' not in fs and ('water' in fs or 'wet' in fs), fs)

    # ---------- fishing
    clear(); tool('rod')
    spot = E("""()=>{const m=MPG.Ctl.scene.map;for(let y=1;y<39;y++)for(let x=1;x<79;x++){if(!(m.water[y]&&m.water[y][x]))continue;for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){const px=x+dx,py=y+dy;if(m.water[py]&&m.water[py][px])continue;if(!m.solid[py][px])return [x,y,-dx,-dy];}}return null}""")
    if spot:
        use(spot[0], spot[1], spot[2], spot[3], 'out'); time.sleep(0.5)
        check('fishing starts at water', E("()=>!!(MPG.Ctl.fishing||MPG.Ctl.scene.fishVis||MPG.UI.modalOpen)"), last_toast())
        clear()
    E("()=>{MPG.UI.closeModal();MPG.Ctl.showFishCatchModal&&MPG.Ctl.showFishCatchModal('nil',false)}"); time.sleep(0.3)
    check('fish catch card', E("()=>MPG.UI.modalOpen")); clear()

    # ---------- mine
    tool('hammer')
    E("()=>{const sc=MPG.Ctl.scene;sc._liftAsked=true;sc.placePlayer(51,45,'mine');sc.enterMine(1)}"); time.sleep(1.2); clear()
    rk = E("()=>{const sc=MPG.Ctl.scene;return sc.mine&&sc.mine.rocks.length?[sc.mine.rocks[0].x,sc.mine.rocks[0].y]:null}")
    if rk:
        n0 = E("()=>MPG.Ctl.scene.mine.rocks.length")
        for _ in range(8):
            if not E(f"()=>!!MPG.Ctl.scene.rockAt({rk[0]},{rk[1]})"): break
            E(f"()=>{{const sc=MPG.Ctl.scene,[x,y]=[{rk[0]},{rk[1]}];const w=[[0,1],[1,0],[-1,0],[0,-1]].find(([dx,dy])=>!sc.map.solid[y+dy][x+dx]&&!sc.isRockAt(x+dx,y+dy))||[0,1];sc.player.x=(x+w[0])*16+8;sc.player.y=(y+w[1])*16+12;sc.player.face={{x:-w[0],y:-w[1]}};MPG.Ctl.s.player.stamina=100;sc.doAction(sc.targetTile())}}"); time.sleep(0.35); clear()
        check('mine: rock breaks with hammer', E("()=>MPG.Ctl.scene.mine.rocks.length") < n0, last_toast())
    shot('mine'); E("()=>MPG.Ctl.scene.exitMine()"); time.sleep(0.6); clear()

    # ---------- cows & sheep
    ok = E("""()=>{const s=MPG.Ctl.s;try{MPG.Sim.ensureP4(s).built=true;MPG.Sim.addAnimal(s,'cow');MPG.Sim.addAnimal(s,'sheep');MPG.Sim.ensureP4(s).hay=20;MPG.Ctl.scene.refreshWorld();return MPG.Sim.aliveAnimals(s).length}catch(e){return 'ERR '+e.message}}""")
    check('cow + sheep added', ok == 2, ok)
    E("()=>MPG.Ctl.scene.placePlayer(72,47,'barn')"); time.sleep(0.6); shot('barn')
    tool('hand'); use(69, 45, 0, -1, 'barn'); t3 = last_toast()
    check('barn trough filled from hay', 'bad' not in t3, t3)
    E("""()=>{const s=MPG.Ctl.s,r=MPG.Sim.ensureP4(s);r.tools.pail=true;r.tools.shears=true;for(const a of MPG.Sim.aliveAnimals(s)){a.stage='adult';a.ready=true;a.pettedToday=false;}MPG.Ctl.scene.refreshWorld()}"""); time.sleep(0.4)
    got = []
    for kind in ('cow', 'sheep'):
        fa = "()=>{const sc=MPG.Ctl.scene,a=MPG.Sim.aliveAnimals(MPG.Ctl.s).find(x=>x.kind==='%s'),sp=[...sc.animal40.values()].find(v=>v.aid===a.id);if(sc.roomOf(sp.x,sp.y)!==sc.room)sc.placePlayer(Math.floor(sp.x/16),Math.floor(sp.y/16),sc.roomOf(sp.x,sp.y)||'out');sc.player.x=sp.x-14;sc.player.y=sp.y+1;sc.player.face={x:1,y:0};sc.player.dir=2;let t=sc.targetTile();if(sc.map.interact[t.tx+','+t.ty]){sc.player.x=sp.x+14;sc.player.face={x:-1,y:0};t=sc.targetTile();}if(sc.map.interact[t.tx+','+t.ty]){sp.x=sp.tx=sc.player.x+(sc.player.face.x*14);}return [sp.x,sp.y]}" % kind
        E(fa); time.sleep(0.25); E(fa)
        lab = E("()=>document.querySelector('#tAct span').textContent")
        E(fa); E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
        # 4.19: no animal window any more; the primary button milks / shears first, then pets
        okp = not E("()=>MPG.UI.modalOpen"); time.sleep(0.2); clear()
        E(fa); E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
        okh = E("()=>MPG.Sim.aliveAnimals(MPG.Ctl.s).filter(a=>a.pettedToday).length>0"); time.sleep(0.4)
        got.append((kind, lab, okp, okh, last_toast())); clear()
    inv = E("()=>MPG.Sim.allItems(MPG.Ctl.s).filter(([k])=>/^(milk|wool)/.test(k)).map(([k,v])=>k+':'+v).join(',') + ' chest:' + JSON.stringify(Object.keys((MPG.Ctl.s.p34||{}).chest||{}).filter(k=>/^(milk|wool)/.test(k)))")
    check('cow & sheep: button label, pet, milk & shear', all(g[2] and g[3] and g[1] in ('ลูบ', 'Pet', 'รีดนม', 'ตัดขน') for g in got) and 'milk' in inv and 'wool' in inv, (got, inv))
    check('fridge: milk stays in the bag even when the bag is full', 'milk_C:1' in inv.split(' chest:')[0], inv)

    # ---------- bicycle
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(8,9,'out');sc.ridingBike42=true;sc.refreshProps42()}"); clear()
    pg.keyboard.down('ArrowRight'); time.sleep(0.6); pg.screenshot(path=str(SHOTS / 'bike_side.png')); pg.keyboard.up('ArrowRight')
    bk = E("()=>{const sc=MPG.Ctl.scene,b=sc.playerBike42,p=sc.player;const a=sc._rideArt418;return {art:!!(a&&a.visible&&!p.visible),artKey:a&&a.texture.key,vis:b.visible,front:b.depth>p.depth,w:+b.displayWidth.toFixed(1),shadow:sc.bikeParts418.shadow.visible,crop:!!p.isCropped}}")
    check('bike: rider+bike art (or fallback: bike in front, proportional, rider seated) with shadow', bk['shadow'] and (bk['art'] or (bk['vis'] and bk['front'] and 19 <= bk['w'] <= 23 and bk['crop'])), bk)
    pg.keyboard.down('ArrowDown'); time.sleep(0.5); pg.screenshot(path=str(SHOTS / 'bike_front.png')); pg.keyboard.up('ArrowDown')
    E("()=>{const sc=MPG.Ctl.scene;sc.ridingBike42=false;sc.refreshProps42()}"); time.sleep(0.2)
    check('bike: rider restored after getting off', E("()=>!MPG.Ctl.scene.player.isCropped && MPG.Ctl.scene.player.visible"))

    # ---------- 7 days
    bad = []
    for d in range(7):
        E("()=>{MPG.UI.closeModal();MPG.Ctl.s.player.stamina=100}")
        try:
            E("()=>{const C=MPG.Ctl;if(C.sleep)C.sleep();}"); time.sleep(1.6); clear()
        except Exception as e: bad.append(str(e)[:120])
        st = E("()=>{const s=MPG.Ctl.s;return {day:s.time.day,money:s.player.money,ch:s.chickens.filter(c=>c.alive!==false).length}}")
        if not (isinstance(st['money'], (int, float)) and st['money'] == st['money']): bad.append('money NaN')
    check('7 days pass without errors / NaN', not bad and st['day'] >= 8, (bad, st))
    shot('day8')
    check('no page errors', not errs, errs[:5])
    b.close()
print(f"\np418_play: {sum(1 for _, c in res if c)} passed, {sum(1 for _, c in res if not c)} failed")
sys.exit(1 if any(not c for _, c in res) else 0)
