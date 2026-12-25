"""KidFarm 4.22 playtest: tools panel, hold tool, empty dim, quick button spacing, incubator, coop walking, half hearts, run=bike.
Run: python tests/qa/p422_play.py"""
import time, sys
sys.argv = sys.argv[:1]
exec(open(__file__.replace('p422_play.py', 'p420_play.py'), encoding='utf-8').read().split('with sync_playwright() as p:')[0].replace("'shots420'", "'shots422'"))
with sync_playwright() as p:
    b, pg, errs = boot(p); E = pg.evaluate
    clear = lambda: E("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal(); document.querySelectorAll('#toasts .toast').forEach(t=>t.remove())}")
    shot = lambda n: pg.screenshot(path=str(SHOTS / f'{n}.png'))
    E("()=>{const s=MPG.Ctl.s;s.player.money=1e6;s.time.min=10*60;s.inv.medicine=0;s.p420.bell=true;MPG.Ctl.after(false)}"); time.sleep(0.3)
    # panel from the tool button
    E("()=>document.querySelector('#tToolsToggle').click()"); time.sleep(0.4); shot('P_panel_act')
    pa = E("()=>({open:MPG.UI.modalOpen,tabs:[...document.querySelectorAll('.tabs422 button')].map(b=>b.textContent),grid:document.querySelector('#toolbar')?getComputedStyle(document.querySelector('#toolbar')).display:'none',slotHidden:document.querySelector('#tSlot420').classList.contains('hidden')})")
    check('P1 tool button opens one tabbed panel (สัตว์ / เครื่องมือ / อื่น ๆ); old grid gone; quick button hidden meanwhile', pa['open'] and pa['tabs'] == ['สัตว์', 'เครื่องมือ', 'อื่น ๆ'] and pa['grid'] == 'none', pa)
    time.sleep(0.3); check('P1b quick button hidden while the panel is open', E("()=>document.querySelector('#tSlot420').classList.contains('hidden')"))
    E("()=>document.querySelector('.tabs422 [data-g=\"tool\"]').click()"); time.sleep(0.2); shot('P_panel_tools')
    em = E("()=>[...document.querySelectorAll('.tc422.empty span')].map(e=>e.textContent)")
    check('P2 empty items (medicine 0) dimmed with "หมด"', 'ยา' in em, em)
    E("()=>{const b=[...document.querySelectorAll('.tc422')].find(b=>b.textContent.includes('จอบ'));b.click()}"); time.sleep(0.2)
    check('P3 tapping a tool selects it for the Use button and closes the panel', E("()=>MPG.Ctl.tool()==='hoe'&&!MPG.UI.modalOpen"))
    E("()=>MPG.Ctl.openTools422('act')"); time.sleep(0.2); E("()=>document.querySelector('.tgt422 [data-t=\"slot\"]').click()"); time.sleep(0.2)
    E("()=>document.querySelector('.tabs422 [data-g=\"animal\"]').click()"); time.sleep(0.2); shot('P_panel_slot')
    E("()=>document.querySelector('.tc422[data-k=\"pet\"]').click()"); time.sleep(0.4)
    q = E("()=>({slot:MPG.Ctl.s.p420.slot,img:document.querySelector('#tSlot420 img').getAttribute('src').slice(0,22)})")
    check('P4 switching to "ปุ่มลัด" in the same panel sets the quick button (pet -> heart icon)', q['slot'] == 'pet' and q['img'].startswith('data:image'), q)
    tools = E("()=>MPG.Ctl.TOOLS.slice()")
    check('P5 hold is a tool (next to the others)', 'hold' in tools, tools)
    # hold tool on a chicken and on a cat
    E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim,sc=MPG.Ctl.scene;MPG.Ctl.selectTool(MPG.Ctl.TOOLS.indexOf('hold'));const c=s.chickens.find(c=>c.alive);c.place='coop';c.pettedToday=false;c.carriedToday=false;c.px=null;sc.rebuildChickens();
      const a=sc.map.areas.coopFloor;sc.placePlayer(a.x0+3,a.y0+2,'coop');const sp=sc.chickenSprites.get(c.id);sp.x=sp.tx=(a.x0+4)*16+8;sp.y=sp.ty=(a.y0+2)*16+10;sp.wait=99;sc.player.x=sp.x-12;sc.player.y=sp.y+1;sc.player.face={x:1,y:0};window._c=c.id}""")
    time.sleep(0.3)
    lab = E("()=>document.querySelector('#tAct span').textContent")
    E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); time.sleep(0.2)
    h = E("()=>[MPG.Ctl.s.player.carrying===window._c, MPG.Sim.loveLevel.chicken(MPG.Ctl.s.chickens.find(c=>c.id===window._c))]")
    check('P6 with the hold tool the Use button says อุ้ม and holds the chicken (½ heart)', lab == 'อุ้ม' and h == [True, 0.5], [lab, h])
    E("()=>MPG.Ctl.scene.doAction(MPG.Ctl.scene.targetTile())"); clear()
    pt = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;S.ensureP3(s).pets=S.ensureP3(s).pets||{};S.ensureP3(s).pets.cat=true;const pp=S.ensureP42(s).pets;pp.cat=pp.cat||{aff:0,happy:50};pp.cat.petted=false;
      const r1=S.holdPet(s,'cat'),a1=pp.cat.aff,r2=S.holdPet(s,'cat'),a2=pp.cat.aff;S.petPet(s,'cat');return [r1.hug,r2.hug,a1>0,a2===a1,S.loveLevel.pet(s,'cat')]}""")
    check('P7 cats/dogs can be held: ½ heart, once a day; pet + hold = full heart', pt == [True, False, True, True, 1], pt)
    # incubator
    E("""()=>{const s=MPG.Ctl.s,sc=MPG.Ctl.scene;s.incubator=[{breed:'native',grade:'B',daysLeft:3},{breed:'native',grade:'A',daysLeft:3}];const CL=sc.map.coopLayout;sc.placePlayer(CL.incubator[0]-1,CL.incubator[1]+2,'coop')}"""); time.sleep(0.6)
    i1 = E("()=>{const I=MPG.Ctl.scene.inc422;return {glow:I.glow.visible,label:I.label.visible?I.label.text:null,eggs:I.eggs.filter(e=>e.visible).length}}"); shot('I_inc_3days')
    E("()=>{MPG.Ctl.s.incubator.forEach(e=>e.daysLeft=1)}"); time.sleep(0.4)
    i2 = E("()=>{const I=MPG.Ctl.scene.inc422;return {label:I.label.text,eggs:I.eggs.filter(e=>e.visible).length,ang:I.eggs[0].angle}}"); shot('I_inc_1day')
    E("()=>{const sc=MPG.Ctl.scene,d=Object.values(sc.map.doors).find(d=>d.room==='coop');sc.placePlayer(d.to[0],d.to[1],'coop')}"); time.sleep(0.4)
    i3 = E("()=>MPG.Ctl.scene.inc422.label.visible")
    check('P8 incubator: glow, label near it "2/N ฟอง · เหลือ 3 วัน", eggs wobble the day before, label hidden when far', i1['glow'] and i1['label'] and '2/' in i1['label'] and '3' in i1['label'] and i1['eggs'] == 0 and i2['eggs'] == 2 and 'พรุ่งนี้' in i2['label'] and not i3, [i1, i2, i3])
    # coop walking: every floor tile reachable by the real movement rule, all 3 levels
    walk = E("""()=>{const sc=MPG.Ctl.scene,s=MPG.Ctl.s,out={};for(const cap of [8,16,24]){s.coop.capacity=cap;sc.applyRoomLevels419();const m=sc.map,r=m.rooms.coop;const bad=[];
      for(let y=r.y0;y<=r.y1;y++)for(let x=r.x0;x<=r.x1;x++){if(m.solid[y][x])continue;const px=x*16+8,py=y*16+12;if(sc.blocked(px,py)){bad.push([x,y,'c']);continue}
        for(const [dx,dy] of [[1,0],[0,1]]){if(m.solid[y+dy]&&m.solid[y+dy][x+dx]===false){if(sc.blocked(px+dx*8,py+dy*8))bad.push([x,y,dx?'r':'d'])}}}
      out[cap]=bad.slice(0,8)}s.coop.capacity=8;sc.applyRoomLevels419();return out}""")
    check('P9 coop 8/16/24: no floor tile or step between floor tiles is blocked by extra rules', all(v == [] for v in walk.values()), walk)
    # bell half hearts
    E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim,sc=MPG.Ctl.scene;for(let i=0;s.chickens.filter(c=>c.alive).length<4&&i<8;i++)S.buy(s,'chicken_native');s.chickens.forEach(c=>{c.place='coop';c.px=null;c.pettedToday=false;c.carriedToday=false});
      const l=s.chickens.filter(c=>c.alive);l[0].pettedToday=true;l[1].pettedToday=true;l[1].carriedToday=true;sc.rebuildChickens();const a=sc.map.areas.coopFloor;sc.placePlayer(a.x0+4,a.y0+2,'coop')}"""); time.sleep(0.6)
    E("()=>MPG.Ctl.scene.ringBell420()"); time.sleep(0.5); shot('H_half')
    hz = E("()=>MPG.Ctl.scene.bellHearts420.map(h=>h.texture.key).sort()")
    check('P10 bell hearts: full / half / empty by love given today', hz.count('heart420_full') == 1 and hz.count('heart422_half') == 1 and hz.count('heart420_empty') >= 2, hz)
    # run long-press = bike
    E("()=>{const s=MPG.Ctl.s;MPG.Sim.ensureP42(s).owned.bicycle=true;MPG.Ctl.scene.refreshProps42();MPG.Ctl.scene.placePlayer(30,20,'out')}"); time.sleep(0.5); clear()
    rb = E("()=>{const r=document.querySelector('#tRunConfirm').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}")
    pg.mouse.move(rb[0], rb[1]); pg.mouse.down(); time.sleep(0.7); pg.mouse.up(); time.sleep(0.3)
    on = E("()=>({r:MPG.Ctl.scene.ridingBike42,cls:document.querySelector('#tRunConfirm').classList.contains('bike422on'),spr:MPG.Input.isSprinting(),old:getComputedStyle(document.querySelector('#tBike420')||document.body).display})"); shot('R_run_bike')
    pg.mouse.click(rb[0], rb[1]); time.sleep(0.2)
    still = E("()=>MPG.Ctl.scene.ridingBike42 && !MPG.Input.isSprinting()")
    pg.mouse.move(rb[0], rb[1]); pg.mouse.down(); time.sleep(0.7); pg.mouse.up(); time.sleep(0.3)
    off = E("()=>!MPG.Ctl.scene.ridingBike42")
    check('P11 long-press run = on/off bike, run button shows the bike, tap does not sprint on the bike, old bike button gone', on['r'] and on['cls'] and not on['spr'] and on['old'] == 'none' and still and off, [on, still, off])
    b.close()
    for (w, h) in [(390, 844), (844, 390), (667, 375)]:
        b, pg, errs2 = boot(p, w, h); E = pg.evaluate
        time.sleep(0.6)
        ov = E("""()=>{const r=q=>{const e=document.querySelector(q);return e&&e.getClientRects().length&&getComputedStyle(e).display!=='none'?e.getBoundingClientRect():null};const a=r('#tSlot420');if(!a)return 'missing';
          return ['#tAct','#tRunConfirm','#joyBase','#rightDock','#tToolsToggle'].filter(q=>{const b=r(q);return b&&!(a.right+12<=b.left||b.right+12<=a.left||a.bottom+12<=b.top||b.bottom+12<=a.top)})}""")
        pg.screenshot(path=str(SHOTS / f'S_{w}x{h}.png'))
        check(f'P12 {w}x{h}: quick button keeps 12 px from the other buttons', ov == [], ov)
        errs += errs2; b.close()
    real = [e for e in errs if 'favicon' not in e]; check('Z no page errors', not real, real[:5])
print(f"\n{sum(1 for _, ok in res if ok)}/{len(res)} passed")
