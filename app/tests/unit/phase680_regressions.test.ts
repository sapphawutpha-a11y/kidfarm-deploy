/* Phase 1 (v6.8.0) regression tests — Master QA Report R8 fixes:
 *  1. R8-P3-01: Non-golden Cozy Cheer never overwrites Golden Turbo boost timer or mud immunity
 *  2. R8-P3-02: canEnterChickenRace / enterChickenRace guard includes inContestScene and checks before fee
 *  3. R8-P3-03: onSpiritClick blocked during furniture arrange mode
 *  4. R8-P3-04: Corrupt recovery #recLatest fires save_mgr.restored_local toast AFTER continueLocal()
 *  5. R8-P3-05: race_podium_no_prize called with no unused arg & body.mini-scene-mode CSS defined
 *  6. R8-P3-06: Mobile portrait & narrow-phone ribbon header rules protect long titles from crowding fold
 *  7. R6A-P2-04 + R6B-P2-06: Coop Lv1/Lv3 incubator dial centered inside copper dome at upright 0°
 *  8. APP_VERSION / package.json bumped to v6.8.0 with clean TH/EN i18n parity */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyRaceCheerBoost, evaluateRaceCheer, RACE_TRACK_CONFIG } from '../../src/core';
import {
  COOP_INCUBATOR_DIAL_ANCHORS,
  INCUBATOR_DIAL_BASE_ANGLE,
} from '../../src/game/world/incubatorDial';
import { setLang, t } from '../../src/i18n';
import { APP_VERSION } from '../../src/ui/uiManager';

const APP_ROOT = path.resolve(__dirname, '../..');
const readRel = (rel: string): string => fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');

describe('v6.8.0 Phase 1 — R8 QA Bug Fixes & Coop Dial Alignment', () => {
  it('R8-P3-01: applyRaceCheerBoost preserves Golden Turbo timer and mud immunity on weaker non-golden cheer', () => {
    const golden = evaluateRaceCheer(0.5);
    expect(golden.golden).toBe(true);
    expect(golden.boost).toBe(RACE_TRACK_CONFIG.TURBO_BOOST);

    const afterGold = applyRaceCheerBoost({ boost: 0, boostTimer: 0, turboActive: false }, golden);
    expect(afterGold).toEqual({
      boost: RACE_TRACK_CONFIG.TURBO_BOOST,
      boostTimer: RACE_TRACK_CONFIG.TURBO_DURATION,
      turboActive: true,
    });

    // Simulate 0.25s left on Golden Turbo, then pressing a non-golden Cozy Cheer
    const cozy = evaluateRaceCheer(0.05);
    expect(cozy.golden).toBe(false);
    const activeTurbo = { boost: afterGold.boost, boostTimer: 0.25, turboActive: true };
    const afterCozy = applyRaceCheerBoost(activeTurbo, cozy);
    expect(afterCozy.boost).toBe(RACE_TRACK_CONFIG.TURBO_BOOST);
    expect(afterCozy.boostTimer).toBe(0.25);
    expect(afterCozy.turboActive).toBe(true);

    // Pressing Golden again while weaker Cozy Cheer is active upgrades cleanly
    const afterUpgrade = applyRaceCheerBoost(
      { boost: cozy.boost, boostTimer: 0.4, turboActive: false },
      golden
    );
    expect(afterUpgrade.boost).toBe(RACE_TRACK_CONFIG.TURBO_BOOST);
    expect(afterUpgrade.boostTimer).toBe(RACE_TRACK_CONFIG.TURBO_DURATION);
    expect(afterUpgrade.turboActive).toBe(true);

    const raceSrc = readRel('src/game/world/ChickenRaceScene.ts');
    expect(raceSrc).toContain('applyRaceCheerBoost(you, res)');
  });

  it('R8-P3-02: enterChickenRace checks inContestScene, returns boolean, and openRace guards before raceStart', () => {
    const gcSrc = readRel('src/game/controller/GameController.ts');
    expect(gcSrc).toMatch(/canEnterChickenRace\(\):\s*boolean[\s\S]*?!this\.inContestScene/);
    expect(gcSrc).toMatch(/enterChickenRace\([^)]*\):\s*boolean/);
    expect(gcSrc).toContain('canEnterChickenRace: () => this.canEnterChickenRace()');

    const actSrc = readRel('src/ui/activityPanels.ts');
    const raceStartIdx = actSrc.indexOf('const st = raceStart(s, cid, ti);');
    const guardIdx = actSrc.indexOf('this.act.canEnterChickenRace && !this.act.canEnterChickenRace()');
    expect(guardIdx).toBeGreaterThan(0);
    expect(guardIdx).toBeLessThan(raceStartIdx);

    const qaSrc = readRel('src/game/qa/qaHook.ts');
    expect(qaSrc).toContain('return ctl.enterChickenRace(');
  });

  it('R8-P3-03: onSpiritClick ignores clicks during furniture arrange mode', () => {
    const gcSrc = readRel('src/game/controller/GameController.ts');
    expect(gcSrc).toContain('!this.sprinklerMoveMode && !this.arrange?.active');
  });

  it('R8-P3-04: corrupt recovery #recLatest shows restored_local toast AFTER continueLocal finishes', () => {
    const gcSrc = readRel('src/game/controller/GameController.ts');
    const recBlockStart = gcSrc.indexOf("p?.querySelector('#recLatest')?.addEventListener");
    const recBlockEnd = gcSrc.indexOf("p?.querySelector('#recMgr')?.addEventListener", recBlockStart);
    const block = gcSrc.slice(recBlockStart, recBlockEnd);
    const idxAwait = block.indexOf('await this.continueLocal();');
    const idxToast = block.indexOf("this.ui.toast(t('save_mgr.restored_local'), 'good');");
    expect(idxAwait).toBeGreaterThan(0);
    expect(idxToast).toBeGreaterThan(idxAwait);
  });

  it('R8-P3-05: race_podium_no_prize drops unused arg and body.mini-scene-mode #toasts CSS is defined', () => {
    const raceSrc = readRel('src/game/world/ChickenRaceScene.ts');
    expect(raceSrc).toContain(": t('race_podium_no_prize');");
    expect(raceSrc).not.toContain("t('race_podium_no_prize', { unit })");

    const hudCss = readRel('src/styles/hud.css');
    expect(hudCss).toContain('body.mini-scene-mode #toasts');
  });

  it('R8-P3-06: mobile portrait & <=420px modal ribbon header rules shrink long titles clear of fold & Close', () => {
    const mobileCss = readRel('src/styles/mobile.css');
    expect(mobileCss).toContain('@media (max-width: 420px)');
    expect(mobileCss).toContain('font-size: clamp(11.5px, 3.05vw, 13.5px);');
    expect(mobileCss).toContain('padding: 8px 68px 13px 38px;');
  });

  it('R6A-P2-04 + R6B-P2-06: Coop Lv1 & Lv3 incubator plaques float cleanly above dome at upright 0°', () => {
    expect(INCUBATOR_DIAL_BASE_ANGLE).toBe(0);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[1]).toEqual({ px: 838, py: 110, sizePx: 76, angle: 0 });
    expect(COOP_INCUBATOR_DIAL_ANCHORS[3]).toEqual({ px: 840, py: 110, sizePx: 80, angle: 0 });
    expect(COOP_INCUBATOR_DIAL_ANCHORS[2].angle).toBe(0);
  });

  it('uses v6.x APP_VERSION and package.json with clean race_podium_no_prize TH/EN strings', () => {
    expect(APP_VERSION).toMatch(/^v6\.\d+\.\d+$/);
    const pkg = JSON.parse(readRel('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^6\.\d+\.\d+$/);
    setLang('th');
    expect(t('race_podium_no_prize')).not.toMatch(/[—·]/);
    setLang('en');
    expect(t('race_podium_no_prize')).not.toMatch(/[—·]/);
  });
});
