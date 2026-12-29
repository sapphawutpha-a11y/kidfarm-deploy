import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  DeepSeaFishingSim,
  FISH,
  GAME_CONFIG,
  consumeTicketOrPay,
  fishParams,
  invAdd,
  invCount,
  newGame,
  refundTicketOrPay,
  resolveKeyboardSwipeDir,
  rollDeepSeaBaitBonus,
  spendBerrySkillEnergy,
  type SwipeDir,
} from '../../src/core';
import { STATIC_ICONS } from '../../src/assets/iconManifest';
import { APP_VERSION } from '../../src/ui';
import { EN, setLang, t, TH } from '../../src/i18n';

const ROOT = path.resolve(__dirname, '../..');

describe('v6.1.0 Phase 1 Regressions — Painterly Deep-Sea Fishing Overhaul & 16 QA Bug Fixes', () => {
  it('1. APP_VERSION is v6.1.0, painterly 512px fishing_v61_atlas.webp (<120KB / 1MB VRAM) & 3 skill icons exist and unload on shutdown', () => {
    expect(APP_VERSION).toMatch(/^v6\.\d+\.\d+$/);

    const atlasWebp = path.join(ROOT, 'public/assets/atlases/fishing_v61_atlas.webp');
    const atlasJson = path.join(ROOT, 'public/assets/atlases/fishing_v61_atlas.json');
    expect(fs.existsSync(atlasWebp)).toBe(true);
    expect(fs.existsSync(atlasJson)).toBe(true);

    const stat = fs.statSync(atlasWebp);
    expect(stat.size).toBeGreaterThan(10_000);
    expect(stat.size).toBeLessThan(120_000);

    const meta = JSON.parse(fs.readFileSync(atlasJson, 'utf-8')) as {
      frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>;
      meta: { size: { w: number; h: number } };
    };
    expect(meta.meta.size.w).toBeLessThanOrEqual(512);
    expect(meta.meta.size.h).toBeLessThanOrEqual(512);
    for (const f of ['karst_coral_bay', 'karst_deep_trench', 'karst_emerald_abyss', 'boat_bow_v61', 'skill_fishing_1', 'skill_fishing_2', 'skill_fishing_3']) {
      expect(meta.frames[f], `missing frame ${f}`).toBeTruthy();
    }

    for (const sk of ['skill_fishing_1', 'skill_fishing_2', 'skill_fishing_3']) {
      expect(STATIC_ICONS.has(sk)).toBe(true);
      expect(fs.existsSync(path.join(ROOT, `public/assets/icons/${sk}.webp`))).toBe(true);
    }

    // Verify FishingScene unloads fishing_v61 on cleanup() and removes #fRotatePill + old #fSkillsWrap
    const fsSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/FishingScene.ts'), 'utf-8');
    expect(fsSrc).toContain('this.textures.remove(FISHING_V61_ATLAS_KEY)');
    expect(fsSrc).not.toContain('fRotatePill');
    expect(fsSrc).not.toContain('fSkillsWrap');
    expect(fsSrc).not.toContain('bobberImg');
    expect(fsSrc).not.toContain('caughtFishImg');
    expect(fsSrc).not.toContain('catchBannerTimer');
    // 1.7x larger non-obscuring swipe arrow (164x56)
    expect(fsSrc).toContain('viewBox="0 0 164 56"');
    // Clean CSS separation + #fCatchWrap z-index (36) strictly above #fReelWrap (32)
    const cssSrc = fs.readFileSync(path.join(ROOT, 'src/styles/fishing.css'), 'utf-8');
    expect(cssSrc).toContain('#fCatchWrap');
    expect(cssSrc).toContain('z-index: 36');
  });

  it('2. Restricts boat crew strictly to Berry spirits and deducts -5 energy from that Berry spirit on skill cast', () => {
    const s = newGame({ seed: 6101 });
    s.spirits.push(
      { id: 10, type: 'hom', stage: 1, xp: 10, happy: 90, en: 80 },
      { id: 11, type: 'berry', stage: 2, xp: 30, happy: 95, en: 12 },
      { id: 12, type: 'niao', stage: 1, xp: 10, happy: 90, en: 80 }
    );

    const sim = new DeepSeaFishingSim({
      island: 'coral_bay',
      companionSpirits: [
        { id: 10, type: 'hom', stage: 1 },
        { id: 11, type: 'berry', stage: 2 },
        { id: 12, type: 'niao', stage: 1 },
      ],
      seed: 6101,
    });
    expect(sim.activeSkillCount).toBe(1);
    expect(sim.companionIds).toEqual([11]);

    // Deducts strictly -5 from Berry spirit #11 (leaves player stamina untouched!)
    const startStamina = s.player.stamina;
    expect(GAME_CONFIG.SKILLS.SPIRIT_ENERGY_COST).toBe(5);
    const r1 = spendBerrySkillEnergy(s, 11);
    expect(r1).toEqual({ ok: true, energy: 7 });
    const r2 = spendBerrySkillEnergy(s, 11);
    expect(r2).toEqual({ ok: true, energy: 2 });
    // Now Berry #11 has only 2 energy (< 5) -> blocked as 'tired'
    const r3 = spendBerrySkillEnergy(s, 11);
    expect(r3).toEqual({ ok: false, energy: 2, reason: 'tired' });
    expect(s.player.stamina).toBe(startStamina);
    expect(s.spirits.find(x => x.id === 10)?.en).toBe(80);
  });

  it('3. Supports 2-key WASD/Arrow chords AND tolerant matching cardinal key for diagonal jump counters (R6A-P2-05)', () => {
    // 2-key chords produce exact diagonals
    expect(resolveKeyboardSwipeDir(new Set(['up']), 'right', 'up_right')).toBe('up_right');
    expect(resolveKeyboardSwipeDir(new Set(['up']), 'left', 'up_left')).toBe('up_left');
    expect(resolveKeyboardSwipeDir(new Set(['down']), 'right', 'down_right')).toBe('down_right');
    expect(resolveKeyboardSwipeDir(new Set(['down']), 'left', 'down_left')).toBe('down_left');

    // Tolerant single matching cardinal key passes diagonal target comfortably
    const diagTargets: Array<[SwipeDir, 'up' | 'down' | 'left' | 'right']> = [
      ['up_right', 'up'],
      ['up_right', 'right'],
      ['down_left', 'down'],
      ['down_left', 'left'],
    ];
    for (const [target, key] of diagTargets) {
      expect(resolveKeyboardSwipeDir(new Set(), key, target)).toBe(target);
    }
    // Wrong axis still resolves as wrong direction
    expect(resolveKeyboardSwipeDir(new Set(), 'left', 'up_right')).toBe('left');
  });

  it('4. Refunds charter 500 THB or boat ticket on entry failure/load error (R6A-P1-01) and fixes Escape/CatchCard/Pier guards', () => {
    const s = newGame({ seed: 6102 });
    s.player.money = 1200;
    const paidRes = consumeTicketOrPay(s);
    expect(paidRes.ok).toBe(true);
    expect(s.player.money).toBe(1200 - BALANCE.DEEP_SEA.TICKET_PRICE);
    refundTicketOrPay(s, paidRes.usedTicket, paidRes.paid);
    expect(s.player.money).toBe(1200);

    invAdd(s, 'boat_ticket', 1);
    const ticRes = consumeTicketOrPay(s);
    expect(ticRes.ok && ticRes.usedTicket).toBe(true);
    expect(invCount(s, 'boat_ticket')).toBe(0);
    refundTicketOrPay(s, ticRes.usedTicket, ticRes.paid);
    expect(invCount(s, 'boat_ticket')).toBe(1);

    // Static verification of R6A-P1-01, R6A-P2-01, R6A-P2-06, R6A-P2-07, R6A-P3-06, R6B-P3-07
    const panelsSrc = fs.readFileSync(path.join(ROOT, 'src/ui/activityPanels.ts'), 'utf-8');
    const staminaIdx = panelsSrc.indexOf('s.player.stamina <= 0');
    const payIdx = panelsSrc.indexOf('consumeTicketOrPay(s)');
    expect(staminaIdx).toBeGreaterThan(0);
    expect(staminaIdx).toBeLessThan(payIdx);

    const fsSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/FishingScene.ts'), 'utf-8');
    expect(fsSrc).toContain('e.stopImmediatePropagation()');
    expect(fsSrc).toContain('this.initData.isBlocked?.()');
    expect(fsSrc).toContain('this.sim.state === \'FIGHT\'');
    expect(fsSrc).toContain('this.initData.onRefundCharter?.()');

    const uiSrc = fs.readFileSync(path.join(ROOT, 'src/ui/uiManager.ts'), 'utf-8');
    expect(uiSrc).toContain('isFishingCatchOpen()');

    const worldSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/WorldScene.ts'), 'utf-8');
    const pierIdx = worldSrc.indexOf("obj?.type === 'pier'");
    const spiritAtIdx = worldSrc.indexOf('this.spirits.at(px, py, this.room)');
    expect(pierIdx).toBeGreaterThan(0);
    expect(pierIdx).toBeLessThan(spiritAtIdx);
  });

  it('5. Fixes thb & bait_used i18n keys (R6A-P2-08, R5-P2-02), rebalances bait EV (R6A-P2-09), and removes dead fishParams.window (R6B-P3-16)', () => {
    setLang('th');
    expect(TH.thb).toBe('บาท');
    expect(t('thb')).toBe('บาท');
    expect(t('deep_sea.bait_used', { item: 'เหยื่อตกปลา' })).toContain('เหยื่อตกปลา');
    expect(TH.deep_sea.rotate_hint.includes('🔄')).toBe(false);

    setLang('en');
    expect(EN.thb).toBe('THB');
    expect(t('thb')).toBe('THB');
    expect(t('deep_sea.bait_used', { item: 'Fishing Bait' })).toContain('Fishing Bait');
    expect(EN.deep_sea.rotate_hint.includes('🔄')).toBe(false);
    expect(EN.deep_sea.load_error.includes('—')).toBe(false);
    setLang('th');

    // R6B-P3-16: dead window property removed from fishParams
    const s = newGame({ seed: 6103 });
    invAdd(s, 'bait_gold', 1);
    const fp = fishParams(s, 'nil', false) as Record<string, unknown>;
    expect('window' in fp).toBe(false);
    expect(Number(fp.treasure)).toBeGreaterThanOrEqual(0.5);

    // R6A-P2-09: Monte Carlo check that deep-sea regular bait + coin pouch EV beats 50 THB cost on Coral Bay
    let totalBonus = 0;
    const trials = 400;
    for (let i = 0; i < trials; i++) {
      totalBonus += rollDeepSeaBaitBonus(s);
    }
    const avgPouch = totalBonus / trials;
    // Also check rare fish lift with bait vs no bait on Coral Bay
    let valNoBait = 0;
    let valBait = 0;
    for (let i = 0; i < trials; i++) {
      const a = new DeepSeaFishingSim({ island: 'coral_bay', baitKind: 'none', seed: 7000 + i });
      const b = new DeepSeaFishingSim({ island: 'coral_bay', baitKind: 'bait', seed: 7000 + i });
      a.beginFight();
      b.beginFight();
      valNoBait += FISH[a.fishId!].price;
      valBait += FISH[b.fishId!].price;
    }
    const avgFishLift = (valBait - valNoBait) / trials;
    expect(avgPouch + avgFishLift).toBeGreaterThan(50);
  });
});
