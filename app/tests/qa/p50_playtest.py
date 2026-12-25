"""KidFarm 4.14 (p50) live Chromium playtest & visual screenshot verification."""
import os, sys, time, pathlib, json
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = pathlib.Path(__file__).with_name("shots")
SHOTS.mkdir(exist_ok=True)
URL = (ROOT / "index.html").as_uri() + "?canvas"

opts = Options()
opts.add_argument("--headless=new")
opts.add_argument("--no-sandbox")
opts.add_argument("--disable-dev-shm-usage")
opts.add_argument("--disable-gpu")
opts.add_argument("--allow-file-access-from-files")
opts.add_argument("--window-size=1280,720")
opts.set_capability("goog:loggingPrefs", {"browser": "ALL"})
for bin_path in ("/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"):
    if os.path.exists(bin_path):
        opts.binary_location = bin_path
        break

driver = webdriver.Chrome(options=opts)
driver.set_script_timeout(30)

passed = 0
failed = 0
failures = []

def check(name, ok, detail=""):
    global passed, failed
    if ok:
        passed += 1
        print(f"  ok   {name}" + (f" ({detail})" if detail else ""), flush=True)
    else:
        failed += 1
        failures.append((name, detail))
        print(f"  FAIL {name} -> {detail}", flush=True)

def E(js):
    return driver.execute_script(f"return ({js})();")

def shot(filename):
    path = SHOTS / filename
    driver.save_screenshot(str(path))
    print(f"  shot {filename}", flush=True)

try:
    driver.get(URL)
    ready = False
    for _ in range(80):
        ready = E("() => !!(window.MPG && MPG.UI && document.querySelector('#tNew'))")
        if ready:
            break
        time.sleep(0.25)
    check("title_ready", ready)
    E("() => document.querySelector('#tNew').click()")
    time.sleep(0.35)
    E("() => document.querySelector('#tStart').click()")
    scene_ready = False
    for _ in range(80):
        scene_ready = E("() => !!(MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready && MPG.Ctl.scene.s)")
        if scene_ready:
            break
        time.sleep(0.25)
    check("world_ready", scene_ready)
    time.sleep(0.4)
    # Close opening dialog
    E("""() => {
      const d = document.querySelector('#dlg');
      if (d) { d.click(); d.click(); d.click(); }
      if (MPG.UI.closeDialog) MPG.UI.closeDialog();
    }""")
    time.sleep(0.25)

    # ---------- 1. Chicken toast icon matches specific chicken ----------
    chk_toast = E("""() => {
      const sc = MPG.Ctl.scene, s = sc.s, c = s.chickens[0];
      sc.placePlayer(25, 49, 'coop');
      sc.updateCamera();
      const icHen = MPG.UI.chickenIcon(c);
      const icEgg = MPG.UI.icons.eggB;
      const icChick = MPG.UI.chickenIcon({ breed: 'golden', sex: 'hen', stage: 'chick' });
      const icRoo = MPG.UI.chickenIcon({ breed: 'silkie', sex: 'rooster', stage: 'adult' });
      // Trigger carry toast for ไข่มุก
      MPG.UI.toast('อุ้ม ' + c.name, 'good', icHen);
      MPG.UI.toast('วาง ' + c.name, '', icHen);
      const imgs = [...document.querySelectorAll('#toasts .toast img, .toast img')].map(el => el.src);
      return {
        name: c.name,
        matchesHen: icHen === MPG.UI.icons['hen_' + c.breed],
        notEgg: icHen !== icEgg,
        chickOk: icChick === MPG.UI.icons.chick_golden,
        rooOk: icRoo === MPG.UI.icons.roo_silkie,
        toastMatchesHen: imgs.length >= 1 && imgs.every(src => src === icHen),
        toastCount: imgs.length
      };
    }""")
    time.sleep(0.25)
    shot("p50_chicken_toast.png")
    check("chicken_toast_icon_native", chk_toast["matchesHen"] and chk_toast["notEgg"] and chk_toast["toastMatchesHen"], json.dumps(chk_toast, ensure_ascii=False))
    check("chicken_toast_icon_variants", chk_toast["chickOk"] and chk_toast["rooOk"], f"chick={chk_toast['chickOk']}, roo={chk_toast['rooOk']}")

    # ---------- 2. Coop trough empty (not culled!) vs filled ----------
    E("""() => {
      const sc = MPG.Ctl.scene;
      sc.s.coop.trough = 0;
      sc.placePlayer(25, 49, 'coop');
      sc.refreshWorld();
      sc.updateCamera();
    }""")
    time.sleep(0.7)  # wait past 250ms cull43 tick!
    trough_empty = E("""() => {
      const sc = MPG.Ctl.scene;
      const cov = sc.dyn.getChildren().find(o => o.texture && o.texture.key === 'coop_trough_empty');
      return { found: !!cov, vis: cov && cov.visible, cf: cov && cov.cameraFilter, x: cov && cov.x, y: cov && cov.y };
    }""")
    shot("p50_coop_trough_empty.png")
    check("coop_trough_empty_visible", trough_empty["found"] and trough_empty["vis"] and trough_empty["cf"] == 0, json.dumps(trough_empty))

    E("""() => {
      const sc = MPG.Ctl.scene;
      sc.s.inv.feed = 10;
      MPG.Sim.fillTrough(sc.s);
      sc.refreshWorld();
    }""")
    time.sleep(0.4)
    trough_full = E("""() => {
      const sc = MPG.Ctl.scene;
      const cov = sc.dyn.getChildren().find(o => o.texture && o.texture.key === 'coop_trough_empty');
      return { trough: sc.s.coop.trough, hasCover: !!cov };
    }""")
    shot("p50_coop_trough_full.png")
    check("coop_trough_full_no_cover", trough_full["trough"] >= 1 and not trough_full["hasCover"], json.dumps(trough_full))

    # ---------- 3. Barn trough empty (not culled!) ----------
    E("""() => {
      const sc = MPG.Ctl.scene;
      MPG.Sim.ensureP4(sc.s);
      sc.s.ranch.built = true;
      sc.s.ranch.trough = 0;
      sc.placePlayer(71, 49, 'barn');
      sc.refreshWorld();
      sc.updateCamera();
    }""")
    time.sleep(0.7)
    barn_empty = E("""() => {
      const sc = MPG.Ctl.scene;
      const cov = sc.dyn.getChildren().find(o => o.texture && o.texture.key === 'barn_trough_empty');
      return { found: !!cov, vis: cov && cov.visible, cf: cov && cov.cameraFilter };
    }""")
    shot("p50_barn_trough_empty.png")
    check("barn_trough_empty_visible", barn_empty["found"] and barn_empty["vis"] and barn_empty["cf"] == 0, json.dumps(barn_empty))

    # ---------- 4. Smithy interior (with Petch working at 10:00) ----------
    E("""() => {
      const sc = MPG.Ctl.scene;
      sc.s.time.day = 1; // Spring 1 (not Thursday holiday)
      sc.s.time.min = 10 * 60;
      sc.npcs.reset(sc.s);
      sc.placePlayer(21, 64, 'smithy');
      sc.updateCamera();
      sc.cull43 && sc.cull43();
    }""")
    time.sleep(0.4)
    smithy_chk = E("""() => {
      const sc = MPG.Ctl.scene;
      const sm = sc.npcs.list.find(n => n.id === 'smith');
      return {
        room: sc.room,
        smithPresent: !!(sm && sm.img && sm.img.visible && MPG.Map.roomAt(sc.map, sm.tx, sm.ty) === 'smithy'),
        smithPhase: sm && sm.phase
      };
    }""")
    shot("p50_smithy_inside.png")
    check("smithy_interior_and_petch", smithy_chk["smithPresent"] and smithy_chk["smithPhase"] == "work", json.dumps(smithy_chk))

    # ---------- 5. Carpenter dedicated interior & indoors at 10:00 ----------
    E("""() => {
      const sc = MPG.Ctl.scene;
      sc.s.time.day = 1;
      sc.s.time.min = 10 * 60;
      sc.resetCarp43(sc.s);
      sc.placePlayer(6, 76, 'carpenter');
      sc.updateCamera();
      sc.cull43 && sc.cull43();
    }""")
    time.sleep(0.4)
    carp_in = E("""() => {
      const sc = MPG.Ctl.scene;
      const hasTex = sc.textures.exists('interior_carpenter');
      const intObj = sc.children.list.find(o => o.texture && o.texture.key === 'interior_carpenter');
      return {
        hasTex,
        rendered: !!(intObj && intObj.visible),
        carpVis: !!(sc.carp43 && sc.carp43.visible),
        carpPhase: sc.carpState43 && sc.carpState43.phase
      };
    }""")
    shot("p50_carp_inside.png")
    check("carpenter_dedicated_interior", carp_in["hasTex"] and carp_in["rendered"] and carp_in["carpVis"] and carp_in["carpPhase"] == "shop", json.dumps(carp_in))

    # ---------- 6. Uncle Sek & Carpenter BOTH outdoors & walking at 18:00 ----------
    E("""() => {
      const sc = MPG.Ctl.scene;
      sc.s.time.day = 1;
      sc.s.time.min = 18 * 60;
      sc.s.weather.today = 'sunny';
      sc.placePlayer(27, 18, 'out');
      sc.resetRancher48(sc.s);
      sc.resetCarp43(sc.s);
      // Force immediate stroll timers so both start walking
      if (sc._rk48) sc._rk48.strollWait = 0.05;
      if (sc.carpState43) sc.carpState43.strollT = 0.05;
      sc.updateCamera();
      sc.cull43 && sc.cull43();
    }""")
    pos0 = E("""() => {
      const sc = MPG.Ctl.scene;
      return {
        rx: (sc.p42 && sc.p42.rancher) && (sc.p42 && sc.p42.rancher).x, ry: (sc.p42 && sc.p42.rancher) && (sc.p42 && sc.p42.rancher).y,
        rPhase: sc._rk48 && sc._rk48.phase,
        rVis: (sc.p42 && sc.p42.rancher) && (sc.p42 && sc.p42.rancher).visible,
        cx: sc.carp43 && sc.carp43.x, cy: sc.carp43 && sc.carp43.y,
        cPhase: sc.carpState43 && sc.carpState43.phase,
        cVis: sc.carp43 && sc.carp43.visible
      };
    }""")
    time.sleep(0.9)
    pos1 = E("""() => {
      const sc = MPG.Ctl.scene;
      return {
        rx: (sc.p42 && sc.p42.rancher) && (sc.p42 && sc.p42.rancher).x, ry: (sc.p42 && sc.p42.rancher) && (sc.p42 && sc.p42.rancher).y,
        cx: sc.carp43 && sc.carp43.x, cy: sc.carp43 && sc.carp43.y
      };
    }""")
    shot("p50_rancher_carp_outdoors.png")
    r_moved = abs(pos1["rx"] - pos0["rx"]) + abs(pos1["ry"] - pos0["ry"]) > 1.0
    c_moved = abs(pos1["cx"] - pos0["cx"]) + abs(pos1["cy"] - pos0["cy"]) > 1.0
    check("rancher_outdoors_and_walking_18h", pos0["rPhase"] == "leisure" and pos0["rVis"] and r_moved, f"phase={pos0['rPhase']}, moved={r_moved}")
    check("carpenter_outdoors_and_walking_18h", pos0["cPhase"] == "leisure" and pos0["cVis"] and c_moved, f"phase={pos0['cPhase']}, moved={c_moved}")

    # Check sleep phase at 22:00 for both
    sleep_chk = E("""() => {
      const sc = MPG.Ctl.scene;
      sc.s.time.min = 22 * 60;
      const rt = MPG.rancherTarget(sc.s, sc.map);
      const ct = MPG.carpTarget(sc.s, sc.map);
      return { rPhase: rt.phase, cPhase: ct.phase };
    }""")
    check("rancher_and_carp_sleep_22h", sleep_chk["rPhase"] == "sleep" and sleep_chk["cPhase"] == "sleep", json.dumps(sleep_chk))

    # Console errors check
    logs = [l for l in driver.get_log("browser") if l.get("level") == "SEVERE" and "favicon" not in l.get("message", "")]
    check("zero_console_errors", len(logs) == 0, str(logs[:3]))

finally:
    driver.quit()

print(f"\nSUMMARY: {passed} passed, {failed} failed")
if failed:
    sys.exit(1)
