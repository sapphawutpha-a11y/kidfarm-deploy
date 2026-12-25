import pathlib, sys
import os
CH={"executable_path":os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parents[2]/'index.html').as_uri()+'?canvas'
with sync_playwright() as p:
    b=p.chromium.launch(**CH)
    pg=b.new_page(viewport={'width':900,'height':600}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    pg.goto(URL); pg.wait_for_timeout(600); pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(1500)
    pg.evaluate("""()=>{window.SOAK=async(n)=>{const C=MPG.Ctl,S=MPG.Sim,clr=()=>{let i=0;while(MPG.UI.dialogQueue&&i++<80)MPG.UI.advanceDialog();if(MPG.UI.modalOpen)MPG.UI.closeModal();while(MPG.UI.dialogQueue&&i++<160)MPG.UI.advanceDialog();};
      const s=C.s; s.player.money=99999; S.buy(s,'rooster'); S.buy(s,'chicken_silkie');
      for(let d=0;d<n;d++){clr(); s.time.min=9*60+30;
        s.inv.feed=60; s.inv.rice=(s.inv.rice||0)+8; S.putRice(s,8); S.fillTrough(s);
        for(const c of S.aliveChickens(s)){S.petChicken(s,c);S.pickUp(s,c);S.putDown(s,d%5===0?'out':'coop',20*16,10*16); if(c.sick){s.inv.medicine=1;S.giveMedicine(s,c);}}
        S.cleanCoop(s);S.cleanCoop(s);S.collectNest(s);
        for(const w of [...s.wild]){ if(s.spirits.length>=6)break; S.invAdd(s,'crop_morning_glory',1);S.invAdd(s,'crop_corn',1);S.invAdd(s,'fish_nil',1);S.invAdd(s,'ore_copper',1);S.invAdd(s,'crop_pumpkin',1); const k=S.findFavItem(s,w.fav); if(k){const r=S.befriend(s,w.id,k); if(r.ok) C.scene.spirits.create(r.sp,'follow',C.scene.player.x,C.scene.player.y);} }
        for(const id of MPG.NPC_IDS){S.talkNpc(s,id);} if(d===30){s.inv.ore_gold=3; S.craftRing(s); s.npc.teller.aff=1000; S.propose(s,'teller');}
        for(const k of Object.keys(s.eggs)) if(k.endsWith('|1')&&s.incubator.length<s.coop.incubatorSlots) S.incubate(s,k);
        if(S.isFestivalDay(s)){const k=Object.keys(s.eggs).find(k=>k.includes('|S|')); if(k) S.enterFestival(s,k);}
        if(s.inv.golden_egg) S.incubate(s,'golden_egg');
        for(const [k,n] of S.allItems(s)) if(S.itemSellValue(k)>0 && !k.startsWith('dish_')) S.shipItem(s,k,n);
        C.after();
        if(d%7===3){ C.scene.placePlayer(72,5,'out'); C.scene.enterMine(1+d%15); C.scene.placePlayer(51,45,'mine'); for(const e of C.scene.spirits.ents.values()) e.mode='follow'; C.scene.spirits.throwTo(56*16,48*16); await new Promise(r=>setTimeout(r,200)); }
        if(d%11===5){ C.scene.placePlayer(16,20,'out'); C.scene.spirits.selType='berry'; C.scene.spirits.throwTo(16*16,17*16); await new Promise(r=>setTimeout(r,100)); }
        C.sleep(d%13===0); await new Promise(r=>setTimeout(r,450)); }
      clr(); return {day:s.time.day, alive:S.aliveChickens(s).length, spirits:s.spirits.map(x=>x.type+x.stage).join(','), spouse:s.spouse, hatched:s.stats.hatched, golden:s.chickens.some(c=>c.alive&&c.breed==='golden'), deepest:s.mine.deepest, chapter:s.story.chapter, money:s.player.money, ents:C.scene.spirits.ents.size, chickSprites:C.scene.chickenSprites.size}; };}""")
    r=pg.evaluate("()=>SOAK(120)")
    print(r)
    pg.screenshot(path=str(pathlib.Path(__file__).with_name('shots'))+'/s01_after_soak.png')
    print('ERR', errs[:10], len(errs))
    b.close()
