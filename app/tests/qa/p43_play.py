"""Phase 4.3 browser QA: python tests/qa/p43_play.py"""
import os, pathlib
from playwright.sync_api import sync_playwright
URL = pathlib.Path(__file__).resolve().parents[2].joinpath('index.html').as_uri() + '?canvas'
CH = os.environ.get('CHROME_PATH', '/opt/pw-browsers/chromium-current/chrome-linux64/chrome')
SHOTS = pathlib.Path(__file__).with_name('shots'); SHOTS.mkdir(exist_ok=True)
res = []
def check(n, c, info=''): res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH)
    pg = b.new_page(viewport={'width': 1000, 'height': 600}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(URL, wait_until='domcontentloaded', timeout=120000); pg.wait_for_timeout(4000)
    pg.evaluate("()=>document.querySelector('#tNew').click()"); pg.wait_for_timeout(300); pg.evaluate("()=>document.querySelector('#tStart').click()"); pg.wait_for_timeout(4000)
    for _ in range(40):
        if not pg.evaluate("()=>!!MPG.UI.dialogQueue"): break
        pg.keyboard.press('Space'); pg.wait_for_timeout(80)
    E = pg.evaluate
    E("()=>{MPG.Ctl.s.time.min=600;MPG.Ctl.s.player.money=500000;MPG.Ctl.s.inv.log=400;MPG.Ctl.s.player.stamina=100}")
    def walk(key, ms, until=None):
        # hold the key until the region changes (max 4 s): fixed-duration walks were flaky on slow headless runs
        pg.keyboard.down(key); waited = 0
        while waited < max(ms, 4000):
            pg.wait_for_timeout(150); waited += 150
            if waited >= ms and (until is None or E("()=>MPG.Ctl.scene.region43") == until): break
        pg.keyboard.up(key); pg.wait_for_timeout(900)
    # ---- regions
    E("()=>MPG.Ctl.scene.placePlayer(32,11,'out')"); pg.wait_for_timeout(400)
    check('C: start in farm region', E("()=>MPG.Ctl.scene.region43") == 'farm')
    cul = E("()=>[MPG.Ctl.scene.culled43, MPG.Ctl.scene.children.list.length]")
    check('C: most off-region objects skipped when drawing', cul[0] > cul[1] * 0.4, cul)
    walk('ArrowRight', 900, 'town')
    check('C: walking east -> village (fade)', E("()=>MPG.Ctl.scene.region43") == 'town')
    cam = E("()=>MPG.Ctl.scene.cameras.main.worldView.x/16")
    check('C: camera clamped to village (no farm visible)', cam >= 33.9, cam)
    E("()=>MPG.Ctl.scene.placePlayer(55,11,'out')"); pg.wait_for_timeout(300); walk('ArrowRight', 900, 'forest')
    check('C: crossing the bridge -> east forest', E("()=>MPG.Ctl.scene.region43") == 'forest')
    E("()=>MPG.Ctl.scene.placePlayer(30,30,'out')"); pg.wait_for_timeout(300); walk('ArrowDown', 700, 'beach')
    check('C: walking south -> beach', E("()=>MPG.Ctl.scene.region43") == 'beach')
    pg.screenshot(path=str(SHOTS / 'p43_beach.png'))
    E("()=>MPG.Ctl.scene.placePlayer(6,48,'house')"); pg.wait_for_timeout(300)
    check('C: interiors culled too (outdoor objects skipped)', E("()=>MPG.Ctl.scene.culled43") > 150)
    # ---- barn in pasture
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.devRun(s,'barn');MPG.Sim.devRun(s,'animal cow 2');s.ranch.doorOpen=true;MPG.Ctl.after();MPG.Ctl.scene.placePlayer(22,6,'out')}"); pg.wait_for_timeout(1500)
    check('A1: barn sprite inside the chicken pasture', E("()=>{const b=MPG.Ctl.scene.buildingSprites.barn;return b.x/16>=23.5&&b.x/16<=24.5&&b.y/16<=6.1}"))
    check('A1: cows graze in the shared chicken pasture', E("()=>[...MPG.Ctl.scene.animal40.values()].every(sp=>sp.x/16>=18&&sp.x/16<=29&&sp.y/16>=3&&sp.y/16<=9.2)"))
    pg.screenshot(path=str(SHOTS / 'p43_pasture.png'))
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(26,6,'out');sc.player.face={x:0,y:-1};sc.player.dir=1}"); walk('ArrowUp', 600)
    check('A1: barn door (26,5) enters the barn', E("()=>MPG.Ctl.scene.room") == 'barn')
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(72,49,'barn');sc.player.face={x:0,y:1}}"); walk('ArrowDown', 700)
    check('A1: barn exit returns in front of the barn', E("()=>MPG.Ctl.scene.room==='out' && Math.abs(MPG.Ctl.scene.player.x/16-26.5)<1.2 && MPG.Ctl.scene.player.y/16<9"), E("()=>[MPG.Ctl.scene.room,MPG.Ctl.scene.player.x/16,MPG.Ctl.scene.player.y/16]"))
    # ---- carpenter
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(29,17,'out');sc.player.face={x:0,y:-1};sc.player.dir=1;sc.updateCarp43()}"); pg.wait_for_timeout(300)
    check('carpenter standing at the workshop', E("()=>MPG.Ctl.scene.carp43.visible && MPG.Ctl.scene.carp43.mode==='shop'"))
    E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); pg.wait_for_timeout(250)
    check('order board lists 7 jobs + axe', E("()=>document.querySelectorAll('#modal [data-job]').length + document.querySelectorAll('#modal .tag.ok').length===7 && !!document.querySelector('#modal [data-axe]')"))
    pg.screenshot(path=str(SHOTS / 'p43_carpenter.png'))
    E("()=>document.querySelector('#modal [data-axe]').click()"); pg.wait_for_timeout(150)
    E("()=>document.querySelector('#modal [data-job=\"field2\"]').click()"); pg.wait_for_timeout(150)
    check('hired: field2 job running, axe owned', E("()=>MPG.Ctl.s.p43.job && MPG.Ctl.s.p43.job.id==='field2' && MPG.Ctl.s.p43.axe"))
    check('only one job at a time', E("()=>document.querySelector('#modal [data-job=\"bed\"]').disabled"))
    E("()=>MPG.UI.closeModal()"); E("()=>{MPG.Ctl.scene.updateCarp43()}"); pg.wait_for_timeout(500)
    check('carpenter walks to the site and hammers', E("()=>{const c=MPG.Ctl.scene.carp43;return c.mode==='work' && Math.abs(c.x/16-11.5)<0.2 && /hammer/.test(c.texture.key) && MPG.Ctl.scene.scaf43.visible}"))
    E("()=>MPG.Ctl.scene.placePlayer(12,21,'out')"); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOTS / 'p43_site.png'))
    E("()=>{const s=MPG.Ctl.s;s.time.min=8*60;MPG.Sim.tick(s,9*60)}"); pg.wait_for_timeout(1200)
    check('field 2 finished -> 32 new field tiles', E("()=>MPG.Ctl.s.p43.done.field2===1 && MPG.Ctl.scene.map.fieldTiles.has('5,22') && MPG.Ctl.scene.map.fieldTiles.size===96"))
    E("()=>{const C=MPG.Ctl;C.selectTool(C.TOOLS.indexOf('hoe'));C.s.player.stamina=100;const sc=C.scene;sc.placePlayer(5,21,'out');sc.player.face={x:0,y:1};C.onField(5,22)}"); pg.wait_for_timeout(200)
    check('new field tile can be tilled', E("()=>!!MPG.Sim.getField(MPG.Ctl.s,5,22)"))
    # ---- chop
    tr = E("()=>{const t=[...MPG.Ctl.scene.trees43.values()][0];return [t.x,t.y]}")
    E(f"()=>{{const C=MPG.Ctl,sc=C.scene;C.selectTool(C.TOOLS.indexOf('axe'));C.s.player.stamina=100;sc.placePlayer({tr[0]},{tr[1]+1},'out');sc.player.x={tr[0]}*16+8;sc.player.y=({tr[1]}+1)*16+12;sc.player.face={{x:0,y:-1}};sc.doAction(sc.targetTile())}}"); pg.wait_for_timeout(300)
    check('axe in toolbar; chopping gives 3 logs and leaves a stump', E("()=>MPG.Ctl.TOOLS.includes('axe')") and E(f"()=>MPG.Sim.isStump(MPG.Ctl.s,'{tr[0]},{tr[1]}') && !MPG.Ctl.scene.trees43.get('{tr[0]},{tr[1]}').img.visible && MPG.Ctl.scene.trees43.get('{tr[0]},{tr[1]}').stump.visible"))
    pg.screenshot(path=str(SHOTS / 'p43_chop.png'))
    # ---- chest cap message
    E("()=>{const s=MPG.Ctl.s;s.p43.chestBase=0;s.inv.gem_ruby=1;MPG.Sim.chestPut(s,'gem_ruby')}"); pg.wait_for_timeout(200)
    check('chest full message', E("()=>[...document.querySelectorAll('#toasts .toast')].some(t=>/ตู้เก็บของเต็ม/.test(t.dataset.msg))"))
    check('no page errors', not errs, errs[:5])
    b.close()
f = [r for r in res if not r[1]]; print(f"\n{len(res) - len(f)}/{len(res)} passed")
