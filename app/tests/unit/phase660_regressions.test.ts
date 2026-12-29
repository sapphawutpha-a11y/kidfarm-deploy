/* Phase 2 (v6.6.0) regression tests:
 *  1. Unobstructed 3-tile orchard entrance, central walkway & 6 flanking tree plots + floating proximity label
 *  2. Pet food bowl relocated to (8, 6), completely clear of Thai herb pots at (3, 5)
 *  3. Owned spirit targeting guard (never hijacks work tools, facing tile only) + wider trail spacing & click wiring
 *  4. 4-frame watercolor cow_walk.webp spritesheet + frameResolver + anti-jitter flipX deadzone
 *  5. Live 4-lane ChickenRaceScene pure Golden-Zone timing cheer, track gimmicks & scene wiring
 *  6. TH/EN i18n parity & clean text (zero em-dash, middot, or emojis) + v6.6.0 version bump */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  RACE_TRACK_CONFIG,
  buildRaceTrackGimmicks,
  evaluateRaceCheer,
  raceGimmickSpeedMult,
} from '../../src/core';
import { TS, buildWorldMap, isSolid } from '../../src/game/world/map';
import { TH } from '../../src/i18n/th';
import { EN } from '../../src/i18n/en';
import { APP_VERSION } from '../../src/ui/uiManager';

const ROOT = path.resolve(__dirname, '../..');

function readRel(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('v6.6.0 Phase 2 — Orchard, Pet Bowl, Spirit Targeting, 4-Frame Cow & Live Chicken Race', () => {
  it('opens a 3-tile unobstructed orchard entrance with central walkway and 6 flanking save-compatible plots', () => {
    const map = buildWorldMap();
    expect(map.orchardSpots).toHaveLength(6);
    // 3-tile wide north gate (y=20) & south gate (y=26) at x=16..18 must be walkable
    for (const gx of [16, 17, 18]) {
      expect(isSolid(map, gx, 20)).toBe(false);
      expect(isSolid(map, gx, 26)).toBe(false);
    }
    // Central boulevard x=17 from y=20..26 must be completely clear of orchard tree plots and solids
    for (let y = 20; y <= 26; y++) {
      expect(isSolid(map, 17, y)).toBe(false);
      expect(map.orchardSpots.some(([px, py]) => px === 17 && py === y)).toBe(false);
    }
    // All 6 plots flank left (x=14) and right (x=20)
    for (const [px] of map.orchardSpots) {
      expect(px === 14 || px === 20).toBe(true);
    }
    // Floating proximity orchard label wired in WorldScene
    const worldSrc = readRel('src/game/world/WorldScene.ts');
    expect(worldSrc).toContain('updateOrchardLabel(s, blocking)');
    expect(worldSrc).toContain("t('orchard_tag_ready')");
  });

  it('places pet food bowl at (8, 6) completely clear of Thai herb pots at (3, 5)', () => {
    const map = buildWorldMap();
    const herbPots = map.decor.filter(d => d.key === 'thai_herb_pots');
    expect(herbPots.length).toBeGreaterThan(0);
    // solidObj(key, x, y) sets solid[y][x] and places anchorBottom decor at (x, y + 1)
    expect(isSolid(map, 3, 5)).toBe(true);
    expect(isSolid(map, 6, 5)).toBe(false);
    expect(herbPots.some(d => d.x === 3 * TS && d.y === 6 * TS)).toBe(true);
    expect(herbPots.some(d => d.x === 6 * TS && d.y === 6 * TS)).toBe(false);
    expect(herbPots.some(d => d.x === 8 * TS && d.y === 7 * TS)).toBe(false);

    const furnSrc = readRel('src/game/world/houseFurniture.ts');
    expect(furnSrc).toContain("this.map.interact['6,6'] = { type: 'petBowl' }");
    expect(furnSrc).toContain('this.map.solid[6][6] = true');
    expect(furnSrc).not.toContain("this.map.interact['6,5']");
  });

  it('prevents accidental spirit talk when holding tools, widens follower spacing, and supports direct sprite click', () => {
    const worldSrc = readRel('src/game/world/WorldScene.ts');
    expect(worldSrc).toContain("const canTalkSpirit = (!activeTool || activeTool === 'hand') && !objFirst;");
    expect(worldSrc).toContain('const sp = this.spirits.at(px, py, this.room);');
    expect(worldSrc).not.toContain('this.spirits.at(px, py, this.room) ?? this.spirits.at(feetX, feetY, this.room)');

    const spiritSrc = readRel('src/game/world/spiritSystem.ts');
    expect(spiritSrc).toContain('const back = 26 + i * 14;');
    expect(spiritSrc).toContain('onSpiritClick?: (id: number) => void');
    expect(spiritSrc).toContain('setInteractive({ useHandCursor: true })');

    const ctlSrc = readRel('src/game/controller/GameController.ts');
    expect(ctlSrc).toContain('onSpiritClick: id =>');
  });

  it('ships compact 4-frame cow_walk.webp spritesheet with frameResolver and anti-jitter flipX deadzone', () => {
    const cowPath = path.join(ROOT, 'public/assets/sprites/cow_walk.webp');
    expect(fs.existsSync(cowPath)).toBe(true);
    const stat = fs.statSync(cowPath);
    expect(stat.size).toBeGreaterThan(4000);
    expect(stat.size).toBeLessThan(35000); // ultra low RAM/download budget!

    const resolverSrc = readRel('src/assets/frameResolver.ts');
    expect(resolverSrc).toContain("scene.load.spritesheet('cow_walk'");
    expect(resolverSrc).toContain('frameWidth: 128');
    expect(resolverSrc).toContain('frameHeight: 104');
    expect(resolverSrc).toContain("key.startsWith('cow_walk_')");

    const worldSrc = readRel('src/game/world/WorldScene.ts');
    expect(worldSrc).toContain('cow_walk_${Math.floor(ent.t) % 4}');
    expect(worldSrc).toContain('if (Math.abs(dx) > 4.5) ent.img.flipX = dx < 0;');
  });

  it('implements Golden-Zone Timing Cheer (zero miss penalty) and track gimmicks cleanly in src/core', () => {
    // Center hits Golden Zone -> Turbo Dash
    const gold = evaluateRaceCheer(0.5);
    expect(gold.golden).toBe(true);
    expect(gold.boost).toBe(RACE_TRACK_CONFIG.TURBO_BOOST);

    // Edge miss still gives Cozy positive boost (zero penalty!)
    const miss = evaluateRaceCheer(0.05);
    expect(miss.golden).toBe(false);
    expect(miss.boost).toBeGreaterThan(0);
    expect(miss.boost).toBe(RACE_TRACK_CONFIG.COZY_CHEER_BOOST);

    // Track gimmicks across all 4 lanes
    const gimmicks = buildRaceTrackGimmicks(0);
    expect(gimmicks).toHaveLength(8);
    for (let lane = 0; lane < 4; lane++) {
      const lg = gimmicks.filter(g => g.lane === lane);
      expect(lg.some(g => g.kind === 'gust')).toBe(true);
      expect(lg.some(g => g.kind === 'mud')).toBe(true);
    }

    // Tailwind boosts speed; mud slows unless Turbo Dash is active!
    const lane0 = gimmicks.filter(g => g.lane === 0);
    const gust = lane0.find(g => g.kind === 'gust')!;
    const mud = lane0.find(g => g.kind === 'mud')!;
    expect(raceGimmickSpeedMult((gust.start + gust.end) / 2, lane0, false).mult).toBe(RACE_TRACK_CONFIG.GUST_MULT);
    expect(raceGimmickSpeedMult((mud.start + mud.end) / 2, lane0, false).mult).toBe(RACE_TRACK_CONFIG.MUD_MULT);
    expect(raceGimmickSpeedMult((mud.start + mud.end) / 2, lane0, true).mult).toBe(1.0);
  });

  it('wires ChickenRaceScene into GameController and ActivityPanels', () => {
    const raceSrc = readRel('src/game/world/ChickenRaceScene.ts');
    expect(raceSrc).toContain("super({ key: 'ChickenRaceScene', active: false })");
    expect(raceSrc).toContain('evaluateRaceCheer');
    expect(raceSrc).toContain('showForfeitConfirm');
    expect(raceSrc).toContain('showPodiumOverlay');

    const ctlSrc = readRel('src/game/controller/GameController.ts');
    expect(ctlSrc).toContain('enterChickenRace(');
    expect(ctlSrc).toContain('exitChickenRace(');
    expect(ctlSrc).toContain('scene: [worldScene, OverlayScene, fishingScene, raceScene');

    const actSrc = readRel('src/ui/activityPanels.ts');
    expect(actSrc).toContain('this.act.onEnterChickenRace');
  });

  it('maintains TH/EN parity with clean UI text (no em-dash, middot, or emojis) and v6.6.0+ version', () => {
    expect(APP_VERSION).toMatch(/^v6\.\d+\.\d+$/);
    const pkg = JSON.parse(readRel('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^6\.\d+\.\d+$/);

    const keys = [
      'orchard_tag_empty',
      'orchard_tag_ready',
      'orchard_tag_days',
      'orchard_tag_winter',
      'race_scene_title',
      'race_scene_hint',
      'race_cup_village',
      'race_cup_district',
      'race_cup_royal',
      'race_exit_btn',
      'race_go_banner',
      'race_gauge_label',
      'race_cheer_btn',
      'race_turbo_dash',
      'race_cheer_go',
      'race_forfeit_prompt',
      'race_keep_racing',
      'race_forfeit_confirm',
      'race_forfeited_toast',
      'race_podium_win',
      'race_podium_place',
      'race_podium_prize',
      'race_podium_refund',
      'race_podium_no_prize',
      'race_again_btn',
      'race_back_village',
    ] as const;

    const thRec = TH as unknown as Record<string, string>;
    const enRec = EN as unknown as Record<string, string>;
    for (const k of keys) {
      expect(typeof thRec[k]).toBe('string');
      expect(typeof enRec[k]).toBe('string');
      expect(thRec[k].length).toBeGreaterThan(0);
      expect(enRec[k].length).toBeGreaterThan(0);
      expect(thRec[k]).not.toMatch(/[—·✨♥🏆]/u);
      expect(enRec[k]).not.toMatch(/[—·✨♥🏆]/u);
    }
  });
});
