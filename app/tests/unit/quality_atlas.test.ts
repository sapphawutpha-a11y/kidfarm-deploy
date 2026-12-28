import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AdaptiveQualityController } from '../../src/game/power/quality';
import { STATIC_ICONS } from '../../src/assets/iconManifest';
import { FRAME_ATLAS } from '../../src/assets/atlasIndex';
import { TILE_GID } from '../../src/game/world/tilesetIndex';

describe('AdaptiveQualityController (Phase 5.2)', () => {
  it('ignores samples during 3s warmup and downgrades cleanly with cooldown', () => {
    const q = new AdaptiveQualityController({ isMobile: true, pref: 'auto', initialTier: 3, nowMs: 0 });
    expect(q.getInitialDprCap()).toBe(1.5);
    for (let i = 0; i < 60; i++) {
      expect(q.recordFrame(60, 20, 30, 1000).changed).toBe(false);
    }
    expect(q.getTier()).toBe(3);

    // After warmup (> 3000ms), 45 slow frames trigger downgrade to Tier 2
    let changed = false;
    for (let i = 0; i < 45; i++) {
      const r = q.recordFrame(48, 22, 30, 4000);
      if (r.changed) changed = true;
    }
    expect(changed).toBe(true);
    expect(q.getTier()).toBe(2);
    expect(q.isMainThreadStressed()).toBe(true);

    // Cooldown blocks immediate second downgrade (< 3s later)
    for (let i = 0; i < 45; i++) {
      expect(q.recordFrame(60, 25, 30, 5000).changed).toBe(false);
    }
    expect(q.getTier()).toBe(2);

    // After downgrade cooldown (>= 3s), drops to Tier 1
    for (let i = 0; i < 45; i++) {
      q.recordFrame(60, 25, 30, 7500);
    }
    expect(q.getTier()).toBe(1);
  });

  it('enforces asymmetric upgrade cooldown and thermal ratchet cap (max 2 upgrades)', () => {
    const q = new AdaptiveQualityController({ isMobile: false, pref: 'auto', initialTier: 0, nowMs: 0 });
    // Upgrade 1 at 12s
    for (let i = 0; i < 45; i++) q.recordFrame(28, 6, 30, 12000);
    expect(q.getTier()).toBe(1);
    expect(q.getUpgradesThisSession()).toBe(1);

    // Too soon (16s < 12s + 10s cooldown)
    for (let i = 0; i < 45; i++) q.recordFrame(28, 6, 30, 16000);
    expect(q.getTier()).toBe(1);

    // Upgrade 2 at 25s
    for (let i = 0; i < 45; i++) q.recordFrame(28, 6, 30, 25000);
    expect(q.getTier()).toBe(2);
    expect(q.getUpgradesThisSession()).toBe(2);

    // Thermal ratchet prevents 3rd upgrade in same session
    for (let i = 0; i < 45; i++) q.recordFrame(28, 6, 30, 50000);
    expect(q.getTier()).toBe(2);
  });

  it('ignores idle power-saving targetFps < 28 to prevent 20 FPS death spiral', () => {
    const q = new AdaptiveQualityController({ isMobile: true, pref: 'auto', initialTier: 2, nowMs: 0 });
    for (let i = 0; i < 60; i++) {
      expect(q.recordFrame(50, 8, 20, 10000).changed).toBe(false);
    }
    expect(q.getTier()).toBe(2);
    expect(q.getProfile().worldFpsCap).toBeNull();
  });

  it('respects manual quality preference overrides and locks active mobile FPS >= 30', () => {
    const q = new AdaptiveQualityController({ isMobile: true, pref: 'auto', nowMs: 0 });
    q.setPref('saver', 1000);
    expect(q.getTier()).toBe(0);
    expect(q.getProfile().worldFpsCap).toBe(30);
    expect(q.getProfile().fishingFpsCap).toBe(30);
    expect(q.recordFrame(20, 4, 30, 60000).changed).toBe(false);
    q.setPref('high', 61000);
    expect(q.getTier()).toBe(3);
  });
});

describe('Pre-baked Atlases & Tileset Integrity (Phase 5.2)', () => {
  const atlasDir = path.resolve(process.cwd(), 'public/assets/atlases');

  for (const name of ['world_entities_atlas', 'world_props_atlas', 'fx_ui_atlas']) {
    it(`${name} exists and stays within 2048x2048 GPU limit`, () => {
      const jsonPath = path.join(atlasDir, `${name}.json`);
      const webpPath = path.join(atlasDir, `${name}.webp`);
      expect(fs.existsSync(jsonPath)).toBe(true);
      expect(fs.existsSync(webpPath)).toBe(true);
      const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as { meta: { size: { w: number; h: number } }; frames: Record<string, unknown> };
      expect(data.meta.size.w).toBeLessThanOrEqual(2048);
      expect(data.meta.size.h).toBeLessThanOrEqual(2048);
      expect(Object.keys(data.frames).length).toBeGreaterThan(20);
    });
  }

  it('contains critical world/calendar/overlay frames, restored buildings/props, and ground tileset', () => {
    expect(FRAME_ATLAS.p_f_0_0).toBe('world_entities');
    expect(FRAME_ATLAS.p_carpenter__hammer1).toBe('world_entities');
    expect(FRAME_ATLAS.p_carpenter_house).toBe('world_props');
    expect(FRAME_ATLAS.p_rancher_house).toBe('world_props');
    expect(FRAME_ATLAS.sign).toBe('world_props');
    expect(FRAME_ATLAS.anvil).toBe('world_props');
    expect(FRAME_ATLAS.fence).toBe('world_props');
    expect(FRAME_ATLAS.bed2).toBe('world_props');
    expect(FRAME_ATLAS.deco423_wall_calendar_side).toBe('world_props');
    expect(FRAME_ATLAS.kf_sunbeams).toBe('fx_ui');
    expect(TILE_GID.grass0).toBeDefined();
    expect(TILE_GID.pier).toBeDefined();
    expect(TILE_GID.pierEnd).toBeDefined();
    expect(TILE_GID.terrace_stair).toBeDefined();
    expect(fs.existsSync(path.join(atlasDir, 'world_tileset.webp'))).toBe(true);
    expect(STATIC_ICONS.has('ui_panel')).toBe(true);
    expect(STATIC_ICONS.has('icon_milk')).toBe(true);
  });
});
