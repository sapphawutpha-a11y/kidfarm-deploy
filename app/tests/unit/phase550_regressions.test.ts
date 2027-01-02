import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../../src/ui';
import { THAI_COZY_PALETTE, MASTER_PALETTE_HEX, hexToInt } from '../../src/assets/palette';
import { TH } from '../../src/i18n/th';
import { EN } from '../../src/i18n/en';
import { KARST_TEX_PREFIX, BOAT_BOW_TEX_KEY } from '../../src/game/world/fishingPixelArt';

const ROOT = path.resolve(process.cwd());

describe('v5.5.0 Phase 3 Regressions — 16-bit Pixel Unification, UI Fixes & 3-Layer Fishing Parallax', () => {
  it('1. APP_VERSION is v5.x and UI fixes prevent giant NPC hearts, mixed buttons & unclear pet toast', () => {
    expect(APP_VERSION).toMatch(/^v[56]\.\d+\.\d+$/);

    const modalsCss = fs.readFileSync(path.join(ROOT, 'src/styles/modals.css'), 'utf-8');
    // Must restrict portrait rule strictly to direct child `.npc-head > img` so pixel hearts never scale to 72x72!
    expect(modalsCss).toContain('.npc-head > img');
    expect(modalsCss).not.toMatch(/\.npc-head\s+img\s*\{/);
    expect(modalsCss).toContain('img.px-ic');
    expect(modalsCss).toContain('width: 14px !important');

    const baseCss = fs.readFileSync(path.join(ROOT, 'src/styles/base.css'), 'utf-8');
    expect(baseCss).toContain('image-rendering: pixelated');
    // Unified 8px button radius across base.css & modals.css (no mixed 6px vs 10px radii!)
    expect(baseCss).toContain('border-radius: 8px;');
    expect(modalsCss).toContain('border-radius: 8px;');

    // Clear pet heart toast in both TH and EN
    expect(TH.act.pet_hearts_toast).toContain('ความสนิท');
    expect(TH.act.pet_hearts_toast).toContain('{h}/10');
    expect(EN.act.pet_hearts_toast).toContain('{h}/10');

    const handlerSrc = fs.readFileSync(path.join(ROOT, 'src/game/controller/InteractionHandler.ts'), 'utf-8');
    expect(handlerSrc).toContain("t('act.pet_hearts_toast'");
  });

  it('2. Defines 48-color Hue-Shifted Thai Cozy Master Palette & pixelize_assets.py cleanup pipeline', () => {
    expect(MASTER_PALETTE_HEX.length).toBe(48);
    expect(Object.keys(THAI_COZY_PALETTE).length).toBe(48);
    expect(hexToInt(THAI_COZY_PALETTE.inkWood)).toBe(0x3a2214);
    expect(hexToInt(THAI_COZY_PALETTE.inkDeep)).toBe(0x241936);

    const scriptPath = path.join(ROOT, 'tools/pixelize_assets.py');
    expect(fs.existsSync(scriptPath)).toBe(true);
    const scriptSrc = fs.readFileSync(scriptPath, 'utf-8');
    expect(scriptSrc).toContain('--clean-alpha');
    expect(scriptSrc).toContain('alpha_quality=100');
  });

  it('3. Enables smooth sub-pixel WorldScene movement with calibrated player scale matching NPCs/animals/bike', () => {
    const gcSrc = fs.readFileSync(path.join(ROOT, 'src/game/controller/GameController.ts'), 'utf-8');
    expect(gcSrc).toMatch(/roundPixels:\s*false/);

    const wsSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/WorldScene.ts'), 'utf-8');
    expect(wsSrc).toContain('setRoundPixels(false)');
    // PLAYER_BASE_SCALE = INV_S * 1.16 (0.29) matches npcSystem.ts INV_SCALE = 0.29 so player matches NPCs, animals & bike
    expect(wsSrc).toMatch(/const PLAYER_BASE_SCALE\s*=\s*INV_S \* 1\.16/);
    expect(wsSrc).toContain("if (this.room === 'house')");
  });

  it('4. Renders Coop Incubator Plaque as compact 112x52 floating teak/parchment gauge (low VRAM)', () => {
    const dialSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/incubatorDial.ts'), 'utf-8');
    expect(dialSrc).toContain('THAI_COZY_PALETTE');
    expect(dialSrc).toContain('const PLAQUE_W = 112;');
    expect(dialSrc).toContain('const PLAQUE_H = 52;');
    expect(dialSrc).not.toContain('const DIAL_CANVAS_SIZE = 256');
  });

  it('5. Upgrades FishingScene to 3-layer 16-bit Pixel Parallax, stepped pixel rod, teak HUD & boat-bow Rice Spirits', () => {
    expect(KARST_TEX_PREFIX).toBe('kf_px_karst_');
    expect(BOAT_BOW_TEX_KEY).toBe('kf_px_boat_bow');

    const fishSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/FishingScene.ts'), 'utf-8');
    expect(fishSrc).toContain('ensureKarstParallaxTexture');
    expect(fishSrc).toContain('ensureBoatBowTexture');
    expect(fishSrc).toContain('rebuildBoatSpirits');
    expect(fishSrc).toContain('positionBoatAndSpirits');
    expect(fishSrc).toContain('boatSpiritSprites');
    expect(fishSrc).toContain('setRoundPixels(true)');
    // Never renders mismatched AI watercolor island frame anymore
    expect(fishSrc).not.toContain("setTexture('fishing_25d', isl.horizonFrame)");
    expect(fishSrc).not.toContain("add.image(0, 0, 'fishing_25d', isl.horizonFrame)");
    // Cleanly disposes procedural fishing textures on shutdown
    expect(fishSrc).toContain('this.textures.remove(BOAT_BOW_TEX_KEY)');
  });
});
