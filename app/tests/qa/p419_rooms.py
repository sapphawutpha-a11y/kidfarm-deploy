"""KidFarm 4.19b rooms & art playtest (Chromium).
 R1 art pack: 5 interiors, 6 ride sheets, cabinet
 R2 every room level (coop 8/16/24, barn 4/8, house 1/2): door goes to the right zone, every interaction
    reachable on foot from the door, nothing reachable outside the picture, animals stand on floor
 R3 walk through the door for real (keyboard) in and out
 R4 save/load keeps the new room; old save with capacity 16 opens the 16-coop
 R5 bicycle art: side/front/back frames used, rider bob
 R6 7-day run in the big rooms with chores, no page errors
Run: python tests/qa/p419_rooms.py"""
import os, sys, time, glob
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'tests' / 'qa' / 'shots419'; SHOTS.mkdir(exist_ok=True)
CH = os.environ.get('CHROME') or next(iter(glob.glob('/opt/pw-browsers/chromium-*/chrome-linux64/chrome')), None)
res = []
def check(n, c, info=''):
    res.append((n, bool(c))); print(('  ok  ' if c else '  FAIL'), n, '' if c else str(info)[:700], flush=True)

def boot(p, w=844, h=390):
    b = p.chromium.launch(executable_path=CH, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebGL' not in m.text else None)
    pg.goto((ROOT / 'index.html').as_uri() + '?canvas')
    pg.wait_for_function("window.MPG && document.querySelector('#tNew')", timeout=60000)
    pg.evaluate("document.querySelector('#tNew').click()"); time.sleep(0.4)
    pg.evaluate("document.querySelector('#tStart') && document.querySelector('#tStart').click()")
    pg.wait_for_function("MPG.Ctl && MPG.Ctl.scene && MPG.Ctl.scene.ready", timeout=60000); time.sleep(1.5)
    pg.evaluate("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
    return b, pg, errs

# reachability of every interaction from the zone's door, using the live map
REACH = r"""(room)=>{const sc=MPG.Ctl.scene,m=sc.map,r=m.rooms[room];
  const door=Object.entries(m.doors).find(([k,d])=>d.room===room&&+k.split(',')[1]<40);const start=door[1].to;
  const seen=new Set([start+'']);const q=[start];const outside=[];
  while(q.length){const [x,y]=q.shift();if(x<r.x0||x>r.x1||y<r.y0||y>r.y1)outside.push([x,y]);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=nx+','+ny;if(seen.has(k))continue;if(m.solid[ny]&&m.solid[ny][nx]===false&&!m.doors[k]){seen.add(k);q.push([nx,ny]);}}}
  const acts={};for(const [k,o] of Object.entries(m.interact)){const [x,y]=k.split(',').map(Number);if(x<r.x0||x>r.x1||y<r.y0||y>r.y1)continue;
    const ok=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>seen.has((x+dx)+','+(y+dy)));acts[o.type]=(acts[o.type]||false)||ok;}
  const exits=Object.entries(m.doors).filter(([k,d])=>d.room==='out'&&(()=>{const [x,y]=k.split(',').map(Number);return x>=r.x0&&x<=r.x1&&y>=r.y0&&y<=r.y1})()).map(([k])=>k);
  const exitOk=exits.some(k=>{const [x,y]=k.split(',').map(Number);return seen.has(x+','+(y-1))});
  return {start,tiles:seen.size,outside,acts,exitOk,lvl:m.lvl419[room]};}"""

with sync_playwright() as p:
    b, pg, errs = boot(p); E = pg.evaluate
    clear = lambda: E("()=>{for(let i=0;i<80&&MPG.UI.dialogQueue;i++)MPG.UI.advanceDialog(); if(MPG.UI.modalOpen)MPG.UI.closeModal();}")
    pg.wait_for_function("MPG.Ctl.scene.art418", timeout=30000)
    t = E("()=>{const sc=MPG.Ctl.scene;return {int:['interior_coop418','interior_coop16','interior_coop24','interior_barn8','interior_house2'].filter(k=>sc.textures.exists(k)).length,ride:['f','m'].flatMap(g=>['side','front','back'].map(d=>sc.textures.exists(`ride_${g}_${d}_3`))).filter(Boolean).length,cab:sc.textures.exists('h_cabinet418'),zones:Object.keys(sc.zoneImgs419||{}).length}}")
    check('R1 art pack: 5 interiors, 6 ride sheets x4 frames, cabinet, 5 zone pictures drawn (4.23: house 1 has its own)', t == {'int': 5, 'ride': 6, 'cab': True, 'zones': 5}, t)
    coopTex = E("()=>{const sc=MPG.Ctl.scene;sc.refreshWorld();return sc.coopImg34&&sc.coopImg34.texture.key}")
    check('R1b level-1 coop shows the traced plank picture and keeps it after refreshWorld', coopTex == 'interior_coop418', coopTex)

    SET = {
        'coop1': "s.coop.capacity=8", 'coop2': "s.coop.capacity=16", 'coop3': "s.coop.capacity=24",
        'barn1': "S.devRun(s,'barn');S.ensureP4(s).cap=4", 'barn2': "S.devRun(s,'barn');S.ensureP4(s).cap=8",
        'house1': "S.ensureP43(s).done.house=0", 'house2': "S.ensureP43(s).done.house=1",
    }
    for key, code in SET.items():
        room, lv = key[:-1], int(key[-1])
        E(f"()=>{{const s=MPG.Ctl.s,S=MPG.Sim;{code};MPG.Ctl.scene.applyRoomLevels419()}}")
        r = E(REACH, room)
        need = {'coop': ['trough', 'nest', 'incubator', 'mill', 'coopDoor', 'coopSign'], 'barn': ['barnTrough', 'hayBox', 'cheesePress', 'spinWheel', 'barnDoor', 'barnSign'],
                'house': ['bed', 'kitchen', 'tv', 'storage', 'workbench', 'diary']}[room]
        miss = [n for n in need if not r['acts'].get(n)]
        check(f'R2 {key}: level applied, door->zone, all interactions reachable, exit reachable, nothing outside the picture',
              r['lvl'] == lv and not miss and r['exitOk'] and not r['outside'] and r['tiles'] > 20, dict(r, miss=miss))
        E(f"()=>{{const sc=MPG.Ctl.scene,d=Object.values(sc.map.doors).find(d=>d.room==='{room}');sc.placePlayer(d.to[0],d.to[1]-2,'{room}');sc.refreshWorld();}}"); time.sleep(0.9)
        pg.screenshot(path=str(SHOTS / f'R_{key}.png'))
    # animals: 24 chickens + 8 animals in the biggest rooms, all on floor inside the room
    st = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;s.player.money=5e6;s.coop.capacity=24;S.devRun(s,'barn');S.ensureP4(s).cap=8;S.ensureP43(s).done.house=1;
      for(let i=0;s.chickens.filter(c=>c.alive).length<24&&i<40;i++)S.buy(s,['chicken_native','chicken_leghorn','chicken_rir','chicken_silkie'][i%4]);
      for(let i=0;S.aliveAnimals(s).length<8&&i<12;i++)S.buyRanch(s,i%2?'animal_sheep':'animal_cow');
      const sc=MPG.Ctl.scene;sc.applyRoomLevels419();sc.rebuildChickens();sc.refreshAnimals40();sc.refreshWorld();
      return {ch:s.chickens.filter(c=>c.alive).length,an:S.aliveAnimals(s).length}}""")
    time.sleep(2.5)
    pos = E("""()=>{const sc=MPG.Ctl.scene,m=sc.map,bad=[];const inR=(sp,r)=>{const tx=Math.floor(sp.x/16),ty=Math.floor((sp.y-2)/16);return tx>=r.x0&&tx<=r.x1&&ty>=r.y0&&ty<=r.y1&&!m.solid[ty][tx]};
      for(const sp of (sc.chickenSprites?[...sc.chickenSprites.values()]:[])){const c=MPG.Ctl.s.chickens.find(c=>c.id===sp.cid);if(c&&c.place==='coop'&&!inR(sp,m.rooms.coop))bad.push(['ch',Math.round(sp.x/16),Math.round(sp.y/16)])}
      for(const sp of sc.animal40.values())if(!inR(sp,m.rooms.barn))bad.push(['an',Math.round(sp.x/16),Math.round(sp.y/16)]);
      return {bad,n:(sc.chickenSprites?sc.chickenSprites.size:0)+sc.animal40.size}}""")
    check('R2b 24 chickens in the 24-coop and 8 animals in the 8-barn all stand on floor inside the picture', st['ch'] == 24 and st['an'] == 8 and not pos['bad'], [st, pos])
    for room in ['coop', 'barn', 'house']:
        E(f"()=>{{const sc=MPG.Ctl.scene,d=Object.values(sc.map.doors).find(d=>d.room==='{room}');sc.placePlayer(d.to[0],d.to[1]-3,'{room}');sc.refreshWorld();}}"); time.sleep(1.0)
        pg.screenshot(path=str(SHOTS / f'R_full_{room}.png'))

    # R3 real walk: stand under the outdoor coop door, walk up into the coop, then walk down out again
    def hold(k, ms):
        pg.keyboard.down(k); time.sleep(ms / 1000); pg.keyboard.up(k)
    E("()=>{const sc=MPG.Ctl.scene;sc.placePlayer(13,6,'out')}"); time.sleep(0.4)
    hold('ArrowUp', 900); time.sleep(0.8)
    a = E("()=>{const sc=MPG.Ctl.scene;return [sc.room,Math.floor(sc.player.x/16),Math.floor(sc.player.y/16)]}")
    check('R3 walking into the coop door lands in the 24-coop zone', a[0] == 'coop' and 23 <= a[1] <= 44 and 82 <= a[2] <= 97, a)
    hold('ArrowDown', 1500); time.sleep(0.8)
    a2 = E("()=>{const sc=MPG.Ctl.scene;return [sc.room,Math.floor(sc.player.x/16),Math.floor(sc.player.y/16)]}")
    check('R3b walking down through the arch exits to the farm', a2[0] == 'out' and a2[2] < 40, a2)
    # use the trough + nest from inside
    E("()=>{const sc=MPG.Ctl.scene,s=MPG.Ctl.s;s.inv.feed=99;s.coop.trough=0;sc.placePlayer(30,89,'coop');sc.player.face={x:-1,y:0};sc.player.dir=2;sc.player.flipX=true}"); time.sleep(0.3)
    tr = E("()=>{const sc=MPG.Ctl.scene;const t=sc.targetTile();const o=sc.map.interact[t.tx+','+t.ty];if(o)MPG.Ctl.onObject(o);return [o&&o.type,MPG.Ctl.s.coop.trough]}")
    clear()
    check('R3c facing the left trough from its right side fills it', tr[0] == 'trough' and tr[1] > 0, tr)

    # R4 save/load
    sv = E("""()=>{const s=MPG.Ctl.s;const j=JSON.parse(JSON.stringify(s));j.coop.capacity=16;MPG.Ctl.scene.loadState(j);const m=MPG.Ctl.scene.map;
      return [m.lvl419.coop,m.lvl419.barn,m.lvl419.house,m.spawn.y,MPG.Ctl.scene.room,Math.floor(MPG.Ctl.scene.player.y/16)]}""")
    check('R4 loading a save (16-coop, big barn, big house) opens the right rooms and wakes up in the big house', sv[:3] == [2, 2, 2] and sv[3] >= 100 and sv[4] == 'house' and sv[5] >= 100, sv)
    E("()=>{MPG.Ctl.scene.loadState(MPG.Ctl.s)}")

    # R5 bicycle art
    E("()=>{const s=MPG.Ctl.s,S=MPG.Sim;S.ensureP42&&S.ensureP42(s);(s.p42=s.p42||{}).owned=Object.assign(s.p42.owned||{}, {bicycle:true});MPG.Ctl.scene.placePlayer(20,12,'out')}")
    rid = E("()=>{const C=MPG.Ctl,sc=C.scene;try{C.toggleBike42?C.toggleBike42():sc.ridingBike42=true}catch(e){sc.ridingBike42=true};if(sc.playerBike42)sc.playerBike42.setVisible(true);sc.ridingBike42=true;return !!sc.playerBike42}")
    keys = []
    for k, d in [('ArrowRight', 'side'), ('ArrowDown', 'front'), ('ArrowUp', 'back')]:
        pg.keyboard.down(k); time.sleep(0.5)
        keys.append(E("()=>{const im=MPG.Ctl.scene._rideArt418;return im&&im.visible?im.texture.key:null}"))
        if d == 'side': pg.screenshot(path=str(SHOTS / 'R_ride_side.png'))
        pg.keyboard.up(k); time.sleep(0.1)
    check('R5 riding uses the rider+bike art in side / front / back', rid and all(k and k.startswith('ride_') for k in keys) and len({k.split('_')[2] for k in keys}) == 3, [rid, keys])

    # R6 a week in the big rooms
    bad = []
    for d in range(7):
        r = E("""()=>{const s=MPG.Ctl.s,S=MPG.Sim;const o={};try{s.time.min=8*60;S.fillTrough(s);S.cleanCoop(s);S.cleanCoop(s);S.collectNest(s);S.fillBarnTrough&&S.fillBarnTrough(s);
          s.inv.medicine=50;for(const c of s.chickens.filter(c=>c.alive&&c.sick))S.giveMedicine(s,c);s.inv.feed=300;S.ensureP4(s).hay=300;
          s.time.min=22*60;MPG.Ctl.sleep?MPG.Ctl.sleep():S.endDay(s);}catch(e){o.e=e.message}o.clean=s.coop.clean;o.ch=s.chickens.filter(c=>c.alive).length;return o}""")
        time.sleep(0.6); clear()
        if 'e' in r: bad.append(r)
    fin = E("()=>{const s=MPG.Ctl.s;return {clean:s.coop.clean,ch:s.chickens.filter(c=>c.alive).length,lv:MPG.Ctl.scene.map.lvl419}}")
    check('R6 7 days with 24 hens: two sweeps a day keep the coop clean, no hens lost, rooms stay upgraded', not bad and fin['clean'] >= 40 and fin['ch'] == 24 and fin['lv'] == {'coop': 3, 'barn': 2, 'house': 2}, [bad, fin])
    real = [e for e in errs if 'favicon' not in e]
    check('R7 no page errors', not real, real[:5])
    b.close()
print(f"\n{sum(1 for _, ok in res if ok)}/{len(res)} passed")
