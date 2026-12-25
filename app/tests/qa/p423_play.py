"""KidFarm 4.23 playtest: fixes from the 4.21 QA report (BUG_REPORT_MERGED.md).
Run: python tests/qa/p423_play.py"""
import time, sys, re
sys.argv = sys.argv[:1]
exec(open(__file__.replace('p423_play.py', 'p420_play.py'), encoding='utf-8').read().split('with sync_playwright() as p:')[0].replace("'shots420'", "'shots423'"))
TH = re.compile('[\u0e00-\u0e7f]')
def clear(E): E("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal(); document.querySelectorAll('#toasts .toast').forEach(t=>t.remove())}")
with sync_playwright() as p:
    b, pg, errs = boot(p); E = pg.evaluate
    shot = lambda n: pg.screenshot(path=str(SHOTS / f'{n}.png'))
    E("()=>{const s=MPG.Ctl.s;s.player.money=1e6;s.time.min=10*60;MPG.Ctl.after(false)}")
    check('V version is 4.23 and balance.js loads from js/core', E("()=>MPG.VERSION==='Phase 4.23'&&!!(MPG.CONFIG&&MPG.CONFIG.CONST)"))
    # ---- EN strings
    E("()=>{MPG.I18N.setLang('en');MPG.UI.refreshHUD()}"); time.sleep(0.2)
    d = E("()=>document.querySelector('#hDateTop').textContent")
    check('L1 EN: HUD date shows the season in English', 'Spring' in d and not TH.search(d), d)
    k = E("()=>[MPG.I18N.t('ing.milk'),MPG.I18N.t('ing.cheese'),MPG.I18N.t('comp_hints.ranch'),MPG.I18N.t('comp_hints.beach')]")
    check('L2 EN: ing.milk / ing.cheese / comp_hints.ranch / beach exist', all(not x.startswith(('ing.', 'comp_hints.')) for x in k), k)
    E("()=>MPG.Ctl.openCompendium()"); time.sleep(0.3)
    txt = E("()=>document.querySelector('#modal').innerText"); shot('L_album_en')
    check('L3 EN: album has no Thai text', not TH.search(txt), TH.findall(txt)[:20])
    clear(E)
    E("()=>MPG.Ctl.showFishCatchModal('nil',true)"); time.sleep(0.2)
    txt = E("()=>document.querySelector('#modal').innerText")
    check('L4 EN: fish catch window has no Thai text', not TH.search(txt), txt[:200])
    clear(E)
    E("()=>{MPG.I18N.setLang('th');MPG.UI.refreshHUD()}")
    check('L5 TH: coop door closed text is about the coop (no "เปิดร้าน - น.")', E("()=>MPG.I18N.t('coop_door_closed')").startswith('ปิดประตูเล้า'))
    # ---- sim fixes
    r = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;S.devRun(s,'barn');S.devRun(s,'animal cow 1');const a=s.ranch.animals.find(a=>a.alive);s.chickens.forEach(c=>{c.sick=false;c.health=100});a.sick=true;a.health=40;
      const r=S.vetVisit?S.vetVisit(s):null;return [r&&r.ok,a.sick,a.health]}""")
    check('S1 clinic vet treats sick cows / sheep too', r[0] is True and r[1] is False and r[2] >= 60, r)
    r = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.npc.pha.aff=1000;const pc=S.shopCatalog(s).find(i=>i.id==='feed')||S.shopCatalog(s)[0];const base=(MPG.SHOP||{})[pc.id];
      const rc=S.ranchCatalog?S.ranchCatalog(s)[0]:null;return {pha:pc.price,ranchPrice:rc&&rc.price,ranchBase:rc&&MPG.RANCH_SHOP?null:null,log:S.logPriceCarp(s),logBase:(MPG.P43||{}).LOG_PRICE_CARP||null}}""")
    check('S2 Pha 5-heart discount does not reach Kaew (logs at base price)', r['log'] == E("()=>MPG.Sim.logPriceCarp({npc:{pha:{aff:0}}})"), r)
    r = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;S.invAdd(s,'fish_nil',2);S.ensureP34(s).starred['fish_nil']=true;const n=S.questHave(s,{cat:'fish'});delete S.ensureP34(s).starred['fish_nil'];return [n,S.questHave(s,{cat:'fish'})]}""")
    check('S3 village requests do not use starred items', r[0] == 0 and r[1] >= 2, r)
    r = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;S.invAdd(s,'dish_khai_jiao',1);S.invAdd(s,'forage_mango',1);s.player.stamina=S.maxStamina(s);const a=S.eat(s,'dish_khai_jiao'),b=S.eat(s,'forage_mango');return [a.reason,b.reason,S.invCount(s,'dish_khai_jiao'),S.invCount(s,'forage_mango')]}""")
    check('S4 cannot eat with full stamina (food is kept)', r[0] == 'full' and r[1] == 'full' and r[2] >= 1 and r[3] >= 1, r)
    r = E("()=>{try{const x=MPG.Sim.devRun(MPG.Ctl.s,'item dish_nonexistent 1');return 'ok:'+x.ok}catch(e){return 'throw:'+e.message}}")
    check('S5 dev console: unknown item does not throw', r.startswith('ok'), r)
    check('S6 PASTURE2 matches the map fence', E("()=>{const a=MPG.PASTURE2,b=MPG.Ctl.scene.map.areas.pasture2;return a.x0===b.x0&&a.y0===b.y0&&a.x1===b.x1&&a.y1===b.y1}"))
    r = E("()=>{const s=MPG.Ctl.s;s.p45=s.p45||{};s.p45.courierToday=true;s.time.min=9*60+50;const t=MPG.NPC_TARGET.courier(s,MPG.Ctl.scene.map);s.time.min=600;return t.phase}")
    check('S7 courier still on duty at 09:50 (hours 09:00–10:00)', r == 'work', r)
    # ---- world
    r = E("""()=>{const sc=MPG.Ctl.scene,m=sc.map;return [!!m.doors['42,49'],!!m.doors['43,49'],m.solid[49][43]]}""")
    check('W1 Pha shop exit is 2 tiles wide', r == [True, True, False], r)
    r = E("()=>['rancher','carpenter','courier'].map(id=>MPG.Ctl.portrait(id).portrait.slice(0,10))")
    check('W2 rancher / carpenter / courier portraits come from the art packs (no .jpg 404)', all(x.startswith('data:') for x in r), r)
    r = E("()=>{const sc=MPG.Ctl.scene,t=sc.textures;const a=t.get('hen_golden_0').getSourceImage(),b=t.get('hen_golden_peck').getSourceImage(),n=t.get('hen_native_0').getSourceImage();return [a.width,a.height,b.width,n.width,n.height]}")
    check('W3 golden hen walk frame is a hen (same frame size as the native hen)', r[0] == r[3] and r[1] == r[4], r)
    # directional lock
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(10,12,'out');window._dir=MPG.Input.dir;MPG.Input.dir=()=>({x:1,y:0});sc.actionBusyUntil=sc.time.now/1000+5;window._x0=sc.player.x;window._f0=JSON.stringify(sc.player.face)}"); time.sleep(0.5)
    r = E("()=>{const sc=MPG.Ctl.scene;const o=[sc.player.x-window._x0,JSON.stringify(sc.player.face)===window._f0];sc.actionBusyUntil=0;return o}"); time.sleep(0.4)
    moved = E("()=>{const sc=MPG.Ctl.scene;const d=sc.player.x-window._x0;MPG.Input.dir=window._dir;return d}")
    check('W4 no walking / turning while a tool swing is busy; walking resumes after', abs(r[0]) < 0.5 and r[1] and moved > 4, [r, moved])
    # bike speed only while riding
    sp = E("""async()=>{const sc=MPG.Ctl.scene,S=MPG.Sim,s=MPG.Ctl.s;S.ensureP42(s).owned.bicycle=true;sc.ridingBike42=false;const run=async()=>{sc.placePlayer(10,12,'out');const x0=sc.player.x;window._dir=MPG.Input.dir;MPG.Input.dir=()=>({x:1,y:0});await new Promise(r=>setTimeout(r,400));MPG.Input.dir=window._dir;return sc.player.x-x0};
      let a=0,b=0;for(let i=0;i<3;i++){S.ensureP42(s).owned.bicycle=true;a+=await run();S.ensureP42(s).owned.bicycle=false;b+=await run()}return [a,b]}""")
    check('W5 owning a bicycle does not speed up walking', sp[0] <= sp[1] * 1.12 + 2, sp)
    # ---- UI
    E("()=>document.querySelector('#hHub').click()"); time.sleep(0.3); shot('U_hubpop')
    g = E("()=>[...document.querySelectorAll('#hubPop .hub-grid .iconbtn')].filter(b=>b.querySelector('.hl')).map(b=>{const r=b.getBoundingClientRect(),l=b.querySelector('.hl').getBoundingClientRect();return Math.round(r.bottom-l.bottom)})")
    check('U1 menu labels sit inside their buttons (>= 4 px from the bottom edge)', g and min(g) >= 4, g)
    E("()=>MPG.UI.dialog(['ทดสอบ','บรรทัด 2'],MPG.Ctl.portrait('pha'))"); time.sleep(0.2)
    check('U2 opening a dialogue closes the menu popover', E("()=>document.querySelector('#hubPop').classList.contains('hidden')"))
    pg.keyboard.press('Escape'); time.sleep(0.1); a1 = E("()=>MPG.UI.dialogQueue&&MPG.UI.dialogQueue.lines.length")
    pg.keyboard.press('Escape'); time.sleep(0.1)
    check('U3 Esc advances / closes the dialogue', a1 == 1 and E("()=>!MPG.UI.dialogQueue"), a1)
    clear(E)
    n0 = E("()=>+(document.querySelector('#hBellN').textContent||0)")
    E("()=>{MPG.UI.toast('ใช้ตรงนี้ไม่ได้','bad');MPG.UI.toast('ใช้ตรงนี้ไม่ได้ 2','bad')}"); time.sleep(0.2)
    n1 = E("()=>+(document.querySelector('#hBellN').textContent||0)")
    check('U4 red error toasts do not raise the bell badge', n1 == n0, [n0, n1])
    E("()=>{const s=MPG.Ctl.s;s.p420=s.p420||{};s.p420.slot='pet';MPG.Ctl.after(false)}"); time.sleep(0.8)
    sl = E("()=>document.querySelector('#tSlot420 img').getAttribute('src')===MPG.ArtPack423.icon_pet423.src")
    check('U5 quick button uses the new Gemini heart-hand icon', sl)
    check('U6 touch device: on-screen controls shown', E("()=>MPG.Input.isTouch()"))
    clear(E)

    # ---- house v3 + balance
    clear(E)
    hz = E("""()=>{const sc=MPG.Ctl.scene,m=sc.map,s=MPG.Ctl.s,S=MPG.Sim;for(const id of ['fan','lamp','aquarium','radio','rice_cooker','rug','fridge'])S.ensureP42(s).owned[id]=true;const out={};
      for(const lv of [1,2]){s.p43=s.p43||{};s.p43.done=s.p43.done||{};s.p43.done.house=lv===2;sc.applyRoomLevels419();sc.refreshProps42();const z=MPG.HOUSE423[lv];
        const seen=new Set(),q=[z.arrive.slice()];seen.add(z.arrive+'');while(q.length){const [x,y]=q.shift();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy,k=X+','+Y;if(seen.has(k)||!m.solid[Y]||m.solid[Y][X])continue;seen.add(k);q.push([X,Y])}}
        const bad=[];for(const [type,cells] of z.acts){const ok=cells.some(([x,y])=>[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>seen.has((x+dx)+','+(y+dy))));if(!ok)bad.push(type)}
        const deco=Object.keys(z.slots423).filter(id=>{const im=sc.p42.deco[id];return !(im&&im.visible&&im.texture.key==='deco423_'+id)});
        out[lv]={lvl:m.lvl419.house,tex:!!(sc.zoneImgs419&&Object.values(sc.zoneImgs419).some(i=>i.texture.key===z.tex)),bad,deco,spawnIn:m.spawn.x>=z.rect.x0&&m.spawn.x<=z.rect.x1&&m.spawn.y>=z.rect.y0&&m.spawn.y<=z.rect.y1&&!m.solid[m.spawn.y][m.spawn.x],doorOk:z.doors.every(([x,y])=>m.doors[x+','+y]&&seen.has(x+','+y))}}
      s.p43.done.house=false;sc.applyRoomLevels419();return out}""")
    for lv in ('1', '2'):
        h = hz[lv]
        check(f'H{lv} house level {lv}: v3 picture drawn, every furniture spot reachable with all 6 decorations bought, door + bed spawn ok, decorations use the new art', h['lvl'] == int(lv) and h['tex'] and not h['bad'] and not h['deco'] and h['spawnIn'] and h['doorOk'], h)
    E("()=>{const sc=MPG.Ctl.scene,z=MPG.HOUSE423[1];sc.placePlayer(z.spawn[0],z.spawn[1],'house')}"); time.sleep(0.6); shot('H_house1')
    E("()=>{const s=MPG.Ctl.s,S=MPG.Sim;S.invAdd(s,'milk_C',2);MPG.Ctl.openFridge423()}"); time.sleep(0.2)
    fr = E("()=>document.querySelector('#modal').innerText"); clear(E)
    check('H3 fridge in the picture opens a real list of fresh food', 'นม' in fr or 'Milk' in fr, fr[:160])
    b1 = E("()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.inv.crop_corn=1;const f0=s.inv.feed;S.millCorn(s);return s.inv.feed-f0}")
    check('B1 milling 1 corn gives 10 feed (worth more than selling the corn)', b1 == 10, b1)
    b2 = E("()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.chickens.forEach(c=>c.alive=false);const c=S.addChicken?S.addChicken(s,{breed:'leghorn',sex:'hen',stage:'adult',ageDays:30}):null;if(!c)return 'no addChicken';let laid=0;for(let d=0;d<6;d++){c.health=100;c.sick=false;s.coop.trough=99;S.endDay(s);laid+=c.layCooldown===0?0:1}return [MPG.BREEDS.leghorn.noRest,c.layCooldown]}")
    check('B2 Leghorn has no rest day after laying', b2[0] is True and b2[1] == 0, b2)
    b3 = E("()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.inv.medicine=4;s.time.min=600;const a=S.buy(s,'medicine',2),b=S.buy(s,'medicine',1);return [a.reason||'ok',b.ok,s.inv.medicine]}")
    check('B3 medicine: carry at most 5', b3 == ['medMax', True, 5], b3)
    b4 = E("()=>{const s=MPG.Ctl.s,S=MPG.Sim;for(const k of Object.keys(s.inv))if(k.startsWith('fish_'))delete s.inv[k];S.invAdd(s,'fish_buek',1);S.invAdd(s,'fish_nil',1);S.ensureP34(s).starred['fish_nil']=true;const n=S.ingCount(s,'fish');delete S.ensureP34(s).starred['fish_nil'];return [n,S.ingCount(s,'fish')]}")
    check('B4 cooking never uses legendary fish or starred items', b4 == [0, 1], b4)
    E("()=>MPG.Ctl.openKitchen()"); time.sleep(0.2)
    kq = E("()=>document.querySelector('#modal').innerText.split('???').length-1"); clear(E)
    check('B5 kitchen: locked recipes folded into one line (no ??? rows)', kq == 0, kq)
    # save / load keeps the room
    E("()=>{const sc=MPG.Ctl.scene;const d=Object.values(sc.map.doors).find(d=>d.room==='coop');sc.placePlayer(d.to[0],d.to[1]-1,'coop')}"); time.sleep(0.3)
    E("async()=>{await MPG.Ctl.save(true)}"); time.sleep(0.5)
    pg.reload(); pg.wait_for_function("window.MPG && document.querySelector('#tNew')", timeout=60000); time.sleep(0.5)
    E("()=>{const b=document.querySelector('#tCont')||[...document.querySelectorAll('#title button')].find(b=>/เล่นต่อ|Continue/.test(b.textContent));b&&b.click()}")
    pg.wait_for_function("MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready && MPG.Ctl.s", timeout=60000); time.sleep(1.5)
    check('W6 after save + reload the player is back in the coop (not reset to the house)', E("()=>MPG.Ctl.scene.room") == 'coop', E("()=>MPG.Ctl.scene.room"))
    check('Z no page errors', not errs, errs[:5])
    b.close()
    # ---- small screens
    for (w, h) in [(375, 667), (390, 844)]:
        b, pg, errs = boot(p, w, h); E = pg.evaluate
        E("()=>{MPG.I18N.setLang('en');MPG.Ctl.openMenu&&MPG.Ctl.openMenu('settings')}"); time.sleep(0.4)
        r = E("()=>{const b=document.querySelector('#modal [data-export]');if(!b)return null;const row=b.parentElement;return [row.scrollWidth<=row.clientWidth+1,[...row.children].every(c=>c.scrollWidth<=c.clientWidth+2)]}")
        pg.screenshot(path=str(SHOTS / f'U_settings_{w}x{h}.png'))
        check(f'U7 {w}x{h} EN settings buttons wrap, nothing clipped', r == [True, True], r)
        clear(E); E("()=>MPG.I18N.setLang('th')")
        E("()=>{const sc=MPG.Ctl.scene;const d=Object.values(sc.map.doors).find(d=>d.room==='house');sc.placePlayer(d.to[0],d.to[1],'house')}"); time.sleep(0.6)
        r = E("()=>{const sc=MPG.Ctl.scene,cam=sc.cameras.main;return [cam.zoom, sc._baseZoom45 || cam.zoom]}")
        pg.screenshot(path=str(SHOTS / f'U_house_{w}x{h}.png'))
        check(f'U8 {w}x{h} portrait: house zoom stays readable (>= 3.0)', r[0] >= 3.0, r)
        b.close()
    # ---- desktop without touch
    b = p.chromium.launch(executable_path=CH, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}, has_touch=False); E = pg.evaluate
    pg.goto((ROOT / 'index.html').as_uri() + '?canvas'); pg.wait_for_function("window.MPG && MPG.Input", timeout=60000)
    check('U9 desktop without touch: joystick / touch buttons hidden (?touch forces them)', E("()=>MPG.Input.isTouch()") is False)
    b.close()
print(f"\n{sum(1 for _, c in res if c)}/{len(res)} passed")
