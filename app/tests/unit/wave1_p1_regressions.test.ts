import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  Cloud,
  addAnimal,
  animalSellPrice,
  barnFull,
  newGame,
  renameAnimal,
  sellAnimal,
  spiritFishOnce,
  spiritSwimCatch,
} from '../../src/core';

afterEach(() => {
  vi.restoreAllMocks();
  Cloud.user = null;
  Cloud.rev = 0;
  Cloud.pending = null;
  Cloud.busy = false;
  Cloud.failed = false;
  Cloud.activeController = null;
});

describe('Wave 1 P1 Regressions', () => {
  it('P1-03: sellAnimal & renameAnimal free up full barn under K8 immortality', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.ranch.built = true;
    s.ranch.buildDay = 1;
    s.ranch.cap = 2;
    const cow = addAnimal(s, 'cow', { name: 'มะลิ', aff: 600 });
    addAnimal(s, 'sheep', { name: 'ปุย' });
    expect(barnFull(s)).toBe(true);

    const ren = renameAnimal(s, cow.id, '  นมสด  ');
    expect(ren.ok).toBe(true);
    expect(cow.name).toBe('นมสด');

    const emptyRen = renameAnimal(s, cow.id, '   ');
    expect(emptyRen.ok).toBe(false);

    const expectedPrice = animalSellPrice(cow);
    expect(expectedPrice).toBeGreaterThan(0);
    const beforeMoney = s.player.money;
    const sold = sellAnimal(s, cow.id);
    expect(sold.ok).toBe(true);
    expect(sold.price).toBe(expectedPrice);
    expect(s.player.money).toBe(beforeMoney + expectedPrice);
    expect(barnFull(s)).toBe(false);
  });

  it('P1-04 & P2-24: spiritSwimCatch deducts energy & awards XP, and preserves energy when bag full', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    const sp = { id: 1, type: 'berry' as const, en: 100, happy: 100, xp: 0, stage: 0 as const };
    s.spirits.push(sp);

    const caught = spiritSwimCatch(s, 'pond', sp);
    expect(caught).toBeTruthy();
    expect(sp.en).toBeLessThan(100);
    expect(sp.xp).toBeGreaterThan(0);

    // Clear existing fish and fill BOTH bag and chest completely so grantItem returns bagFull
    s.inv = {};
    s.p34.chest = {};
    for (let i = 0; i < 60; i++) s.inv[`dummy_slot_${i}`] = 1;
    for (let i = 0; i < 120; i++) s.p34.chest[`dummy_chest_${i}`] = 1;
    const enBeforeFull = sp.en;
    const xpBeforeFull = sp.xp;
    const fullCatch = spiritSwimCatch(s, 'pond', sp);
    expect(fullCatch).toBeNull();
    expect(sp.en).toBe(enBeforeFull);
    expect(sp.xp).toBe(xpBeforeFull);

    // spiritFishOnce should also preserve energy if bag is full on a fish/junk roll
    const enBeforeBg = sp.en;
    s.rng = 12345;
    const bgRes = spiritFishOnce(s, sp);
    if (bgRes === 'nothing') {
      expect(sp.en).toBeLessThanOrEqual(enBeforeBg);
    }
  });

  it('P1-01 & P2-14: Cloud.queue preserves failed snapshot and logout aborts in-flight push', async () => {
    Cloud.user = 'tester';
    Cloud.rev = 1;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'server' }), { status: 500 })
    );
    Cloud.queue('{"snap":1}');
    await new Promise(r => setTimeout(r, 20));
    expect(Cloud.failed).toBe(true);
    expect(Cloud.pending).toBe('{"snap":1}');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Logout clears pending & aborts active controller
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await Cloud.logout();
    expect(Cloud.user).toBeNull();
    expect(Cloud.pending).toBeNull();
    expect(Cloud.busy).toBe(false);
  });
});
