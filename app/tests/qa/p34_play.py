"""Phase 3.4 browser QA: python tests/qa/p34_play.py  (headless Chrome, file://)"""
import os, pathlib, json
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
URL = ROOT.joinpath('index.html').as_uri() + '?canvas'
CH = os.environ.get('CHROME_PATH', '/opt/pw-browsers/chromium-current/chrome-linux64/chrome')
SHOTS = pathlib.Path(__file__).with_name('shots'); SHOTS.mkdir(exist_ok=True)
results = []
def check(name, cond, info=''):
    results.append((name, bool(cond), info)); print(('  ok  ' if cond else '  FAIL'), name, info if not cond else '')

def boot(pg):
    pg.goto(URL); pg.wait_for_timeout(2500); pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(3000)
    for _ in range(40):
        if not pg.evaluate("()=>!!MPG.UI.dialogQueue"): break
        pg.keyboard.press('Space'); pg.wait_for_timeout(120)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH)
    pg = b.new_page(viewport={'width': 1000, 'height': 600}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    boot(pg)
    E = lambda js: pg.evaluate(js)

    # --- HUD money pill + bell + toast icon + 10 s auto hide
    check('money pill shows money', '1,000' in (E("()=>document.querySelector('#hMoney2').textContent") or ''))
    E("()=>MPG.UI.toast('ทดสอบแจ้งเตือน ไก่ป่วย','bad')")
    check('toast has icon', E("()=>!!document.querySelector('#toasts .toast .tic')"))
    check('bell badge counts', E("()=>document.querySelector('#hBellN').textContent") not in ('', '0'))
    pg.wait_for_timeout(10600)
    check('toast auto-hides after 10 s', E("()=>![...document.querySelectorAll('#toasts .toast')].some(t=>t.dataset.msg==='ทดสอบแจ้งเตือน ไก่ป่วย')"))
    pg.click('#hBell'); pg.wait_for_timeout(200)
    check('bell reopens notification log', E("()=>!document.querySelector('#notifPop').classList.contains('hidden') && document.querySelector('#notifPop').textContent.includes('ทดสอบแจ้งเตือน')"))
    pg.screenshot(path=str(SHOTS / 'p34_hud_bell.png')); pg.mouse.click(500, 300)

    # --- coop: pocket blocked + anti-stuck
    E("()=>{MPG.Ctl.scene.placePlayer(22,48,'coop')}"); pg.wait_for_timeout(400)
    for k, ms in [['ArrowLeft', 700], ['ArrowUp', 900], ['ArrowLeft', 600], ['ArrowDown', 600], ['ArrowLeft', 500], ['ArrowRight', 800]]:
        pg.keyboard.down(k); pg.wait_for_timeout(ms); pg.keyboard.up(k)
    pos = E("()=>[MPG.Ctl.scene.player.x,MPG.Ctl.scene.player.y]")
    check('coop: can walk away from left wall', pos[0] > 345, pos)
    check('coop: tile (20,46) solid', E("()=>MPG.Ctl.scene.map.solid[46][20]"))
    E("()=>{const sc=MPG.Ctl.scene;sc.player.x=20*16+8;sc.player.y=48*16+10}"); pg.wait_for_timeout(700)
    check('anti-stuck relocates player out of a wall', not E("()=>{const sc=MPG.Ctl.scene;return sc.blocked(sc.player.x,sc.player.y)}"))

    # --- pet / hold menu
    E("()=>{const C=MPG.Ctl;C.selectTool(0);const c=C.s.chickens[0];c.pettedToday=false;C.onChicken(c)}"); pg.wait_for_timeout(200)
    check('pet menu has pet + hold buttons', E("()=>!!document.querySelector('#modal [data-pet]') && !!document.querySelector('#modal [data-hold]')"))
    pg.screenshot(path=str(SHOTS / 'p34_petmenu.png'))
    pg.click('#modal [data-pet]'); pg.wait_for_timeout(200)
    check('pet works', E("()=>MPG.Ctl.s.chickens[0].pettedToday===true"))
    E("()=>MPG.Ctl.onChicken(MPG.Ctl.s.chickens[0])"); pg.wait_for_timeout(150)
    check('pet disabled after petting', E("()=>document.querySelector('#modal [data-pet]').disabled"))
    pg.click('#modal [data-hold]'); pg.wait_for_timeout(200)
    check('hold works', E("()=>MPG.Ctl.s.player.carrying===MPG.Ctl.s.chickens[0].id"))
    E("()=>{const s=MPG.Ctl.s;s.player.carrying=null;MPG.Ctl.after()}")

    # --- chick scale 3 stages
    sc = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;const a=S.addChicken(s,{breed:'native',sex:'hen',stage:'chick',ageDays:1});const b=S.addChicken(s,{breed:'native',sex:'hen',stage:'chick',ageDays:4});
      a.place='coop';b.place='coop';MPG.Ctl.scene.refreshWorld();return [a.id,b.id]}""")
    pg.wait_for_timeout(300)
    hs = E(f"""()=>{{const sc=MPG.Ctl.scene;const h=id=>{{const sp=sc.chickenSprites.get(id);return sp?sp.displayHeight:0}};return [h(MPG.Ctl.s.chickens[0].id),h({sc[0]}),h({sc[1]})]}}""")
    check('chick ~0.4x and young ~0.7x of adult height', abs(hs[1] / hs[0] - 0.4) < 0.05 and abs(hs[2] / hs[0] - 0.7) < 0.05, hs)
    pg.screenshot(path=str(SHOTS / 'p34_chicks.png'))

    # --- coop dirty look
    E("()=>{MPG.Ctl.s.coop.clean=10;MPG.Ctl.scene.refreshWorld()}"); pg.wait_for_timeout(200)
    check('coop dirty look (Gemini backdrop or overlay)', E("()=>!!MPG.Ctl.scene.dirt34 || (MPG.Ctl.scene.coopImg34 && MPG.Ctl.scene.coopImg34.texture.key==='interior_coop_dirty')"))
    pg.screenshot(path=str(SHOTS / 'p34_coop_dirty.png'))
    E("()=>{MPG.Ctl.s.coop.clean=100;MPG.Ctl.scene.refreshWorld()}"); pg.wait_for_timeout(200)
    check('coop clean -> overlay removed', E("()=>!MPG.Ctl.scene.dirt34"))

    # --- bag overflow to chest
    E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;['stone','ore_copper','ore_silver','ore_gold','gem_ruby','gem_sapphire','gem_moon','rice','seasoning','bar_copper','bar_silver','bar_gold','bait','bomb','fish_nil','fish_duk','fish_thu','fish_chon','fish_salit','crop_corn','crop_pumpkin'].forEach(k=>S.invAdd(s,k,6));MPG.Ctl.after()}""")
    check('bag capped at 18 and overflow in chest', E("()=>MPG.Sim.bagUsed(MPG.Ctl.s)===18 && Object.keys(MPG.Ctl.s.p34.chest).length>=3"))
    check('bag-full toast shown', E("()=>[...document.querySelectorAll('#toasts .toast')].some(t=>/กระเป๋าเต็ม/.test(t.dataset.msg))"))

    # --- chest only in house; craft at home
    E("()=>MPG.Ctl.openChest()"); pg.wait_for_timeout(150)
    check('chest refuses outside house', E("()=>!MPG.UI.modalOpen"))
    E("()=>{MPG.Ctl.scene.placePlayer(8,48,'house');MPG.Ctl.openChest()}"); pg.wait_for_timeout(300)
    check('chest opens in house', E("()=>MPG.UI.modalOpen && document.querySelector('#modal .twocol')!==null"))
    pg.screenshot(path=str(SHOTS / 'p34_chest.png'))
    pg.click('#modal [data-take]'); pg.wait_for_timeout(100)
    E("()=>MPG.UI.closeModal()")
    E("()=>{const s=MPG.Ctl.s;s.p34.chest={};s.inv={feed:5};s.eggs={};MPG.Sim.invAdd(s,'ore_copper',10);MPG.Ctl.openCraft('bar_copper')}"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'p34_craft.png'))
    pg.click('#modal [data-craft]'); pg.wait_for_timeout(150)
    check('craft copper bar at home', E("()=>MPG.Ctl.s.inv.bar_copper===1 && MPG.Ctl.s.inv.ore_copper===5"))
    E("()=>MPG.UI.closeModal()"); E("()=>MPG.Ctl.openRecipeBook()"); pg.wait_for_timeout(150)
    check('recipe book lists all recipes', E("()=>document.querySelectorAll('#modal .book-row').length===Object.keys(MPG.CRAFT).length"))
    pg.screenshot(path=str(SHOTS / 'p34_book.png')); E("()=>MPG.UI.closeModal()")

    # --- inventory: kae-chong use + star
    E("()=>{const s=MPG.Ctl.s;s.inv.charm_kaechong=1;s.luck.today=-2;MPG.Ctl.openInventory()}"); pg.wait_for_timeout(150)
    pg.screenshot(path=str(SHOTS / 'p34_inventory.png'))
    pg.click('#modal [data-use="charm_kaechong"]'); pg.wait_for_timeout(150)
    check('kae-chong clears bad luck', E("()=>MPG.Ctl.s.luck.today===0"))
    E("()=>MPG.UI.closeModal()")

    # --- ship: sell all keeps starred
    E("()=>{const s=MPG.Ctl.s;s.inv.fish_nil=3;s.inv.gem_ruby=1;s.ship={};MPG.Sim.ensureP34(s).starred={gem_ruby:true};MPG.Ctl.openShip()}"); pg.wait_for_timeout(150)
    pg.click('#modal [data-sellall]'); pg.wait_for_timeout(100)
    pg.screenshot(path=str(SHOTS / 'p34_sellall_confirm.png'))
    pg.click('#modal [data-yes]'); pg.wait_for_timeout(150)
    check('sell all shipped fish, kept starred gem', E("()=>MPG.Ctl.s.ship.fish_nil===3 && MPG.Ctl.s.inv.gem_ruby===1"))
    E("()=>MPG.UI.closeModal()")

    # --- fishing modal with pattern + treasure element
    E("()=>{const s=MPG.Ctl.s;s.player.stamina=100;s.inv.bait=2;MPG.Ctl.scene.placePlayer(19,15,'out');MPG.Ctl.startFishing('pond',{where:'pond',tx:19,ty:17,px:19*16+8,py:17*16+8})}"); pg.wait_for_timeout(200)
    check('fishing modal open with treasure slot', E("()=>!!document.querySelector('#modal .fbar .ft')"))
    check('bait consumed', E("()=>MPG.Ctl.s.inv.bait===1"))
    E("()=>MPG.UI.closeModal()")

    # --- fortune card sickness line
    E("()=>{const s=MPG.Ctl.s;s.luck.today=2;s.luck.known=true;MPG.Ctl.openFortuneCard()}"); pg.wait_for_timeout(150)
    txt = E("()=>{const l=document.querySelectorAll('#modal .fortune-list li');return l.length>=4?l[3].textContent:''}")
    check('fortune: luck +2 shows sickness 40% lower', '40' in txt and ('ลดลง' in txt or 'lower' in txt), txt)
    E("()=>MPG.UI.closeModal()")

    # --- mine: bomb + rich veins
    E("()=>{const sc=MPG.Ctl.scene;sc.enterMine(10);const c=sc.map.mineCells[Math.floor(sc.map.mineCells.length/2)];sc.placePlayer(c[0],c[1],'mine');MPG.Ctl.s.inv.bomb=1}"); pg.wait_for_timeout(300)
    before = E("()=>MPG.Ctl.scene.mine.rocks.length")
    E("()=>{const sc=MPG.Ctl.scene;const r=sc.mine.rocks[0];sc.player.x=r.x*16+8;sc.player.y=(r.y+1)*16+12;MPG.Ctl.useBomb()}"); pg.wait_for_timeout(300)
    after = E("()=>MPG.Ctl.scene.mine ? MPG.Ctl.scene.mine.rocks.length : -1")
    check('bomb breaks nearby rocks', after < before, (before, after))
    E("()=>MPG.Ctl.scene.exitMine && MPG.Ctl.scene.exitMine()")

    # --- account panel (offline on file://)
    E("()=>MPG.Ctl.openAccount()"); pg.wait_for_timeout(150)
    check('account panel shows offline note on file://', E("()=>document.querySelector('#modal').textContent.includes('Cloudflare')"))
    E("()=>MPG.UI.closeModal()")
    check('no page errors (desktop)', not errs, errs[:5])

    # --- mobile: sprite buttons do not overlap run/act
    m = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); errs2 = []
    m.on('pageerror', lambda e: errs2.append(str(e)))
    boot(m)
    m.evaluate("()=>{['#tWhis','#tThr','#tRunConfirm'].forEach(q=>document.querySelector(q).classList.remove('hidden'));document.querySelector('#tRunConfirm').classList.add('ready');document.querySelector('#spDock').classList.remove('empty')}")
    rects = m.evaluate("()=>['#tWhis','#tThr','#tRunConfirm','#tAct'].map(q=>{const r=document.querySelector(q).getBoundingClientRect();return [q,r.left,r.top,r.right,r.bottom]})")
    def ov(a, c): return not (a[3] <= c[1] or c[3] <= a[1] or a[4] <= c[2] or c[4] <= a[2])
    bad = [(a[0], c[0]) for i, a in enumerate(rects) for c in rects[i+1:] if ov(a, c)]
    check('mobile: no overlap among throw/call/run/use', not bad, (bad, rects))
    gap = rects[1][4] <= rects[0][2] and rects[0][2] - rects[1][4]
    check('mobile: gap 8-12px between sprite buttons', gap is not False and 8 <= gap <= 12, (gap, rects[:2]))
    m.screenshot(path=str(SHOTS / 'p34_mobile.png'))
    check('mobile: input font >= 16px', m.evaluate("()=>{const i=document.createElement('input');document.body.appendChild(i);const f=parseFloat(getComputedStyle(i).fontSize);i.remove();return f}") >= 16)
    check('no page errors (mobile)', not errs2, errs2[:5])
    b.close()
fails = [r for r in results if not r[1]]
print(f"\n{len(results) - len(fails)}/{len(results)} passed")
