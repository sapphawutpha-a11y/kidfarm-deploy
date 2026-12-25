"""Neon xhigh 100-round automated playtest + visual screenshot capture for KidFarm 4.12."""
import os, sys, time, threading, pathlib, json
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service

ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = pathlib.Path(__file__).with_name("shots")
SHOTS.mkdir(exist_ok=True)

class QuietHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def log_message(self, format, *args):
        pass

server = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
port = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()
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
    else:
        failed += 1
        failures.append((name, detail))
        print(f"  FAIL: {name} -> {detail}", flush=True)

def E(js):
    return driver.execute_script(f"return ({js})();")

try:
    driver.get(URL)
    # Wait for title screen & art packs
    ready = False
    for _ in range(80):
        ready = E("() => !!(window.MPG && MPG.UI && document.querySelector('#tNew'))")
        if ready:
            break
        time.sleep(0.25)
    if not ready:
        print("NOT READY! Title HTML:", E("() => document.body.innerHTML.slice(0, 400)"))
        for l in driver.get_log("browser"):
            print("LOG:", l)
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
        const r = document.getElementById('rotate41'); if (r) r.remove();
        MPG.Ctl.s.time.min = 10 * 60;
        MPG.Ctl.s.player.stamina = 100;
    }""")
    time.sleep(0.4)

    print("=== ROUNDS 1-25: Uncle Sek's House Exterior & Enterable Interior ===", flush=True)
    # Place player outdoors between Uncle Sek's house and Carpenter workshop
    E("() => { const sc = MPG.Ctl.scene; sc.placePlayer(25, 17, 'out'); sc.player.dir = 2; sc.player.flipX = true; sc.updateCamera(); }")
    time.sleep(0.4)
    driver.save_screenshot(str(SHOTS / "p48_01_rancher_exterior.png"))

    for r in range(1, 26):
        # Verify open hours enterable, counter & Uncle Sek interaction, and exit
        res = E(f"""() => {{
            const sc = MPG.Ctl.scene, s = MPG.Ctl.s;
            s.time.min = (8 + ({r} % 9)) * 60;
            sc.placePlayer(22, 17, 'out');
            sc.player.dir = 1; sc.player.face = {{ x: 0, y: -1 }};
            // Simulate walking up into door (22,16)
            const door = sc.map.doors['22,16'];
            if (!door || door.room !== 'rancher') return {{ ok: false, why: 'no door' }};
            const st = MPG.Sim.buildingStatus(s, 'rancher');
            if (!st.open) return {{ ok: false, why: 'closed during open hrs' }};
            sc.placePlayer(door.to[0], door.to[1], door.room);
            if (sc.room !== 'rancher') return {{ ok: false, why: 'did not enter rancher' }};
            // Walk up to counter (21,74) facing up (21,73)
            sc.placePlayer(21, 74, 'rancher');
            sc.player.dir = 1; sc.player.face = {{ x: 0, y: -1 }};
            const tgt = sc.targetTile();
            const obj = sc.map.interact[tgt.tx + ',' + tgt.ty];
            if (!obj || obj.type !== 'rancher') return {{ ok: false, why: 'counter not targeted: ' + tgt.tx + ',' + tgt.ty }};
            sc.doAction(tgt);
            const modalOpen = !document.querySelector('#modal').classList.contains('hidden');
            MPG.UI.closeModal();
            // Exit back outside
            const ex = sc.map.doors['21,77'];
            sc.placePlayer(ex.to[0], ex.to[1], ex.room);
            return {{ ok: modalOpen && sc.room === 'out', modalOpen, room: sc.room }};
        }}""")
        check(f"Round {r}: rancher enter/shop/exit", res and res.get("ok"), res)

    # Capture interior screenshot (player standing in front of counter with Uncle Sek behind it)
    E("""() => {
        const sc = MPG.Ctl.scene;
        MPG.Ctl.s.time.min = 10 * 60;
        sc.placePlayer(21, 74, 'rancher');
        sc.player.dir = 1; sc.player.face = { x: 0, y: -1 };
        sc.updateCamera();
    }""")
    time.sleep(0.4)
    driver.save_screenshot(str(SHOTS / "p48_02_rancher_interior.png"))

    print("=== ROUNDS 26-50: Coop Door Switch (No Overlap & Toggle) ===", flush=True)
    E("""() => {
        const sc = MPG.Ctl.scene;
        sc.placePlayer(25, 50, 'coop');
        sc.player.dir = 0; sc.player.face = { x: 0, y: 1 };
        MPG.Ctl.s.coop.doorOpen = false;
        sc.refreshWorld();
        sc.updateCamera();
    }""")
    time.sleep(0.4)
    driver.save_screenshot(str(SHOTS / "p48_03_coop_switch_closed.png"))

    for r in range(26, 51):
        res = E("""() => {
            const sc = MPG.Ctl.scene, s = MPG.Ctl.s;
            const before = !!s.coop.doorOpen;
            sc.placePlayer(26, 50, 'coop');
            sc.player.dir = 0; sc.player.face = { x: 0, y: 1 };
            const tgt = sc.targetTile();
            sc.doAction(tgt);
            sc.refreshWorld();
            const after = !!s.coop.doorOpen;
            const sw = sc.coopDoorAnim && sc.coopDoorAnim.sprite;
            const wantTex = after ? 'coop_sw_open' : 'coop_sw_closed';
            return { ok: (after === !before) && sw && sw.texture.key === wantTex && sw.x > 26 * 16, before, after, tex: sw && sw.texture.key, x: sw && sw.x };
        }""")
        check(f"Round {r}: coop switch toggle & position", res and res.get("ok"), res)

    # Ensure open state and capture
    E("""() => {
        const sc = MPG.Ctl.scene;
        MPG.Ctl.s.coop.doorOpen = true;
        sc.placePlayer(25, 50, 'coop');
        sc.refreshWorld();
        sc.updateCamera();
    }""")
    time.sleep(0.4)
    driver.save_screenshot(str(SHOTS / "p48_04_coop_switch_open.png"))

    print("=== ROUNDS 51-75: Smooth Walk & Run Animation ===", flush=True)
    E("""() => {
        const sc = MPG.Ctl.scene;
        sc.placePlayer(25, 17, 'out');
        sc.updateCamera();
    }""")
    time.sleep(0.2)
    for r in range(51, 76):
        sprint = (r % 2 == 0)
        dirs = [(1, 0), (-1, 0), (0, 1), (0, -1)]
        dx, dy = dirs[r % 4]
        res = E(f"""() => {{
            const sc = MPG.Ctl.scene;
            const NF = MPG.WALK_FRAMES;
            if (NF !== 12) return {{ ok: false, why: 'WALK_FRAMES=' + NF }};
            // Mock directional input for 12 frames of update
            const origDir = MPG.Input.dir, origSp = MPG.Input.isSprinting;
            MPG.Input.dir = () => ({{ x: {dx}, y: {dy} }});
            MPG.Input.isSprinting = () => {'true' if sprint else 'false'};
            const frames = new Set(), angles = [];
            for (let i = 0; i < 16; i++) {{
                sc.update(performance.now() + i * 33, 33);
                frames.add(Math.floor(sc.player.anim) % NF);
                angles.push(sc.player.angle);
            }}
            // Stop and verify smooth settle
            MPG.Input.dir = () => ({{ x: 0, y: 0 }});
            MPG.Input.isSprinting = () => false;
            for (let i = 0; i < 12; i++) sc.update(performance.now() + (16 + i) * 33, 33);
            MPG.Input.dir = origDir; MPG.Input.isSprinting = origSp;
            const maxAng = Math.max(...angles.map(a => Math.abs(a)));
            return {{ ok: frames.size >= 4 && maxAng > 0.05 && maxAng < 3.5, frames: frames.size, maxAng }};
        }}""")
        check(f"Round {r}: smooth {'sprint' if sprint else 'walk'} ({dx},{dy})", res and res.get("ok"), res)

    # Capture a composite strip of all 12 side-walk frames + front-walk frames for visual inspection!
    E("""() => {
        const cv = document.createElement('canvas');
        cv.width = 72 * 12; cv.height = 96 * 2;
        const g = cv.getContext('2d');
        g.fillStyle = '#e8f4d8'; g.fillRect(0, 0, cv.width, cv.height);
        for (let f = 0; f < 12; f++) {
            const s1 = MPG.SpriteCanvases['p_f_2_' + f];
            const s2 = MPG.SpriteCanvases['p_f_0_' + f];
            if (s1) g.drawImage(s1, f * 72, 0);
            if (s2) g.drawImage(s2, f * 72, 96);
        }
        window.__walkStrip = cv.toDataURL('image/png');
    }""")
    b64_strip = E("() => window.__walkStrip.split(',')[1]")
    import base64
    (SHOTS / "p48_05_walk_12frames.png").write_bytes(base64.b64decode(b64_strip))

    print("=== ROUNDS 76-100: Mine Ladder Spawning & Descent ===", flush=True)
    for r in range(76, 101):
        floor_num = (r - 76) % 19 + 1
        day_num = (r - 75)
        res = E(f"""() => {{
            const sc = MPG.Ctl.scene, s = MPG.Ctl.s;
            s.time.day = {day_num};
            s.player.stamina = 100;
            sc.enterMine({floor_num});
            sc.placePlayer(51, 45, 'mine');
            const ladRk = sc.mine.rocks.find(rk => rk.ladder);
            if (!ladRk) return {{ ok: false, why: 'no ladder rock' }};
            // Break the ladder rock
            sc.hitRock(ladRk, 99, false);
            if (!sc.mine.ladder || !sc.mine.ladderPos) return {{ ok: false, why: 'ladder not created' }};
            const [lx, ly] = sc.mine.ladderPos;
            const safe = lx >= 52 && lx <= 63 && ly >= 45 && ly <= 52;
            // Verify sprite is centered inside tile & inside mine room bounds
            const img = sc.mine.ladder;
            const inBounds = img.x >= 51 * 16 && img.x <= 64 * 16 && img.y >= 44 * 16 && img.y <= 53 * 16;
            // Test standing directly on ladder + pressing action (even facing away!)
            sc.placePlayer(lx, ly, 'mine');
            sc.player.dir = 2; sc.player.face = {{ x: 1, y: 0 }};
            const beforeFloor = sc.mine.floor;
            // Verify doAction recognizes standing on ladder
            let triggered = false;
            const origNext = sc.nextFloor;
            sc.nextFloor = () => {{ triggered = true; }};
            sc.doAction(sc.targetTile());
            sc.nextFloor = origNext;
            return {{ ok: safe && inBounds && triggered, lx, ly, safe, inBounds, triggered, floor: beforeFloor }};
        }}""")
        check(f"Round {r}: mine floor {floor_num} day {day_num} ladder safe & usable", res and res.get("ok"), res)

    # Capture mine screenshot with revealed ladder clearly visible!
    E("""() => {
        MPG.UI.closeModal();
        const sc = MPG.Ctl.scene;
        MPG.Ctl.s.time.day = 3;
        sc.enterMine(2);
        const ladRk = sc.mine.rocks.find(rk => rk.ladder);
        sc.hitRock(ladRk, 99, false);
        const [lx, ly] = sc.mine.ladderPos;
        sc.placePlayer(lx - 1, ly, 'mine');
        sc.player.dir = 2; sc.player.flipX = false; sc.player.face = { x: 1, y: 0 };
        sc.updateCamera();
    }""")
    time.sleep(0.6)
    E("() => MPG.UI.closeModal()")
    time.sleep(0.2)
    driver.save_screenshot(str(SHOTS / "p48_06_mine_ladder.png"))

    # Check browser console for any severe JS errors
    logs = driver.get_log("browser")
    severe = [l for l in logs if l["level"] == "SEVERE" and "favicon" not in l["message"]]
    check("Browser console zero SEVERE errors", len(severe) == 0, severe[:3])

finally:
    driver.quit()
    server.shutdown()

print(f"\n=== 100-ROUND PLAYTEST SUMMARY: {passed} passed, {failed} failed ===", flush=True)
if failed:
    for n, d in failures[:10]:
        print("  FAIL:", n, d)
    sys.exit(1)
