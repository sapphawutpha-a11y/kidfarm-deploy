import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { itemIconSrc } from '../../src/assets';
import { FISH, RECIPES } from '../../src/core';
import { COOP_INCUBATOR_DIAL_ANCHORS, resolveIncubatorDialLayout } from '../../src/game/world/incubatorDial';
import { buildWorldMap } from '../../src/game/world/map';
import { ZONES419 } from '../../src/game/world/roomZones';
import { isThaiNatureKey } from '../../src/game/world/thaiNature';
import { setLang } from '../../src/i18n';
import { describeCompItem } from '../../src/ui/guideData';

const stylesDir = resolve(__dirname, '../../src/styles');

describe('Phase 4 (v6.4.0) Icons, Compendium, Mobile UI, Interiors & Visual Polish Regressions', () => {
  it('R6B-P2-01: all :S gourmet and :SS masterwork dishes resolve to non-empty icon URIs', () => {
    for (const rid of Object.keys(RECIPES)) {
      const base = itemIconSrc(`dish_${rid}`);
      const sIcon = itemIconSrc(`dish_${rid}:S`);
      const ssIcon = itemIconSrc(`dish_${rid}:SS`);
      expect(base, `dish_${rid} base icon`).not.toBe('');
      expect(sIcon, `dish_${rid}:S icon`).toBe(base);
      expect(ssIcon, `dish_${rid}:SS icon`).toBe(base);
    }
  });

  it('R6B-P2-02: all spirit stage & angry variant icon keys resolve cleanly', () => {
    for (const kind of ['hom', 'niao', 'berry'] as const) {
      expect(itemIconSrc(`sp_${kind}`)).not.toBe('');
      expect(itemIconSrc(`sp_${kind}_0_0`)).not.toBe('');
      expect(itemIconSrc(`sp_${kind}_1_0`)).not.toBe('');
      expect(itemIconSrc(`sp_${kind}_2_0`)).not.toBe('');
      expect(itemIconSrc(`sp_${kind}__angry`)).not.toBe('');
    }
  });

  it('R6B-P2-19: Compendium describeCompItem localizes deep_sea in both TH and EN with proper Thai spacing', () => {
    const deepFish = Object.entries(FISH).filter(([, f]) => f.where.includes('deep_sea'));
    expect(deepFish.length).toBe(12);

    setLang('th');
    for (const [fid] of deepFish) {
      const info = describeCompItem(`fish_${fid}`, 'fish');
      expect(info.where).toContain('ทะเลน้ำลึก');
      expect(info.where).not.toContain('deep_sea');
      expect(info.tip).toContain('ที่ ทะเลน้ำลึก');
    }

    setLang('en');
    for (const [fid] of deepFish) {
      const info = describeCompItem(`fish_${fid}`, 'fish');
      expect(info.where).toContain('Deep sea');
      expect(info.where).not.toContain('deep_sea');
    }
    setLang('th');
  });

  it('R6B-P3-08: beach shells use thai_beach_shell sprite and never clip behind palm trunks', () => {
    const map = buildWorldMap();
    const palms = map.decor.filter(d => d.key === 'palm');
    const shells = map.decor.filter(d => d.key === 'thai_beach_shell');
    expect(isThaiNatureKey('thai_beach_shell')).toBe(true);
    expect(shells.length).toBeGreaterThan(0);
    // No legacy flat pink semicircle 'shell' decor left on the beach
    expect(map.decor.some(d => d.key === 'shell')).toBe(false);
    // Every beach shell stays at least 2 tiles away from every palm trunk X
    for (const sh of shells) {
      const sx = Math.floor(sh.x / map.TS);
      for (const pm of palms) {
        const px = Math.floor(pm.x / map.TS);
        expect(Math.abs(sx - px)).toBeGreaterThan(1);
      }
    }
  });

  it('R6A-P2-04 / R6B-P2-06: Coop Lv1, Lv2, and Lv3 incubator dials are lowered onto dome body', () => {
    const map = buildWorldMap();
    expect(COOP_INCUBATOR_DIAL_ANCHORS[1].py).toBeGreaterThan(150);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[2].py).toBeGreaterThan(125);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[3].py).toBeGreaterThan(150);
    const l1 = resolveIncubatorDialLayout(1, map.interiors.coop, 16);
    const l2 = resolveIncubatorDialLayout(2, ZONES419.coop2.img, 16);
    const l3 = resolveIncubatorDialLayout(3, ZONES419.coop3.img, 16);
    expect(l1.size).toBeLessThan(l2.size);
    expect(l2.size).toBeLessThan(l3.size);
  });

  it('R5-P2-01 / R1-P2-02 / R6A-P2-02 / R6A-P3-03 / R6B-P3-23: CSS guards exist for toasts, pet rows, arrange bar & silhouettes', () => {
    const hudCss = readFileSync(resolve(stylesDir, 'hud.css'), 'utf8');
    const mobCss = readFileSync(resolve(stylesDir, 'mobile.css'), 'utf8');
    const arrCss = readFileSync(resolve(stylesDir, 'arrange.css'), 'utf8');
    const modCss = readFileSync(resolve(stylesDir, 'modals.css'), 'utf8');

    expect(hudCss).toContain('body:has(#sprinkBar:not(.hidden)) #toasts');
    expect(mobCss).toContain('body:has(#sprinkBar:not(.hidden)) #toasts');
    expect(mobCss).toContain('.row.pet-row');
    expect(mobCss).toContain('bottom: max(6px, env(safe-area-inset-bottom))');
    expect(arrCss).toContain('flex-wrap: nowrap');
    expect(modCss).toContain('brightness(0)');
    expect(modCss).toContain('.cal-sub');
  });
});
