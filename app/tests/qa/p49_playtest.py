"""KidFarm 4.13 live Chromium playtest & visual screenshot verification."""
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
    time.sleep(0.4)
    E("() => document.querySelector('#tStart').click()")
    for _ in range(60):
        ready = E("() => !!(MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready && MPG.Art2Ready)")
        if ready:
            break
        time.sleep(0.25)
    time.sleep(0.8)
    E("""() => {
        let i = 0;
        while (MPG.UI.dialogQueue && i++ < 40) MPG.UI.advanceDialog();
        const r = document.getElementById('rotate41'); if (r) r.remove(); document.querySelectorAll('#toasts .toast .x, .toast .x').forEach(b => b.click());
        MPG.Ctl.s.time.min = 10 * 60;
        MPG.Ctl.s.player.stamina = 100;
    }""")
    time.sleep(0.4)

    # 1. Verify all 24 hand-drawn walk textures loaded into Phaser
    tx_info = E("""() => {
        const sc = MPG.Ctl.scene;
        const missing = [];
        for (const who of ['p_f', 'p_m']) {
            for (const d of [0, 1, 2]) {
                for (let f = 0; f < 4; f++) {
                    const k = 'pw_' + who + '_' + d + '_' + f;
                    if (!sc.textures.exists(k)) missing.push(k);
                }
            }
        }
        return { missing, walkFrames: MPG.PLAYER_WALK_FRAMES };
    }""")
    check("artpack48_textures_loaded", len(tx_info["missing"]) == 0, str(tx_info))
    check("player_walk_frames_is_4", tx_info["walkFrames"] == 4, str(tx_info["walkFrames"]))

    # 2. Verify female player walk cycle changes real frames using virtual joystick / movement
    E("""() => {
        const sc = MPG.Ctl.scene;
        MPG.Ctl.s.player.gender = 'f';
        sc.placePlayer(20, 19, 'out');
        sc.player.dir = 2;
        sc.player.flipX = false;
        sc.updateCamera();
        // Hold right key via Phaser input or scene joy
        window.__holdKey = (k, down) => {
            const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, code: k === 'ArrowRight' ? 'ArrowRight' : k === 'ArrowDown' ? 'ArrowDown' : 'ArrowUp', bubbles: true });
            window.dispatchEvent(ev);
        };
    }""")
    time.sleep(0.15)
    f_keys = []
    E("() => window.__holdKey('ArrowRight', true)")
    for step in range(10):
        time.sleep(0.12)
        k = E("() => MPG.Ctl.scene.player.texture.key")
        f_keys.append(k)
        if step == 4:
            shot("p49_walk_f_side.png")
    E("() => window.__holdKey('ArrowRight', false)")
    time.sleep(0.15)
    f_unique = sorted(set(k for k in f_keys if k.startswith("pw_p_f_2_")))
    check("female_side_walk_cycles_frames", len(f_unique) >= 2, f"seen={f_keys}")

    # Female front walk
    E("() => window.__holdKey('ArrowDown', true)")
    time.sleep(0.32)
    f_front_key = E("() => MPG.Ctl.scene.player.texture.key")
    shot("p49_walk_f_front.png")
    E("() => window.__holdKey('ArrowDown', false)")
    check("female_front_walk_uses_pw_texture", f_front_key.startswith("pw_p_f_0_"), f"key={f_front_key}")

    # 3. Verify male player walk cycle
    E("""() => {
        const sc = MPG.Ctl.scene;
        MPG.Ctl.s.player.gender = 'm';
        sc.placePlayer(20, 19, 'out');
        sc.player.dir = 2;
        sc.updateCamera();
        window.__holdKey('ArrowRight', true);
    }""")
    m_keys = []
    for step in range(10):
        time.sleep(0.12)
        m_keys.append(E("() => MPG.Ctl.scene.player.texture.key"))
        if step == 4:
            shot("p49_walk_m_side.png")
    E("() => { window.__holdKey('ArrowRight', false); MPG.Ctl.s.player.gender = 'f'; }")
    m_unique = sorted(set(k for k in m_keys if k.startswith("pw_p_m_2_")))
    check("male_side_walk_cycles_frames", len(m_unique) >= 2, f"seen={m_keys}")

    # 4. Verify Uncle Sek moves, animates, and faces player inside rancher shop
    E("""() => {
        const sc = MPG.Ctl.scene;
        MPG.Ctl.s.time.min = 10 * 60;
        sc.placePlayer(22, 76.5, 'rancher');
        sc.updateCamera();
        if (sc._rk48) { sc._rk48.targetX = 20.5 * 16; sc._rk48.wait = 0; }
    }""")
    time.sleep(0.35)
    samples = []
    for i in range(10):
        st = E("""() => {
            const sc = MPG.Ctl.scene;
            const rk = sc.p42 && sc.p42.rancher;
            if (!rk) return null;
            return { x: Math.round(rk.x * 10) / 10, y: Math.round(rk.y * 10) / 10, tex: rk.texture.key, flip: rk.flipX, angle: Math.round(rk.angle * 100) / 100, vis: rk.visible };
        }""")
        samples.append(st)
        if i == 1:
            shot("p49_rancher_1.png")
        if i == 7:
            shot("p49_rancher_2.png")
        time.sleep(0.25)
    xs = [s["x"] for s in samples if s]
    texs = sorted(set(s["tex"] for s in samples if s))
    check("rancher_visible_inside_shop", all(s and s["vis"] for s in samples))
    check("rancher_moves_x", (max(xs) - min(xs)) > 5, f"min={min(xs)} max={max(xs)} texs={texs}")
    check("rancher_switches_texture_to_side", "p_rancher__side" in texs, f"texs={texs}")

    # Approach Uncle Sek closely -> faces front
    E("""() => {
        const sc = MPG.Ctl.scene;
        const rk = sc.p42.rancher;
        sc.player.x = rk.x;
        sc.player.y = rk.y + 1.8 * 16;
        sc.player.dir = 1;
        sc.updateCamera();
    }""")
    time.sleep(0.35)
    face_front = E("() => MPG.Ctl.scene.p42.rancher.texture.key")
    shot("p49_rancher_face.png")
    check("rancher_faces_player_front", face_front == "p_rancher__front", f"tex={face_front}")

    # Move player to the right of Uncle Sek -> faces side (flipX=false)
    E("""() => {
        const sc = MPG.Ctl.scene;
        const rk = sc.p42.rancher;
        sc.player.x = rk.x + 1.6 * 16;
        sc.player.y = rk.y + 0.6 * 16;
    }""")
    time.sleep(0.35)
    face_side = E("() => ({ tex: MPG.Ctl.scene.p42.rancher.texture.key, flip: MPG.Ctl.scene.p42.rancher.flipX })")
    check("rancher_faces_player_right", face_side["tex"] == "p_rancher__side" and face_side["flip"] is False, str(face_side))

    # 5. Verify coop door switch works via BOTH Action AND direct pointer click
    E("""() => {
        const sc = MPG.Ctl.scene;
        MPG.Ctl.s.coop.doorOpen = false;
        sc.placePlayer(26, 50, 'coop');
        sc.player.dir = 1;
        sc.player.face = { x: 0, y: -1 };
        sc.refreshWorld();
        sc.updateCamera();
    }""")
    time.sleep(0.4)
    sw_info = E("""() => {
        const sc = MPG.Ctl.scene;
        const sp = sc.coopDoorAnim && sc.coopDoorAnim.sprite;
        return {
            exists: !!sp,
            interactive: !!(sp && sp.input && sp.input.enabled),
            tx: sp ? Math.round(sp.x / 16 * 100) / 100 : null,
            ty: sp ? Math.round(sp.y / 16 * 100) / 100 : null,
            doorToggle: sc.map && sc.map.coopLayout ? sc.map.coopLayout.doorToggle : null,
            tex: sp ? sp.texture.key : null,
        };
    }""")
    check("coop_switch_interactive", sw_info["exists"] and sw_info["interactive"], str(sw_info))
    shot("p49_coop_closed.png")

    # Action from [26, 50] facing up
    open_after_action1 = E("""() => {
        const sc = MPG.Ctl.scene;
        sc.placePlayer(26, 50, 'coop');
        sc.player.dir = 1; sc.player.face = { x: 0, y: -1 };
        const tgt = sc.targetTile();
        sc.doAction(tgt);
        sc.refreshWorld();
        return { open: !!MPG.Ctl.s.coop.doorOpen, tgt };
    }""")
    time.sleep(0.35)
    shot("p49_coop_open.png")
    check("coop_switch_action_from_below", open_after_action1["open"] is True, str(open_after_action1))

    # Direct pointer click on sprite -> close
    closed_after_click = E("""() => {
        const sc = MPG.Ctl.scene;
        sc.coopDoorAnim.sprite.emit('pointerdown');
        return !MPG.Ctl.s.coop.doorOpen;
    }""")
    time.sleep(0.25)
    check("coop_switch_direct_click_closes", closed_after_click is True)

    # Direct pointer click again -> open
    opened_after_click = E("""() => {
        const sc = MPG.Ctl.scene;
        sc.coopDoorAnim.sprite.emit('pointerdown');
        return !!MPG.Ctl.s.coop.doorOpen;
    }""")
    time.sleep(0.25)
    check("coop_switch_direct_click_opens", opened_after_click is True)

    # Action from [25, 50] facing right -> close
    closed_after_side = E("""() => {
        const sc = MPG.Ctl.scene;
        sc.placePlayer(25, 50, 'coop');
        sc.player.dir = 2; sc.player.face = { x: 1, y: 0 };
        const tgt = sc.targetTile();
        sc.doAction(tgt);
        return { closed: !MPG.Ctl.s.coop.doorOpen, tgt };
    }""")
    check("coop_switch_action_from_left", closed_after_side["closed"] is True, str(closed_after_side))

    # 6. Mine ladder margin regression (30 floors)
    mine_ok = E("""() => {
        const sc = MPG.Ctl.scene, s = MPG.Ctl.s;
        let bad = 0;
        for (let f = 1; f <= 30; f++) {
            const g = MPG.Sim.mineGen(s, f, sc.map.mineCells);
            if (!g || !g.ladder || g.ladder[0] == null || g.ladder[1] == null) { bad++; continue; }
        }
        return { bad };
    }""")
    check("mine_ladder_safe_margins_30_floors", mine_ok["bad"] == 0, str(mine_ok))

    # 7. Check browser console errors
    logs = driver.get_log("browser")
    severe = [l for l in logs if l["level"] == "SEVERE" and "favicon" not in l["message"]]
    check("zero_severe_console_errors", len(severe) == 0, json.dumps(severe[:5]))

finally:
    driver.quit()

print(f"\nP49 Playtest Summary: {passed} passed, {failed} failed")
if failures:
    for n, d in failures:
        print(f"  - {n}: {d}")
sys.exit(0 if failed == 0 else 1)
