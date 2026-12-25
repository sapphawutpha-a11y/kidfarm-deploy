import { describe, expect, it } from 'vitest';
import { buildWorldMap } from '../../src/game/world/map';
import { isValidOutdoorStrollTile } from '../../src/game/world/npcSystem';
import { HOUSE423, applyRoomLevel, carveAllZones } from '../../src/game/world/roomZones';
import { SpriteCanvases, itemIconSrc } from '../../src/assets';

describe('Phase 5.11: NPC doorway stroll guard (Fix #1)', () => {
  it('places carp_leisure on the open village road [31, 19] clear of the carpenter door [29, 16]', () => {
    const map = buildWorldMap();
    expect(map.spots.carp_leisure).toEqual([31, 19]);
    expect(isValidOutdoorStrollTile(map, 31, 19)).toBe(true);
    // Carpenter door tile [29, 16] is registered in map.doors and must be rejected
    expect(map.doors['29,16']).toBeDefined();
    expect(isValidOutdoorStrollTile(map, 29, 16)).toBe(false);
  });

  it('rejects every outdoor doorway tile in map.doors for NPC leisure strolling', () => {
    const map = buildWorldMap();
    const outdoorDoorKeys = Object.keys(map.doors).filter(k => {
      const [, y] = k.split(',').map(Number);
      return y < 40;
    });
    expect(outdoorDoorKeys.length).toBeGreaterThan(0);
    for (const k of outdoorDoorKeys) {
      const [x, y] = k.split(',').map(Number);
      expect(isValidOutdoorStrollTile(map, x, y)).toBe(false);
    }
  });
});

describe('Phase 5.11: House bed-side walkable floor (Fix #2)', () => {
  it('keeps tile [10, 6] next to the House Lv1 bed walkable while preserving wall calendar at [10, 5]', () => {
    const map = buildWorldMap();
    carveAllZones(map);
    applyRoomLevel(map, 'house', 1);
    const h1 = HOUSE423[1];
    const [wx, wy] = [h1.img.x0 + 10, h1.img.y0 + 5];
    const [fx, fy] = [h1.img.x0 + 10, h1.img.y0 + 6];
    expect(map.interact[`${wx},${wy}`]?.type).toBe('calendar');
    expect(map.interact[`${fx},${fy}`]).toBeUndefined();
    expect(map.solid[fy][fx]).toBe(false);
  });

  it('keeps tile [14, 8] next to the House Lv2 bed walkable while preserving wall calendar at [13, 7] and [14, 7]', () => {
    const map = buildWorldMap();
    carveAllZones(map);
    applyRoomLevel(map, 'house', 2);
    const h2 = HOUSE423[2];
    const [w1x, w1y] = [h2.img.x0 + 13, h2.img.y0 + 7];
    const [w2x, w2y] = [h2.img.x0 + 14, h2.img.y0 + 7];
    const [fx, fy] = [h2.img.x0 + 14, h2.img.y0 + 8];
    expect(map.interact[`${w1x},${w1y}`]?.type).toBe('calendar');
    expect(map.interact[`${w2x},${w2y}`]?.type).toBe('calendar');
    expect(map.interact[`${fx},${fy}`]).toBeUndefined();
    expect(map.solid[fy][fx]).toBe(false);
  });
});

describe('Phase 5.11: Processing machine & incubator icons (Fixes #3 & #4)', () => {
  it('resolves valid non-empty icons for milk, cheese, wool, yarn, and incubating eggs', () => {
    const fakeCanvas = (tag: string) => ({ toDataURL: () => `data:image/png;base64,${tag}` }) as unknown as HTMLCanvasElement;
    const keys = ['icon_milk', 'icon_cheese', 'icon_wool', 'icon_yarn', 'i_egg_C', 'i_egg_gold'] as const;
    const prev: Record<string, HTMLCanvasElement | undefined> = {};
    for (const k of keys) {
      prev[k] = SpriteCanvases[k];
      SpriteCanvases[k] = fakeCanvas(k);
    }
    try {
      expect(itemIconSrc('milk_C')).toContain('icon_milk');
      expect(itemIconSrc('cheese_C')).toContain('icon_cheese');
      expect(itemIconSrc('wool_C')).toContain('icon_wool');
      expect(itemIconSrc('yarn_C')).toContain('icon_yarn');
      expect(itemIconSrc('egg:native|C|0')).toContain('i_egg_C');
      expect(itemIconSrc('golden_egg')).toContain('i_egg_gold');
    } finally {
      for (const k of keys) {
        if (prev[k] === undefined) delete SpriteCanvases[k];
        else SpriteCanvases[k] = prev[k];
      }
    }
  });
});
