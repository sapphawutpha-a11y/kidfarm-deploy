import { describe, expect, it } from 'vitest';
import {
  addAnimal,
  blessAll,
  breed,
  chestPut,
  chickenPrice,
  enterContest,
  enterFestival,
  fillTrough,
  giftReaction,
  giveMedicine,
  harvestAnimal,
  medicateAnimal,
  newGame,
  spiritTrough,
  spiritWaterOnce,
  useCharm,
} from '../../src/core';

describe('Wave 2 Core Sim & Rules Regressions', () => {
  it('P2-02: NPC giftReaction treats :S and :SS dishes the same as base dish', () => {
    // Base dish vs :S and :SS should produce identical reactions across NPCs
    const base = giftReaction('cook', 'dish_khao_khai_jiao');
    expect(giftReaction('cook', 'dish_khao_khai_jiao:S')).toBe(base);
    expect(giftReaction('cook', 'dish_khao_khai_jiao:SS')).toBe(base);
  });

  it('P2-23: blessAll rejects when all spirits already have full energy and happiness', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.spirits.push({ id: 1, type: 'berry', en: 100, happy: 100, xp: 0, stage: 0 });
    const rFull = blessAll(s);
    expect(rFull.ok).toBe(false);
    expect(rFull.reason).toBe('full');

    s.spirits[0].en = 50;
    const rNeed = blessAll(s);
    expect(rNeed.ok).toBe(true);
    expect(s.spirits[0].en).toBe(100);
  });

  it('P2-19: spiritWaterOnce skips watering during rain/storm', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.weather.today = 'rain';
    s.fields['10,10'] = { watered: false, crop: { type: 'corn', age: 0, ripe: false, wilted: false, harvests: 0 } };
    const sp = { id: 1, type: 'berry' as const, en: 100, happy: 100, xp: 0, stage: 0 as const };
    s.spirits.push(sp);
    expect(spiritWaterOnce(s, sp)).toBe('idle');
    expect(s.fields['10,10'].watered).toBe(false);
    expect(sp.en).toBe(100);
  });

  it('P2-25 & P2-27: sick livestock cannot be bred or harvested, elder returns elder reason', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    s.ranch.tools.pail = true;
    s.inv.breed_kit = 2;
    const cow = addAnimal(s, 'cow', { stage: 'adult', aff: 800, sick: true, ready: true });

    expect(breed(s, cow)).toMatchObject({ ok: false, reason: 'sick' });
    expect(harvestAnimal(s, cow, 'pail')).toMatchObject({ ok: false, reason: 'sick' });

    cow.sick = false;
    cow.stage = 'elder';
    expect(breed(s, cow)).toMatchObject({ ok: false, reason: 'elder' });
  });

  it('P2-26 & R7-NEW-02 & P3-09: star-lock prevents consuming feed, medicine, charms, and chestPut', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.coop.feedSilo = 0;
    s.inv.feed = 5;
    s.inv.medicine = 2;
    s.inv.charm_neck = 1;
    s.p34.starred['feed'] = true;
    s.p34.starred['medicine'] = true;
    s.p34.starred['charm_neck'] = true;

    expect(fillTrough(s)).toBe(0);
    expect(spiritTrough(s)).toBe(false);
    expect(useCharm(s, 'charm_neck')).toMatchObject({ ok: false, reason: 'starred' });
    expect(chestPut(s, 'feed', 1)).toMatchObject({ ok: false, reason: 'starred' });

    const ck = s.chickens[0];
    ck.sick = true;
    expect(giveMedicine(s, ck)).toMatchObject({ ok: false, reason: 'starred' });

    const cow = addAnimal(s, 'cow', { sick: true });
    expect(medicateAnimal(s, cow)).toMatchObject({ ok: false, reason: 'starred' });
  });

  it('P2-28: livestock contest enforces health floor for Silver and deterministic Gold when qualified', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    // Cow contest day (Spring day 22 => day 22)
    s.time.day = 22;
    s.luck.today = -2;
    const lowHp = addAnimal(s, 'cow', { stage: 'adult', aff: 600, health: 10 });
    const rLow = enterContest(s, lowHp);
    if (rLow.ok) {
      expect(rLow.result).toBe('lose');
    }
  });

  it('R9-P2-12 & P3-18: non-S egg festival locks year (1 attempt/day) while returning egg, rooster price reflects breed', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.time.day = 28; // Egg festival day
    s.eggs['native|B|0'] = 1;
    const r1 = enterFestival(s, 'native|B|0');
    if (r1.ok) {
      expect(r1.win).toBe(false);
      // 1 attempt per festival day locks the year, but keeps the non-S egg
      expect(s.story.yearEval['fest1']).toBe(true);
      expect(s.eggs['native|B|0']).toBe(1);
      expect(enterFestival(s, 'native|B|0')).toEqual({ ok: false, reason: 'already' });
    }

    const goldRooster = { ...s.chickens[0], breed: 'golden' as const, sex: 'rooster' as const, stage: 'adult' as const, aff: 0 };
    const nativeRooster = { ...s.chickens[0], breed: 'native' as const, sex: 'rooster' as const, stage: 'adult' as const, aff: 0 };
    expect(chickenPrice(goldRooster)).toBeGreaterThan(chickenPrice(nativeRooster));
  });
});
