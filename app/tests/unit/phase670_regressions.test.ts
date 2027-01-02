/* Phase 3 (v6.7.0) regression tests:
 *  1. Village Plaza festival gathering (all 8 villagers gather around plaza stage on all 4 festival days; sheltered in rain/storm)
 *  2. Plaza contest booth tiles (44,10) & (45,10) + festival-day guard + festive podium/banner in WorldAmbiance
 *  3. Pure deterministic buildContestStagePlan across Egg, Chicken, Cow, Sheep & Gold/Silver/Lose outcomes
 *  4. ContestStageScene full wiring (GameController, NpcModals, PanelRenderer, ActivityPanels, InteractionHandler)
 *  5. TH/EN i18n parity with zero em-dash, middot, or emojis + v6.7.0 version bump */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildContestStagePlan,
  festivalDayOf,
  festivals,
  newGame,
  todayContestCategory,
  type AllNpcId,
} from '../../src/core';
import { buildWorldMap, roomAt } from '../../src/game/world/map';
import { computeNpcTarget } from '../../src/game/world/npcSystem';
import { TH } from '../../src/i18n/th';
import { EN } from '../../src/i18n/en';
import { APP_VERSION } from '../../src/ui/uiManager';

const ROOT = path.resolve(__dirname, '../..');
function readRel(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('v6.7.0 Phase 3 — Village Plaza Festival Gathering & Live ContestStageScene', () => {
  it('gathers all 8 villagers at the central Village Plaza on all 4 festival days in fair weather and shelters them in rain', () => {
    const map = buildWorldMap();
    const villagers: AllNpcId[] = ['pha', 'rancher', 'cook', 'vet', 'smith', 'carpenter', 'teller', 'fisher'];
    const fests = festivals(1);
    expect(fests).toHaveLength(4);

    for (const f of fests) {
      const s = newGame({ name: 'ไนค์', gender: 'm' });
      s.time.day = festivalDayOf(1, f.season, f.date);
      s.time.min = 11 * 60;
      s.weather.today = 'sunny';

      expect(todayContestCategory(s)).toBeTruthy();

      for (const id of villagers) {
        const tg = computeNpcTarget(id, s, map);
        expect(tg.hidden).toBeFalsy();
        expect(roomAt(map, tg.spot[0], tg.spot[1])).toBe('out');
        expect(tg.spot[0]).toBeGreaterThanOrEqual(42);
        expect(tg.spot[0]).toBeLessThanOrEqual(47);
        expect(tg.spot[1]).toBeGreaterThanOrEqual(10);
        expect(tg.spot[1]).toBeLessThanOrEqual(13);
      }

      // Rain / storm still keeps villagers sheltered indoors
      s.weather.today = 'rain';
      for (const id of villagers) {
        const tg = computeNpcTarget(id, s, map);
        if (!tg.hidden) {
          expect(roomAt(map, tg.spot[0], tg.spot[1])).not.toBe('out');
        }
      }
    }
  });

  it('registers Village Plaza festivalBooth tiles at (44,10) & (45,10) with festival-day guard and plaza stage ambiance', () => {
    const map = buildWorldMap();
    expect(map.interact['44,10']?.type).toBe('festivalBooth');
    expect(map.interact['45,10']?.type).toBe('festivalBooth');

    const worldSrc = readRel('src/game/world/WorldScene.ts');
    expect(worldSrc).toContain("rawObj?.type === 'festivalBooth' && (!sNow || !todayContestCategory(sNow))");

    const ambSrc = readRel('src/game/world/worldAmbiance.ts');
    expect(ambSrc).toContain('this.festStage');
    expect(ambSrc).toContain("t('contest_plaza_tap')");

    const intSrc = readRel('src/game/controller/InteractionHandler.ts');
    expect(intSrc).toContain("case 'festivalBooth':");
    expect(intSrc).toContain('openPlazaFestivalBooth()');
  });

  it('produces deterministic 3-judge scores strictly matching Gold/Silver/Lose across Egg, Chicken, Cow, and Sheep', () => {
    const categories = ['egg', 'chicken', 'cow', 'sheep'] as const;
    for (const cat of categories) {
      const gold = buildContestStagePlan({
        category: cat,
        playerEntryName: 'TestEntry',
        playerSpriteKey: cat === 'egg' ? 'eggS' : cat === 'cow' ? 'cow_0' : cat === 'sheep' ? 'sheep_0' : 'hen_native_0',
        outcome: 'gold',
        prize: 3000,
        qualityHint: 9.5,
      });
      expect(gold.judges).toHaveLength(3);
      expect(gold.rivals).toHaveLength(2);
      expect(gold.playerTotal).toBeGreaterThan(gold.rivals[0].total);
      expect(gold.playerTotal).toBeGreaterThan(gold.rivals[1].total);

      const silver = buildContestStagePlan({
        category: cat,
        playerEntryName: 'TestEntry',
        playerSpriteKey: 'cow_0',
        outcome: 'silver',
        prize: 1000,
        qualityHint: 7.0,
      });
      expect(silver.playerTotal).toBeLessThan(silver.rivals[0].total);
      expect(silver.playerTotal).toBeGreaterThan(silver.rivals[1].total);

      const lose = buildContestStagePlan({
        category: cat,
        playerEntryName: 'TestEntry',
        playerSpriteKey: 'cow_0',
        outcome: 'lose',
        prize: 0,
        qualityHint: 5.0,
      });
      expect(lose.playerTotal).toBeLessThan(lose.rivals[0].total);
      expect(lose.playerTotal).toBeLessThan(lose.rivals[1].total);
    }
  });

  it('wires ContestStageScene into GameController, NpcModals, PanelRenderer, and ActivityPanels with live resize sync', () => {
    const sceneSrc = readRel('src/game/world/ContestStageScene.ts');
    expect(sceneSrc).toContain("super({ key: 'ContestStageScene', active: false })");
    expect(sceneSrc).toContain("window.addEventListener('resize', this.resizeHandler)");
    expect(sceneSrc).toContain("window.addEventListener('orientationchange', this.resizeHandler)");

    const ctlSrc = readRel('src/game/controller/GameController.ts');
    expect(ctlSrc).toContain('enterContestStage(');
    expect(ctlSrc).toContain('exitContestStage(');
    expect(ctlSrc).toContain('scene: [worldScene, OverlayScene, fishingScene, raceScene, contestScene]');

    const nmSrc = readRel('src/ui/npcModals.ts');
    expect(nmSrc).toContain('openPlazaFestivalBooth()');
    expect(nmSrc).toContain('openChickenContestPicker()');
    expect(nmSrc).toContain('this.d.onEnterContestStage(plan)');

    const actSrc = readRel('src/ui/activityPanels.ts');
    expect(actSrc).toContain('this.act.onEnterContestStage(');
  });

  it('maintains TH/EN parity with clean UI text (no em-dash, middot, or emojis) and v6.x version', () => {
    expect(APP_VERSION).toMatch(/^v6\.\d+\.\d+$/);
    const pkg = JSON.parse(readRel('package.json')) as { version: string };
    expect(pkg.version).toMatch(/^6\.\d+\.\d+$/);

    const keys = [
      'contest_plaza_tap',
      'contest_stage_sub',
      'contest_your_entry',
      'contest_crit_1',
      'contest_crit_2',
      'contest_crit_3',
      'contest_crit_egg_1',
      'contest_crit_egg_2',
      'contest_crit_egg_3',
      'contest_showoff_btn',
      'contest_next_judge_btn',
      'contest_showoff_callout',
      'contest_result_gold',
      'contest_result_silver',
      'contest_result_try_again',
      'contest_bonus_golden_egg',
      'contest_bonus_ribbon_gold',
      'contest_bonus_ribbon_silver',
      'contest_reward_with_bonus',
      'contest_reward_money',
      'contest_retry_hint',
      'contest_back_plaza',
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
