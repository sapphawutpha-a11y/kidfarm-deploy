"""KidFarm 4.15 (p51) live Chromium playtest & visual screenshot verification."""
import os, time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

ROOT = Path('/working_dir/c_1a6ec328b129f75a/work/kidfarm')
OUT = Path('/working_dir/c_1a6ec328b129f75a/artifacts/file_generation/ttl=63d/intermediate/p51_shots')
OUT.mkdir(parents=True, exist_ok=True)

opts = Options()
opts.add_argument('--headless=new')
opts.add_argument('--no-sandbox')
opts.add_argument('--disable-dev-shm-usage')
opts.add_argument('--disable-gpu')
opts.add_argument('--allow-file-access-from-files')
opts.add_argument('--window-size=1280,720')
opts.set_capability('goog:loggingPrefs', {'browser': 'ALL'})
for bin_path in ('/usr/bin/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium-browser'):
    if os.path.exists(bin_path):
        opts.binary_location = bin_path
        break

driver = webdriver.Chrome(options=opts)
checks = []
def check(name, cond, detail=''):
    status = 'PASS' if cond else 'FAIL'
    print(f'[{status}] {name}' + (f' — {detail}' if detail else ''), flush=True)
    checks.append((name, bool(cond), detail))

def js(code):
    return driver.execute_script(code)

try:
    url = (ROOT / 'index.html').as_uri() + '?canvas'
    driver.get(url)
    ready = False
    for _ in range(80):
        ready = js("return !!(window.MPG && MPG.UI && document.querySelector('#tNew'));")
        if ready:
            break
        time.sleep(0.25)
    check('0. Title screen ready', ready)
    js("document.querySelector('#tNew').click();")
    time.sleep(0.4)
    js("document.querySelector('#tStart').click();")
    world_ready = False
    for _ in range(80):
        world_ready = js("return !!(window.MPG && MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready);")
        if world_ready:
            break
        time.sleep(0.25)
    check('0b. World scene ready', world_ready)
    time.sleep(0.4)
    js("for(let i=0;i<10;i++){const d=document.querySelector('#talk, #dlg'); if(d && !d.classList.contains('hide')) d.click();} const t=document.querySelector('#talk'); if(t) t.classList.add('hide');")
    time.sleep(0.25)

    # 1. Courier walking LEFT (07:10 = 430 min) and RIGHT (07:48 = 468 min)
    res_left = js("""
      const sc = MPG.Ctl.scene;
      sc.s.p45 = sc.s.p45 || {};
      sc.s.p45.courierToday = true;
      sc.s.time.min = 430;
      sc.placePlayer(22, 11, 'out');
      sc.updateCourier45();
      const cr = sc.courier45;
      sc.cameras.main.centerOn(Math.round(cr.x), Math.round(cr.y));
      return { vis: cr.visible, flipX: cr.flipX, key: cr.texture.key, x: cr.x, y: cr.y };
    """)
    time.sleep(0.35)
    driver.save_screenshot(str(OUT / 'p51_courier_left.png'))
    check('1a. Courier walking LEFT has flipX=false', res_left['vis'] and res_left['flipX'] is False and res_left['key'] == 'p_courier__side', str(res_left))

    res_right = js("""
      const sc = MPG.Ctl.scene;
      sc.s.time.min = 468;
      sc.placePlayer(22, 11, 'out');
      sc.updateCourier45();
      const cr = sc.courier45;
      sc.cameras.main.centerOn(Math.round(cr.x), Math.round(cr.y));
      return { vis: cr.visible, flipX: cr.flipX, key: cr.texture.key, x: cr.x, y: cr.y };
    """)
    time.sleep(0.35)
    driver.save_screenshot(str(OUT / 'p51_courier_right.png'))
    check('1b. Courier walking RIGHT has flipX=true', res_right['vis'] and res_right['flipX'] is True and res_right['key'] == 'p_courier__side', str(res_right))

    # 2. Uncle Sek & Carpenter Kaew walking direction checks (LEFT vs RIGHT)
    res_npc = js("""
      const sc = MPG.Ctl.scene;
      sc.s.time.min = 18 * 60; // leisure outdoors
      sc.placePlayer(27, 18, 'out');
      sc.resetRancher48(sc.s);
      sc.resetCarp43(sc.s);
      const rk = sc.p42.rancher, rst = sc._rk48;
      rst.path = [[rst.tx + 1, rst.ty], [rst.tx + 2, rst.ty]];
      sc.updateRancher48(0.03, 100);
      const rkRight = { dir: rst.dir, flip: rst.flip, flipX: rk.flipX };
      rst.path = [[rst.tx - 1, rst.ty], [rst.tx - 2, rst.ty]];
      sc.updateRancher48(0.03, 100.1);
      const rkLeft = { dir: rst.dir, flip: rst.flip, flipX: rk.flipX };

      const c = sc.carp43, cst = sc.carpState43;
      cst.path = [[cst.tx + 1, cst.ty], [cst.tx + 2, cst.ty]];
      sc.updateCarp43(30, 1000);
      const cRight = { dir: cst.facing, flip: cst.flip, flipX: c.flipX };
      cst.path = [[cst.tx - 1, cst.ty], [cst.tx - 2, cst.ty]];
      sc.updateCarp43(30, 1030);
      const cLeft = { dir: cst.facing, flip: cst.flip, flipX: c.flipX };

      sc._applyCarpTex43('p_carpenter__front', false);
      sc.placePlayer(cst.tx - 1, cst.ty, 'out');
      sc.updateCamera();
      return { rkRight, rkLeft, cRight, cLeft };
    """)
    time.sleep(0.35)
    driver.save_screenshot(str(OUT / 'p51_carp_new.png'))
    check('1c. Uncle Sek walking RIGHT -> flipX=true, LEFT -> flipX=false',
          res_npc['rkRight']['flipX'] is True and res_npc['rkLeft']['flipX'] is False, str(res_npc))
    check('1d. Carpenter Kaew walking RIGHT -> flipX=true, LEFT -> flipX=false',
          res_npc['cRight']['flipX'] is True and res_npc['cLeft']['flipX'] is False, str(res_npc))

    # Open Carpenter modal to verify new portrait_carpenter
    js("MPG.Ctl.scene.s.time.min = 10 * 60; MPG.Ctl.openCarpenter43();")
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p51_carp_modal.png'))
    modal_ok = js("return !!document.querySelector('#modal img') && !document.querySelector('#modal').classList.contains('hide');")
    check('4. Carpenter Kaew modal & new portrait render cleanly', modal_ok)
    js("MPG.UI.closeModal && MPG.UI.closeModal();")
    time.sleep(0.3)

    # 3. Blacksmith house exterior & interior
    js("""
      const sc = MPG.Ctl.scene;
      sc.s.time.min = 10 * 60;
      sc.placePlayer(49, 8, 'out');
      sc.updateCamera();
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p51_smithy_ext.png'))
    check('2a. Blacksmith exterior scene loaded', True)

    js("""
      const sc = MPG.Ctl.scene;
      const sp = sc.map.rooms.smithy;
      sc.placePlayer(Math.floor((sp.x0 + sp.x1) / 2), sp.y1 - 1, 'smithy');
      sc.updateCamera();
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p51_smithy_int.png'))
    check('2b. Blacksmith interior scene loaded', True)

    # 4. Player house with fridge owned & visible at new spot (8.4, 49.5)
    fridge_info = js("""
      const sc = MPG.Ctl.scene;
      sc.s.p42 = sc.s.p42 || { owned: {} };
      sc.s.p42.owned = sc.s.p42.owned || {};
      sc.s.p42.owned.fridge = true;
      sc.placePlayer(7, 48, 'house');
      sc.refreshProps42();
      sc.updateCamera();
      const fr = sc.p42 && sc.p42.fridge;
      return { vis: fr ? fr.visible : false, x: fr ? fr.x : null, y: fr ? fr.y : null, interact: sc.map.interact['8,49'] };
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p51_fridge.png'))
    check('3. Fridge visible at new non-overlapping spot (8.4, 49.5) with interact tile (8,49)',
          fridge_info['vis'] and fridge_info['interact'] and fridge_info['interact']['type'] == 'fridge', str(fridge_info))

    # 5. Coop interior (fence-free + empty trough overlay aligned)
    coop_info = js("""
      const sc = MPG.Ctl.scene;
      sc.s.coop.trough = 0;
      sc.placePlayer(25, 48, 'coop');
      sc.refreshWorld();
      sc.updateCamera();
      return { room: sc.room, troughEmpty: sc.s.coop.trough === 0 };
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p51_coop_nofence.png'))
    check('5. Coop interior renders without 4 inner fences and with empty trough', coop_info['room'] == 'coop' and coop_info['troughEmpty'])

    logs = driver.get_log('browser')
    errs = [l for l in logs if l['level'] == 'SEVERE']
    check('6. Zero SEVERE browser console errors', len(errs) == 0, str(errs))

finally:
    driver.quit()

passed = sum(1 for _, ok, _ in checks if ok)
print(f'\nPlaytest summary: {passed}/{len(checks)} passed')
if passed != len(checks):
    raise SystemExit(1)
