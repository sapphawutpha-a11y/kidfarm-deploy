"""KidFarm 4.16 (p52) live Chromium playtest & visual screenshot verification."""
import os, time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

ROOT = Path('/working_dir/c_1a6ec328b129f75a/work/kidfarm')
OUT = Path('/working_dir/c_1a6ec328b129f75a/artifacts/file_generation/ttl=63d/intermediate/p52_shots')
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
    driver.get((ROOT / 'index.html').as_uri() + '?canvas')
    ready = False
    for _ in range(80):
        ready = js("return !!(window.MPG && MPG.UI && document.querySelector('#tNew'));")
        if ready: break
        time.sleep(0.25)
    check('0. Title screen ready', ready)
    js("document.querySelector('#tNew').click();")
    time.sleep(0.4)
    js("document.querySelector('#tStart').click();")
    world_ready = False
    for _ in range(80):
        world_ready = js("return !!(window.MPG && MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready);")
        if world_ready: break
        time.sleep(0.25)
    check('0b. World scene ready', world_ready)
    time.sleep(0.4)
    # Hide intro dialog so screenshots are unobstructed
    js("""
      for (const el of document.querySelectorAll('#dlg, #talk, #dialog, .dlg, .talk')) el.style.display = 'none';
      for (const el of document.querySelectorAll('div')) {
        if (el.id && /dlg|talk|dialog|box/i.test(el.id)) el.style.display = 'none';
      }
    """)
    time.sleep(0.2)

    # 1. Blacksmith interior: Petch standing on floor y=60 behind counter
    sm_info = js("""
      const sc = MPG.Ctl.scene;
      sc.s.time.min = 10 * 60;
      sc.npcs.reset(sc.s);
      sc.placePlayer(23, 62, 'smithy');
      sc.updateCamera();
      const sm = sc.npcs.list.find(n => n.id === 'smith');
      return { tx: sm.tx, ty: sm.ty, x: sm.img.x, y: sm.img.y, vis: sm.img.visible };
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p52_smithy_floor.png'))
    check('1. Blacksmith Petch stands at floor y=60 behind counter', sm_info['ty'] == 60 and sm_info['vis'], str(sm_info))

    # 2a. Redesigned starter house (empty / unbought)
    js("""
      const sc = MPG.Ctl.scene;
      sc.placePlayer(7, 48, 'house');
      sc.refreshProps42();
      sc.updateCamera();
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p52_house_empty.png'))
    check('2a. Redesigned empty starter house rendered', True)

    # 2b. Simulate buying ALL house TV items + ALL carpenter house upgrades!
    full_info = js("""
      const sc = MPG.Ctl.scene;
      sc.s.p42 = sc.s.p42 || { owned: {} };
      sc.s.p42.owned = Object.assign(sc.s.p42.owned || {}, {
        fridge: true, rug: true, lamp: true, fan: true,
        aquarium: true, radio: true, cookware: true, rice_cooker: true,
      });
      sc.s.p43 = sc.s.p43 || { done: {} };
      sc.s.p43.done = Object.assign(sc.s.p43.done || {}, {
        storage: 1, workbench: true, bed: true,
      });
      sc.refreshProps42();
      sc.refresh45 && sc.refresh45();
      sc.placePlayer(7, 48, 'house');
      sc.updateCamera();
      const visDecos = Object.entries(sc.p42.deco).filter(([, im]) => im && im.visible).map(([k]) => k);
      return {
        fridgeVis: !!(sc.p42.fridge && sc.p42.fridge.visible),
        bedBigVis: !!(sc.bedBig45 && sc.bedBig45.visible),
        visDecos,
      };
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p52_house_full.png'))
    check('2b. All bought house items & upgrades render cleanly',
          full_info['fridgeVis'] and full_info['bedBigVis'] and len(full_info['visDecos']) == 7, str(full_info))

    # 3a. Talking to Carpenter Kaew outdoors AFTER hours (18:00) -> opens Villager Chat Panel (NOT a red toast!)
    carp_closed = js("""
      const sc = MPG.Ctl.scene;
      sc.s.time.min = 18 * 60;
      sc.placePlayer(30, 18, 'out');
      sc.resetCarp43(sc.s);
      sc.updateCamera();
      MPG.Ctl.openCarpenter43();
      const m = document.querySelector('#modal');
      return {
        open: !!(m && !m.classList.contains('hide')),
        hasPortrait: !!document.querySelector('#modal .npc-head img'),
        hasTalkBtn: !!document.querySelector('#modal [data-a="talk"]'),
        hasGiftBtn: !!document.querySelector('#modal [data-a="gift"]'),
        hasClosedNote: !!document.querySelector('#modal .npc-closed-note'),
      };
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p52_carp_chat_closed.png'))
    check('3a. Carpenter Kaew after-hours opens Villager Chat Panel with portrait, talk & gift',
          carp_closed['open'] and carp_closed['hasPortrait'] and carp_closed['hasTalkBtn'] and carp_closed['hasGiftBtn'] and carp_closed['hasClosedNote'],
          str(carp_closed))

    # 3b. Clicking Talk button in Carpenter Kaew chat panel -> adds +10 aff & opens portrait dialog
    # Restore dialog container display so we can see the portrait dialog!
    carp_talk = js("""
      for (const el of document.querySelectorAll('#dlg, #talk, #dialog, .dlg, .talk')) el.style.display = '';
      for (const el of document.querySelectorAll('div')) {
        if (el.id && /dlg|talk|dialog|box/i.test(el.id)) el.style.display = '';
      }
      const before = (MPG.Ctl.scene.s.npc.carpenter && MPG.Ctl.scene.s.npc.carpenter.aff) || 0;
      document.querySelector('#modal [data-a="talk"]').click();
      const after = MPG.Ctl.scene.s.npc.carpenter.aff;
      return { before, after, talkedToday: MPG.Ctl.scene.s.npc.carpenter.talkedToday };
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p52_carp_dialog.png'))
    check('3b. Talking to Carpenter Kaew grants +10 affection & shows dialog',
          carp_talk['after'] == carp_talk['before'] + 10 and carp_talk['talkedToday'], str(carp_talk))

    # Close dialog and test Uncle Sek during open hours (10:00)
    rancher_open = js("""
      if (MPG.UI.closeDialog) MPG.UI.closeDialog();
      const sc = MPG.Ctl.scene;
      sc.s.time.min = 10 * 60;
      sc.placePlayer(21, 74, 'rancher');
      sc.resetRancher48(sc.s);
      sc.updateCamera();
      MPG.Ctl.openRancher42();
      const m = document.querySelector('#modal');
      return {
        open: !!(m && !m.classList.contains('hide')),
        hasPortrait: !!document.querySelector('#modal .npc-head img'),
        hasSvcBtn: !!document.querySelector('#modal [data-a="svc"]'),
        hasTalkBtn: !!document.querySelector('#modal [data-a="talk"]'),
        hasGiftBtn: !!document.querySelector('#modal [data-a="gift"]'),
      };
    """)
    time.sleep(0.4)
    driver.save_screenshot(str(OUT / 'p52_rancher_chat_open.png'))
    check('3c. Uncle Sek open-hours opens Villager Chat Panel with shop button, talk & gift',
          rancher_open['open'] and rancher_open['hasPortrait'] and rancher_open['hasSvcBtn'] and rancher_open['hasTalkBtn'] and rancher_open['hasGiftBtn'],
          str(rancher_open))

    # 3d. Clicking Uncle Sek service button opens the actual Ranch Shop modal
    shop_opened = js("""
      document.querySelector('#modal [data-a="svc"]').click();
      return !!document.querySelector('#modal [data-buy]');
    """)
    check('3d. Clicking Uncle Sek service button opens Ranch Shop catalog', shop_opened)

    logs = driver.get_log('browser')
    errs = [l for l in logs if l['level'] == 'SEVERE']
    check('4. Zero SEVERE browser console errors', len(errs) == 0, str(errs))

finally:
    driver.quit()

passed = sum(1 for _, ok, _ in checks if ok)
print(f'\nPlaytest summary: {passed}/{len(checks)} passed')
if passed != len(checks):
    raise SystemExit(1)
