import { describe, expect, it } from 'vitest';
import {
  addAnimal,
  addChicken,
  BALANCE,
  brushAnimal,
  buy,
  fillBarnTrough,
  fillTrough,
  millCornDetail,
  newGame,
  migrateState,
  petAnimal,
  spiritTrough,
  totalFeed,
} from '../../src/core';

describe('Phase 5.06 regressions', () => {
  it('Coop feed silo stores chicken feed separately from barn hay and fills coop trough cleanly', () => {
    const s = newGame();
    expect(s.coop.feedSilo).toBe(BALANCE.START_FEED);
    expect(s.inv.feed ?? 0).toBe(0);
    expect(totalFeed(s)).toBe(BALANCE.START_FEED);

    addChicken(s, { breed: 'native', sex: 'hen', stage: 'adult', ageDays: 20 });
    addChicken(s, { breed: 'native', sex: 'hen', stage: 'adult', ageDays: 20 });
    const filled = fillTrough(s);
    expect(filled).toBe(3);
    expect(s.coop.trough).toBe(3);
    expect(s.coop.feedSilo).toBe(BALANCE.START_FEED - 3);
    expect(s.ranch.trough).toBe(0);

    // Barn trough remains completely independent from coop feed silo
    s.ranch.built = true;
    s.ranch.hay = 5;
    addAnimal(s, 'cow');
    expect(fillBarnTrough(s)).toBe(1);
    expect(s.ranch.trough).toBe(1);
    expect(s.ranch.hay).toBe(4);
    expect(s.coop.feedSilo).toBe(BALANCE.START_FEED - 3);
  });

  it('Buying chicken feed goes into coop.feedSilo and enforces FEED_SILO_MAX cap', () => {
    const s = newGame();
    s.player.money = 50000;
    s.coop.feedSilo = BALANCE.FEED_SILO_MAX - 5;

    const okRes = buy(s, 'feed', 5);
    expect(okRes.ok).toBe(true);
    expect(s.coop.feedSilo).toBe(BALANCE.FEED_SILO_MAX);
    expect(s.inv.feed ?? 0).toBe(0);

    const fullRes = buy(s, 'feed', 1);
    expect(fullRes.ok).toBe(false);
    expect(fullRes.reason).toBe('feedSiloFull');
  });

  it('Milling corn fills coop.feedSilo first and overflows excess into inv.feed', () => {
    const s = newGame();
    s.coop.feedSilo = BALANCE.FEED_SILO_MAX - 4;
    s.inv.crop_corn = 1;
    const res = millCornDetail(s, 1);
    expect(res.ok).toBe(true);
    expect(s.coop.feedSilo).toBe(BALANCE.FEED_SILO_MAX);
    expect(s.inv.feed).toBe(10); // 14 yield - 4 to silo = 10 overflow
  });

  it('fillTrough and spiritTrough fall back to legacy inv.feed when feedSilo is empty', () => {
    const s = newGame();
    s.coop.feedSilo = 0;
    s.inv.feed = 2;
    addChicken(s, { breed: 'native', sex: 'hen', stage: 'adult', ageDays: 20 });
    addChicken(s, { breed: 'native', sex: 'hen', stage: 'adult', ageDays: 20 });

    expect(spiritTrough(s)).toBe(true);
    expect(s.coop.trough).toBe(1);
    expect(s.inv.feed).toBe(1);

    expect(fillTrough(s)).toBe(1);
    expect(s.coop.trough).toBe(2);
    expect(s.inv.feed ?? 0).toBe(0);
  });

  it('migrateState clamps coop.feedSilo into [0, FEED_SILO_MAX]', () => {
    const raw = newGame();
    raw.coop.feedSilo = 9999;
    const norm = migrateState(raw);
    expect(norm.coop.feedSilo).toBe(BALANCE.FEED_SILO_MAX);

    raw.coop.feedSilo = -25;
    const norm2 = migrateState(raw);
    expect(norm2.coop.feedSilo).toBe(0);
  });

  it('Livestock brushedToday stays distinct from pettedToday for cleanliness badges', () => {
    const s = newGame();
    s.ranch.built = true;
    s.ranch.tools.brush = true;
    const cow = addAnimal(s, 'cow');
    const sheep = addAnimal(s, 'sheep');

    petAnimal(s, cow);
    expect(cow.pettedToday).toBe(true);
    expect(cow.brushedToday).toBe(false);

    const b = brushAnimal(s, cow);
    expect(b.ok).toBe(true);
    expect(cow.brushedToday).toBe(true);
    expect(sheep.brushedToday).toBe(false);
  });
});
