/* v6.12.0 regression tests — Floating teak/parchment incubator plaque,
 * smooth sub-pixel movement (no pixel stepping jitter), proximity-gated Call Spirit button,
 * and new painterly icon_spirit_whistle.webp asset. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATIC_ICONS } from '../../src/assets/iconManifest';
import {
  COOP_INCUBATOR_DIAL_ANCHORS,
  INCUBATOR_DIAL_BASE_ANGLE,
  resolveIncubatorDialLayout,
} from '../../src/game/world/incubatorDial';
import { buildWorldMap } from '../../src/game/world/map';
import { ZONES419 } from '../../src/game/world/roomZones';
import { SPIRIT_WHISTLE_RANGE } from '../../src/game/world/spiritSystem';
import { APP_VERSION } from '../../src/ui/uiManager';

const APP_ROOT = path.resolve(__dirname, '../..');
const readRel = (rel: string): string => fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');

describe('v6.12.0 — Floating Incubator Plaque, Smooth Movement & Proximity Spirit Whistle', () => {
  it('places upright floating teak/parchment incubator plaques cleanly above copper domes on Lv1-Lv3', () => {
    const map = buildWorldMap();
    expect(INCUBATOR_DIAL_BASE_ANGLE).toBe(0);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[1].py).toBeLessThan(115);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[2].py).toBeLessThan(115);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[3].py).toBeLessThan(115);

    const l1 = resolveIncubatorDialLayout(1, map.interiors.coop, 16);
    const l2 = resolveIncubatorDialLayout(2, ZONES419.coop2.img, 16);
    const l3 = resolveIncubatorDialLayout(3, ZONES419.coop3.img, 16);
    expect(l1.height).toBeLessThan(l1.size);
    expect(l2.height).toBeLessThan(l2.size);
    expect(l3.height).toBeLessThan(l3.size);
    expect(l1.size).toBeLessThan(l2.size);
    expect(l2.size).toBeLessThan(l3.size);
    expect(l1.crownX).toBeGreaterThan(l1.x);
    expect(l1.crownY).toBeLessThan(l1.y);
  });

  it('uses smooth sub-pixel rendering and removes walk wobble/lag while keeping ground tiles NEAREST', () => {
    const gcSrc = readRel('src/game/controller/GameController.ts');
    expect(gcSrc).toContain('pixelArt: false');
    expect(gcSrc).toContain('roundPixels: false');

    const wsSrc = readRel('src/game/world/WorldScene.ts');
    expect(wsSrc).toContain('setRoundPixels(false)');
    expect(wsSrc).toContain('cam.centerOn(cx, cy);');
    expect(wsSrc).toContain('if (Math.abs(dx) > 3.5) ent.img.flipX = dx < 0;');
    expect(wsSrc).toContain('ent.img.setOrigin(0.5, 1);');
    expect(wsSrc).not.toContain('ent.img.setOrigin(0.5, 1 + strideBob * 0.012)');
    expect(wsSrc).not.toContain('setAngle(lean)');

    const groundSrc = readRel('src/game/world/groundCompositor.ts');
    expect(groundSrc).toContain('setFilter(1');
  });

  it('gates #tWhis by proximity (6 tiles) and uses new painterly icon_spirit_whistle.webp', () => {
    expect(SPIRIT_WHISTLE_RANGE).toBe(6 * 16);
    expect(STATIC_ICONS.has('icon_spirit_whistle')).toBe(true);
    const iconPath = path.join(APP_ROOT, 'public/assets/icons/icon_spirit_whistle.webp');
    expect(fs.existsSync(iconPath)).toBe(true);
    expect(fs.statSync(iconPath).size).toBeGreaterThan(1000);

    const spSrc = readRel('src/game/world/spiritSystem.ts');
    expect(spSrc).toContain('hasCallableNearby(');
    const uiSrc = readRel('src/ui/uiManager.ts');
    expect(uiSrc).toContain('setWhistleNearby(');
    expect(uiSrc).toContain("staticIconUrl('icon_spirit_whistle')");
    expect(uiSrc).toContain("$('#tWhis')?.classList.toggle('hidden', !has || !near)");
  });

  it('keeps APP_VERSION and package.json at valid semver (v6.12.0+)', () => {
    expect(APP_VERSION).toMatch(/^v6\.\d+\.\d+$/);
    const pkg = JSON.parse(readRel('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^6\.\d+\.\d+$/);
  });
});
