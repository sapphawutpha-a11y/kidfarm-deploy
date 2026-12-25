"""KidFarm 4.20 playtest (Chromium) — screenshots in tests/qa/shots420 are checked by eye too.
 V villagers: full-body frames from the 4.20 sheets, size like the other villagers, Sek beside his counter
 K bicycle: new sheets, transparent wheels, button on/off anywhere outdoors, bike stays where parked
 H house 1: no cookware sprite, fan blocks the tile behind it
 M modal header: one-line title, money chip, close button inside the header
 B bell: bought at Pha (500), toolbar, rings anywhere, animals come, full/outline hearts for 10 s
 P put chicken in the coop stays there (also after refresh / rebuild)
 Q quick button: old green button gone, pet / hold / tool, long-press picker, dim when not usable, key C
 L hold again the same day: no hearts, no affection
Run: python tests/qa/p420_play.py"""
import os, time, glob
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'tests' / 'qa' / 'shots420'; SHOTS.mkdir(exist_ok=True)
CH = os.environ.get('CHROME') or next(iter(glob.glob('/opt/pw-browsers/chromium-*/chrome-linux64/chrome')), None)
res = []
def check(n, c, info=''):
    res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else str(info)[:700], flush=True)

def boot(p, w=844, h=390):
    b = p.chromium.launch(executable_path=CH, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebGL' not in m.text else None)
    pg.goto((ROOT / 'index.html').as_uri() + '?canvas')
    pg.wait_for_function("window.MPG && document.querySelector('#tNew')", timeout=60000)
    pg.evaluate("document.querySelector('#tNew').click()"); time.sleep(0.4)
    pg.evaluate("document.querySelector('#tStart') && document.querySelector('#tStart').click()")
    pg.wait_for_function("MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready && MPG.Ctl.scene.art418", timeout=60000); time.sleep(1.5)
    pg.evaluate("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal(); document.querySelectorAll('#toasts .toast').forEach(t=>t.remove())}")
    return b, pg, errs

with sync_playwright() as p:
    b, pg, errs = boot(p); E = pg.evaluate
    clear = lambda: E("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal(); document.querySelectorAll('#toasts .toast').forEach(t=>t.remove())}")
    shot = lambda n: pg.screenshot(path=str(SHOTS / f'{n}.png'))
    E("()=>{const s=MPG.Ctl.s;s.player.money=500000;s.time.day=2;s.time.min=10*60;MPG.Ctl.after(false)}")
    # ---------- V villagers
    v = E("""()=>{const sc=MPG.Ctl.scene;const f=k=>{const t=sc.textures.get(k).getSourceImage();return [t.width,t.height]};
      return {art:sc.villArt420,keys:['rancher','carpenter','courier'].map(id=>sc.textures.exists(`p_${id}_2_11`)),vet:f('p_vet_0_0'),car:f('p_carpenter_0_0')}}""")
    check('V1 the 3 villagers use the new full-body sheets (9 views, 12 frames each), same canvas as the other villagers', v['art'] == 9 and all(v['keys']) and v['vet'] == v['car'], v)
    E("()=>{const sc=MPG.Ctl.scene;sc.npcs.reset(MPG.Ctl.s);sc.placePlayer(7,75,'carpenter')}"); time.sleep(1.2); clear(); shot('V_carpenter')
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(22,75,'rancher')}"); time.sleep(1.2); clear(); shot('V_rancher')
    pos = E("()=>{const n=MPG.Ctl.scene.npcs.list.find(n=>n.id==='rancher');return [n.tx,n.ty,Math.round(n.img.x/16),Math.round(n.img.y/16)]}")
    check('V2 Uncle Sek works beside the counter (24,73), not behind it', pos[0] == 24 and pos[1] == 73, pos)
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(42,48,'shop')}"); time.sleep(1.0); clear(); shot('V_pha')
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(30,18,'out');sc.npcs.reset(MPG.Ctl.s)}"); time.sleep(1.0); clear(); shot('V_out')

    # ---------- K bicycle
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.ensureP42(s).owned.bicycle=true;MPG.Ctl.scene.refreshProps42();MPG.Ctl.scene.placePlayer(30,20,'out')}"); time.sleep(0.6); clear()
    vis = E("()=>{const b=document.querySelector('#tBike420');return !!b&&!b.classList.contains('hidden')}")
    pg.keyboard.press('b'); time.sleep(0.3)
    on = E("()=>MPG.Ctl.scene.ridingBike42")
    pg.keyboard.down('ArrowRight'); time.sleep(0.7); clear(); shot('K_side'); k1 = E("()=>{const im=MPG.Ctl.scene._rideArt418;return im&&im.visible?im.texture.key:null}"); pg.keyboard.up('ArrowRight')
    pg.keyboard.down('ArrowDown'); time.sleep(0.5); clear(); shot('K_front'); pg.keyboard.up('ArrowDown')
    E("()=>{document.querySelector('#tBike420').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))}"); time.sleep(0.3)
    park = E("()=>{const sc=MPG.Ctl.scene,bk=sc.p42.out.bicycle,p=sc.player;return {riding:sc.ridingBike42,d:Math.round(Math.hypot(bk.x-p.x,bk.y-p.y)),vis:bk.visible,at:MPG.Ctl.s.p420.bikeAt}}")
    check('K1 bike button outdoors; B / button get on anywhere, ride art used; get off leaves the bike right there', vis and on and k1 and k1.startswith('ride_') and not park['riding'] and park['d'] < 4 and park['vis'], [vis, on, k1, park])
    alpha = E("""()=>{const sc=MPG.Ctl.scene,im=sc.textures.get('ride_m_side_0').getSourceImage();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);
      const d=g.getImageData(0,0,c.width,c.height).data;let gr=0,tr=0;for(let i=0;i<d.length;i+=4){if(d[i+3]===0)tr++;else if(d[i+1]>180&&d[i]<90&&d[i+2]<90)gr++;}return {tr:tr/(d.length/4),gr}}""")
    check('K2 ride sheet: background and wheel holes transparent, no green left', alpha['tr'] > 0.4 and alpha['gr'] < 20, alpha)
    E("()=>{MPG.Ctl.toggleBike420();const sc=MPG.Ctl.scene;sc.placePlayer(5,5,'out')}"); time.sleep(0.2)
    E("()=>{const sc=MPG.Ctl.scene;const d=Object.values(sc.map.doors).find(d=>d.room==='house');sc.placePlayer(d.to[0],d.to[1],'house')}"); time.sleep(0.5)
    k3 = E("()=>{const sc=MPG.Ctl.scene;return {riding:sc.ridingBike42,at:MPG.Ctl.s.p420.bikeAt,btn:document.querySelector('#tBike420').classList.contains('hidden')}}")
    check('K3 entering a house gets off the bike, parks it outside, hides the bike button', not k3['riding'] and k3['at'] and k3['at'][1] < 40 * 16 and k3['btn'], k3)
    # ---------- H house 1
    E("()=>{const s=MPG.Ctl.s,o=MPG.Sim.ensureP42(s).owned;for(const id of ['tv','fridge','rug','lamp','fan','aquarium','radio','cookware','rice_cooker'])o[id]=true;const sc=MPG.Ctl.scene;sc.refreshProps42();sc.placePlayer(7,48,'house')}"); time.sleep(0.8); clear(); shot('H_house1')
    h = E("()=>{const sc=MPG.Ctl.scene;return {cook:sc.p42.deco.cookware.visible,fan:sc.map.solid[48][5],fan2:sc.map.solid[49][5]}}")
    check('H1 house 1: cookware sprite hidden, fan blocks its tile and the tile behind it', not h['cook'] and h['fan'] and h['fan2'], h)
    # ---------- M modal header
    E("()=>{MPG.Ctl.s.time.min=10*60;MPG.Ctl.s.time.day=3;MPG.Ctl.openCarpenterShop43()}"); time.sleep(0.4)
    if not E("()=>MPG.UI.modalOpen"): E("()=>{MPG.UI.modal({title:'โรงช่างไม้ของช่างแก้ว · 307,530 THB',body:'<p>x</p>'})}")
    time.sleep(0.3); shot('M_header')
    m = E("""()=>{const h=document.querySelector('#modal header'),h2=h.querySelector('h2'),c=h.querySelector('[data-close]'),mo=document.querySelector('#modal .money420');
      const hr=h.getBoundingClientRect(),tr=h2.getBoundingClientRect(),cr=c.getBoundingClientRect();
      return {oneLine:tr.height<34,inside:tr.top>=hr.top-1&&tr.bottom<=hr.bottom+1,close:cr.top>=hr.top-1&&cr.bottom<=hr.bottom+1&&cr.left>hr.left+hr.width*0.6,money:mo?mo.textContent:null,title:h2.textContent}}""")
    check('M1 modal header: title on one line inside the ribbon, close button beside it, money moved to a chip', m['oneLine'] and m['inside'] and m['close'] and m['money'] and 'THB' not in m['title'], m)
    clear()

    # ---------- B bell
    E("()=>{const s=MPG.Ctl.s;s.time.min=10*60;s.player.money=500000;MPG.Ctl.openShop()}"); time.sleep(0.4)
    has = E("()=>!!document.querySelector('#modal [data-buy=\"tool_bell\"]')"); shot('B_shop')
    E("()=>document.querySelector('#modal [data-buy=\"tool_bell\"]').click()"); time.sleep(0.3)
    bb = E("()=>({bell:MPG.Ctl.s.p420.bell,money:MPG.Ctl.s.player.money,tool:MPG.Ctl.TOOLS.includes('bell'),again:!!document.querySelector('#modal [data-buy=\"tool_bell\"]'),icon:(document.querySelector('#toolbar img[src^=\"data:\"]')||{}).src?true:false})")
    check('B1 Grandma Pha sells the bell once for 500, it appears in the toolbar', has and bb['bell'] and bb['money'] == 499500 and bb['tool'] and not bb['again'], bb); clear()
    st = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.coop.capacity=16;for(let i=0;s.chickens.filter(c=>c.alive).length<8&&i<12;i++)S.buy(s,'chicken_native');
      s.chickens.forEach(c=>{if(c.alive){c.place='coop';c.px=null;c.pettedToday=false;c.carriedToday=false}});const sc=MPG.Ctl.scene;sc.applyRoomLevels419();sc.rebuildChickens();sc.refreshWorld();
      const l=s.chickens.filter(c=>c.alive);l[0].pettedToday=true;l[1].carriedToday=true;const a=sc.map.areas.coopFloor;sc.placePlayer(a.x0+5,a.y0+3,'coop');return l.length}""")
    time.sleep(0.8)
    E("()=>{const C=MPG.Ctl;C.selectTool(C.TOOLS.indexOf('bell'))}")
    d0 = E("()=>{const sc=MPG.Ctl.scene,p=sc.player;return [...sc.chickenSprites.values()].reduce((a,sp)=>a+Math.hypot(sp.x-p.x,sp.y-p.y),0)/sc.chickenSprites.size}")
    r = E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())")
    time.sleep(3.5); clear(); shot('B_bell')
    d1 = E("()=>{const sc=MPG.Ctl.scene,p=sc.player;return [...sc.chickenSprites.values()].reduce((a,sp)=>a+Math.hypot(sp.x-p.x,sp.y-p.y),0)/sc.chickenSprites.size}")
    hz = E("()=>{const sc=MPG.Ctl.scene;return (sc.bellHearts420||[]).map(h=>h.texture.key)}")
    check('B2 ringing anywhere calls the chickens closer and shows hearts: 2 half (4.22: petted OR held = ½), rest outline', st == 8 and r and r['n'] == 8 and d1 < d0 and hz.count('heart422_half') == 2 and hz.count('heart420_empty') == 6, [st, r, round(d0), round(d1), hz])
    time.sleep(7.5)
    check('B3 hearts disappear after 10 s', E("()=>!MPG.Ctl.scene.bellHearts420"))
    # ---------- P put chicken in the coop stays
    E("()=>MPG.Ctl.selectTool(0)")
    pp = E("""()=>{const sc=MPG.Ctl.scene,s=MPG.Ctl.s,S=MPG.Sim,c=s.chickens.find(c=>c.alive&&!c.carriedToday&&!c.pettedToday);S.pickUp(s,c);sc.refreshWorld();
      const z=MPG.ZONES419.coop2;sc.placePlayer(15,92,'coop');sc.player.face={x:0,y:-1};const tg=sc.targetTile();MPG.Ctl.putDownCarried(tg);
      return {id:c.id,tx:tg.tx,ty:tg.ty,carry:s.player.carrying,room:sc.room,place:c.place,px:c.px,toast:(document.querySelector('#toasts .toast:last-child')||{}).textContent}}""")
    time.sleep(1.2)
    E("()=>{const sc=MPG.Ctl.scene;sc.refreshWorld();sc.rebuildChickens()}"); time.sleep(0.3)
    sp = E(f"()=>{{const sp=MPG.Ctl.scene.chickenSprites.get({pp['id']});return [Math.floor(sp.x/16),Math.floor(sp.y/16),Math.floor(sp.tx/16),Math.floor(sp.ty/16)]}}")
    check('P1 chicken put at the coop edge (outside the wander box) stays near where it was put, after refresh + rebuild', abs(sp[0] - pp['tx']) <= 1 and abs(sp[1] - pp['ty']) <= 1, [pp, sp])
    # ---------- Q quick button
    E("()=>MPG.Ctl.scene.placePlayer(30,20,'out')"); time.sleep(0.4)
    old = E("()=>{const o=document.querySelector('#tAct2');return !o||o.classList.contains('hidden')}")
    q = E("()=>{const b=document.querySelector('#tSlot420');return b&&!b.classList.contains('hidden')?[b.querySelector('span').textContent,b.classList.contains('dim')]:null}")
    check('Q1 old green button gone; quick button always visible (default hold, icon since 4.22, dim with nothing in front)', old and q and q[1] and E("()=>MPG.Ctl.s.p420.slot==='hold'&&!!document.querySelector('#tSlot420 img').getAttribute('src')"), [old, q])
    E("""()=>{const sc=MPG.Ctl.scene,s=MPG.Ctl.s,c=s.chickens.find(c=>c.alive&&!c.carriedToday&&!c.pettedToday&&c.id!==%s);window._qc=c.id;const sp=sc.chickenSprites.get(c.id);
      const a=sc.map.areas.coopFloor;sc.placePlayer(a.x0+6,a.y0+2,'coop');sp.x=sp.tx=(a.x0+7)*16+8;sp.y=sp.ty=(a.y0+2)*16+10;sp.wait=99;sc.player.x=sp.x-12;sc.player.y=sp.y+1;sc.player.face={x:1,y:0};sc.player.dir=2;}""" % pp['id'])
    time.sleep(0.4)
    q2 = E("()=>{const b=document.querySelector('#tSlot420');return b.classList.contains('dim')}")
    box = E("()=>{const r=document.querySelector('#tSlot420').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}")
    pg.mouse.click(box[0], box[1]); time.sleep(0.4)
    held = E("()=>MPG.Ctl.s.player.carrying===window._qc")
    check('Q2 chicken in front: quick button lights up and a real tap holds it', not q2 and held, [q2, held])
    pg.mouse.click(box[0], box[1]); time.sleep(0.4)
    check('Q3 tap again while holding = put down', E("()=>!MPG.Ctl.s.player.carrying"))
    # L: hold again -> no hearts / no affection
    E("()=>{const sc=MPG.Ctl.scene,s=MPG.Ctl.s,c=s.chickens.find(x=>x.id===window._qc),sp=sc.chickenSprites.get(c.id);sp.wait=99;sc.player.x=sp.x-12;sc.player.y=sp.y+1;sc.player.face={x:1,y:0};window._aff=c.aff;window._n0=sc.children.list.length}")
    time.sleep(0.2)
    l = E("()=>{const sc=MPG.Ctl.scene,s=MPG.Ctl.s,c=s.chickens.find(x=>x.id===window._qc);const before=sc.children.list.filter(o=>o.type==='Arc').length;MPG.Ctl.secondary419();const after=sc.children.list.filter(o=>o.type==='Arc').length;return {held:s.player.carrying===c.id,aff:c.aff-window._aff,arcs:after-before}}")
    check('L1 holding the same chicken again today: no heart particles, no affection', l['held'] and l['aff'] == 0 and l['arcs'] == 0, l)
    E("()=>MPG.Ctl.secondary419()"); time.sleep(0.2)
    # long press picker -> choose bell tool
    pg.mouse.move(box[0], box[1]); pg.mouse.down(); time.sleep(0.7); pg.mouse.up(); time.sleep(0.3); shot('Q_picker')
    pk = E("()=>{document.querySelector('.tabs422 [data-g=\"other\"]').click();return {open:MPG.UI.modalOpen,n:8+document.querySelectorAll('#modal .tc422').length}}")
    E("()=>document.querySelector('#modal .tc422[data-k=\"tool:bell\"]').click()"); time.sleep(0.4)
    q4 = E("()=>({slot:MPG.Ctl.s.p420.slot,img:!!document.querySelector('#tSlot420 img').getAttribute('src'),open:MPG.UI.modalOpen})")
    clear(); pg.keyboard.press('c'); time.sleep(0.3)
    rung = E("()=>!!MPG.Ctl.scene.bellHearts420")
    check('Q4 long-press opens the picker (pet, hold + tools); choosing the bell puts its icon on the button; key C rings it', pk['open'] and pk['n'] >= 8 and q4['slot'] == 'tool:bell' and q4['img'] and rung, [pk, q4, rung])
    shot('Q_button')
    for w, h in [(844, 390), (667, 375), (932, 430), (390, 844)]:
        pg.set_viewport_size({'width': w, 'height': h}); time.sleep(0.6)
        ov = E("""()=>{const r=q=>{const e=document.querySelector(q);return e&&e.getClientRects().length&&getComputedStyle(e).display!=='none'?e.getBoundingClientRect():null};const a=r('#tSlot420');if(!a)return 'missing';
          const bad=['#tAct','#joyBase','#rightDock','#tToolsToggle','#toolbar','#tBag','#tWhis','#tThr','#tBike420'].filter(q=>{const b=r(q);return b&&!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top)});return bad}""")
        check(f'Q5 {w}x{h}: quick button overlaps nothing', ov == [], ov)
        if w == 390: shot('Q_portrait')
    pg.set_viewport_size({'width': 844, 'height': 390})
    real = [e for e in errs if 'favicon' not in e]
    check('Z no page errors', not real, real[:5])
    b.close()
print(f"\n{sum(1 for _, ok in res if ok)}/{len(res)} passed")
