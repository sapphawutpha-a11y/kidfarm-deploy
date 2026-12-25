"""Phase 4.0 browser QA: python tests/qa/p40_play.py"""
import os, pathlib, json, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2]
URL = ROOT.joinpath('index.html').as_uri() + '?canvas'
CH = os.environ.get('CHROME_PATH', '/opt/pw-browsers/chromium-current/chrome-linux64/chrome')
SHOTS = pathlib.Path(__file__).with_name('shots'); SHOTS.mkdir(exist_ok=True)
res = []
def check(n, c, info=''): res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else info)
OSC = "window.__osc=0;const _co=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){window.__osc++;return _co.apply(this,arguments)};"
def boot(pg, new=True):
    pg.goto(URL, wait_until='domcontentloaded', timeout=90000); pg.wait_for_timeout(3500)
    if new: pg.evaluate("()=>document.querySelector('#tNew').click()"); pg.wait_for_timeout(300); pg.evaluate("()=>document.querySelector('#tStart').click()")
    else: pg.evaluate("()=>document.querySelector('#tContinue').click()")
    pg.wait_for_timeout(3500)
    for _ in range(40):
        if not pg.evaluate("()=>!!MPG.UI.dialogQueue"): break
        pg.keyboard.press('Space'); pg.wait_for_timeout(100)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH)
    ctx = b.new_context(viewport={'width': 1000, 'height': 600}); ctx.add_init_script(OSC)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    boot(pg); E = pg.evaluate
    # --- site sign before purchase
    E("()=>{MPG.Ctl.scene.placePlayer(24,6,'out');const sc=MPG.Ctl.scene;sc.player.face={x:0,y:-1};sc.player.dir=1}"); pg.wait_for_timeout(300)
    check('barn shows construction site before purchase', E("()=>MPG.Ctl.scene.buildingSprites.barn.texture.key==='barnSite'"))
    E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); pg.wait_for_timeout(200)
    check('sign opens "what you get" panel (3A)', E("()=>MPG.UI.modalOpen && document.querySelectorAll('#modal .site40 li').length===5"))
    check('buy disabled without money', E("()=>document.querySelector('#modal [data-buy]').disabled"))
    pg.screenshot(path=str(SHOTS / 'p40_site_panel.png')); E("()=>MPG.UI.closeModal()")
    # door locked
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(26,6,'out');sc.player.face={x:0,y:-1};sc.player.dir=1}"); pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(600); pg.keyboard.up('ArrowUp')
    check('barn door locked before built', E("()=>MPG.Ctl.scene.room==='out'"))
    # buy
    E("()=>{MPG.Ctl.s.player.money=200000;MPG.Ctl.openBarnSite()}"); pg.wait_for_timeout(150); pg.click('#modal [data-buy]'); pg.wait_for_timeout(200)
    check('barn bought: 15,000 charged', E("()=>MPG.Ctl.s.player.money===185000 && MPG.Ctl.s.ranch.built"))
    E("()=>{const C=MPG.Ctl;C.sleep(false)}"); pg.wait_for_timeout(2500)
    for _ in range(20):
        if not E("()=>!!MPG.UI.dialogQueue || MPG.UI.modalOpen"): break
        E("()=>{MPG.UI.closeModal&&MPG.UI.closeModal()}"); pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    check('barn built next morning (exterior texture)', E("()=>MPG.Sim.barnReady(MPG.Ctl.s) && MPG.Ctl.scene.buildingSprites.barn.texture.key==='barn'"))
    # shop shows ranch items
    E("()=>{MPG.Ctl.s.time.min=9*60;MPG.Ctl.openRancher42()}"); pg.wait_for_timeout(200)
    check('rancher lists cow, sheep, hay, tools', E("()=>['animal_cow','animal_sheep','hay','tool_pail','tool_shears','tool_brush','breed_kit'].every(i=>document.querySelector(`#modal [data-buy=\"${i}\"]`))"))
    pg.click('#modal [data-buy="animal_cow"]'); pg.wait_for_timeout(150); pg.click('#modal [data-buy="animal_sheep"]'); pg.wait_for_timeout(150)
    for t_ in ['tool_pail', 'tool_shears', 'tool_brush']: pg.click(f'#modal [data-buy="{t_}"]'); pg.wait_for_timeout(120)
    E("()=>MPG.Sim.buy(MPG.Ctl.s,'grass_seed',5)")  # 4.2: grass seed moved to Grandma Pha
    E("()=>MPG.UI.closeModal()")
    check('bought 2 animals, tools added to toolbar', E("()=>MPG.Sim.aliveAnimals(MPG.Ctl.s).length===2 && MPG.Ctl.TOOLS.includes('pail') && MPG.Ctl.TOOLS.includes('shears') && document.querySelectorAll('#toolbar .slot').length===11"))
    # interior: trough, door lever, machines
    E("()=>MPG.Ctl.scene.placePlayer(72,47,'barn')"); pg.wait_for_timeout(500)
    def use(tx, ty, fx, fy):
        px, py = tx * 16 + 8 - fx * 16, (ty - fy) * 16 + 12
        E(f"()=>{{const sc=MPG.Ctl.scene;sc.player.x={px};sc.player.y={py};sc.player.face={{x:{fx},y:{fy}}};sc.doAction(sc.targetTile())}}"); pg.wait_for_timeout(150)
    use(71, 45, 0, -1)
    check('fill barn trough from hay box', E("()=>MPG.Ctl.s.ranch.trough===2 && MPG.Ctl.s.ranch.hay===8"))
    use(68, 49, -1, 0)
    check('barn door lever toggles', E("()=>MPG.Ctl.s.ranch.doorOpen===true")); use(68, 49, -1, 0)
    pg.wait_for_timeout(600); pg.screenshot(path=str(SHOTS / 'p40_interior.png'))
    # animal menu
    E("()=>{MPG.Ctl.selectTool(0);const a=MPG.Ctl.s.ranch.animals[0];MPG.Ctl.onAnimal(a)}"); pg.wait_for_timeout(200)
    check('animal menu: pet / brush buttons', E("()=>!!document.querySelector('#modal [data-pet]') && !document.querySelector('#modal [data-brush]').disabled"))
    pg.screenshot(path=str(SHOTS / 'p40_animal_menu.png'))
    pg.click('#modal [data-pet]'); pg.wait_for_timeout(150)
    E("()=>MPG.Ctl.onAnimal(MPG.Ctl.s.ranch.animals[0])"); pg.wait_for_timeout(150); pg.click('#modal [data-brush]'); pg.wait_for_timeout(150)
    check('pet + brush raise hearts', E("()=>MPG.Ctl.s.ranch.animals[0].aff>=45"))
    # milking via pail tool
    E("()=>{const s=MPG.Ctl.s,a=s.ranch.animals[0];a.ready=true;a.readyGrade='A';MPG.Ctl.selectTool(MPG.Ctl.TOOLS.indexOf('pail'));MPG.Ctl.onAnimal(a)}"); pg.wait_for_timeout(150)
    check('pail milks the cow -> milk_A', E("()=>MPG.Ctl.s.inv.milk_A===1 && !MPG.Ctl.s.ranch.animals[0].ready"))
    E("()=>{MPG.Ctl.selectTool(0)}")
    use(76, 45, 0, -1); pg.wait_for_timeout(150)
    check('cheese press panel opens with milk', E("()=>MPG.UI.modalOpen && !!document.querySelector('#modal [data-put=\"milk_A\"]')"))
    pg.click('#modal [data-put="milk_A"]'); pg.wait_for_timeout(150); E("()=>MPG.UI.closeModal()")
    check('milk queued in press', E("()=>MPG.Ctl.s.ranch.press.length===1 && !MPG.Ctl.s.inv.milk_A"))
    # pasture planting + cutting through the real action path
    E("()=>{const s=MPG.Ctl.s;s.ranch.pasture={};MPG.Ctl.after()}")
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(29,24,'out')}"); pg.wait_for_timeout(300)
    use(30, 24, 1, 0)
    check('plant grass on pasture tile', E("()=>MPG.Ctl.s.ranch.pasture['30,24'] && MPG.Ctl.s.ranch.pasture['30,24'].planted && MPG.Ctl.s.inv.grass_seed===4"))
    E("()=>{MPG.Ctl.s.ranch.pasture['30,24'].stage=2;MPG.Ctl.after()}"); pg.wait_for_timeout(100)
    hay0 = E("()=>MPG.Ctl.s.ranch.hay"); use(30, 24, 1, 0)
    check('cut tall grass -> +1 hay', E("()=>MPG.Ctl.s.ranch.hay") == hay0 + 1)
    pg.screenshot(path=str(SHOTS / 'p40_pasture.png'))
    # album + kitchen
    E("()=>MPG.Ctl.openCompendium('ranch')"); pg.wait_for_timeout(200)
    check('album ranch tab renders', E("()=>MPG.UI.modalOpen && document.querySelector('#modal [data-ctab=\"ranch\"]')!==null"))
    E("()=>MPG.UI.closeModal()")
    check('ranch recipes known', E("()=>['cha_yen','khanom_khai','khai_cheese','khaopad_cheese'].every(r=>MPG.Ctl.s.recipes.includes(r))"))
    # save + reload keeps ranch; pre-4.0 backup
    E("()=>MPG.Ctl.save(true)"); pg.wait_for_timeout(500)
    boot(pg, new=False)
    check('reload keeps barn + animals', E("()=>MPG.Sim.barnReady(MPG.Ctl.s) && MPG.Sim.aliveAnimals(MPG.Ctl.s).length===2 && MPG.Ctl.scene.animal40.size===2"))
    E("()=>{MPG.Ctl.playing=false;MPG.Ctl.s=null;const k='mae-ploy-chicken-v2:slot1';const o=JSON.parse(localStorage.getItem(k));delete o.state.ranch;localStorage.setItem(k,JSON.stringify(o));localStorage.removeItem('mae-ploy-chicken-v2:backup_pre40_slot1')}")
    boot(pg, new=False)
    check('old (pre-4.0) save: backup written before migration', E("()=>{const b=localStorage.getItem('mae-ploy-chicken-v2:backup_pre40_slot1');return !!b && b.indexOf('\"ranch\"')<0}"))
    check('old save migrated and playable', E("()=>MPG.Ctl.s.ranch && MPG.Ctl.s.ranch.built===false && MPG.Ctl.scene.buildingSprites.barn.texture.key==='barnSite'"))
    # power saver states
    E("()=>MPG.Power.setMode('auto')"); pg.wait_for_timeout(1700)
    check('power: idle -> 30 fps', E("()=>MPG.Power.current()===30"), E("()=>MPG.Power.current()"))
    pg.keyboard.down('ArrowRight'); pg.wait_for_timeout(400)
    check('power: moving -> 60 fps', E("()=>MPG.Power.current()===60")); pg.keyboard.up('ArrowRight')
    E("()=>MPG.Ctl.openInventory()"); pg.wait_for_timeout(1700)
    check('power: menu open -> 20 fps', E("()=>MPG.Power.current()===20")); E("()=>MPG.UI.closeModal()")
    E("()=>MPG.Power.setMode('off')"); pg.wait_for_timeout(400)
    check('power off -> always 60', E("()=>MPG.Power.current()===60")); E("()=>MPG.Power.setMode('auto')")
    # deterministic frame count under a simulated 60 Hz display
    fr = E("""()=>{const L=MPG.game.loop;const out={};for(const n of [60,30,20,10]){const save=[L._limitRate,L.delta,L.lastTime];const cb=L.callback;let c=0;L.callback=()=>{c++};L._limitRate={60:1000/62,30:1000/31,20:1000/21,10:1000/10.5}[n];L.delta=0;let t=L.lastTime;for(let i=0;i<600;i++){t+=16.667+((i*7)%5-2)*0.3;L.stepLimitFPS(t)}L.callback=cb;[L._limitRate,L.delta,L.lastTime]=save;out[n]=Math.round(c/10)}return out}""")
    check('limiter: 60 Hz display -> 60/30/20/10 frames per second drawn', fr == {'60': 60, '30': 30, '20': 20, '10': 10}, fr)
    # music off: no oscillators
    E("()=>{MPG.Audio.unlock();MPG.Audio.setMusic(false);window.__osc=0}"); pg.wait_for_timeout(3000)
    check('music off: no silent oscillators created', E("()=>window.__osc") == 0, E("()=>window.__osc"))
    check('no page errors (desktop)', not errs, errs[:5])
    # mobile
    m = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); e2 = []
    m.on('pageerror', lambda e: e2.append(str(e)))
    boot(m)
    m.evaluate("()=>{MPG.Ctl.s.player.money=20000;MPG.Ctl.openBarnSite()}"); m.wait_for_timeout(300)
    check('mobile: site panel fits width', m.evaluate("()=>{const r=document.querySelector('#modal .panel, #modal > div').getBoundingClientRect();return r.right<=391 && r.left>=-1}"))
    m.screenshot(path=str(SHOTS / 'p40_mobile_site.png'))
    check('no page errors (mobile)', not e2, e2[:5])
    b.close()
f = [r for r in res if not r[1]]; print(f"\n{len(res) - len(f)}/{len(res)} passed")
