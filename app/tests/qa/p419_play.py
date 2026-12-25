"""KidFarm 4.19 playtest (Chromium). Sections:
 A villagers (Q2) · B carpenter-only building + logs (Q3) · C weekday + calendar holidays (Q4)
 D two action buttons, contexts and overlap at 4 screen sizes (Q5)
 E every menu / tab scanned for page errors, NaN, undefined, raw i18n keys (Q6)
 F spirits: call, throw, jobs, energy, quarrel, feeding, level-up (Q6)
 G big farm: 24 chickens + 8 cows/sheep, 60 days, every recipe cooked (Q7)
Run: python tests/qa/p419_play.py  [--quick]   (env CHROME=... optional)"""
import os, sys, time, json, glob, re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'tests' / 'qa' / 'shots419'; SHOTS.mkdir(exist_ok=True)
CH = os.environ.get('CHROME') or next(iter(glob.glob('/opt/pw-browsers/chromium-*/chrome-linux64/chrome')), None)
QUICK = '--quick' in sys.argv
res, issues = [], []
def check(n, c, info=''):
    res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else str(info)[:600], flush=True)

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
    pg.wait_for_function("MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready", timeout=60000); time.sleep(1)
    pg.evaluate("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
    return b, pg, errs

SCAN = r"""()=>{const el=document.querySelector('#modal:not(.hidden)')||document.querySelector('#dialog');if(!el)return [];const tx=el.innerText||'';const out=[];
  if(/\bNaN\b/.test(tx))out.push('NaN');if(/\bundefined\b/.test(tx))out.push('undefined');if(/\[object /.test(tx))out.push('[object]');
  const m=tx.match(/\b(?:items|tools|p\d{1,3}|npc|role|breeds|stage|status|weather|seasons|sp|sp_role|fav|enc|quest|deco|pets|gift_r|signs|svc)\.[a-z0-9_.]+/g);if(m)out.push('raw key: '+[...new Set(m)].slice(0,6).join(', '));return out;}"""

with sync_playwright() as p:
    b, pg, errs = boot(p); E = pg.evaluate
    def clear(): E("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
    def scan(where):
        r = E(SCAN)
        for x in r: issues.append(f'{where}: {x}')
        return r
    def tool(n): E(f"()=>MPG.Ctl.selectTool(MPG.Ctl.TOOLS.indexOf('{n}'))")
    def last_toast(): return E("()=>{const t=document.querySelector('#toasts .toast:last-child');return t?t.className+' | '+t.textContent:''}")
    E("()=>{const s=MPG.Ctl.s;s.player.money=2000000;s.time.day=2;s.time.min=10*60;MPG.Ctl.after&&MPG.Ctl.after(false)}")

    # ================= A villagers
    v = E("""()=>{const sc=MPG.Ctl.scene;sc.npcs.reset(MPG.Ctl.s);return ['rancher','carpenter','courier'].map(id=>{const n=sc.npcs.list.find(x=>x.id===id);return n?[id,sc.textures.exists('p_'+id+'_0_0'),n.img.texture.key,+n.img.displayHeight.toFixed(1)]:[id,false]})}""")
    check('A1 three villagers use shared NPC system with generated walk frames', all(x[1] and x[2].startswith('p_' + x[0] + '_') for x in v), v)
    check('A2 old hand-made villager sprites are hidden', E("()=>{const sc=MPG.Ctl.scene;return ![sc.p42&&sc.p42.rancher,sc.carp43,sc.courier45].some(o=>o&&o.visible)}"))
    pos = E("()=>{const sc=MPG.Ctl.scene;return sc.npcs.list.filter(n=>['rancher','carpenter'].includes(n.id)).map(n=>[n.id,n.tx,n.ty,MPG.Map.roomAt(sc.map,n.tx,n.ty),n.phase])}")
    check('A3 at 10:00 Monday Sek is in his shop and Kaew in her workshop', pos[0][3] == 'rancher' and pos[1][3] == 'carpenter', pos)
    E("()=>MPG.Ctl.openStatus45&&MPG.Ctl.openStatus45('people')"); time.sleep(0.3)
    txt = E("()=>document.querySelector('#modal').innerText")
    check('A4 Status lists the three villagers with hearts', all(n in txt for n in ['ลุงเสก', 'ช่างแก้ว', 'พี่ส่งของ']), txt[:300]); scan('status'); clear()
    for vid in ['rancher', 'carpenter', 'courier']:
        E(f"()=>MPG.Ctl.openNpc('{vid}')"); time.sleep(0.25); scan('villager ' + vid)
        ok1 = E("()=>!!document.querySelector('#modal [data-a=\"talk\"]') && !!document.querySelector('#modal [data-a=\"gift\"]')")
        a0 = E(f"()=>MPG.Ctl.s.npc['{vid}'].aff")
        E("()=>document.querySelector('#modal [data-a=\"talk\"]').click()"); time.sleep(0.3); clear()
        E(f"()=>{{MPG.Ctl.s.inv.crop_corn=(MPG.Ctl.s.inv.crop_corn||0)+1;MPG.Ctl.openNpc('{vid}')}}"); time.sleep(0.2)
        E("()=>document.querySelector('#modal [data-a=\"gift\"]').click()"); time.sleep(0.3)
        E("()=>{const b=[...document.querySelectorAll('#modal button')].find(x=>/crop_corn|ข้าวโพด|Corn/.test(x.outerHTML+x.textContent));b&&b.click()}"); time.sleep(0.3); clear()
        a1 = E(f"()=>MPG.Ctl.s.npc['{vid}'].aff")
        check(f'A5 {vid}: window has talk + gift, hearts go up', ok1 and a1 > a0, (ok1, a0, a1))
    # walking to the villager and pressing the action button
    E("()=>{const s=MPG.Ctl.s;s.time.day=2;s.time.min=10*60;const sc=MPG.Ctl.scene;sc.npcs.reset(s);sc.placePlayer(21,74,'rancher');sc.player.face={x:0,y:-1};sc.player.dir=1;}"); time.sleep(0.5)
    lab = E("()=>document.querySelector('#tAct span').textContent")
    E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
    check('A6 facing Uncle Sek across his counter: button says คุย and opens his window', lab in ('คุย', 'Talk') and E("()=>MPG.UI.modalOpen && /ลุงเสก/.test(document.querySelector('#modal').innerText)"), lab)
    pg.screenshot(path=str(SHOTS / 'A_rancher.png')); clear()
    # courier walks at 09:00 when there is a delivery
    E("()=>{const s=MPG.Ctl.s;s.p45=s.p45||{};s.p45.courierToday=true;s.time.min=8*60+59;const sc=MPG.Ctl.scene;sc.npcs.reset(s);sc.placePlayer(6,9,'out');}"); time.sleep(0.3)
    hid0 = E("()=>MPG.Ctl.scene.npcs.list.find(x=>x.id==='courier').hidden")
    E("()=>{MPG.Ctl.s.time.min=9*60+1}")
    arrived = False
    for _ in range(40):
        time.sleep(0.5)
        st = E("()=>{const n=MPG.Ctl.scene.npcs.list.find(x=>x.id==='courier');return [n.tx,n.ty,n.hidden,n.path.length]}")
        if st[0] == 5 and st[1] == 6 and not st[3]: arrived = True; break
    pg.screenshot(path=str(SHOTS / 'A_courier.png'))
    check('A7 courier hidden before 09:00, walks to the house door at 09:00', hid0 and arrived, (hid0, st))
    check('A8 courier arrival message', 'ส่ง' in E("()=>[...document.querySelectorAll('#toasts .toast')].map(t=>t.textContent).join('|')") or 'courier' in E("()=>[...document.querySelectorAll('#toasts .toast')].map(t=>t.textContent).join('|')").lower(), E("()=>[...document.querySelectorAll('#toasts .toast')].map(t=>t.textContent).join('|')"))
    clear()

    # ================= B carpenter only
    E("()=>{MPG.Ctl.s.time.day=2;MPG.Ctl.s.time.min=10*60;MPG.Ctl.openShop()}"); time.sleep(0.3)
    shop = E("()=>document.querySelector('#modal').innerHTML")
    check('B1 Grandma Pha sells no coop upgrade and no logs', 'up_coop' not in shop and 'data-buy="log"' not in shop and "data-b=\"log\"" not in shop); scan('pha shop'); clear()
    E("()=>MPG.Ctl.openRancherShop42()"); time.sleep(0.3)
    check('B2 Uncle Sek sells no coop upgrade', 'up_coop' not in E("()=>document.querySelector('#modal').innerHTML")); scan('rancher shop'); clear()
    E("()=>MPG.Ctl.onObject({type:'barnSite'})"); time.sleep(0.3)
    check('B3 barn sign sends you to Kaew', E("()=>!!MPG.UI.dialogQueue || /ช่างแก้ว/.test(document.body.innerText)")); clear()
    E("()=>MPG.Ctl.openCarpenterShop43()"); time.sleep(0.3); scan('carpenter shop')
    l0 = E("()=>MPG.Ctl.s.inv.log||0")
    E("()=>document.querySelector('#modal [data-log=\"30\"]').click()"); time.sleep(0.2)
    E("()=>document.querySelector('#modal [data-log=\"30\"]').click()"); time.sleep(0.2)
    check('B4 logs bought from Kaew', E("()=>MPG.Ctl.s.inv.log||0") == l0 + 60)
    E("()=>document.querySelector('#modal [data-job=\"coop1\"]').click()"); time.sleep(0.3)
    check('B5 coop 8->16 ordered from Kaew', E("()=>MPG.Ctl.s.p43.job&&MPG.Ctl.s.p43.job.id")=='coop1', last_toast())
    pg.screenshot(path=str(SHOTS / 'B_carpenter.png')); clear()
    E("()=>{MPG.Ctl.s.time.min=7*60;MPG.Ctl.sleep()}"); time.sleep(2); clear()
    check('B6 coop is 16 after Kaew finishes', E("()=>MPG.Ctl.s.coop.capacity") == 16, E("()=>[MPG.Ctl.s.coop.capacity,JSON.stringify(MPG.Ctl.s.p43)]"))

    # ================= C weekday + calendar
    E("()=>{MPG.Ctl.s.time.day=8;MPG.UI.refreshHUD()}"); time.sleep(0.2)
    d8 = E("()=>document.querySelector('#hDateTop').textContent")
    check('C1 HUD shows the weekday (day 8 = Sunday)', d8.startswith('อา.'), d8)
    E("()=>MPG.Ctl.openCalendar42()"); time.sleep(0.3)
    cal = E("()=>document.querySelector('#modal').innerText")
    check('C2 calendar lists weekly holidays (Kaew on Sunday)', 'วันหยุดประจำสัปดาห์' in cal and re.search(r'อาทิตย์[^\n]*\n?[^\n]*ช่างแก้ว', cal) is not None, cal[-400:])
    scan('calendar'); clear()
    E("()=>{MPG.Ctl.s.time.day=9}")

    # ================= D two buttons
    E("""()=>{const s=MPG.Ctl.s,sc=MPG.Ctl.scene;s.time.min=10*60;const c=s.chickens[0];c.place='coop';c.pettedToday=false;c.sick=false;sc.rebuildChickens();sc.refreshWorld();const a=sc.map.areas.coopFloor;sc.placePlayer(a.x0+6,a.y0+2,'coop')}""")
    face = "()=>{const sc=MPG.Ctl.scene,c=MPG.Ctl.s.chickens[0],sp=sc.chickenSprites.get(c.id);if(!sp)return;const a=sc.map.areas.coopFloor;sp.x=sp.tx=(a.x0+7)*16+8;sp.y=sp.ty=(a.y0+2)*16+10;sc.player.x=sp.x-12;sc.player.y=sp.y+1;sc.player.face={x:1,y:0};sc.player.dir=2;}"
    def labels():
        E(face); time.sleep(0.25); E(face); time.sleep(0.2)
        return E("()=>[document.querySelector('#tAct span').textContent, document.querySelector('#tSlot420 span').textContent||({hold:'อุ้ม',pet:'ลูบ'})[MPG.Ctl.s.p420.slot]]")
    tool('hand'); l1 = labels()
    check('D1 chicken not petted: ลูบ + อุ้ม', l1 == ['ลูบ', 'อุ้ม'], l1)
    E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
    check('D2 primary pets without opening a window', E("()=>MPG.Ctl.s.chickens[0].pettedToday && !MPG.UI.modalOpen"))
    l2 = labels(); check('D3 petted: primary อุ้ม, quick button อุ้ม (4.20: permanent quick button)', l2 == ['อุ้ม', 'อุ้ม'], l2)
    E("()=>MPG.Ctl.secondary419()"); time.sleep(0.3)
    check('D4 quick button (hold) picks the chicken up without a window', E("()=>!!MPG.Ctl.s.player.carrying && !MPG.UI.modalOpen"))
    E("()=>MPG.Ctl.secondary419()"); time.sleep(0.3); clear()
    E("()=>{const c=MPG.Ctl.s.chickens[0];c.sick=true;MPG.Ctl.s.inv.medicine=3}"); tool('medicine'); l3 = labels()
    check('D5 sick chicken + medicine: ให้ยา + ข้อมูล/ลูบ', l3[0] == 'ให้ยา', l3)
    E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
    check('D6 medicine given', E("()=>!MPG.Ctl.s.chickens[0].sick"), last_toast()); tool('hand')
    E(face); E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3)
    l4 = E("()=>[document.querySelector('#tAct span').textContent, document.querySelector('#tSlot420 span').textContent||({hold:'อุ้ม',pet:'ลูบ'})[MPG.Ctl.s.p420.slot]]")
    check('D7 carrying: both buttons say วาง', E("()=>!!MPG.Ctl.s.player.carrying") and l4 == ['วาง', 'วาง'], l4)
    E("()=>{const sc=MPG.Ctl.scene,a=sc.map.areas.coopFloor;sc.player.x=(a.x0+7)*16+8;sc.player.y=(a.y0+2)*16+12;for(const f of [{x:0,y:1},{x:1,y:0},{x:-1,y:0}]){if(!MPG.Ctl.s.player.carrying)break;sc.player.face=f;sc.doAction(sc.targetTile())}}"); time.sleep(0.2)
    # key C
    E("()=>{MPG.Ctl.s.chickens[0].pettedToday=false}"); E(face); time.sleep(0.3); pg.keyboard.press('KeyC'); time.sleep(0.3)
    check('D8 key C runs the secondary action (hold)', E("()=>!!MPG.Ctl.s.player.carrying")); 
    E("()=>{const sc=MPG.Ctl.scene;for(const f of [{x:0,y:1},{x:1,y:0},{x:-1,y:0}]){if(!MPG.Ctl.s.player.carrying)break;sc.player.face=f;sc.doAction(sc.targetTile())}}")
    # cows / sheep
    E("""()=>{const s=MPG.Ctl.s;MPG.Sim.devRun(s,'barn');const r=MPG.Sim.ensureP4(s);r.tools.pail=true;r.tools.shears=true;r.tools.brush=true;if(MPG.Sim.aliveAnimals(s).length<2){MPG.Sim.addAnimal(s,'cow');MPG.Sim.addAnimal(s,'sheep');}for(const a of MPG.Sim.aliveAnimals(s)){a.stage='adult';a.ready=true;a.pettedToday=false;a.brushedToday=false;}MPG.Ctl.scene.refreshWorld()}"""); time.sleep(0.4)
    fa = "()=>{const sc=MPG.Ctl.scene,a=MPG.Sim.aliveAnimals(MPG.Ctl.s).find(x=>x.kind==='%s'),sp=[...sc.animal40.values()].find(v=>v.aid===a.id);if(sc.roomOf(sp.x,sp.y)!==sc.room)sc.placePlayer(Math.floor(sp.x/16),Math.floor(sp.y/16),sc.roomOf(sp.x,sp.y)||'out');sp.x=sp.tx=Math.floor(sp.x/16)*16+8;sc.player.x=sp.x-14;sc.player.y=sp.y+1;sc.player.face={x:1,y:0};sc.player.dir=2;let t=sc.targetTile();if(sc.map.interact[t.tx+','+t.ty]&&sc.map.interact[t.tx+','+t.ty].type!=='pasture'){sc.player.x=sp.x+14;sc.player.face={x:-1,y:0};}}"
    for kind, want in (('cow', 'รีดนม'), ('sheep', 'ตัดขน')):
        E(fa % kind); time.sleep(0.3); E(fa % kind); time.sleep(0.2)
        l = E("()=>[document.querySelector('#tAct span').textContent, document.querySelector('#tSlot420').classList.contains('dim')?null:'lit']")
        E(fa % kind); E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3); t1 = last_toast(); clear()
        E(fa % kind); time.sleep(0.25); E(fa % kind); E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.3); clear()
        check(f'D9 {kind}: {want} primary (quick button in hold mode is dim on animals), both work without a window (after milking the primary becomes ลูบ)', l == [want, None] and ('good' in t1 or 'ตู้' in t1) and E(f"()=>MPG.Sim.aliveAnimals(MPG.Ctl.s).find(x=>x.kind==='{kind}').pettedToday"), (l, t1))
    clear()
    # overlap at 4 sizes, with spirit buttons visible
    E("()=>{MPG.Sim.devRun(MPG.Ctl.s,'spirit hom 2');MPG.Ctl.after&&MPG.Ctl.after(false)}")
    b.close()
    for (w, h) in [(844, 390), (667, 375), (932, 430), (390, 844)]:
        b, pg, errs2 = boot(p, w, h); E = pg.evaluate
        E("()=>{const s=MPG.Ctl.s,sc=MPG.Ctl.scene;MPG.Sim.devRun(s,'spirit hom 2');s.time.min=10*60;const c=s.chickens[0];c.place='coop';c.pettedToday=false;sc.rebuildChickens();sc.refreshWorld();const a=sc.map.areas.coopFloor;sc.placePlayer(a.x0+6,a.y0+2,'coop');MPG.Ctl.after&&MPG.Ctl.after(false)}")
        E(face); time.sleep(0.3); E(face); time.sleep(0.3)
        ov = E("""()=>{const r=e=>{if(!e||!e.getClientRects().length)return null;const b=e.getBoundingClientRect();if(b.width<2||b.height<2)return null;return b};const a=r(document.querySelector('#tSlot420'));if(!a)return 'no quick button';
          const hit=(x,y)=>!(x.right<=y.left||y.right<=x.left||x.bottom<=y.top||y.bottom<=x.top);const bad=[];
          for(const el of document.querySelectorAll('#touch button, #touch .joy-base, #rightDock, #rightDock button, #hud button, #toolbar button, #infobar')){if(el.id==='tSlot420'||el.id==='tAct2')continue;const x=r(el);if(x&&hit(a,x))bad.push(el.id||el.className)}
          if(a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight)bad.push('off-screen');return bad}""")
        pg.screenshot(path=str(SHOTS / f'D_buttons_{w}x{h}.png'))
        check(f'D10 {w}x{h}: quick button visible and overlaps nothing', ov == [], ov)
        b.close()

    # ================= E menus scan
    b, pg, errs = boot(p); E = pg.evaluate
    E("""()=>{const s=MPG.Ctl.s;s.player.money=500000;s.time.day=5;s.time.min=11*60;const S=MPG.Sim;S.devRun(s,'barn');S.devRun(s,'spirit hom 2');S.devRun(s,'spirit niao 2');S.devRun(s,'spirit berry 2');
      S.addAnimal(s,'cow');S.addAnimal(s,'sheep');for(const k of ['crop_corn','fish_nil','ore_copper','milk_A','wool_B'])S.invAdd(s,k,3);s.eggs=s.eggs||{};s.eggs['native|A|0']=5;MPG.Ctl.after&&MPG.Ctl.after(false)}""")
    opens = ['openInventory', 'openShip', 'openShop', 'openMenu', 'openGuide', 'openCompendium', 'openQuests', 'openChest', 'openCraft', 'openRecipeBook',
             'openFarm41', 'openBook41', 'openSpirits42', 'openStatus45', 'openCalendar42', 'openTV42', 'openKitchen', 'openGranary', 'openRanch', 'openIncubator',
             'openPetShop', 'openRancherShop42', 'openCarpenterShop43', 'openFortuneCard', 'openArena']
    opened = 0
    for fn in opens:
        E("()=>{MPG.Ctl.s.time.min=11*60;MPG.UI.closeModal()}")
        try:
            E(f"()=>{{const C=MPG.Ctl;if(C.{fn})C.{fn}();}}"); time.sleep(0.25)
        except Exception as e:
            issues.append(f'{fn}: throws {str(e)[:120]}'); continue
        if E("()=>MPG.UI.modalOpen") or E("()=>!!MPG.UI.dialogQueue"): opened += 1
        scan(fn)
        tabs = E("()=>[...document.querySelectorAll('#modal .tabs button, #modal [data-tab], #modal .tab42, #modal [data-t], #modal [data-tv418]')].length")
        for i in range(min(tabs, 8)):
            try:
                E(f"()=>{{const b=[...document.querySelectorAll('#modal .tabs button, #modal [data-tab], #modal .tab42, #modal [data-t], #modal [data-tv418]')][{i}];b&&b.click()}}"); time.sleep(0.2)
                scan(f'{fn} tab {i}')
            except Exception as e: issues.append(f'{fn} tab {i}: {str(e)[:100]}')
        clear()
    check('E1 menus open', opened >= len(opens) - 3, opened)
    menu_issues = [x for x in issues]
    check('E2 no NaN / undefined / raw i18n keys in any menu or tab', not menu_issues, menu_issues[:12])

    # ================= F spirits
    E("()=>{const s=MPG.Ctl.s,sc=MPG.Ctl.scene;s.time.min=9*60;sc.placePlayer(8,10,'out');sc.spirits.sync();MPG.Ctl.after&&MPG.Ctl.after(false)}"); time.sleep(1)
    n_sp = E("()=>MPG.Ctl.scene.spirits.ents.size")
    check('F1 6 spirits spawned in the world', n_sp == 6, n_sp)
    E("()=>MPG.Ctl.scene.doCmd('whistle')"); time.sleep(0.8)
    E("()=>{const sc=MPG.Ctl.scene;sc.player.face={x:1,y:0};sc.doCmd('throw')}"); time.sleep(1.2)
    modes = E("()=>[...MPG.Ctl.scene.spirits.ents.values()].map(e=>e.mode).join(',')")
    check('F2 whistle + throw change spirit modes without errors', modes and not errs, (modes, errs[:3]))
    en0 = E("()=>MPG.Ctl.s.spirits.map(x=>x.en).join(',')")
    E("()=>{const s=MPG.Ctl.s;for(const x of s.spirits)x.en=10;}")
    sp0 = E("()=>MPG.Ctl.s.spirits[0]")
    r = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim,sp=s.spirits[0];const opts=S.spiritFoodOptions?S.spiritFoodOptions(s,sp):null;s.inv.dish_khai_jiao=(s.inv.dish_khai_jiao||0)+1;let r;try{const o=(S.spiritFoodOptions(s,sp)||[])[0];if(o)S.invAdd(s,o.key,1);r=o?S.feedSpirit(s,sp,o.key):'no food options'}catch(e){r='ERR '+e.message}return JSON.stringify([r,sp.en])}""")
    check('F3 feeding a tired spirit a dish restores energy', '"ok":true' in r and not r.endswith(',10]'), r)
    xp = E("()=>{const s=MPG.Ctl.s,S=MPG.Sim,sp=s.spirits[1];const st=sp.stage;S.spiritXP(s,sp.id,10000);return [st,sp.stage]}")
    check('F4 spirit levels up with XP', xp[1] > xp[0], xp)
    E("()=>{const s=MPG.Ctl.s;s.p42.quarrel={a:s.spirits[0].id,b:s.spirits[1].id,day:s.time.day,fed:{}};MPG.Ctl.scene._sg42=99999}"); time.sleep(0.6)
    check('F5 quarrel: two spirits stop working', E("()=>!MPG.Sim.spiritCanWork(MPG.Ctl.s.spirits[0])"))
    E("()=>{const s=MPG.Ctl.s;s.granary=10;MPG.Ctl.service('phosop')}"); time.sleep(0.3)
    E("()=>{const b=document.querySelector('#modal [data-b]');b&&b.click()}"); time.sleep(0.3); clear()
    check('F6 Mae Phosop blessing ends the quarrel', E("()=>!MPG.Ctl.s.p42.quarrel"))
    inv0 = E("()=>Object.keys(MPG.Ctl.s.inv).filter(k=>/^(fish_|junk_)/.test(k)).reduce((a,k)=>a+MPG.Ctl.s.inv[k],0)")
    E("""()=>{const s=MPG.Ctl.s;for(const x of s.spirits)x.en=100;const b=s.spirits.find(x=>x.type==='berry');s.p42.jobs[b.id]='fish';MPG.Sim.tick(s,240)}""")
    inv1 = E("()=>Object.keys(MPG.Ctl.s.inv).filter(k=>/^(fish_|junk_)/.test(k)).reduce((a,k)=>a+MPG.Ctl.s.inv[k],0)")
    check('F7 berry spirit fishing job produces catches', inv1 > inv0, (inv0, inv1))
    E("()=>MPG.Ctl.openSpirits42()"); time.sleep(0.3); scan('spirits panel')
    E("()=>{const b=document.querySelector('#modal [data-sel]');b&&b.click()}"); time.sleep(0.2); clear()
    E("()=>MPG.Ctl.openStatus45&&MPG.Ctl.openStatus45('spirits')"); time.sleep(0.3); scan('status spirits')
    for i in range(4):
        E(f"()=>{{const b=[...document.querySelectorAll('#modal [data-up],#modal [data-down],#modal [data-ord]')][{i}];b&&b.click()}}"); time.sleep(0.15)
    scan('status spirits order'); pg.screenshot(path=str(SHOTS / 'F_spirits.png')); clear()
    check('F8 spirit panels clean + no errors', not [x for x in issues if 'spirit' in x] and not errs, ([x for x in issues if 'spirit' in x], errs[:3]))
    b.close()

    # ================= G big farm
    b, pg, errs = boot(p); E = pg.evaluate
    days = 20 if QUICK else 60
    setup = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.player.money=3000000;s.time.day=2;s.time.min=10*60;
      S.ensureP43(s).done.coop1=1;S.ensureP43(s).done.coop2=1;s.coop.capacity=24;S.devRun(s,'barn');S.ensureP4(s).cap=8;S.ensureP43(s).done.barn2=1;
      const out={buy:[]};const cat=S.rancherCatalog(s);
      for(let i=0;s.chickens.filter(c=>c.alive).length<24&&i<40;i++){const br=['chicken_native','chicken_leghorn','chicken_rir','chicken_silkie'][i%4];const r=S.buy(s,br);if(!r.ok){out.buy.push(br+':'+r.reason);break;}}
      const cats=S.ranchCatalog?S.ranchCatalog(s):[];out.ranchCat=cats.map(i=>i.id).join(',');
      for(let i=0;S.aliveAnimals(s).length<8&&i<12;i++){const k=i%2?'animal_sheep':'animal_cow';const r=S.buyRanch?S.buyRanch(s,k):{ok:false,reason:'nofn'};if(!r.ok){out.buy.push(k+':'+r.reason);break;}}
      const r4=S.ensureP4(s);r4.tools.pail=true;r4.tools.shears=true;r4.tools.brush=true;r4.hay=200;s.inv.feed=500;
      MPG.Ctl.scene.rebuildChickens();MPG.Ctl.scene.refreshWorld();MPG.Ctl.after&&MPG.Ctl.after(false);
      out.ch=s.chickens.filter(c=>c.alive).length;out.an=S.aliveAnimals(s).length;out.money=s.player.money;return out}""")
    check('G1 bought 24 chickens and 8 cows/sheep through the shops', setup['ch'] == 24 and setup['an'] == 8, setup)
    E("()=>{const sc=MPG.Ctl.scene,z=MPG.ZONES419.coop3;sc.applyRoomLevels419();sc.placePlayer(z.arrive[0],z.arrive[1]-3,'coop')}"); time.sleep(1.2); pg.screenshot(path=str(SHOTS / 'G_coop24.png'))
    fps = E("()=>new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(n/2)};requestAnimationFrame(f)})")
    E("()=>{const sc=MPG.Ctl.scene,z=MPG.ZONES419.barn2;sc.placePlayer(z.arrive[0],z.arrive[1]-3,'barn')}"); time.sleep(1.2); pg.screenshot(path=str(SHOTS / 'G_barn8.png'))
    log, bad = [], []
    for d in range(days):
        r = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.time.min=8*60;const o={};
          try{S.fillTrough&&S.fillTrough(s);for(let k=0;k<5;k++)S.cleanCoop(s);s.inv.medicine=50;for(const c of s.chickens.filter(c=>c.alive&&c.sick))S.giveMedicine(s,c);for(const a of S.aliveAnimals(s))if(a.sick)S.medicateAnimal(s,a);}catch(e){o.e1=e.message}
          for(const c of s.chickens.filter(c=>c.alive)){try{if(!c.pettedToday)S.petChicken(s,c)}catch(e){o.e2=e.message}}
          try{o.eggs=S.collectNest(s)}catch(e){o.e3=e.message}
          try{S.fillBarnTrough&&S.fillBarnTrough(s)}catch(e){o.e4=e.message}
          for(const a of S.aliveAnimals(s)){try{S.petAnimal(s,a);S.brushAnimal(s,a);if(a.ready)S.harvestAnimal(s,a,a.kind==='cow'?'pail':'shears')}catch(e){o.e5=e.message}}
          if(S.ensureP4(s).hay<50)S.ensureP4(s).hay+=100; if((s.inv.feed||0)<50)s.inv.feed=200;
          o.money=s.player.money;o.ch=s.chickens.filter(c=>c.alive).length;o.an=S.aliveAnimals(s).length;o.day=s.time.day;return o}""")
        if any(k.startswith('e') and k != 'eggs' for k in r): bad.append((d, r))
        if d % 10 == 9 or d == days - 1:
            try: E("()=>{MPG.Ctl.s.time.min=22*60;MPG.Ctl.sleep()}"); time.sleep(1.8); E("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
            except Exception as e: bad.append((d, str(e)[:100]))
        else:
            E("()=>{const s=MPG.Ctl.s;s.time.min=22*60;MPG.Sim.endDay(s);MPG.Ctl.scene.onNewDay&&MPG.Ctl.scene.onNewDay(s);}")
        st = E("()=>{const s=MPG.Ctl.s;return [s.time.day,s.player.money,s.chickens.filter(c=>c.alive).length,MPG.Sim.aliveAnimals(s).length,Object.keys(s.inv).filter(k=>!Number.isFinite(s.inv[k])).join(',')]}")
        log.append(st)
        if not isinstance(st[1], (int, float)) or st[1] != st[1] or st[4]: bad.append((d, st))
    check(f'G2 {days} days with a full farm: no exceptions / NaN', not bad and not errs, (bad[:4], errs[:3]))
    check('G3 animals survive good care (feed, sweep x5, medicine)', log[-1][2] >= 20 and log[-1][3] >= 7, log[-1])
    check('G4 frame rate with 24 chickens (headless software render)', fps >= 15, fps)
    # every recipe
    E("""()=>{const s=MPG.Ctl.s;for(const k of Object.keys(MPG.RECIPES))if(!s.recipes.includes(k))s.recipes.push(k);
      for(const k of ['crop_morning_glory','crop_corn','crop_pumpkin',...Object.keys(MPG.FISH).slice(0,4).map(f=>'fish_'+f),...Object.keys(MPG.FORAGE).map(f=>'forage_'+f),'milk_A','cheese_A','rice','seasoning'])MPG.Sim.invAdd(s,k,10);
      s.eggs['native|A|0']=40;s.eggs['native|S|0']=10;}""")
    cook = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim,out={};for(const k of Object.keys(MPG.RECIPES)){const can=S.canCook(s,k);let r=null;try{r=can?S.cook(s,k):null}catch(e){r={err:e.message}}
        out[k]=can?(r&&r.ok?'ok':JSON.stringify(r)):'missing:'+Object.keys(MPG.RECIPES[k].ing).filter(i=>!S.canCook(s,k)).join('+');}return out}""")
    okn = sum(1 for v in cook.values() if v == 'ok')
    check('G5 recipes cook and take ingredients', okn >= len(cook) - 4, cook)
    stam = E("()=>{const s=MPG.Ctl.s;s.player.stamina=10;const k=Object.keys(s.inv).find(k=>k.startsWith('dish_')&&s.inv[k]>0);const before=s.player.stamina;const r=MPG.Sim.eatDish?MPG.Sim.eatDish(s,k):(MPG.Sim.eat?MPG.Sim.eat(s,k):null);return [k,before,s.player.stamina,JSON.stringify(r)]}")
    check('G6 eating a dish restores stamina', stam[2] > stam[1], stam)
    E("()=>MPG.Ctl.openKitchen()"); time.sleep(0.3); scan('kitchen'); pg.screenshot(path=str(SHOTS / 'G_kitchen.png')); clear()
    check('G7 no page errors', not errs, errs[:5])
    b.close()

print('\nissues:', json.dumps(issues, ensure_ascii=False, indent=1)[:3000])
print(f"\np419_play: {sum(1 for _, c in res if c)} passed, {sum(1 for _, c in res if not c)} failed")
sys.exit(1 if any(not c for _, c in res) else 0)
