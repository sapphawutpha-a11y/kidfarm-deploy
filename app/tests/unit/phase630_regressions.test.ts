import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  EXTRA_ITEMS,
  HEALTH,
  MATERIALS,
  RECIPES,
  addAnimal,
  addChicken,
  chickenFestival,
  devRun,
  endDay,
  enterContest,
  enterFestival,
  harvest,
  holdPet,
  invAdd,
  itemSellValue,
  newGame,
  petPet,
  plant,
  playerBikeSpeedMult,
  playerWalkSpeedMult,
  shipItem,
  spiritFoodOptions,
  tick,
  till,
  water,
} from '../../src/core';
import { canPlaceSprinklerAt } from '../../src/game/world/houseFurniture';
import { buildWorldMap } from '../../src/game/world/map';
import { setLang, t } from '../../src/i18n';

describe('Phase 3 (v6.3.0) Gameplay, Economy, Spirits, Pets, Mine & Map Regressions', () => {
  it('R6A-P3-12: caps dev console money at 9,999,999', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    devRun(s, 'money 999999999');
    expect(s.player.money).toBe(9_999_999);
    devRun(s, 'money -999999999');
    expect(s.player.money).toBe(0);
  });

  it('R6B-P1-04 / R7-P2-04 / R9-P2-12: Cow/Sheep contest applies prestige, tracks festivalWins, requires score>=94 (7★+80% HP) for gold, and locks year on loss (1 attempt/day)', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    const cowDate = BALANCE.P42.CONTEST.cow;
    s.time.day = cowDate.season * BALANCE.DAYS_PER_SEASON + cowDate.date;
    s.ranch.built = true;
    s.p50.prestige.prestige_festival = true;

    // Low-affection cow loses -> locks the year (1 attempt per festival day)
    const weakCow = addAnimal(s, 'cow', { stage: 'adult', aff: 100, health: 40 });
    const loss = enterContest(s, weakCow);
    expect(loss.ok).toBe(true);
    expect(loss.result).toBe('lose');
    expect(s.p42.contest['cow-y1']).toBe('lose');
    expect(enterContest(s, weakCow)).toEqual({ ok: false, reason: 'already' });

    // 6-heart 90 HP cow (score = 60 + 27 = 87 < 94) gets silver, NOT gold
    delete s.p42.contest['cow-y1'];
    const midCow = addAnimal(s, 'cow', { stage: 'adult', aff: 600, health: 90 });
    s.luck.today = 0;
    const silver = enterContest(s, midCow);
    expect(silver.ok).toBe(true);
    expect(silver.result).toBe('silver');
    const festMult = 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT;
    expect(silver.prize).toBe(Math.round((BALANCE.P42.CONTEST.PRIZE / 3) * festMult));

    // Documented 7-heart 80 HP cow (score = 70 + 24 = 94 >= 94) wins gold + increments festivalWins
    delete s.p42.contest['cow-y1'];
    const champCow = addAnimal(s, 'cow', { stage: 'adult', aff: 700, health: 80 });
    const winsBefore = s.stats.festivalWins;
    const gold = enterContest(s, champCow);
    expect(gold.ok).toBe(true);
    expect(gold.result).toBe('gold');
    expect(gold.prize).toBe(Math.round(BALANCE.P42.CONTEST.PRIZE * festMult));
    expect(s.stats.festivalWins).toBe(winsBefore + 1);
    expect(s.p42.contest['cow-y1']).toBe('gold');
  });

  it('R6B-P2-10 / R6B-P2-11 / R9-P2-12: Chicken festival accepts elder chickens, returns prestige prize, and locks year on loss (1 attempt/day)', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.time.day = BALANCE.CHICKEN_FEST_SEASON * BALANCE.DAYS_PER_SEASON + BALANCE.CHICKEN_FEST_DAY;
    s.p50.prestige.prestige_festival = true;
    const festMult = 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT;

    // Weak elder chicken loses -> year locked (1 attempt per festival day)
    const weakElder = addChicken(s, { breed: 'native', stage: 'elder', aff: 50 });
    weakElder.health = 40;
    s.player.carrying = weakElder.id;
    const loss = chickenFestival(s);
    expect(loss.ok).toBe(true);
    expect(loss.win).toBe(false);
    expect(s.story.yearEval.cfest1).toBe(true);
    expect(chickenFestival(s)).toEqual({ ok: false, reason: 'already' });

    // Beloved elder chicken wins -> prestige-boosted prize returned & year locked
    delete s.story.yearEval.cfest1;
    const champElder = addChicken(s, { breed: 'golden', stage: 'elder', aff: 950 });
    champElder.health = 100;
    s.player.carrying = champElder.id;
    const win = chickenFestival(s);
    expect(win.ok).toBe(true);
    expect(win.win).toBe(true);
    expect(win.prize).toBe(Math.round(BALANCE.CHICKEN_FEST_PRIZE * festMult));
    expect(s.story.yearEval.cfest1).toBe(true);

    // Egg festival also returns computed prestige prize
    const s2 = newGame({ name: 'Nice', gender: 'm' });
    s2.time.day = BALANCE.FESTIVAL_SEASON * BALANCE.DAYS_PER_SEASON + BALANCE.FESTIVAL_DAY;
    s2.p50.prestige.prestige_festival = true;
    const ek = 'golden|S|0';
    s2.eggs[ek] = 1;
    const eggWin = enterFestival(s2, ek);
    expect(eggWin.ok).toBe(true);
    expect(eggWin.win).toBe(true);
    expect(eggWin.prize).toBe(Math.round(BALANCE.FESTIVAL_PRIZE * festMult));
  });

  it('R6A-P2-10: tick() clamps elapsed minutes at DAY_END_MIN before crediting carpenter/spirit work', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.time.min = BALANCE.DAY_END_MIN - 10;
    s.p43.job = { id: 'barn', minLeft: 600, startDay: 1 };
    const r = tick(s, 90);
    expect(r.passout).toBe(true);
    expect(s.time.min).toBe(BALANCE.DAY_END_MIN);
    expect(s.p43.job?.minLeft).toBeGreaterThanOrEqual(590);
  });

  it('R6B-P2-07: Scarecrow bonus harvest records collection discovery for bonus crop', () => {
    const s = newGame({ seed: 42, name: 'Nice', gender: 'm' });
    s.p42.owned.scarecrow = true;
    let sawBonus = false;
    for (let i = 0; i < 60 && !sawBonus; i++) {
      s.player.stamina = 100;
      s.fields = {};
      s.collection.discovered = {};
      s.inv.seed_morning_glory = 1;
      till(s, 3, 13);
      plant(s, 3, 13, 'morning_glory');
      water(s, 3, 13);
      const tile = s.fields['3,13'];
      if (tile?.crop) tile.crop.ripe = true;
      const res = harvest(s, 3, 13);
      if (res.ok && res.bonus) {
        sawBonus = true;
        expect(s.collection.discovered['crop_morning_glory']?.count).toBe(2);
      }
    }
    expect(sawBonus).toBe(true);
  });

  it('R6B-P3-12: canPlaceSprinklerAt rejects tilled empty field tiles', () => {
    const map = buildWorldMap();
    const s = newGame({ name: 'Nice', gender: 'm' });
    expect(canPlaceSprinklerAt(map, s, 4, 14)).toBe(true);
    till(s, 4, 14);
    expect(canPlaceSprinklerAt(map, s, 4, 14)).toBe(false);
  });

  it('R6B-P2-08: spiritFoodOptions sorts cheapest unstarred base food before :S/:SS dishes', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    const sp = {
      id: 1,
      type: 'hom' as const,
      name: 'หอม',
      stage: 0 as const,
      xp: 0,
      en: 50,
      happy: 50,
      job: 'none' as const,
    };
    s.spirits.push(sp);
    invAdd(s, 'dish_phat_hed_truffle:SS', 1);
    invAdd(s, 'dish_tom_yam:S', 1);
    invAdd(s, 'dish_khai_tom', 1);
    invAdd(s, 'crop_morning_glory', 2);

    const opts = spiritFoodOptions(s, sp);
    expect(opts.length).toBeGreaterThanOrEqual(3);
    expect(opts[0].key).toBe('crop_morning_glory');
    expect(opts[1].key).toBe('dish_khai_tom');
    expect(opts[opts.length - 1].key).toBe('dish_phat_hed_truffle:SS');
  });

  it('R6B-P2-09 / R6A-P3-09: pet love returns gained=false when already loved; Dog +3 HP applies AFTER unfed decay', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.p3.pets.dog = true;
    const r1 = petPet(s, 'dog');
    expect(r1.ok).toBe(true);
    expect(r1.gained).toBe(true);
    const r2 = holdPet(s, 'dog');
    expect(r2.ok).toBe(true);
    expect(r2.gained).toBe(false);

    const s2 = newGame({ name: 'Nice', gender: 'm' });
    s2.p3.pets.dog = true;
    s2.coop.trough = 0;
    s2.coop.doorOpen = false;
    const ch = addChicken(s2, { breed: 'native', stage: 'adult' });
    ch.health = 100;
    endDay(s2);
    expect(ch.health).toBe(100 + HEALTH.UNFED + 3);
  });

  it('R6A-P3-07 / R6A-P3-08: zero-sell materials are unsellable & cabbage_fish_sauce has positive base margin', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    for (const [k, v] of Object.entries(MATERIALS)) {
      if (v <= 0) {
        expect(EXTRA_ITEMS.has(k)).toBe(true);
        invAdd(s, k, 1);
        expect(shipItem(s, k, 1)).toBe(false);
      }
    }
    const rawCost =
      itemSellValue('crop_cabbage') +
      itemSellValue('crop_garlic') +
      (BALANCE.SHOP2.seasoning ?? 40);
    expect(RECIPES.cabbage_fish_sauce.sell).toBeGreaterThan(rawCost);
  });

  it('R6A-P3-11: bicycle speed beats full-buff sprinting and stacks with speed dish', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.p50.prestige.prestige_monument = true;
    s.flags.foodBuff = { kind: 'speed', day: s.time.day };

    const fullBuffSprintPx =
      BALANCE.PLAYER_WALK_SPEED *
      (1 + BALANCE.SPRINT_SPEED_BONUS) *
      playerWalkSpeedMult(s, 'out');
    const baseBikePx = BALANCE.PLAYER_WALK_SPEED * BALANCE.BIKE_SPEED_MULT;
    const buffedBikePx = BALANCE.PLAYER_WALK_SPEED * playerBikeSpeedMult(s);

    expect(baseBikePx).toBeGreaterThan(fullBuffSprintPx);
    expect(baseBikePx).toBeGreaterThanOrEqual(158);
    expect(buffedBikePx).toBeGreaterThan(baseBikePx);
  });

  it('R6A-P3-10: every shopInspect tile has a walkable neighbor and barn exit doors align with rooms.barn.y1', () => {
    const map = buildWorldMap();
    for (const [key, obj] of Object.entries(map.interact)) {
      if (obj.type !== 'shopInspect') continue;
      const [x, y] = key.split(',').map(Number);
      const hasWalkable = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => {
        const nx = x + ox;
        const ny = y + oy;
        return nx >= 0 && ny >= 0 && nx < map.W && ny < map.H && !map.solid[ny][nx] && !map.npcOnly[ny][nx];
      });
      expect(hasWalkable, `shopInspect at ${key} (${obj.room}) must be reachable`).toBe(true);
    }
    expect(map.rooms.barn.y1).toBe(50);
    expect(map.doors['72,50']).toBeDefined();
    expect(map.doors['73,50']).toBeDefined();
  });

  it('i18n parity: new Phase 3 TH/EN keys exist cleanly without em-dashes or middots', () => {
    const keys = ['sys.carpenter_onsite', 'sys.orchard_winter_dormant', 'sys.pet_already_loved'];
    for (const lang of ['th', 'en'] as const) {
      setLang(lang);
      for (const k of keys) {
        const val = t(k);
        expect(val).not.toBe(k);
        expect(val).not.toMatch(/[—·]/);
      }
    }
    setLang('th');
  });
});
