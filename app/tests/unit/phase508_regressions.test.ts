import { describe, expect, it } from 'vitest';
import { newGame } from '../../src/core';
import {
  CALENDAR_DIRS,
  canPlaceFurnLocal,
  clampFurnLocal,
  inferCalendarWallDir,
} from '../../src/game/world/houseFurniture';
import { HOUSE423 } from '../../src/game/world/roomZones';
import pack423 from '../../src/assets/packs/pack423';
import { APP_VERSION } from '../../src/ui/uiManager';

describe('Phase 5.08 Regressions — Fishing UX & Side-Wall Calendar', () => {
  it('uses valid v5.x APP_VERSION', () => {
    expect(APP_VERSION).toMatch(/^v[56]\.\d+\.\d+$/);
  });

  it('embeds perspective side-wall calendar texture in pack423', () => {
    const side = pack423.deco423_wall_calendar_side;
    expect(side).toBeDefined();
    expect(side.w).toBeGreaterThan(40);
    expect(side.h).toBeGreaterThanOrEqual(128);
    expect(side.src.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('infers left/right/back wall orientation for calendar across house Lv1 and Lv2', () => {
    expect(CALENDAR_DIRS).toEqual(['front', 'right', 'left']);
    const z1 = HOUSE423[1];
    expect(inferCalendarWallDir(1, 1.2, 7.0)).toBe('left');
    expect(inferCalendarWallDir(1, z1.img.w - 1.2, 7.0)).toBe('right');
    expect(inferCalendarWallDir(1, z1.img.w / 2, 4.2)).toBe('front');

    const z2 = HOUSE423[2];
    expect(inferCalendarWallDir(2, 1.5, 9.0)).toBe('left');
    expect(inferCalendarWallDir(2, z2.img.w - 1.5, 9.0)).toBe('right');
    expect(inferCalendarWallDir(2, z2.img.w / 2, 4.5)).toBe('front');
  });

  it('allows hanging calendar along left/right side walls while rejecting mid-floor placement', () => {
    const s = newGame();
    const z1 = HOUSE423[1];
    const calSlot = z1.slots423!.calendar;

    // Right side wall lower band (next to bed/wall planks)
    const [rx, ry] = clampFurnLocal(1, calSlot, z1.img.w - 1.1, 7.8, 'calendar');
    expect(rx).toBeGreaterThanOrEqual(z1.img.w - 2.35);
    expect(ry).toBeCloseTo(7.8, 1);
    expect(canPlaceFurnLocal(s, 1, 'calendar', rx, ry)).toBe(true);

    // Left side wall lower band
    const [lx, ly] = clampFurnLocal(1, calSlot, 1.1, 7.2, 'calendar');
    expect(lx).toBeLessThanOrEqual(2.35);
    expect(ly).toBeCloseTo(7.2, 1);
    expect(canPlaceFurnLocal(s, 1, 'calendar', lx, ly)).toBe(true);

    // Center floor must remain rejected and clamped back to upper back wall
    expect(canPlaceFurnLocal(s, 1, 'calendar', 7.5, 7.5)).toBe(false);
    const [, clampedBackY] = clampFurnLocal(1, calSlot, 7.5, 7.5, 'calendar');
    expect(clampedBackY).toBeLessThanOrEqual(4.8);
  });
});
