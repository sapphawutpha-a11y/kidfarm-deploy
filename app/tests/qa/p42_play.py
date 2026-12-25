"""Phase 4.2 browser QA: python tests/qa/p42_play.py"""
import os, pathlib, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
URLC = ROOT.joinpath('index.html').as_uri() + '?canvas'; URLW = ROOT.joinpath('index.html').as_uri()
CH = os.environ.get('CHROME_PATH', '/opt/pw-browsers/chromium-current/chrome-linux64/chrome')
SHOTS = pathlib.Path(__file__).with_name('shots'); SHOTS.mkdir(exist_ok=True)
res = []
def check(n, c, info=''): res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else info, flush=True)
def boot(pg, url=URLC):
    pg.goto(url, wait_until='domcontentloaded', timeout=120000); pg.wait_for_timeout(4000)
    pg.evaluate("()=>document.querySelector('#tNew').click()"); pg.wait_for_timeout(300); pg.evaluate("()=>document.querySelector('#tStart').click()"); pg.wait_for_timeout(4000)
    for _ in range(40):
        if not pg.evaluate("()=>!!MPG.UI.dialogQueue"): break
        pg.keyboard.press('Space'); pg.wait_for_timeout(80)
    pg.evaluate("()=>{const r=document.getElementById('rotate41');r&&r.remove()}")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH)
    bgl = p.chromium.launch(executable_path=CH, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1000, 'height': 600}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebGL' not in m.text else None)
    boot(pg); E = pg.evaluate
    def use(tx, ty, fx, fy, room, start=(8, 48)):
        px, py = tx * 16 + 8 - fx * 16, (ty - fy) * 16 + 12
        E(f"()=>{{const sc=MPG.Ctl.scene;sc.placePlayer({start[0]},{start[1]},'{room}');sc.player.x={px};sc.player.y={py};sc.player.face={{x:{fx},y:{fy}}};sc.doAction(sc.targetTile())}}"); pg.wait_for_timeout(200)
    # UI basics
    check('7: short date d/season/y', E("()=>/^\\d+\\/\\S+\\/\\d+$/.test(document.querySelector('#hDate').textContent)"), E("()=>document.querySelector('#hDate').textContent"))
    check('5: goal box hidden', E("()=>getComputedStyle(document.querySelector('#hInfoBox')).display==='none'"))
    check('2: floating labels gone, 6 wooden shop signs', E("()=>!document.getElementById('worldSigns') && MPG.Ctl.scene.signs42.length===6"))
    E("()=>{MPG.Ctl.s.time.min=22*60}"); E("()=>{MPG.Ctl.scene._sg42=99999}"); pg.wait_for_timeout(300)
    check('2: sign tag shows closed at night', E("()=>MPG.Ctl.scene.signs42.find(x=>x.room==='shop').tag.texture.key==='sign_closed'"))
    E("()=>{MPG.Ctl.s.time.min=9*60;MPG.Ctl.scene._sg42=99999}"); pg.wait_for_timeout(300)
    check('2: sign tag open in the day', E("()=>MPG.Ctl.scene.signs42.find(x=>x.room==='shop').tag.texture.key==='sign_open'"))
    check('11: wooden UI skin injected', E("()=>!!document.getElementById('skin42')"))
    # 6 notifications: pinned quests cannot be cleared
    E("()=>{MPG.UI.toast('ไก่ไข่แล้ว');document.querySelector('#hBell').click()}"); pg.wait_for_timeout(250)
    nq = E("()=>MPG.Sim.ensureP3(MPG.Ctl.s).quests.filter(q=>!q.done).length")
    check('6: notification tabs (4) + pinned requests', E("()=>document.querySelectorAll('#notifPop .tab42').length===4") and E("()=>document.querySelectorAll('#notifPop .np-row.pin').length") == nq, nq)
    E("()=>document.querySelector('#notifPop [data-clear]').click()"); pg.wait_for_timeout(150)
    check('6: clear keeps pinned requests', E("()=>document.querySelectorAll('#notifPop .np-row.pin').length") == nq)
    E("()=>document.querySelector('#notifPop [data-t=\"farm\"]').click()"); pg.wait_for_timeout(100)
    check('6: farm tab hides pinned', E("()=>document.querySelectorAll('#notifPop .np-row.pin').length===0"))
    pg.mouse.click(500, 300)
    # house objects
    E("()=>{MPG.Ctl.s.player.money=300000}")
    use(4, 49, -1, 0, 'house', (5, 49))
    check('8/9: TV turns on + opens shop', E("()=>MPG.UI.modalOpen && MPG.Ctl.scene.p42.tv.texture.key==='h_tv__on' && document.querySelectorAll('#modal [data-b]').length===12"))
    for id in ['fridge', 'bicycle', 'sprinkler', 'rice_cooker', 'rug', 'ball']: E(f"()=>document.querySelector('#modal [data-b=\"{id}\"]').click()"); pg.wait_for_timeout(80)
    check('9: 6 orders placed', E("()=>MPG.Ctl.s.p42.orders.length===6"))
    E("()=>MPG.UI.closeModal()"); pg.wait_for_timeout(100)
    check('8: TV off after closing', E("()=>MPG.Ctl.scene.p42.tv.texture.key==='h_tv__off'"))
    use(7, 45, 0, -1, 'house')
    check('8: chest opens visually while used', E("()=>MPG.Ctl.scene.houseProps41.storage.texture.key==='h_storage__open'"))
    E("()=>MPG.UI.closeModal()"); pg.wait_for_timeout(100)
    check('8: chest closes after', E("()=>MPG.Ctl.scene.houseProps41.storage.texture.key==='h_storage__closed'"))
    use(5, 47, 0, 1, 'house', (5, 46))
    check('K: calendar board opens 4 seasons, 4 festivals', E("()=>document.querySelectorAll('#modal .cal42').length===4 && document.querySelectorAll('#modal .cd.fest').length===4"))
    pg.screenshot(path=str(SHOTS / 'p42_calendar.png')); E("()=>MPG.UI.closeModal()")
    E("()=>{MPG.Sim.devRun(MPG.Ctl.s,'day +1');MPG.Ctl.scene.onNewDay();MPG.Ctl.after()}"); pg.wait_for_timeout(300)
    check('9: delivered next day, decor + fridge visible', E("()=>MPG.Sim.has42(MPG.Ctl.s,'fridge') && MPG.Ctl.scene.p42.fridge.visible && MPG.Ctl.scene.p42.deco.rug.visible && MPG.Ctl.scene.p42.out.bicycle.visible"))
    use(6, 45, 0, -1, 'house', (6, 46))
    check('8: fridge opens', E("()=>MPG.Ctl.scene.p42.fridge.texture.key==='h_fridge__open'")); E("()=>MPG.UI.closeModal()")
    pg.screenshot(path=str(SHOTS / 'p42_house.png'))
    # cooking animation
    E("()=>{const s=MPG.Ctl.s;s.eggs={'native|C|0':3};MPG.Ctl.openKitchen()}"); pg.wait_for_timeout(150)
    E("()=>document.querySelector('#modal [data-k]:not([disabled])').click()"); pg.wait_for_timeout(250)
    check('8: stove animation shown while cooking', E("()=>!!document.querySelector('#modal .stove42.go img')")); E("()=>MPG.UI.closeModal()")
    # bicycle speed
    E("()=>{MPG.UI.closeModal();MPG.Ctl.scene.placePlayer(6,12,'out');MPG.Ctl.s.player.stamina=100}"); pg.wait_for_timeout(300)
    for _ in range(30):
        if not E("()=>!!MPG.UI.dialogQueue || MPG.UI.modalOpen"): break
        E("()=>MPG.UI.closeModal()"); pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    MOVE = """(bike)=>{const sc=MPG.Ctl.scene,s=MPG.Ctl.s,I=MPG.Input,d=I.dir,sp=I.isSprinting;s.p42.owned.bicycle=bike;s.player.stamina=100;sc.placePlayer(6,12,'out');
      I.dir=()=>({x:1,y:0});I.isSprinting=()=>false;const x0=sc.player.x;for(let i=0;i<30;i++)sc.update(0,16.667);I.dir=d;I.isSprinting=sp;return sc.player.x-x0}"""
    x1, x0 = E(MOVE, True), 0; y1, y0 = E(MOVE, False), 0
    check('9: bicycle ~25% faster (30 fixed frames)', 1.2 <= (x1 - x0) / max(0.01, (y1 - y0)) <= 1.3, (x1 - x0, y1 - y0)); E("()=>{MPG.Ctl.s.p42.owned.bicycle=true}")
    # rancher + Pha split
    E("()=>{MPG.Ctl.s.time.min=10*60}"); use(33, 17, 1, 0, 'out', (32, 17))
    check('12: rancher shop opens with chickens/feed/pet food', E("()=>['chicken_native','feed','food_cat'].every(i=>document.querySelector(`#modal [data-buy=\"${i}\"]`))"))
    pg.screenshot(path=str(SHOTS / 'p42_rancher.png')); E("()=>MPG.UI.closeModal()")
    E("()=>MPG.Ctl.openShop()"); pg.wait_for_timeout(150)
    check('12: Pha no longer sells chickens/feed', E("()=>!document.querySelector('#modal [data-buy=\"chicken_native\"]') && !document.querySelector('#modal [data-buy=\"feed\"]') && !!document.querySelector('#modal [data-buy=\"log\"]')")); E("()=>MPG.UI.closeModal()")
    E("()=>MPG.Ctl.service('cook')"); pg.wait_for_timeout(150)
    n0 = E("()=>MPG.Ctl.s.recipes.length"); E("()=>document.querySelector('#modal [data-r]').click()"); pg.wait_for_timeout(150)
    check('10: recipes bought from Maprang', E("()=>MPG.Ctl.s.recipes.length") == n0 + 1); E("()=>MPG.UI.closeModal()")
    # contest
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.devRun(s,'animal cow 1');const a=MPG.Sim.aliveAnimals(s)[0];a.aff=1000;a.health=100;s.luck.today=2;s.time.day=20;s.time.min=10*60}")
    use(33, 17, 1, 0, 'out', (32, 17))
    check('13: contest button on cow contest day', E("()=>!!document.querySelector('#modal [data-contest=\"cow\"]')"))
    E("()=>document.querySelector('#modal [data-contest]').click()"); pg.wait_for_timeout(150); E("()=>document.querySelector('#modal [data-a]').click()"); pg.wait_for_timeout(200)
    check('13: cow wins gold + grade bonus', E("()=>MPG.Sim.aliveAnimals(MPG.Ctl.s)[0].gradeBonus===1 && MPG.Ctl.s.inv.ribbon_gold===1"))
    for _ in range(5): pg.keyboard.press('Space'); pg.wait_for_timeout(80)
    # sprites
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.devRun(s,'spirit berry 1');MPG.Sim.devRun(s,'spirit hom 1');MPG.Ctl.scene.refreshWorld();MPG.Ctl.openSpirits42()}"); pg.wait_for_timeout(200)
    check('15: sprites panel with job selects', E("()=>document.querySelectorAll('#modal select[data-job]').length===2"))
    hom = E("()=>MPG.Ctl.s.spirits.find(x=>x.type==='hom').id"); ber = E("()=>MPG.Ctl.s.spirits.find(x=>x.type==='berry').id")
    E(f"()=>{{const el=document.querySelector('#modal select[data-job=\"{hom}\"]');el.value='fish';el.dispatchEvent(new Event('change'))}}"); pg.wait_for_timeout(150)
    check('15: hom cannot fish', E(f"()=>!MPG.Ctl.s.p42.jobs[{hom}]"))
    E(f"()=>{{const el=document.querySelector('#modal select[data-job=\"{ber}\"]');el.value='fish';el.dispatchEvent(new Event('change'))}}"); pg.wait_for_timeout(150)
    check('15: berry assigned to fishing', E(f"()=>MPG.Ctl.s.p42.jobs[{ber}]==='fish'"))
    E(f"()=>document.querySelector('#modal [data-sel=\"{hom}\"]').click()"); pg.wait_for_timeout(100)
    check('15: throw pick stored', E(f"()=>MPG.Ctl.scene.spirits.selId==={hom}")); E("()=>MPG.UI.closeModal()")
    inv0 = E("()=>Object.keys(MPG.Ctl.s.inv).filter(k=>/^(fish_|junk_)/.test(k)).reduce((a,k)=>a+MPG.Ctl.s.inv[k],0)")
    E("()=>MPG.Sim.tick(MPG.Ctl.s,300)"); inv1 = E("()=>Object.keys(MPG.Ctl.s.inv).filter(k=>/^(fish_|junk_)/.test(k)).reduce((a,k)=>a+MPG.Ctl.s.inv[k],0)")
    check('15: fishing job produces fish/junk over time', inv1 > inv0, (inv0, inv1))
    E("()=>{const s=MPG.Ctl.s;s.p42.quarrel={a:s.spirits[0].id,b:s.spirits[1].id,day:s.time.day,fed:{}};MPG.Ctl.scene._sg42=99999}"); pg.wait_for_timeout(400)
    check('6(sprites): quarrelling sprites red + not working', E("()=>[...MPG.Ctl.scene.spirits.ents.values()].some(e=>e.angry42) && !MPG.Sim.spiritCanWork(MPG.Ctl.s.spirits[0])"))
    E("()=>{MPG.Ctl.s.granary=10;MPG.Ctl.service('phosop')}"); pg.wait_for_timeout(150); E("()=>document.querySelector('#modal [data-b]').click()"); pg.wait_for_timeout(150)
    check('blessing also ends the quarrel', E("()=>!MPG.Ctl.s.p42.quarrel"))
    # fishing: treasure is a separate step
    E("()=>{MPG.UI.closeModal();MPG._treasure42=1;MPG.Ctl.showFishCatchModal('nil',false)}"); pg.wait_for_timeout(200)
    check('17: treasure appears as its own step after the fish', E("()=>!!document.querySelector('#modal .gold42')"))
    pg.screenshot(path=str(SHOTS / 'p42_treasure.png'))
    [E("()=>{const b=document.querySelector('#modal [data-pull]');b&&b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))}") for _ in range(3)]; pg.wait_for_timeout(400)
    check('17: fish catch card shown after treasure step', E("()=>MPG.UI.modalOpen && !document.querySelector('#modal .gold42')")); E("()=>MPG.UI.closeModal()")
    check('17: no in-bar treasure during reel', E("()=>MPG.Sim.fishParams(MPG.Ctl.s,'nil',false).treasure===0"))
    # mine lift + ladder
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.noteFloor(s,5);s.player.money=5000;const sc=MPG.Ctl.scene;sc._liftAsked=false;sc.placePlayer(51,45,'mine');sc.enterMine(1)}"); pg.wait_for_timeout(900)
    check('7: lift menu offered at floor 1', E("()=>MPG.UI.modalOpen && !!document.querySelector('#modal [data-f=\"5\"]')"))
    E("()=>document.querySelector('#modal [data-f=\"5\"]').click()"); pg.wait_for_timeout(1200)
    check('7: lift to floor 5 costs 300', E("()=>MPG.Ctl.scene.mine.floor===5 && MPG.Ctl.s.player.money===4700"))
    E("()=>{MPG.Ctl.s.inv.ladder=1;MPG.Ctl.openInventory()}"); pg.wait_for_timeout(150)
    E("()=>[...document.querySelectorAll('#modal .body > button')].find(b=>b.textContent.includes('บันได')).click()"); pg.wait_for_timeout(1200)
    check('7: ladder goes down 3 floors', E("()=>MPG.Ctl.scene.mine.floor===8"))
    E("()=>MPG.Ctl.scene.exitMine()")
    # beach dig
    E("()=>{MPG.Ctl.scene.placePlayer(30,31,'out');MPG.Ctl.after()}"); pg.wait_for_timeout(300)
    check('8: 6-10 dig spots drawn', 6 <= E("()=>MPG.Ctl.scene.digImgs42.length") <= 10)
    sp = E("()=>MPG.Ctl.s.p42.dig.spots[0]")
    E(f"()=>{{const C=MPG.Ctl;C.selectTool(C.TOOLS.indexOf('hoe'));C.s.player.stamina=100}}")
    n0 = E("()=>MPG.Ctl.s.p42.dig.spots.length")
    use(sp['x'], sp['y'], 1, 0, 'out', (30, 31))
    check('8: hoe digs the spot (shell or treasure)', E("()=>MPG.Ctl.s.p42.dig.spots.length") == n0 - 1, (n0, E("()=>MPG.Ctl.s.p42.dig.spots.length")))
    pg.screenshot(path=str(SHOTS / 'p42_beach.png'))
    # pets
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.devRun(s,'pet');s.inv.food_cat=1;MPG.Ctl.selectTool(0);MPG.Ctl.openPet42('cat')}"); pg.wait_for_timeout(150)
    E("()=>document.querySelector('#modal [data-feed]').click()"); pg.wait_for_timeout(150)
    check('9-10: feeding the cat raises hearts', E("()=>MPG.Ctl.s.p42.pets.cat.aff===25 && MPG.Ctl.s.p42.pets.cat.fed"))
    # guide
    E("()=>MPG.Ctl.openGuide('spirits')"); pg.wait_for_timeout(200)
    check('4: guide has new sprite energy/job section', E("()=>document.querySelector('#modal').textContent.includes('งานประจำ')")); E("()=>MPG.UI.closeModal()")
    # 18 lock icon
    E("()=>MPG.Ctl.openCraft('charm_amulet')"); pg.wait_for_timeout(150)
    sz = E("()=>{const i=document.querySelector('#modal .lockline img');return i?i.getBoundingClientRect().width:0}")
    check('18: lock icon <= 16 px', 0 < sz <= 16, sz); E("()=>MPG.UI.closeModal()")
    # 14 autosave
    E("()=>{localStorage.removeItem('mae-ploy-chicken-v2:slot1');const s=MPG.Ctl.s;s.p42.lastSaveMin=s.time.day*1440+s.time.min-241}"); pg.wait_for_timeout(1600)
    check('14: autosave wrote the save after 4 in-game hours', E("()=>!!localStorage.getItem('mae-ploy-chicken-v2:slot1')"))
    check('no page errors (canvas)', not errs, errs[:5])
    # A: WebGL context loss -> save + overlay + canvas fallback
    w = bgl.new_page(viewport={'width': 900, 'height': 500}); e2 = []
    w.on('pageerror', lambda e: e2.append(str(e)))
    w.add_init_script("if(!sessionStorage.getItem('t42')){localStorage.removeItem('mae-ploy-chicken-v2:renderer');sessionStorage.setItem('t42','1')}")
    boot(w, URLW)
    isgl = w.evaluate("()=>MPG.game.renderer.type===Phaser.WEBGL")
    if isgl:
        w.evaluate("()=>{localStorage.removeItem('mae-ploy-chicken-v2:slot1');MPG.Ctl.s.player.money=4242}"); w.wait_for_timeout(1300)
        w.evaluate("()=>MPG.game.renderer.gl.getExtension('WEBGL_lose_context').loseContext()"); w.wait_for_timeout(600)
        check('A: context loss shows recovery overlay', w.evaluate("()=>!!document.getElementById('crash42')"))
        check('A: game saved at the moment of loss', w.evaluate("()=>JSON.parse(localStorage.getItem('mae-ploy-chicken-v2:slot1')).state.player.money===4242"))
        check('A: next load uses canvas renderer', w.evaluate("()=>localStorage.getItem('mae-ploy-chicken-v2:renderer')==='canvas'"))
        w.evaluate("()=>document.querySelector('#crash42 button').click()"); w.wait_for_timeout(4500)
        has_cont = w.evaluate("()=>!!document.querySelector('#tContinue')")
        w.evaluate("()=>document.querySelector('#tContinue').click()"); w.wait_for_timeout(5000)
        check('A: after reload the save continues on the CANVAS renderer', has_cont and w.evaluate("()=>MPG.game.renderer.type===Phaser.CANVAS && MPG.Ctl.s.player.money===4242"))
    else: check('A: WebGL available in test browser', False, 'no webgl')
    b.close(); bgl.close()
f = [r for r in res if not r[1]]; print(f"\n{len(res) - len(f)}/{len(res)} passed")
