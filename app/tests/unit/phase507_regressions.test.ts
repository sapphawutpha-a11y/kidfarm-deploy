import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  buy,
  calmSpirit,
  chickenFestival,
  cook,
  previewCook,
  endDay,
  incubate,
  migrateState,
  mineGen,
  newGame,
  pickUp,
  setJob,
  spiritWaterOnce,
  totalFeed,
} from '../../src/core';

describe('Phase 5.07 regression suite (Round 13–14 fixes)', () => {
  it('R13-QUEST-VAL: filters forged/invalid village quests during migrateState', () => {
    const s = newGame();
    (s.p3 as unknown as { quests: unknown[] }).quests = [
      { id: 'forged_1', npc: 'hacker_npc', cat: 'egg', qty: 1, money: 9999999, done: false },
      { id: 'bad_cat', npc: 'pha', cat: 'diamond_bar', qty: 1, money: 500, done: false },
      { id: 'bad_qty', npc: 'pha', cat: 'egg', qty: -5, money: 500, done: false },
      { id: 101, npc: 'pha', cat: 'eggB', qty: 2, money: 300, done: false },
    ];
    const m = migrateState(s);
    expect(m.p3.quests).toHaveLength(1);
    expect(m.p3.quests[0].id).toBe(101);
  });

  it('R13-SAVE-NULL & R13-SAVE-NAN & R13-P3-06: sanitizes null entries, NaN stats/tools, and clamps hay', () => {
    const s = newGame();
    (s as unknown as { nest: unknown[]; incubator: unknown[] }).nest = [null, { grade: 'A', breed: 'native' }, 'bad'];
    (s as unknown as { incubator: unknown[] }).incubator = [null, 123];
    (s.p34 as unknown as { craftQ: unknown[] }).craftQ = [null, { id: 'mayo', days: 1 }];
    (s.ranch as unknown as { hay: number; press: unknown[]; wheel: unknown[] }).hay = 9999;
    (s.ranch as unknown as { press: unknown[] }).press = [null];
    (s.ranch as unknown as { wheel: unknown[] }).wheel = [null];
    (s.p42 as unknown as { orders: unknown[] }).orders = [null];
    (s.fields as unknown as Record<string, unknown>)['0,0'] = null;
    (s.orchard as unknown[])[1] = { type: 'invalid_tree', stage: 1, age: 1 };
    s.tools.hoe = Number.NaN;
    s.luck.today = Number.NaN;
    s.stats.eggsCollected = Number.NaN;
    if (s.chickens[0]) {
      s.chickens[0].health = Number.NaN;
      s.chickens[0].aff = Number.NaN;
      s.chickens[0].ageDays = Number.NaN;
    }

    const m = migrateState(s);
    expect(m.nest.every(x => x && typeof x === 'object')).toBe(true);
    expect(m.incubator).toHaveLength(0);
    expect(m.p34.craftQ).toHaveLength(1);
    expect(m.ranch.hay).toBe(BALANCE.RANCH.HAY_SILO_MAX);
    expect(m.ranch.press).toHaveLength(0);
    expect(m.ranch.wheel).toHaveLength(0);
    expect(m.p42.orders).toHaveLength(0);
    expect((m.fields as unknown as Record<string, unknown>)['0,0']).toBeUndefined();
    expect(m.orchard[1]).toBeNull();
    expect(Number.isFinite(m.tools.hoe)).toBe(true);
    expect(Number.isFinite(m.luck.today)).toBe(true);
    expect(Number.isFinite(m.stats.eggsCollected)).toBe(true);
    expect(Number.isFinite(m.chickens[0].health)).toBe(true);
    expect(Number.isFinite(m.chickens[0].aff)).toBe(true);
    expect(Number.isFinite(m.chickens[0].ageDays)).toBe(true);
  });

  it('R13-CARRY-RAIN: carried chicken returns to coop before rainy weather check in endDay', () => {
    const s = newGame();
    s.rng = 42;
    s.weather.today = 'rain';
    s.chickens[0].health = 100;
    s.chickens[0].fedToday = true;
    s.chickens[0].place = 'out';
    pickUp(s, s.chickens[0]);
    s.coop.trough = 10;
    endDay(s);
    expect(s.chickens[0].place).toBe('coop');
    expect(s.chickens[0].sick).toBe(false);
    expect(s.chickens[0].health).toBe(100);
  });

  it('R14-MINE-PASSOUT-NEG: clamps negative player money before passout medical fine', () => {
    const s = newGame();
    s.player.money = -50;
    endDay(s, { passedOut: true });
    expect(s.player.money).toBe(0);
  });

  it('R14-A05-01 & R14-A05-02 & R14-A05-03: spirit quarrel penalty, calmSpirit recovery, and niao water guard', () => {
    const s = newGame();
    s.spirits.push(
      { id: 1, type: 'hom', stage: 1, xp: 0, en: 20, happy: 40 },
      { id: 2, type: 'niao', stage: 1, xp: 0, en: 80, happy: 70 }
    );
    const khao = s.spirits[0];
    const niao = s.spirits[1];

    // R14-A05-03: niao cannot be assigned 'water' and cannot water crops
    const rJob = setJob(s, niao.id, 'water');
    expect(rJob.ok).toBe(false);
    s.fields['1,1'] = {
      crop: { type: 'corn', age: 0, ripe: false, harvests: 0 },
      watered: false,
    };
    s.p42.jobs[String(niao.id)] = 'water';
    expect(spiritWaterOnce(s, niao)).toBeNull();

    // R14-A05-02 + v5.2.9 dish bonus: calmSpirit restores +30 en (+15 dish bonus = 65) and +15 happy
    s.inv.dish_khai_palo = 2;
    s.p42.quarrel = { a: khao.id, b: niao.id, day: s.time.day, fed: { [niao.id]: true } };
    const rCalm = calmSpirit(s, khao.id, 'dish_khai_palo');
    expect(rCalm.ok).toBe(true);
    expect(khao.en).toBe(65);
    expect(khao.happy).toBe(65);
    expect(s.p42.quarrel).toBeNull();

    // R14-A05-01: unresolved quarrel overnight penalizes unfed spirit (-10) while sparing fed spirit
    s.granary = 10;
    khao.happy = 70;
    niao.happy = 70;
    s.p42.quarrel = { a: khao.id, b: niao.id, day: s.time.day, fed: { [niao.id]: true } };
    endDay(s);
    expect(khao.happy).toBe(70); // +10 granary - 10 unresolved quarrel
    expect(niao.happy).toBe(80); // +10 granary, already calmed
  });

  it('R14-SILO-TOAST: buy() clamps feed and hay to remaining silo capacity and charges actualQty only', () => {
    const s = newGame();
    s.player.money = 10000;
    s.coop.feedSilo = BALANCE.FEED_SILO_MAX - 5;
    s.inv.feed = 0;

    const rFeed = buy(s, 'feed', 10, 'pha');
    expect(rFeed.ok).toBe(true);
    expect(rFeed.qty).toBe(5);
    expect(rFeed.clamped).toBe(true);
    expect(totalFeed(s)).toBe(BALANCE.FEED_SILO_MAX);
    expect(s.player.money).toBe(10000 - 5 * 10);

    const rFull = buy(s, 'feed', 1, 'pha');
    expect(rFull.ok).toBe(false);
    expect(rFull.reason).toBe('feedSiloFull');

    // Hay clamping
    s.ranch.built = true;
    s.ranch.hay = BALANCE.RANCH.HAY_SILO_MAX - 3;
    const beforeHayMoney = s.player.money;
    const rHay = buy(s, 'hay', 10, 'rancher');
    expect(rHay.ok).toBe(true);
    expect(rHay.qty).toBe(3);
    expect(rHay.clamped).toBe(true);
    expect(s.ranch.hay).toBe(BALANCE.RANCH.HAY_SILO_MAX);
    expect(s.player.money).toBe(beforeHayMoney - 3 * BALANCE.RANCH.HAY_PRICE);
  });

  it('R14-A05-08: incubate(golden) deletes golden_egg key when count hits 0', () => {
    const s = newGame();
    s.inv.golden_egg = 1;
    s.coop.incubatorSlots = 2;
    const r = incubate(s, 'golden_egg');
    expect(r.ok).toBe(true);
    expect('golden_egg' in s.inv).toBe(false);
  });

  it('R14-A05-10: chickenFestival increments s.stats.festivalWins on victory', () => {
    const s = newGame();
    s.time.day = BALANCE.CHICKEN_FEST_SEASON * BALANCE.DAYS_PER_SEASON + BALANCE.CHICKEN_FEST_DAY;
    s.chickens[0].aff = 850;
    s.chickens[0].health = 100;
    s.chickens[0].sick = false;
    pickUp(s, s.chickens[0]);
    const before = s.stats.festivalWins;
    const r = chickenFestival(s);
    expect(r.ok).toBe(true);
    expect(s.stats.festivalWins).toBe(before + 1);
  });

  it('R14-MINE-F20-LADDER: mineGen on max floor has no downward ladder rock', () => {
    const s = newGame();
    const cells: Array<[number, number]> = [];
    for (let x = 2; x <= 14; x++) {
      for (let y = 2; y <= 10; y++) cells.push([x, y]);
    }
    const f20 = mineGen(s, BALANCE.MINE_MAX_FLOOR, cells);
    expect(f20.rocks.some(r => r.ladder)).toBe(false);
    const f19 = mineGen(s, BALANCE.MINE_MAX_FLOOR - 1, cells);
    expect(f19.rocks.some(r => r.ladder)).toBe(true);
  });

  it('R13-COOK-ROI: top-grade inputs produce profitable masterwork dish', () => {
    const s = newGame();
    if (!s.recipes.includes('khai_palo')) s.recipes.push('khai_palo');
    s.player.stamina = 100;
    s.eggs['native|S'] = 3;
    s.inv.seasoning = 2;
    const pv = previewCook(s, 'khai_palo');
    expect(pv.expectedSell).toBeGreaterThan(pv.cost);
    const r = cook(s, 'khai_palo');
    expect(r.ok).toBe(true);
  });
});
