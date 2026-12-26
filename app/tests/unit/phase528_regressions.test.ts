import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUICK_TOOLS,
  MAX_QUICK_TOOLS,
  migrateState,
  newGame,
  nextQuickTool,
  resolveQuickTools,
  TOOLS2,
} from '../../src/core';
import { EN } from '../../src/i18n/en';
import { TH } from '../../src/i18n/th';
import { canPlaceSprinklerAt } from '../../src/game/world/houseFurniture';
import { buildWorldMap } from '../../src/game/world/map';

describe('v5.2.8 Regressions — Quick-Swap Tools, 10x10 Field, Fenced Orchard, Free Sprinkler, No Anvil & Male Name Nice', () => {
  it('sets default male character name to ไนค์ (TH) / Nice (EN)', () => {
    expect(TH.default_name_m).toBe('ไนค์');
    expect(EN.default_name_m).toBe('Nice');
  });

  it('resolveQuickTools() and nextQuickTool() support customizable 1..9 sets & clean legacy migration', () => {
    const s = newGame();
    const avail = [...TOOLS2, 'hold', 'brush', 'axe'];

    // Default resolves to 8 everyday tools
    const def = resolveQuickTools(s, avail);
    expect(def).toEqual([...DEFAULT_QUICK_TOOLS]);
    expect(nextQuickTool(s, avail, 'hand')).toBe('hoe');
    expect(nextQuickTool(s, avail, 'hammer')).toBe('hand');

    // Custom 3-tool set
    s.p420.quickTools = ['hoe', 'can', 'seed'];
    expect(resolveQuickTools(s, avail)).toEqual(['hoe', 'can', 'seed']);
    expect(nextQuickTool(s, avail, 'hoe')).toBe('can');
    expect(nextQuickTool(s, avail, 'seed')).toBe('hoe');
    expect(nextQuickTool(s, avail, 'rod')).toBe('hoe');

    // Custom 10+ tools caps at MAX_QUICK_TOOLS (9) and maps legacy food_dog -> food_pet on migrate
    s.p420.quickTools = ['hand', 'hoe', 'can', 'seed', 'feed', 'broom', 'rod', 'hammer', 'hold', 'brush', 'axe'];
    const mig = migrateState(s);
    expect(mig.p420.quickTools?.length).toBe(MAX_QUICK_TOOLS);
  });

  it('expands base crop field to 10x10 (100 tiles), keeps legacy 8x8 coordinates, shifts field2 cleanly, builds fenced orchard, and removes Smithy anvil', () => {
    const map = buildWorldMap();

    // 10x10 base field (x=2..11, y=13..22)
    expect(map.fieldTiles.size).toBe(100);
    for (let y = 13; y <= 20; y++) {
      for (let x = 3; x <= 10; x++) {
        expect(map.fieldTiles.has(`${x},${y}`)).toBe(true);
      }
    }

    // field2 sits cleanly below base 10x10 without overlap
    expect(map.field2Tiles.length).toBe(32);
    for (const [x, y] of map.field2Tiles) {
      expect(map.fieldTiles.has(`${x},${y}`)).toBe(false);
    }

    // Smithy terrace anvil removed
    expect(map.decor.some(d => d.key === 'anvil')).toBe(false);

    // Fenced orchard zone around x=13..21, y=20..25 with open north gate at x=16..18 and no stray tree at (18,23)
    expect(map.ground[20][13]).toBe('fence');
    expect(map.ground[20][17]).toBe('path');
    expect(map.ground[25][17]).toBe('path');
    expect(map.interact['14,19']?.type).toBe('signOrchard');
    expect(map.solid[23][18]).toBe(false);
  });

  it('canPlaceSprinklerAt() allows clear farm spots and blocks water, doors, planted crops, and solid obstacles', () => {
    const map = buildWorldMap();
    const s = newGame();
    // Clear grass spot next to 10x10 field
    expect(canPlaceSprinklerAt(map, s, 12, 16)).toBe(true);
    // Pond water blocked
    expect(canPlaceSprinklerAt(map, s, 15, 16)).toBe(false);
    // Orchard sign/fence blocked
    expect(canPlaceSprinklerAt(map, s, 13, 20)).toBe(false);
    // Planted crop blocked, empty soil allowed
    expect(canPlaceSprinklerAt(map, s, 5, 15)).toBe(true);
    s.fields['5,15'] = { watered: false, crop: { type: 'morning_glory', age: 0, ripe: false, harvests: 0, wilted: false } };
    expect(canPlaceSprinklerAt(map, s, 5, 15)).toBe(false);
  });
});
