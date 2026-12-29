import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BREEDS,
  CARP_JOBS,
  NPCS,
  NPC_HOURS,
  PRESTIGE_PROJECTS,
  RANKS,
  RECIPES,
  addAnimal,
  addChicken,
  aliveAnimals,
  aliveChickens,
  advanceOrchard,
  bless,
  buy,
  buyLogCarp,
  buyPrestige,
  calendar,
  carpWorkMinutes,
  chestPut,
  chestTake,
  contestDay,
  cook,
  craft,
  craftRing,
  deserialize,
  eat,
  endDay,
  enterContest,
  farmRank,
  farmScore,
  fillTrough,
  finishCarpJob,
  getDevHelp,
  giftNpc,
  giftPha,
  gradeFor,
  harvestAnimal,
  invAdd,
  isCarpenterDayOff,
  itemSellValue,
  newGame,
  orderJob,
  rancherCatalog,
  sellFishToFisher,
  serialize,
  shipItem,
  tick,
  toggleStar,
  upgradeTool,
} from '../../src/core';
import { setLang } from '../../src/i18n';

const fresh = (seed = 42) => newGame({ seed, name: 'Test', gender: 'f', lang: 'th' });

describe('Phase 4.36 QA Regressions (Core)', () => {
  it('#2: bicycle speed multiplier is 2.2x (faster than 1.58x sprint and full-buff sprinting)', () => {
    expect(BALANCE.BIKE_SPEED_MULT).toBe(2.2);
    const walk = BALANCE.PLAYER_WALK_SPEED;
    const sprint = walk * (1 + BALANCE.SPRINT_SPEED_BONUS);
    const bike = walk * BALANCE.BIKE_SPEED_MULT;
    expect(bike).toBeGreaterThan(sprint);
    expect(bike).toBeCloseTo(158.4, 1);
  });

  it('#3 & #13: chestPut / chestTake reject NaN, Infinity, 0, negative, and decimals', () => {
    const s = fresh();
    invAdd(s, 'crop_rice', 5);
    for (const bad of [NaN, Infinity, -Infinity, 0, -2, 1.5]) {
      expect(chestPut(s, 'crop_rice', bad).ok).toBe(false);
    }
    expect(s.inv.crop_rice).toBe(5);
    expect(s.p34.chest.crop_rice).toBeUndefined();

    expect(chestPut(s, 'crop_rice', 3).ok).toBe(true);
    expect(s.inv.crop_rice).toBe(2);
    expect(s.p34.chest.crop_rice).toBe(3);

    for (const bad of [NaN, Infinity, 0, -1, 1.2]) {
      expect(chestTake(s, 'crop_rice', bad).ok).toBe(false);
    }
    expect(s.p34.chest.crop_rice).toBe(3);
    expect(chestTake(s, 'crop_rice', 2).ok).toBe(true);
    expect(s.inv.crop_rice).toBe(4);
  });

  it('#8: contest gradeBonus applies in BOTH endDayRanch and harvestAnimal', () => {
    const s = fresh(7);
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    const cow = addAnimal(s, 'cow', { aff: 250, health: 100 }); // base B
    cow.gradeBonus = 2; // B -> S
    expect(gradeFor(s, cow, 0)).toBe('S');

    s.ranch.trough = 1;
    s.luck.today = 0;
    endDay(s);
    expect(cow.ready).toBe(true);
    expect(cow.readyGrade).toBe('S');

    s.ranch.tools.pail = true;
    const res = harvestAnimal(s, cow, 'pail');
    expect(res.ok).toBe(true);
    expect(res.key).toBe('milk_S');
  });

  it('#9: chill livestock aging enters elder without dying of old age', () => {
    const s = fresh(9);
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    const cow = addAnimal(s, 'cow', { ageDays: BALANCE.P45.LIVESTOCK_ELDER_DAYS.cow - 1 });
    const sheep = addAnimal(s, 'sheep', { ageDays: BALANCE.P45.LIVESTOCK_ELDER_DAYS.sheep - 1 });
    s.ranch.trough = 5;
    endDay(s);
    expect(cow.stage).toBe('elder');
    expect(sheep.stage).toBe('elder');
    expect(cow.alive).toBe(true);
    expect(sheep.alive).toBe(true);

    // Advance 100 more days well past elder threshold — still alive when fed
    for (let i = 0; i < 100; i++) {
      s.ranch.trough = 5;
      cow.sick = false;
      sheep.sick = false;
      endDay(s);
    }
    expect(cow.alive).toBe(true);
    expect(sheep.alive).toBe(true);
  });

  it('#10: carpenter holiday is Tuesday (1) everywhere & courier hours are 08:00-17:00', () => {
    expect(NPCS.carpenter.holiday).toBe(1);
    expect(BALANCE.P43.CARPENTER_DAY_OFF).toBe(1);
    expect(NPC_HOURS.courier).toEqual(['08:00', '17:00']);
    const s = fresh();
    s.time.day = 3; // Day 1=Sun(6), 2=Mon(0), 3=Tue(1)
    expect(isCarpenterDayOff(s)).toBe(true);
    expect(carpWorkMinutes(s, 8 * 60, 12 * 60)).toBe(0);
    s.time.day = 1; // Sunday — carpenter WORKS!
    expect(isCarpenterDayOff(s)).toBe(false);
    expect(carpWorkMinutes(s, 8 * 60, 12 * 60)).toBe(240);
  });

  it('#11: s.coop.level is written on coop1 & coop2 and boosts farmScore', () => {
    const s = fresh();
    s.player.money = 100000;
    invAdd(s, 'log', 100);
    expect(s.coop.level).toBe(1);
    const score1 = farmScore(s);

    expect(orderJob(s, 'coop1').ok).toBe(true);
    finishCarpJob(s);
    expect(s.coop.capacity).toBe(16);
    expect(s.coop.level).toBe(2);
    const score2 = farmScore(s);
    expect(score2 - score1).toBeGreaterThanOrEqual(100);

    expect(orderJob(s, 'coop2').ok).toBe(true);
    finishCarpJob(s);
    expect(s.coop.capacity).toBe(24);
    expect(s.coop.level).toBe(3);
    expect(farmScore(s) - score2).toBeGreaterThanOrEqual(100);
  });

  it('#12: starred (★) lock blocks giftNpc, giftPha, bless, upgradeTool, craftRing, eat', () => {
    const s = fresh();
    s.player.money = 50000;
    invAdd(s, 'egg:native|S|0', 2);
    invAdd(s, 'crop_morning_glory', 2);
    invAdd(s, 'ore_copper', 10);
    invAdd(s, 'ore_gold', 5);
    invAdd(s, 'dish_khai_tom', 1);
    s.player.stamina = 10;

    toggleStar(s, 'egg:native|S|0');
    toggleStar(s, 'crop_morning_glory');
    toggleStar(s, 'ore_copper');
    toggleStar(s, 'ore_gold');
    toggleStar(s, 'dish_khai_tom');

    expect(giftPha(s, 'native|S|0').reason).toBe('starred');
    expect(giftNpc(s, 'vet', 'egg:native|S|0').reason).toBe('starred');
    expect(giftNpc(s, 'cook', 'crop_morning_glory').reason).toBe('starred');
    expect(bless(s, 'crop_morning_glory').reason).toBe('starred');
    expect(upgradeTool(s, 'hoe').reason).toBe('starred');
    expect(craftRing(s).reason).toBe('starred');
    expect(eat(s, 'dish_khai_tom').reason).toBe('starred');
  });

  it('#13: sellFishToFisher & shipItem reject 0, decimals, and NaN', () => {
    const s = fresh();
    invAdd(s, 'fish_nil', 5);
    expect(sellFishToFisher(s, 'fish_nil', 0).ok).toBe(false);
    expect(sellFishToFisher(s, 'fish_nil', 1.5).ok).toBe(false);
    expect(sellFishToFisher(s, 'fish_nil', NaN).ok).toBe(false);
    expect(s.inv.fish_nil).toBe(5);
    expect(sellFishToFisher(s, 'fish_nil', 2).ok).toBe(true);
    expect(s.inv.fish_nil).toBe(3);

    expect(shipItem(s, 'fish_nil', 1.5)).toBe(false);
    expect(shipItem(s, 'fish_nil', 0)).toBe(false);
    expect(shipItem(s, 'fish_nil', NaN)).toBe(false);
    expect(shipItem(s, 'fish_nil', 1)).toBe(true);
  });

  it('#14: food_cat, food_dog, log enforce bagCap while medicine/feed are exempt', () => {
    const s = fresh();
    s.player.money = 100000;
    // Fill bag to cap (18 slots)
    const keys = [
      'stone', 'ore_copper', 'ore_silver', 'ore_gold', 'gem_ruby', 'gem_sapphire', 'gem_moon',
      'crop_morning_glory', 'crop_corn', 'crop_pumpkin', 'fish_nil', 'fish_taphian',
      'fish_chon', 'fish_duk', 'fish_salit', 'forage_bamboo', 'forage_honey', 'forage_tomato',
    ];
    for (const k of keys) invAdd(s, k, 1);
    expect(buy(s, 'food_cat', 1).reason).toBe('bagFull');
    expect(buy(s, 'food_dog', 1).reason).toBe('bagFull');
    expect(buyLogCarp(s, 1).reason).toBe('bagFull');
    // Medicine & feed are BAG_EXEMPT so they still buy!
    expect(buy(s, 'medicine', 1).ok).toBe(true);
    expect(buy(s, 'feed', 1).ok).toBe(true);
  });

  it('#15: craft("__proto__") returns unknown instead of throwing TypeError', () => {
    const s = fresh();
    expect(() => craft(s, '__proto__', 'home')).not.toThrow();
    expect(craft(s, '__proto__', 'home').reason).toBe('unknown');
    expect(craft(s, 'constructor', 'home').reason).toBe('unknown');
  });

  it('#22: dead livestock history is pruned to max 20', () => {
    const s = fresh();
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    s.ranch.cap = 40;
    for (let i = 0; i < 25; i++) {
      addAnimal(s, 'cow', { health: 1 });
    }
    s.ranch.trough = 0;
    endDay(s);
    const dead = s.ranch.animals.filter(a => !a.alive);
    expect(dead.length).toBeLessThanOrEqual(BALANCE.RANCH.MAX_DEAD_HISTORY);
  });

  it('#24: buying chicken after fillTrough auto-fills 1 feed or warns', () => {
    const s = fresh();
    s.player.money = 10000;
    s.coop.feedSilo = 0;
    s.inv.feed = 2;
    fillTrough(s);
    expect(s.coop.trough).toBe(1);
    expect(s.inv.feed).toBe(1);

    const r1 = buy(s, 'chicken_native', 1);
    expect(r1.ok).toBe(true);
    expect(r1.troughAutoFilled).toBe(true);
    expect(s.coop.trough).toBe(2);
    expect(s.inv.feed ?? 0).toBe(0);

    const r2 = buy(s, 'chicken_native', 1);
    expect(r2.ok).toBe(true);
    expect(r2.troughNeedsRefill).toBe(true);
    expect(s.coop.trough).toBe(2);
  });

  it('L11: null-guards, Sek barn discount, orchard winter dormancy, bilingual DEV_HELP', () => {
    expect(itemSellValue('egg:invalid')).toBe(0);
    expect(itemSellValue('')).toBe(0);
    const s = fresh();
    expect(contestDay(s)).toBe(false);
    expect(contestDay(s, null)).toBe(false);

    // Uncle Sek 5-heart discount applies to barn items too
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    s.npc.rancher.aff = 500;
    const cat = rancherCatalog(s);
    const cow = cat.find(i => i.id === 'animal_cow')!;
    const hay = cat.find(i => i.id === 'hay')!;
    expect(cow.price).toBe(Math.round(9000 * 0.9));
    expect(hay.price).toBe(Math.round(50 * 0.9));

    // Orchard pauses in winter (season 3)
    s.time.day = 28 * 3 + 2; // Winter day 2
    expect(calendar(s.time.day).season).toBe(3);
    s.orchard[2] = { type: 'mango', stage: 0, age: 0 };
    advanceOrchard(s);
    expect(s.orchard[2]!.age).toBe(0);

    // Bilingual DEV_HELP
    setLang('th');
    const thHelp = getDevHelp().join('\n');
    setLang('en');
    const enHelp = getDevHelp().join('\n');
    expect(thHelp).not.toBe(enHelp);
    expect(enHelp).toContain('Add THB');
    setLang('th');
  });

  it('Balance: Silkie outperforms Leghorn per hen per day at S grade', () => {
    const leg = BREEDS.leghorn;
    const sil = BREEDS.silkie;
    const legPerDay = (leg.egg * 3 * leg.layRate) / (leg.noRest ? 1 : 1 + leg.layRate);
    const silPerDay = (sil.egg * 3 * sil.layRate) / (sil.noRest ? 1 : 1 + sil.layRate);
    expect(silPerDay).toBeGreaterThan(legPerDay);
  });

  it('Balance: Gourmet (:S) & Masterwork (:SS) dishes prevent cooking losses on S-grade ingredients', () => {
    // Mid-high A-grade native inputs (buffed base 78 THB -> 156 each) produce :S Gourmet dish
    const s1 = fresh();
    s1.recipes.push('khai_palo');
    invAdd(s1, 'egg:native|A|0', 3);
    invAdd(s1, 'seasoning', 2);
    const resS = cook(s1, 'khai_palo');
    expect(resS.ok).toBe(true);
    expect(resS.gourmet).toBe(true);
    expect(resS.key).toBe('dish_khai_palo:S');
    expect(itemSellValue('dish_khai_palo:S')).toBe(Math.round(RECIPES.khai_palo.sell * BALANCE.GOURMET.SELL_MULT));
    expect(itemSellValue('dish_khai_palo:S')).toBeGreaterThan(RECIPES.khai_palo.sell);

    // Top-tier Silkie S-grade inputs upgrade to :SS Masterwork so cooking never loses money
    const s2 = fresh();
    s2.recipes.push('khai_palo');
    invAdd(s2, 'egg:silkie|S|0', 3);
    invAdd(s2, 'seasoning', 2);
    const resSS = cook(s2, 'khai_palo');
    expect(resSS.ok).toBe(true);
    expect(resSS.gourmet).toBe(true);
    expect(resSS.key).toBe('dish_khai_palo:SS');
    const silkieRawCost = 3 * BREEDS.silkie.egg * 3 + 2 * (BALANCE.SHOP2.seasoning ?? 0);
    expect(itemSellValue('dish_khai_palo:SS')).toBeGreaterThan(itemSellValue('dish_khai_palo:S'));
    expect(itemSellValue('dish_khai_palo:SS')).toBeGreaterThan(silkieRawCost);
  });

  it('Balance: Expanded 8 ranks and endgame prestige gold sinks', () => {
    expect(RANKS.length).toBe(8);
    expect(farmRank(0)).toBe('rank0');
    expect(farmRank(5000)).toBe('rank4');
    expect(farmRank(15500)).toBe('rank7');

    const s = fresh();
    s.player.money = 500000;
    const before = farmScore(s);
    const r = buyPrestige(s, PRESTIGE_PROJECTS[0].id);
    expect(r.ok).toBe(true);
    expect(farmScore(s) - before).toBeGreaterThanOrEqual(PRESTIGE_PROJECTS[0].score);
    expect(buyPrestige(s, PRESTIGE_PROJECTS[0].id).reason).toBe('owned');
  });

  it('Migration: Phase 4.36 save migrates cleanly with coop.level & NaN sanitization', () => {
    const s = fresh();
    const raw = JSON.parse(serialize(s));
    delete raw.state.coop.level;
    delete raw.state.p50;
    raw.state.coop.capacity = 16;
    raw.state.p34.chest.crop_rice = null; // serialized NaN becomes null
    raw.state.inv.stone = -5;
    const migrated = deserialize(JSON.stringify(raw));
    expect(migrated.coop.level).toBe(2);
    expect(migrated.p34.chest.crop_rice).toBeUndefined();
    expect(migrated.inv.stone).toBeUndefined();
    expect(migrated.p50.prestige).toEqual({});
  });

  it('migrateState normalizes legacy weather "sun" -> "sunny"', () => {
    const s = fresh();
    const raw = JSON.parse(serialize(s));
    raw.state.weather = { today: 'sun', tomorrow: 'sun' };
    const migrated = deserialize(JSON.stringify(raw));
    expect(migrated.weather.today).toBe('sunny');
    expect(migrated.weather.tomorrow).toBe('sunny');
  });

  it('365-day simulation stability: zero NaN/Infinity, save stays compact', () => {
    const s = fresh(43601);
    s.player.money = 50000;
    addChicken(s, { breed: 'silkie', sex: 'hen', stage: 'adult', ageDays: 20 });
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    s.ranch.hay = 120;
    addAnimal(s, 'cow');
    for (let d = 0; d < 365; d++) {
      s.inv.feed = 20;
      fillTrough(s);
      s.ranch.hay = 100;
      tick(s, 60);
      endDay(s);
    }
    expect(Number.isFinite(s.player.money)).toBe(true);
    expect(Number.isFinite(farmScore(s))).toBe(true);
    expect(aliveChickens(s).length).toBeGreaterThanOrEqual(0);
    expect(aliveAnimals(s).length).toBeGreaterThanOrEqual(0);
    expect(CARP_JOBS.coop1.once).toBe(true);
    const json = serialize(s);
    expect(json.length).toBeLessThan(100_000);
    expect(enterContest(s, s.ranch.animals[0]).ok).toBe(false);
  });
});
