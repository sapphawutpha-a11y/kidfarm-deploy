"""Phase 4.5 browser QA: python tests/qa/p45_play.py"""
import os, pathlib
from playwright.sync_api import sync_playwright

URL = pathlib.Path(__file__).resolve().parents[2].joinpath('index.html').as_uri() + '?canvas'
CH = os.environ.get('CHROME_PATH', '')
SHOTS = pathlib.Path(__file__).with_name('shots'); SHOTS.mkdir(exist_ok=True)
res = []
def check(n, c, info=''): res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else info, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH) if CH and os.path.exists(CH) else p.chromium.launch()
    # 1. Portrait mobile visual check (390x844) + UI fixes (1, 2, 3, 4, 5, 6, 8, 9, 10, 13, 14, 15, 16, 17, 18)
    pg = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(URL, wait_until='domcontentloaded', timeout=120000); pg.wait_for_timeout(4000)
    pg.evaluate("()=>document.querySelector('#tNew').click()"); pg.wait_for_timeout(300)
    pg.evaluate("()=>document.querySelector('#tStart').click()"); pg.wait_for_timeout(4000)
    E = pg.evaluate
    E("()=>{let i=0;while(MPG.UI.dialogQueue&&i++<40)MPG.UI.advanceDialog();const r=document.getElementById('rotate41');r&&r.remove();MPG.Ctl.s.time.min=600;}")
    pg.wait_for_timeout(400)

    # 1: Leg pixels intact in all walk frames
    leg_ok = E("""()=>{
      for (const k of ['p_f_0_1','p_f_0_4','p_f_1_1','p_f_1_4','p_m_0_1','p_m_0_4']) {
        const cv = MPG.SpriteCanvases[k]; if (!cv) return k;
        const d = cv.getContext('2d').getImageData(0, 74, 72, 10).data;
        let left = 0, right = 0;
        for (let y = 0; y < 10; y++) {
          for (let x = 18; x < 35; x++) if (d[(y * 72 + x) * 4 + 3] > 120) left++;
          for (let x = 37; x < 54; x++) if (d[(y * 72 + x) * 4 + 3] > 120) right++;
        }
        if (left < 15 || right < 15) return k + ':' + left + ',' + right;
      }
      return true;
    }""")
    check('1: character walk frames have intact left & right legs', leg_ok is True, leg_ok)

    # 7: Default first chicken name is ไข่มุก (not ข้าวหอม)
    check('7: default chicken name is ไข่มุก', E("()=>MPG.Ctl.s.chickens[0].name === 'ไข่มุก'"))

    # 5 & 8: House wardrobe blocked + decobox/diary positions + portrait zoom
    check('8: house wardrobe tiles (11,47 & 11,48) are solid', E("()=>MPG.Ctl.scene.map.solid[47][11] && MPG.Ctl.scene.map.solid[48][11] && MPG.Ctl.scene.map.solid[49][12]"))
    check('5: decobox moved off bed nightstand, diary on nightstand', E("()=>MPG.Ctl.scene.map.interact['3,48'].type==='decobox' && MPG.Ctl.scene.map.interact['9,45'].type==='diary'"))
    pg.screenshot(path=str(SHOTS / 'p45_portrait_house.png'))

    # 9: Diary shows real farm summary
    E("()=>MPG.Ctl.onObject({type:'diary'})"); pg.wait_for_timeout(200)
    check('9: diary shows summary stats & cloud status', E("()=>document.querySelectorAll('#modal .diary45-cell').length>=6"))
    pg.screenshot(path=str(SHOTS / 'p45_portrait_diary.png'))
    E("()=>MPG.UI.closeModal()"); pg.wait_for_timeout(150)

    # 6: Bell has badge (>= 3 quests), #hHubN hidden, and opening bell clears unread leaving 3 quests
    check('6: menu badge hidden & bell badge >= 3', E("()=>document.getElementById('hHubN').classList.contains('hidden') && Number(document.getElementById('hBellN').textContent) >= 3"))
    E("()=>document.getElementById('hBell').click()"); pg.wait_for_timeout(150)
    check('6: after reading bell, badge shows 3 quests & view-all-requests button', E("()=>document.getElementById('hBellN').textContent==='3' && !!document.querySelector('#notifPop [data-open-quests]')"))
    E("()=>document.getElementById('hBell').click()"); pg.wait_for_timeout(100)

    # 2 & 3: Toolbar & Hub popups do not overlap bottom controls
    E("()=>document.getElementById('tToolsToggle').click()"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'p45_portrait_tools.png'))
    E("()=>document.getElementById('hHub').click()"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'p45_portrait_hub.png'))

    # 14 & 10 & 13: Status modal has People/Animals/Spirits (no Arena/Quests), Settings has no tabs/Arena
    check('14: hub farm label is สถานะ', E("()=>document.querySelector('#hFarm .hl').textContent==='สถานะ'"))
    E("()=>document.getElementById('hFarm').click()"); pg.wait_for_timeout(200)
    check('14: Status modal has 3 tabs (คน/สัตว์/ภูติ) and no Arena', E("()=>[...document.querySelectorAll('#modal [data-st]')].map(b=>b.dataset.st).join(',')==='people,animals,spirits' && !document.querySelector('#modal [data-open-arena]')"))
    pg.screenshot(path=str(SHOTS / 'p45_status_people.png'))
    E("()=>MPG.UI.closeModal(); MPG.Ctl.openMenu()"); pg.wait_for_timeout(200)
    check('10/13: Settings menu has NO chickens/squad/friends tabs and NO arena button', E("()=>document.querySelectorAll('#modal [data-tab]').length===0 && !document.querySelector('#modal [data-open-arena]') && !document.querySelector('#modal [data-open-comp]')"))
    E("()=>MPG.UI.closeModal()"); pg.wait_for_timeout(150)

    # 11: Spirit line order controls & throw-from-head
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.devRun(s,'spirit hom 1');MPG.Sim.devRun(s,'spirit niao 1');MPG.Ctl.scene.refreshWorld();MPG.Ctl.openStatus45('spirits')}"); pg.wait_for_timeout(200)
    first_before = E("()=>MPG.Sim.orderedSpirits(MPG.Ctl.s)[0].id")
    second_id = E("()=>MPG.Sim.orderedSpirits(MPG.Ctl.s)[1].id")
    E(f"()=>document.querySelector('#modal [data-ord=\"{second_id}:-1\"]').click()"); pg.wait_for_timeout(150)
    first_after = E("()=>MPG.Sim.orderedSpirits(MPG.Ctl.s)[0].id")
    check('11: Spirit line reorder updates throw head', first_after == second_id and first_after != first_before)
    pg.screenshot(path=str(SHOTS / 'p45_status_spirits.png'))
    E("()=>MPG.UI.closeModal()")

    # 15, 16, 17, 18: Village, Pha's shop open at 15:30 Day 10 rainy, sign fits, closed door stops in front & single toast
    E("()=>{const s=MPG.Ctl.s;s.time.day=10;s.time.min=15*60+30;s.weather.today='rain';const sc=MPG.Ctl.scene;sc.placePlayer(36,9,'out');sc.refreshSigns42();}"); pg.wait_for_timeout(800)
    pg.screenshot(path=str(SHOTS / 'p45_village_pha_rain.png'))
    sign_ok = E("""()=>{
      const sc=MPG.Ctl.scene, sg=sc.signs42.find(x=>x.room==='shop');
      if (!sg) return 'no sign';
      const b=sc.children.list.find(o=>o.texture&&o.texture.key==='sign_shop');
      return sg.txt.displayWidth <= b.displayWidth * 0.9 && sg.tag.texture.key === 'sign_open';
    }""")
    check('16/17: Pha shop sign OPEN at 15:30 Day 10 rain & text fits board', sign_ok is True, sign_ok)

    # Walk up into open door (36, 6) from (36, 7) -> enters shop cleanly
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(36,7,'out');sc.player.face={x:0,y:-1};}")
    pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(600); pg.keyboard.up('ArrowUp'); pg.wait_for_timeout(800)
    check('17/18: enters Pha shop at 15:30 Day 10', E("()=>MPG.Ctl.scene.room==='shop'"))

    # At 19:00 (closed): pushing Pha door stops outside (y >= 7*16), doesn't disappear into hole, single toast
    E("()=>{const sc=MPG.Ctl.scene;MPG.Ctl.s.time.min=19*60;sc.placePlayer(36,7,'out');sc.player.face={x:0,y:-1};document.querySelectorAll('#toasts .toast').forEach(e=>e.remove());}")
    pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(700); pg.keyboard.up('ArrowUp'); pg.wait_for_timeout(300)
    door_chk = E("()=>({y:MPG.Ctl.scene.player.y/16, room:MPG.Ctl.scene.room, toasts:document.querySelectorAll('#toasts .toast').length, door:document.querySelector('#toasts .toast')?.dataset.door})")
    check('15/18: closed door stops in front (y>=7) and shows 1 shop toast', door_chk['room'] == 'out' and door_chk['y'] >= 7.0 and door_chk['toasts'] == 1 and door_chk['door'] == 'shop', door_chk)

    # Walk across to clinic door and push -> replaces toast instead of stacking
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(43,7,'out');sc.player.face={x:0,y:-1};}")
    pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(500); pg.keyboard.up('ArrowUp'); pg.wait_for_timeout(300)
    clinic_chk = E("()=>({toasts:document.querySelectorAll('#toasts .toast').length, door:document.querySelector('#toasts .toast')?.dataset.door})")
    check('15: pushing second closed door replaces previous door toast (no stack)', clinic_chk['toasts'] == 1 and clinic_chk['door'] == 'clinic', clinic_chk)

    # 1: Rain clear inside house
    E("()=>{MPG.Ctl.scene.placePlayer(8,48,'house')}"); pg.wait_for_timeout(300)
    check('1: no rain particles inside house during rain', E("()=>MPG.Ctl.scene.overlay.drops.length === 0"))

    # Courier NPC morning delivery (07:30)
    E("()=>{const s=MPG.Ctl.s;s.p45.courierToday=true;s.time.min=7*60+30;MPG.Ctl.scene.placePlayer(8,10,'out');MPG.Ctl.scene.updateCourier45();}"); pg.wait_for_timeout(300)
    check('4.3: courier NPC visible delivering parcel at 07:30', E("()=>MPG.Ctl.scene.courier45 && MPG.Ctl.scene.courier45.visible"))

    # 4.3: Barn interior uses generated Gemini art (not placeholder)
    check('4.3: barn interior Gemini texture loaded', E("()=>MPG.RanchArtGemini && MPG.RanchArtGemini.has('interior_barn')"))

    # 4.4: Village north terrace wall & stairs present
    check('4.4: village north terrace wall (35,8 solid) + stairs (36,8 open)', E("()=>MPG.Ctl.scene.map.solid[8][35] && !MPG.Ctl.scene.map.solid[8][36] && !MPG.Ctl.scene.map.solid[8][43] && !MPG.Ctl.scene.map.solid[8][49]"))

    check('0 runtime errors', len(errs) == 0, errs[:3])
    b.close()

print(f'\n{sum(x[1] for x in res)}/{len(res)} passed')
assert all(x[1] for x in res)
