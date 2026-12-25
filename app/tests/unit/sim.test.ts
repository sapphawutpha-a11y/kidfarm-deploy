import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  addChicken,
  aliveChickens,
  calendar,
  cleanCoop,
  collectNest,
  deserialize,
  endDay,
  fillTrough,
  harvest,
  incubate,
  invAdd,
  newGame,
  petChicken,
  plant,
  sellAll,
  serialize,
  shipItem,
  tick,
  till,
  unshipItem,
  water,
} from '../../src/core';

const fresh = (seed = 42) => newGame({ seed, name: 'Ploy', gender: 'f', lang: 'th' });

describe('Core Simulation (Vitest)', () => {
  it('new game starts day 1 06:00 with 1 native hen Pearl/ไข่มุก and 1000 THB', () => {
    const s = fresh();
    expect(aliveChickens(s)).toHaveLength(1);
    expect(s.chickens[0].breed).toBe('native');
    expect(s.chickens[0].name).toBe('ไข่มุก');
    expect(s.player.money).toBe(1000);
    expect(s.time.day).toBe(1);
    expect(s.time.min).toBe(360);
  });

  it('calendar computes seasons and years accurately', () => {
    expect(calendar(1)).toEqual({ year: 1, season: 0, date: 1 });
    expect(calendar(29)).toEqual({ year: 1, season: 1, date: 1 });
    expect(calendar(113)).toEqual({ year: 2, season: 0, date: 1 });
  });

  it('tick reaching 02:00 triggers passout', () => {
    const s = fresh();
    s.time.min = BALANCE.DAY_END_MIN - 1;
    expect(tick(s, 5).passout).toBe(true);
    expect(s.time.min).toBe(BALANCE.DAY_END_MIN);
  });

  it('unfed chicken dies after 9 days of neglect under chill unfed penalty (-12/day)', () => {
    const s = fresh();
    s.inv.feed = 0;
    const c = s.chickens[0];
    for (let i = 0; i < 4; i++) {
      c.sick = false;
      endDay(s);
    }
    expect(c.alive).toBe(true);
    for (let i = 0; i < 5; i++) {
      c.sick = false;
      endDay(s);
    }
    expect(c.alive).toBe(false);
    expect(c.diedReason).toBe('neglect');
  });

  it('chicken dies of old age at lifespan', () => {
    const s = fresh();
    const c = s.chickens[0];
    c.ageDays = c.lifespan - 1;
    fillTrough(s);
    endDay(s);
    expect(c.alive).toBe(false);
    expect(c.diedReason).toBe('age');
  });

  it('petting, cleaning, incubating, and shipping round-trip', () => {
    const s = fresh();
    const c = s.chickens[0];
    expect(petChicken(s, c).ok).toBe(true);
    expect(petChicken(s, c).ok).toBe(false);
    expect(c.aff).toBe(20);

    s.coop.clean = 50;
    expect(cleanCoop(s).ok).toBe(true);
    expect(s.coop.clean).toBe(85);

    s.nest.push({ breed: 'native', grade: 'B', fertile: true });
    expect(collectNest(s)).toBe(1);
    expect(incubate(s, 'native|B|1').ok).toBe(true);
    expect(s.incubator).toHaveLength(1);

    invAdd(s, 'crop_morning_glory', 2);
    expect(shipItem(s, 'crop_morning_glory', 1)).toBe(true);
    expect(unshipItem(s, 'crop_morning_glory', 1)).toBe(true);
    const sold = sellAll(s);
    expect(sold.n).toBeGreaterThanOrEqual(2);
    expect(s.stats.eggsShipped).toBe(0);
    endDay(s);
    expect(s.player.money).toBeGreaterThan(1000);
  });

  it('crop till -> water -> plant -> ripen -> harvest works', () => {
    const s = fresh();
    expect(till(s, 5, 14).ok).toBe(true);
    expect(water(s, 5, 14).ok).toBe(true);
    expect(plant(s, 5, 14, 'morning_glory').ok).toBe(true);
    for (let i = 0; i < 3; i++) {
      water(s, 5, 14, true);
      endDay(s);
    }
    expect(harvest(s, 5, 14).ok).toBe(true);
    expect(s.inv.crop_morning_glory).toBe(1);
  });

  it('save serialize/deserialize round-trip keeps state intact', () => {
    const s = fresh(123);
    addChicken(s, { breed: 'rir', sex: 'rooster', stage: 'adult' });
    const s2 = deserialize(serialize(s));
    expect(s2.chickens).toHaveLength(2);
    expect(s2.player.name).toBe('Ploy');
  });
});
