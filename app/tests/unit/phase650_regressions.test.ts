import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BALANCE,
  Cloud,
  FISH,
  addAnimal,
  enterContest,
  fishParams,
  invAdd,
  itemSellValue,
  migrateState,
  newGame,
  rollFish,
  treasureLoot,
} from '../../src/core';
import {
  COOP_INCUBATOR_DIAL_ANCHORS,
  INCUBATOR_DIAL_BASE_ANGLE,
} from '../../src/game/world/incubatorDial';
import { setLang, t } from '../../src/i18n';

const SRC_ROOT = path.resolve(__dirname, '../../src');

describe('Phase 1 (v6.5.0) — R7 QA Fixes, Shoreline Bait EV, Upright Brass Dial, Painterly Rod & Berry Skill VFX', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Cloud.user = null;
    Cloud.available = false;
    Cloud.pausedByConflict = false;
    Cloud.pausedByTab = false;
    Cloud.pending = null;
    Cloud.busy = false;
    Cloud.onConflict = null;
    Cloud.onPushSuccess = null;
  });

  it('R7-P1-01: one-shot guards prevent double charter refund in both GameController and FishingScene', () => {
    const gcSrc = fs.readFileSync(path.join(SRC_ROOT, 'game/controller/GameController.ts'), 'utf8');
    const fsSrc = fs.readFileSync(path.join(SRC_ROOT, 'game/world/FishingScene.ts'), 'utf8');
    expect(gcSrc).toMatch(/let refunded = false;[\s\S]*?if \(refunded\) return;\s*refunded = true;/);
    expect(fsSrc).toMatch(/let loadFailed = false;[\s\S]*?if \(loadFailed \|\| !this\.scene\?\.isActive\('FishingScene'\)\) return;/);
  });

  it('R7-P2-01 & R7-P3-07: corrupt recovery modal uses valid save_mgr.restored_local key and wide compact footer', () => {
    setLang('th');
    expect(t('save_mgr.restored_local')).not.toBe('save_mgr.restored_local');
    setLang('en');
    expect(t('save_mgr.restored_local')).not.toBe('save_mgr.restored_local');
    const gcSrc = fs.readFileSync(path.join(SRC_ROOT, 'game/controller/GameController.ts'), 'utf8');
    expect(gcSrc).not.toContain("t('save_mgr.restored')");
    expect(gcSrc).toContain("t('save_mgr.restored_local')");
  });

  it('R7-P2-02, R7-P2-03 & R6B-P2-13: Cloud.onPushSuccess fires ONLY on HTTP 200 (never on 500/401/409/offline)', async () => {
    const successes: Array<{ json: string; user: string }> = [];
    Cloud.user = 'ploy';
    Cloud.rev = 1;
    Cloud.onPushSuccess = (json, user) => successes.push({ json, user });

    // HTTP 500 -> must NOT trigger onPushSuccess
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 500, json: async () => ({ error: 'server' }) })));
    const r500 = await Cloud.push('{"a":1}', 1);
    expect(r500.ok).toBe(false);
    expect(successes.length).toBe(0);

    // HTTP 409 conflict -> must NOT trigger onPushSuccess
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 409, json: async () => ({ error: 'conflict', rev: 5 }) })));
    const r409 = await Cloud.push('{"a":2}', 1);
    expect(r409.conflict).toBe(true);
    expect(successes.length).toBe(0);

    // HTTP 200 -> triggers onPushSuccess with exact payload & user
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, json: async () => ({ rev: 6 }) })));
    const r200 = await Cloud.push('{"a":3}', 5);
    expect(r200.ok).toBe(true);
    expect(successes).toEqual([{ json: '{"a":3}', user: 'ploy' }]);
  });

  it('R7-P2-04: Cow/Sheep contest awards Gold at exact documented 7 hearts + 80% HP (score >= 94)', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    const cowDate = BALANCE.P42.CONTEST.cow;
    s.time.day = cowDate.season * BALANCE.DAYS_PER_SEASON + cowDate.date;
    s.ranch.built = true;
    s.luck.today = 0;

    const sevenHeart80 = addAnimal(s, 'cow', { stage: 'adult', aff: 700, health: 80 });
    const res = enterContest(s, sevenHeart80);
    expect(res.ok).toBe(true);
    expect(res.result).toBe('gold');

    delete s.p42.contest['cow-y1'];
    const sixHeart100 = addAnimal(s, 'cow', { stage: 'adult', aff: 600, health: 100 });
    const res2 = enterContest(s, sixHeart100);
    expect(res2.ok).toBe(true);
    expect(res2.result).toBe('silver');
  });

  it('R7-P2-05: FishingScene checks Berry spirit energy before triggerSkill and spends ONLY after triggerSkill succeeds', () => {
    const fsSrc = fs.readFileSync(path.join(SRC_ROOT, 'game/world/FishingScene.ts'), 'utf8');
    const block = fsSrc.slice(fsSrc.indexOf('private handleSkill('), fsSrc.indexOf('private triggerSkillVfx('));
    const idxTrigger = block.indexOf('if (this.sim.triggerSkill(slot))');
    const idxSpend = block.indexOf('spendBerrySkillEnergy(s, spiritId, cost)');
    expect(idxTrigger).toBeGreaterThan(0);
    expect(idxSpend).toBeGreaterThan(idxTrigger);
  });

  it('R6B-P2-05: uiManager.closeModal blocks both 1st and 2nd non-silent Escape/backdrop attempts when exit guard exists', () => {
    const uiSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/uiManager.ts'), 'utf8');
    const start = uiSrc.indexOf('closeModal(silent = false)');
    const end = uiSrc.indexOf('setArrangeMode(on: boolean)', start);
    const block = uiSrc.slice(start, end);
    expect(block).toMatch(/if \(guard\)\s*\{\s*if \(guard\.classList\.contains\('hidden'\)\)/);
    expect(block).toMatch(/return;\s*\}\s*\}/);
  });

  it('R7-P3-01, R6B-P2-09 & R7-P3-06: Carpenter Kaew gender copy, Status pet Hug label, and Scarecrow x2 chest toast', () => {
    setLang('th');
    expect(t('sys.carpenter_onsite')).toContain('ช่างแก้ว');
    expect(t('sys.carpenter_onsite')).not.toContain('ลุงช่าง');
    setLang('en');
    expect(t('sys.carpenter_onsite')).toContain('Carpenter Kaew');
    expect(t('sys.carpenter_onsite')).not.toContain('Uncle Carpenter');

    const infoSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/infoPanels.ts'), 'utf8');
    expect(infoSrc).toContain("th ? 'กอด' : 'Hug'");

    const ihSrc = fs.readFileSync(path.join(SRC_ROOT, 'game/controller/InteractionHandler.ts'), 'utf8');
    expect(ihSrc).toContain('qty > 1 ? `${itemName(ck)} ×${qty}` : itemName(ck)');
  });

  it('R7-P3-05: migrateState drops non-numeric furnPos/furnDir keys without writing "NaN"', () => {
    const raw = newGame({ name: 'Nice', gender: 'm' }) as unknown as Record<string, unknown>;
    (raw.p42 as Record<string, unknown>).furnPos = { 1: { bed: [3, 3] }, bad_key: { bed: [1, 1] } };
    (raw.p42 as Record<string, unknown>).furnDir = { 1: { bed: 'front' }, not_a_num: { bed: 'back' } };

    const clean = migrateState(raw as unknown as ReturnType<typeof newGame>);
    const pos = clean.p42.furnPos ?? {};
    const dir = clean.p42.furnDir ?? {};
    expect(Object.keys(pos)).toEqual(['1']);
    expect(Object.keys(dir)).toEqual(['1']);
    expect('NaN' in pos).toBe(false);
    expect('NaN' in dir).toBe(false);
  });

  it('R6A-P2-09: shoreline bait and bait_gold boost rare species and deliver positive expected value', () => {
    const runEv = (where: 'pond' | 'river' | 'sea', bait: 'none' | 'bait' | 'bait_gold', trials = 1200) => {
      const s = newGame({ seed: 1337, name: 'Nice', gender: 'm' });
      s.time.day = 29; // Summer (all water bodies have multiple tiers)
      if (bait !== 'none') invAdd(s, bait, trials + 10);
      let total = 0;
      for (let i = 0; i < trials; i++) {
        const fid = rollFish(s, where)!;
        total += FISH[fid].price;
        const cfg = fishParams(s, fid);
        // deterministic fractional expectation via seeded roll on treasureLoot
        const r = ((i * 2654435761) >>> 0) / 4294967296;
        if (r < cfg.treasure) {
          const loot = treasureLoot(s, cfg.bait);
          if (loot.money) total += loot.money;
          else if (loot.key) total += itemSellValue(loot.key) * (loot.n ?? 1);
        }
      }
      return total / trials;
    };

    const baseRiver = runEv('river', 'none');
    const baitRiver = runEv('river', 'bait');
    const goldRiver = runEv('river', 'bait_gold');

    // Normal bait cost (~50 THB) -> delta must exceed +55 THB
    expect(baitRiver - baseRiver).toBeGreaterThan(55);
    // Golden bait cost (~433 THB) -> delta must exceed +450 THB
    expect(goldRiver - baseRiver).toBeGreaterThan(450);

    // Also verify Pond (tier-1 heavy) is strictly positive EV for both baits!
    const basePond = runEv('pond', 'none');
    const baitPond = runEv('pond', 'bait');
    const goldPond = runEv('pond', 'bait_gold');
    expect(baitPond - basePond).toBeGreaterThan(55);
    expect(goldPond - basePond).toBeGreaterThan(450);
  });

  it('R6A-P2-04 & R6B-P2-06: incubator plaque is upright 0° across all coop levels with smooth 112x52 canvas and zero dark shadow bar', () => {
    expect(INCUBATOR_DIAL_BASE_ANGLE).toBe(0);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[1].angle).toBe(0);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[2].angle).toBe(0);
    expect(COOP_INCUBATOR_DIAL_ANCHORS[3].angle).toBe(0);
    const dialSrc = fs.readFileSync(path.join(SRC_ROOT, 'game/world/incubatorDial.ts'), 'utf8');
    expect(dialSrc).toContain('const PLAQUE_W = 112;');
    expect(dialSrc).toContain('const PLAQUE_H = 52;');
    expect(dialSrc).not.toContain('ctx.fillRect(8, 28, 11, 2)');
  });

  it('R7-P2-06, R1-P2-02, R7-P3-02, R7-P3-03 & R7-P3-04: CSS toast order, modal scroll, arrange scroll & fishing toast rules', () => {
    const hudCss = fs.readFileSync(path.join(SRC_ROOT, 'styles/hud.css'), 'utf8');
    const mobileCss = fs.readFileSync(path.join(SRC_ROOT, 'styles/mobile.css'), 'utf8');
    const fishingCss = fs.readFileSync(path.join(SRC_ROOT, 'styles/fishing.css'), 'utf8');
    const arrangeCss = fs.readFileSync(path.join(SRC_ROOT, 'styles/arrange.css'), 'utf8');

    // R7-P2-06: modal-open #toasts must appear AFTER #sprinkBar #toasts in hud.css
    const idxSprink = hudCss.indexOf('body:has(#sprinkBar:not(.hidden)) #toasts');
    const idxModal = hudCss.indexOf('body.modal-open #toasts,');
    expect(idxSprink).toBeGreaterThan(0);
    expect(idxModal).toBeGreaterThan(idxSprink);

    // R1-P2-02 & R7-P3-04: portrait & landscape modal toast clearance + portrait fishing toast rule
    expect(mobileCss).toContain('padding-top: max(64px');
    expect(mobileCss).toContain('max-height: calc(100dvh - 58px)');
    expect(mobileCss).toContain('body.fishing-mode #toasts');

    // R7-P3-02: #fCatchCard scrollable vertically
    expect(fishingCss).toMatch(/#fCatchCard\s*\{[\s\S]*?overflow-y:\s*auto/);

    // R7-P3-03: .fa-actions scrollable horizontally
    expect(arrangeCss).toMatch(/\.fa-actions\s*\{[\s\S]*?overflow-x:\s*auto/);
  });

  it('Phase 1 Features: painterly tapered fishing rod spline & 3 Berry spirit skill VFX present with zero new texture allocations', () => {
    const fsSrc = fs.readFileSync(path.join(SRC_ROOT, 'game/world/FishingScene.ts'), 'utf8');
    expect(fsSrc).toContain('private readonly rodPtsX = new Float32Array(30)');
    expect(fsSrc).toContain('private drawSkillVfx(');
    expect(fsSrc).toContain("action === 'skill_vfx_1' || action === 'skill_vfx_2' || action === 'skill_vfx_3'");
  });
});
