import { describe, expect, it } from 'vitest';
import type Phaser from 'phaser';
import { newGame, weekdayOf } from '../../src/core';
import { buildWorldMap, findPath, roomAt } from '../../src/game/world/map';
import { COOP_INCUBATOR_DIAL_ANCHORS, INCUBATOR_DIAL_BASE_ANGLE, computeStopwatchBlink, computeStopwatchCrownPos, computeStopwatchWorldPos, resolveIncubatorDialLayout, summarizeIncubatorDial } from '../../src/game/world/incubatorDial';
import { ZONES419 } from '../../src/game/world/roomZones';
import { SHOP_ROOMS } from '../../src/game/world/interiors';
import { NpcManager, ROOM_SHOPKEEPER, findShopDoorTile } from '../../src/game/world/npcSystem';

/** Minimal Phaser.Scene stub sufficient to instantiate NpcManager and tick update() in Vitest. */
function makeStubScene(): Phaser.Scene {
  const makeObj = () => {
    const obj = {
      x: 0,
      y: 0,
      flipX: false,
      angle: 0,
      scaleX: 1,
      scaleY: 1,
      visible: true,
      depth: 0,
      texture: { key: 'p_f_0_0' },
      setOrigin() { return obj; },
      setScale(sx: number, sy?: number) { obj.scaleX = sx; obj.scaleY = sy ?? sx; return obj; },
      setPosition(x: number, y: number) { obj.x = x; obj.y = y; return obj; },
      setDepth(d: number) { obj.depth = d; return obj; },
      setVisible(v: boolean) { obj.visible = v; return obj; },
      setTexture(k: string) { obj.texture.key = k; return obj; },
    };
    return obj;
  };
  return {
    add: {
      ellipse: () => makeObj(),
      image: () => makeObj(),
      text: () => makeObj(),
    },
    textures: {
      exists: () => true,
    },
  } as unknown as Phaser.Scene;
}

describe('Phase 5.12: Diegetic brass incubator dial summary (Fix #1)', () => {
  it('computes slot states, remaining days, golden flag, progress, and unique cache keys', () => {
    const s1 = summarizeIncubatorDial({
      slots: 3,
      eggs: [{ golden: false, daysLeft: 3 }],
    });
    expect(s1.slots).toBe(3);
    expect(s1.filled).toBe(1);
    expect(s1.minDays).toBe(3);
    expect(s1.hasGolden).toBe(false);
    expect(s1.slotStates).toEqual(['normal', 'empty', 'empty']);
    expect(s1.progress).toBeGreaterThan(0.1);
    expect(s1.progress).toBeLessThan(0.5);

    const s2 = summarizeIncubatorDial({
      slots: 3,
      eggs: [
        { golden: false, daysLeft: 2 },
        { golden: true, daysLeft: 1 },
      ],
    });
    expect(s2.filled).toBe(2);
    expect(s2.minDays).toBe(1);
    expect(s2.hasGolden).toBe(true);
    expect(s2.slotStates).toEqual(['normal', 'golden', 'empty']);
    expect(s2.progress).toBeGreaterThan(0.8);
    expect(s2.textureKey).not.toBe(s1.textureKey);
  });

  it('computes rotated stopwatch world position and blinking light cadence', () => {
    const sw = computeStopwatchWorldPos(100, 100, 16.5, INCUBATOR_DIAL_BASE_ANGLE);
    expect(sw.x).toBeGreaterThan(100);
    expect(sw.y).toBeLessThan(100);

    const b1 = computeStopwatchBlink(0, 3);
    const b2 = computeStopwatchBlink(975, 3);
    expect(b2.alpha).not.toBeCloseTo(b1.alpha, 2);
    expect(b2.alpha).toBeGreaterThanOrEqual(0.18);
    expect(b2.alpha).toBeLessThanOrEqual(0.91);
  });
  it('resolves pixel-accurate incubator dial layout and crown lamp across Coop Lv1, Lv2, and Lv3', () => {
    const map = buildWorldMap();
    const l1 = resolveIncubatorDialLayout(1, map.interiors.coop, 16);
    const l2 = resolveIncubatorDialLayout(2, ZONES419.coop2.img, 16);
    const l3 = resolveIncubatorDialLayout(3, ZONES419.coop3.img, 16);

    // Sizes scale proportionally with each coop room backdrop width
    expect(l1.size).toBeLessThan(l2.size);
    expect(l2.size).toBeLessThan(l3.size);

    // Lv1 and Lv3 share tilted 16° dome; Lv2 uses upright 4° dome
    expect(l1.angle).toBe(INCUBATOR_DIAL_BASE_ANGLE);
    expect(l3.angle).toBe(INCUBATOR_DIAL_BASE_ANGLE);
    expect(l2.angle).toBe(COOP_INCUBATOR_DIAL_ANCHORS[2].angle);

    // Lv3 dial center must land directly on the copper dome body (~648.7, 1364.7), not drifted left at ~634
    expect(l3.x).toBeGreaterThan(645);
    expect(l3.x).toBeLessThan(652);
    expect(l3.y).toBeGreaterThan(1355);
    expect(l3.y).toBeLessThan(1370);

    // Crown lamp tracks above-right of the dial center on every level
    for (const lay of [l1, l2, l3]) {
      const crown = computeStopwatchCrownPos(lay.x, lay.y, lay.size, lay.angle);
      expect(lay.crownX).toBeCloseTo(crown.x, 4);
      expect(lay.crownY).toBeCloseTo(crown.y, 4);
      expect(lay.crownY).toBeLessThan(lay.y);
      expect(lay.crownRadius).toBeGreaterThan(0.6);
    }
  });

});

describe('Phase 5.12: NPC shop opening commute & presence gate (Fix #2)', () => {
  const map = buildWorldMap();

  it('finds a valid outdoor doorway tile and walkable path for all 8 shop rooms', () => {
    for (const room of SHOP_ROOMS) {
      expect(ROOM_SHOPKEEPER[room]).toBeDefined();
      const door = findShopDoorTile(map, room);
      expect(door, `missing outdoor door for ${room}`).not.toBeNull();
      expect(door![1]).toBeLessThan(40);
      // Verify reachable from central village plaza
      const path = findPath(map, map.spots.plaza, door!);
      expect(path, `no path from plaza to ${room} door`).not.toBeNull();
    }
  });

  it('makes an outdoor shopkeeper physically walk to their shop door at opening time and keeps the shop closed until arrival', () => {
    const s = newGame({ name: 'Ploy', gender: 'f' });
    // Pick a Monday (not carpenter's holiday) with sunny weather
    for (let d = 1; d <= 14; d++) {
      if (weekdayOf(d) === 0) { s.time.day = d; break; }
    }
    s.weather.today = 'sunny';
    s.time.min = 7 * 60 + 55; // 07:55 — carpenter is outdoors at carp_leisure [31, 19]

    const npcs = new NpcManager(makeStubScene(), map, () => 'out');
    npcs.reset(s);

    const carp = npcs.list.find(x => x.id === 'carpenter')!;
    expect(roomAt(map, carp.tx, carp.ty)).toBe('out');
    expect(npcs.isShopkeeperOnDuty('carpenter')).toBe(false);

    // Clock hits 08:00 (opening time!)
    s.time.min = 8 * 60;
    npcs.update(0.016, s, 1000);

    // Must NOT warp inside — must still be outdoors walking toward the carpenter door
    expect(roomAt(map, carp.tx, carp.ty)).toBe('out');
    expect(carp.pendingIndoorSpot).not.toBeNull();
    expect(carp.path.length).toBeGreaterThan(0);
    expect(npcs.isShopkeeperOnDuty('carpenter')).toBe(false);

    // Simulate walking ticks until she reaches the door and steps inside
    for (let i = 0; i < 200 && carp.pendingIndoorSpot; i++) {
      npcs.update(0.15, s, 1000 + i * 150);
    }

    expect(carp.pendingIndoorSpot).toBeNull();
    expect(roomAt(map, carp.tx, carp.ty)).toBe('carpenter');
    expect(npcs.isShopkeeperOnDuty('carpenter')).toBe(true);
  });
});
