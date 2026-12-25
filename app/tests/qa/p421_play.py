"""KidFarm 4.21: notifications (max 3, under the money box, 3 s / warnings 5 s, no ×, ×N merge) and bell (only unloved animals come).
Run: python tests/qa/p421_play.py"""
import time, sys
sys.argv = sys.argv[:1]
exec(open(__file__.replace('p421_play.py', 'p420_play.py'), encoding='utf-8').read().split('with sync_playwright() as p:')[0].replace("'shots420'", "'shots421'"))
with sync_playwright() as p:
    for (w, h) in [(844, 390), (390, 844)]:
        b, pg, errs = boot(p, w, h); E = pg.evaluate
        shot = lambda n: pg.screenshot(path=str(SHOTS / f'{n}.png'))
        E("()=>{for(let i=0;i<6;i++)MPG.UI.toast('แจ้งเตือนทดสอบ '+i,'good')}"); time.sleep(0.3)
        n = E("()=>document.querySelectorAll('#toasts .toast:not(.out)').length")
        geo = E("""()=>{const m=document.querySelector('#hMoney').getBoundingClientRect(),hit=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
          const ts=[...document.querySelectorAll('#toasts .toast')].map(e=>e.getBoundingClientRect());const hud=[...document.querySelectorAll('#hud *')].filter(e=>e.getClientRects().length&&e.offsetParent).map(e=>e.getBoundingClientRect()).filter(r=>r.top<80&&r.width>8);
          const bad=ts.flatMap(t=>[...document.querySelectorAll('#hud *')].filter(e=>e.getClientRects().length&&e.offsetParent&&hit(t,e.getBoundingClientRect())&&e.getBoundingClientRect().top<80).map(e=>e.id||e.className));return {bad:bad.slice(0,6),below:ts.every(t=>t.top>=m.bottom),overHud:ts.some(t=>hud.some(r=>hit(t,r))),x:document.querySelectorAll('#toasts .tx').length}}""")
        shot(f'T_{w}x{h}')
        check(f'T1 {w}x{h}: max 3 toasts, below the money box, over nothing in the HUD, no × button', n == 3 and geo['below'] and not geo['overHud'] and geo['x'] == 0, [n, geo])
        time.sleep(3.3)
        check(f'T2 {w}x{h}: normal toasts gone after 3 s', E("()=>document.querySelectorAll('#toasts .toast:not(.out)').length") == 0)
        E("()=>{MPG.UI.toast('เงินไม่พอ','bad')}"); time.sleep(3.4); a = E("()=>document.querySelectorAll('#toasts .toast.bad:not(.out)').length"); time.sleep(1.9)
        check(f'T3 {w}x{h}: warnings stay 5 s', a == 1 and E("()=>document.querySelectorAll('#toasts .toast:not(.out)').length") == 0, a)
        E("()=>{for(let i=0;i<5;i++)MPG.UI.toast('เก็บไข่ 1 ฟอง','good')}"); time.sleep(0.3)
        m = E("()=>[...document.querySelectorAll('#toasts .toast:not(.out) .tmsg')].map(e=>e.textContent)")
        check(f'T4 {w}x{h}: same message 5 times -> one toast ×5', m == ['เก็บไข่ 1 ฟอง ×5'], m); shot(f'T_merge_{w}x{h}')
        b.close()
    # bell
    b, pg, errs = boot(p); E = pg.evaluate
    st = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.player.money=1e6;s.p420.bell=true;s.coop.capacity=16;for(let i=0;s.chickens.filter(c=>c.alive).length<8&&i<12;i++)S.buy(s,'chicken_native');
      const sc=MPG.Ctl.scene;sc.applyRoomLevels419();s.chickens.forEach(c=>{if(c.alive){c.place='coop';c.px=null;c.pettedToday=false;c.carriedToday=false}});sc.rebuildChickens();sc.refreshWorld();
      const l=s.chickens.filter(c=>c.alive);l.slice(0,3).forEach(c=>{c.pettedToday=true;c.carriedToday=true});window._lv=[l[0].id,l[1].id,l[2].id];const a=sc.map.areas.coopFloor;sc.placePlayer(a.x0+5,a.y0+3,'coop');MPG.Ctl.after(false);return l.length}""")
    time.sleep(0.8)
    E("()=>{const sc=MPG.Ctl.scene;window._p0=new Map([...sc.chickenSprites].map(([k,sp])=>[k,[sp.x,sp.y]]));MPG.Ctl.selectTool(MPG.Ctl.TOOLS.indexOf('bell'))}")
    r = E("()=>MPG.Ctl.scene.ringBell420()"); tst = E("()=>(document.querySelector('#toasts .toast:last-child .tmsg')||{}).textContent"); time.sleep(2.6); pg.screenshot(path=str(SHOTS / 'B_bell421.png'))
    mv = E("""()=>{const sc=MPG.Ctl.scene,p=sc.player,out={loved:[],un:[]};for(const [k,sp] of sc.chickenSprites){const [x0,y0]=window._p0.get(k);const moved=Math.hypot(sp.x-x0,sp.y-y0),d=Math.hypot(sp.x-p.x,sp.y-p.y);
      (window._lv.includes(k)?out.loved:out.un).push([Math.round(moved),Math.round(d)])}out.hearts=(sc.bellHearts420||[]).map(h=>h.texture.key);out.toast=(document.querySelector('#toasts .toast:last-child .tmsg')||{}).textContent;return out}""")
    ok = st == 8 and all(m < 3 for m, _ in mv['loved']) and all(d < 48 for _, d in mv['un']) and mv['hearts'].count('heart420_full') == 3 and mv['hearts'].count('heart420_empty') == 5 and '3/8' in (tst or '')
    check('B1 bell: the 5 unloved chickens walk to you, the 3 loved ones stay put with a full heart; toast "ให้ความรักแล้ว 3/8"', ok, mv)
    real = [e for e in errs if 'favicon' not in e]; check('Z no page errors', not real, real[:5])
    b.close()
print(f"\n{sum(1 for _, ok in res if ok)}/{len(res)} passed")
