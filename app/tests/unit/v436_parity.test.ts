/* Unit tests for v4.36 restoration parity:
 *   1. eggLabel / itemName resolve breeds.* cleanly in TH & EN (never raw `breed.native`).
 *   2. migrateState preserves v4.36 p42.furnPos/furnDir, syncs barn2 <-> ranch.cap, normalizes bikeAt,
 *      and migrates temporary Phase 5.0 p420.furnPos into canonical p42.furnPos/furnDir.
 *   3. roomLevels returns exact Lv1/Lv2/Lv3 levels matching coop/barn/house state. */
import { describe, expect, it } from 'vitest';
import { migrateState, newGame } from '../../src/core';
import { eggLabel, itemName, setLang } from '../../src/i18n';
import { roomLevels } from '../../src/game/world/roomZones';

describe('v4.36 parity fixes', () => {
  it('formats egg labels without raw breed.* keys in TH and EN', () => {
    setLang('th');
    expect(eggLabel('native|C|0')).not.toContain('breed.');
    expect(itemName('egg:leghorn|S|1')).not.toContain('breed.');
    expect(itemName('egg:rir|B|0')).not.toContain('breed.');

    setLang('en');
    expect(eggLabel('native|C|0')).not.toContain('breed.');
    expect(itemName('egg:leghorn|S|1')).not.toContain('breed.');
    expect(itemName('egg:golden|S|0').length).toBeGreaterThan(0);
    setLang('th');
  });

  it('migrates v4.36 furniture, barn2, and bikeAt cleanly', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.ranch.built = true;
    s.ranch.cap = 8;
    s.coop.capacity = 24;
    s.p43.done.house = 1;
    s.p42.furnPos = { 2: { fan: [18.5, 14.2] } };
    s.p42.furnDir = { 2: { fan: 'left' } };
    (s.p420 as unknown as Record<string, unknown>).furnPos = {
      lamp: { x: 14.0, y: 9.5, dir: 'right' },
      fan: { x: 99, y: 99, dir: 'back' }, // must NOT overwrite existing v4.36 entry
    };
    (s.p420 as unknown as Record<string, unknown>).bikeAt = { x: 128, y: 112 };

    const m = migrateState(s);
    expect(m.p43.done.barn2).toBe(1);
    expect(m.p43.done.coop1).toBe(1);
    expect(m.p43.done.coop2).toBe(1);
    expect(m.p420.bikeAt).toEqual([128, 112]);
    expect(m.p42.furnPos?.[2]?.fan).toEqual([18.5, 14.2]);
    expect(m.p42.furnDir?.[2]?.fan).toBe('left');
    expect(m.p42.furnPos?.[2]?.lamp).toEqual([14.0, 9.5]);
    expect(m.p42.furnDir?.[2]?.lamp).toBe('right');
    expect((m.p420 as unknown as Record<string, unknown>).furnPos).toBeUndefined();
  });

  it('computes roomLevels accurately across Lv1/Lv2/Lv3', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    expect(roomLevels(s)).toEqual({ coop: 1, barn: 1, house: 1 });

    s.coop.capacity = 16;
    s.p43.done.barn2 = 1;
    s.p43.done.house = 1;
    expect(roomLevels(s)).toEqual({ coop: 2, barn: 2, house: 2 });

    s.coop.capacity = 24;
    expect(roomLevels(s)).toEqual({ coop: 3, barn: 2, house: 2 });
  });
});
