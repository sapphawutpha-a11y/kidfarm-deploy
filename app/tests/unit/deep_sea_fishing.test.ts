import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  CARP_JOBS,
  COLLECTION_TABS,
  DEEP_SEA_ISLANDS,
  DeepSeaFishingSim,
  FISH,
  GAME_CONFIG,
  NPCS,
  RECIPES,
  SWIPE_DIRS,
  buyBoatTicket,
  canBoardWithFisher,
  catchFish,
  classifySwipeVector,
  consumeTicketOrPay,
  deserialize,
  evalJumpParabola,
  feedPet,
  fishKeysSorted,
  hasPrivateBoat,
  isIslandUnlocked,
  islandProgress,
  maxRecipeRawCost,
  newGame,
  orderJob,
  project25D,
  raceCanStart,
  raceEligible,
  serialize,
  tick,
  toggleStar,
  unlockedIslands,
} from '../../src/core';
import { EN } from '../../src/i18n/en';
import { TH } from '../../src/i18n/th';
import { buildWorldMap } from '../../src/game/world/map';

describe('Deep-Sea Pier, Boat, Tickets & 3-Island Progression (Phase 5.2)', () => {
  it('unlocks Island 2 & Island 3 sequentially as all 4 fish of prior island are discovered', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    expect(isIslandUnlocked(s, 'coral_bay')).toBe(true);
    expect(isIslandUnlocked(s, 'deep_trench')).toBe(false);
    expect(isIslandUnlocked(s, 'emerald_abyss')).toBe(false);
    expect(unlockedIslands(s)).toEqual(['coral_bay']);

    for (const fid of DEEP_SEA_ISLANDS.coral_bay.fish) catchFish(s, fid);
    expect(islandProgress(s, 'coral_bay').complete).toBe(true);
    expect(isIslandUnlocked(s, 'deep_trench')).toBe(true);
    expect(isIslandUnlocked(s, 'emerald_abyss')).toBe(false);

    for (const fid of DEEP_SEA_ISLANDS.deep_trench.fish) catchFish(s, fid);
    expect(unlockedIslands(s)).toEqual(['coral_bay', 'deep_trench', 'emerald_abyss']);
  });

  it('enforces Fisher working hours (09:00-17:00, closed Wed) and 500 THB ticket purchase', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.time.day = 2;
    s.time.min = 7 * 60;
    expect(canBoardWithFisher(s)).toEqual({ ok: false, reason: 'closed_hours' });

    s.time.min = 10 * 60;
    expect(canBoardWithFisher(s).ok).toBe(true);

    s.time.day = 4;
    expect(canBoardWithFisher(s)).toEqual({ ok: false, reason: 'closed_holiday' });

    s.time.day = 2;
    s.player.money = 1200;
    const buy = buyBoatTicket(s);
    expect(buy.ok).toBe(true);
    expect(s.player.money).toBe(1200 - BALANCE.DEEP_SEA.TICKET_PRICE);
    expect(s.inv.boat_ticket).toBe(1);

    const p1 = consumeTicketOrPay(s);
    expect(p1).toEqual({ ok: true, usedTicket: true });
    expect(s.inv.boat_ticket ?? 0).toBe(0);

    const p2 = consumeTicketOrPay(s);
    expect(p2).toEqual({ ok: true, paid: BALANCE.DEEP_SEA.TICKET_PRICE });
    expect(s.player.money).toBe(200);
    expect(consumeTicketOrPay(s)).toEqual({ ok: false, reason: 'money' });
  });

  it('builds Carpenter Private Boat (50,000 THB + 100 logs + 3 days) and persists in Save v2', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    expect(CARP_JOBS.boat.price).toBe(50000);
    expect(CARP_JOBS.boat.logs).toBe(100);
    expect(CARP_JOBS.boat.days).toBe(3);
    expect(hasPrivateBoat(s)).toBe(false);

    s.player.money = 60000;
    s.inv.log = 120;
    const res = orderJob(s, 'boat');
    expect(res.ok).toBe(true);
    expect(s.player.money).toBe(10000);
    expect(s.inv.log).toBe(20);

    for (let i = 0; i < 6; i++) {
      s.time.min = 10 * 60;
      tick(s, 300);
    }
    expect(hasPrivateBoat(s)).toBe(true);

    catchFish(s, 'golden_marlin');
    const restored = deserialize(serialize(s));
    expect(hasPrivateBoat(restored)).toBe(true);
    expect(restored.collection.discovered.fish_golden_marlin).toBeTruthy();
  });

  it('carves walkable wooden pier at x=54..56, y=32..36 with pier interact tile', () => {
    const map = buildWorldMap();
    expect(map.ground[34][55]).toBe('bridge');
    expect(map.solid[34][55]).toBe(false);
    expect(map.water[34][55]).toBeNull();
    expect(map.interact['55,36']?.type).toBe('pier');
    expect(map.interact['55,37']?.type).toBe('pier');
  });
});

describe('First-Person Action-RPG Fishing Strike Physics, Behaviors & Skills (Phase 5.2.2)', () => {
  it('projects 1/z depth monotonically and evaluates exact jump parabola yOffset = -4*H*t*(1-t)', () => {
    const near = project25D(1.0, 290, 720);
    const far = project25D(8.0, 290, 720);
    expect(near.y).toBeCloseTo(720, 4);
    expect(far.y).toBeCloseTo(290, 4);

    const p0 = evalJumpParabola(0, 120, 0.25);
    const pMid = evalJumpParabola(0.5, 120, 0.25);
    const p1 = evalJumpParabola(1, 120, 0.25);
    expect(p0.yOffset).toBeCloseTo(0, 5);
    expect(p0.pitch).toBeLessThan(0); // nose up on takeoff
    expect(pMid.yOffset).toBeCloseTo(-120, 5);
    expect(pMid.pitch).toBeCloseTo(0, 5); // level at apex
    expect(p1.yOffset).toBeCloseTo(0, 5);
    expect(p1.pitch).toBeGreaterThan(0); // nose down on dive
  });

  it('runs CAST -> PERFECT radar -> FIGHT -> THRASH_SIDE swipe counter & enforces berry-only companion slots', () => {
    // Non-fishing spirits (hom, niao) are ignored; 1 berry companion unlocks ONLY slot 1!
    const sim = new DeepSeaFishingSim({
      island: 'coral_bay',
      rodLevel: 2,
      companionSpirits: [{ type: 'hom', stage: 2 }, { type: 'niao', stage: 1 }, { type: 'berry', stage: 1 }],
      seed: 42,
    });
    expect(sim.activeSkillCount).toBe(1);
    expect(sim.state).toBe('CAST');
    sim.startAim();
    expect(sim.castSubPhase).toBe('AIM');
    sim.castPower = 0.8;
    sim.releaseCast();
    expect(sim.castGrade).toBe('perfect');
    expect(sim.castBuff).toBe(true);

    // Advance until fish bites and transitions to FIGHT
    for (let i = 0; i < 180 && sim.state !== 'FIGHT'; i++) sim.step(1 / 60);
    expect(sim.state).toBe('FIGHT');
    expect(sim.fishId).not.toBeNull();

    // Only Slot 1 charges; Slots 2 & 3 stay at 0% and cannot trigger!
    sim.setReeling(true);
    for (let i = 0; i < 60; i++) sim.step(1 / 60);
    expect(sim.skillCharges[0]).toBeGreaterThan(15);
    expect(sim.skillCharges[1]).toBe(0);
    expect(sim.skillCharges[2]).toBe(0);
    sim.skillCharges[1] = 100;
    expect(sim.triggerSkill(2)).toBe(false);

    // 0 berry companions -> 0 active skill slots
    const simSolo = new DeepSeaFishingSim({ island: 'coral_bay', companionSpirits: [{ type: 'hom' }], seed: 12 });
    expect(simSolo.activeSkillCount).toBe(0);

    // THRASH_SIDE is pure tension-rhythm (NO swipe arrow on water -> swipeCounter returns false!)
    sim.forceBehavior('THRASH_SIDE', 1);
    const hpBefore = sim.fishHp;
    const tenBefore = sim.tension;
    expect(sim.swipeCounter('left')).toBe(false);
    expect(sim.swipeCounter('right')).toBe(false);
    expect(sim.fishHp).toBe(hpBefore);
    expect(sim.tension).toBe(tenBefore);
    expect(sim.fishBehavior).toBe('THRASH_SIDE');
  });

  it('handles TRUE slow-mo JUMPING (timeScale=0.42), 8-way randomized slash QTE, and wrong-swipe escape chance', () => {
    // 8-direction vector classifier + tolerance check
    expect(classifySwipeVector(0, -40)).toBe('up');
    expect(classifySwipeVector(0, 40)).toBe('down');
    expect(classifySwipeVector(-40, 0)).toBe('left');
    expect(classifySwipeVector(40, 0)).toBe('right');
    expect(classifySwipeVector(30, 30)).toBe('down_right');
    expect(classifySwipeVector(-30, -30)).toBe('up_left');
    expect(classifySwipeVector(32, 12, 'down_right', 38)).toBe('down_right'); // forgiving ±38° touch assist
    expect(classifySwipeVector(0, -40, 'down_right', 38)).toBe('up'); // opposite swipe clearly registers wrong

    const sim = new DeepSeaFishingSim({ island: 'deep_trench', rodLevel: 3, seed: 77 });
    expect(sim.snapshot().rodLevel).toBe(3);
    sim.beginFight('sailfish'); // Tier 3 -> maxJumps in [3, 4]
    expect(sim.maxJumps).toBeGreaterThanOrEqual(3);
    expect(sim.maxJumps).toBeLessThanOrEqual(4);

    const simT1 = new DeepSeaFishingSim({ island: 'coral_bay', seed: 77 });
    simT1.beginFight('snapper_red'); // Tier 1 -> maxJumps === 2
    expect(simT1.maxJumps).toBe(2);

    sim.forceBehavior('JUMP_TELEGRAPH');
    expect(sim.behaviorTimer).toBeCloseTo(GAME_CONFIG.BEHAVIOR.JUMP_TELEGRAPH_SEC, 4);

    // Step 0.70s -> enters TRUE slow-mo JUMPING (timeScale === 0.42), takeoff splash, and valid 8-way slash dir!
    const preTakeoff = sim.splashTakeoffSeq;
    for (let i = 0; i < 42; i++) sim.step(1 / 60);
    expect(sim.fishBehavior).toBe('JUMPING');
    expect(SWIPE_DIRS).toContain(sim.jumpSlashDir);
    expect(sim.timeScale).toBeCloseTo(GAME_CONFIG.BEHAVIOR.JUMP_TIME_SCALE, 4);
    expect(sim.splashTakeoffSeq).toBe(preTakeoff + 1);

    // After 1.2s real time (not reeling), fish MUST still be mid-air in slow-motion!
    sim.setReeling(false);
    for (let i = 0; i < 72; i++) sim.step(1 / 60);
    expect(sim.fishBehavior).toBe('JUMPING');
    expect(sim.jumpProgress).toBeLessThan(0.85);

    // Matching the randomized 8-way slash dir -> -15% Max HP, STUNNED 2.2s, -20 tension, timeScale back to 1.0!
    sim.tension = 50;
    const hp0 = sim.fishHp;
    const preLand = sim.splashLandingSeq;
    expect(sim.swipeCounter(sim.jumpSlashDir)).toBe(true);
    expect(sim.fishHp).toBeCloseTo(hp0 - sim.fishMaxHp * GAME_CONFIG.BEHAVIOR.JUMP_COUNTER_DMG_PCT, 3);
    expect(sim.tension).toBeCloseTo(50 - GAME_CONFIG.BEHAVIOR.JUMP_COUNTER_TENSION_DROP, 3);
    expect(sim.fishBehavior).toBe('STUNNED');
    expect(sim.behaviorTimer).toBeCloseTo(GAME_CONFIG.BEHAVIOR.JUMP_COUNTER_STUN_SEC, 3);
    expect(sim.timeScale).toBe(1.0);
    expect(sim.splashLandingSeq).toBe(preLand + 1);

    // Reeling while STUNNED adds ZERO tension while draining HP
    sim.setReeling(true);
    const stunTen = sim.tension;
    const stunHp = sim.fishHp;
    for (let i = 0; i < 30; i++) sim.step(1 / 60);
    expect(sim.tension).toBeCloseTo(stunTen, 4);
    expect(sim.fishHp).toBeLessThan(stunHp);

    // Wrong slash direction during JUMPING -> cancels slow-mo & has real chance to lose fish (FISH_ESCAPED) or heavy shake penalty!
    let wrongEscapes = 0;
    let wrongPenalties = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const ws = new DeepSeaFishingSim({ island: 'deep_trench', seed });
      ws.beginFight('sailfish');
      ws.tension = 35;
      ws.distance = 30;
      ws.forceBehavior('JUMPING', 1, 'down_right');
      expect(ws.swipeCounter('up_left')).toBe(false);
      expect(ws.timeScale).toBe(1.0);
      expect(ws.screenShake).toBeGreaterThan(0);
      if (ws.state === 'LOSE' && ws.loseReason === 'FISH_ESCAPED') {
        wrongEscapes++;
      } else {
        expect(ws.fishBehavior).toBe('SWIM_CALM');
        expect(ws.tension).toBeGreaterThanOrEqual(60);
        expect(ws.distance).toBeGreaterThanOrEqual(42);
        wrongPenalties++;
      }
    }
    expect(wrongEscapes).toBeGreaterThan(0);
    expect(wrongPenalties).toBeGreaterThan(0);

    // Failure case: over-reeling past grace window while JUMPING -> +30 tension, +12m distance, screenShake
    const simFail = new DeepSeaFishingSim({ island: 'emerald_abyss', seed: 11 });
    simFail.beginFight('golden_marlin');
    simFail.tension = 30;
    simFail.distance = 35;
    simFail.forceBehavior('JUMPING');
    simFail.setReeling(true);
    for (let i = 0; i < 50 && simFail.fishBehavior === 'JUMPING'; i++) simFail.step(1 / 60);
    expect(simFail.fishBehavior).toBe('SWIM_CALM');
    expect(simFail.tension).toBeGreaterThanOrEqual(60);
    expect(simFail.distance).toBeGreaterThanOrEqual(47);
    expect(simFail.screenShake).toBeGreaterThan(0);

    // Once jumpsDone reaches maxJumps, fish never jumps again during that fight
    simT1.jumpsDone = simT1.maxJumps;
    simT1.tension = 50;
    simT1.setReeling(false);
    for (let i = 0; i < 600 && simT1.state === 'FIGHT'; i++) {
      simT1.tension = 50;
      simT1.distance = 30;
      simT1.step(1 / 60);
      expect(simT1.fishBehavior).not.toBe('JUMP_TELEGRAPH');
      expect(simT1.fishBehavior).not.toBe('JUMPING');
    }
  });

  it('executes all 3 Active Skills (when 3 berry companions brought) and enforces LINE_SNAP & FISH_ESCAPED', () => {
    const sim = new DeepSeaFishingSim({
      island: 'emerald_abyss',
      companionSpirits: [{ type: 'berry', stage: 0 }, { type: 'berry', stage: 1 }, { type: 'berry', stage: 2 }],
      seed: 99,
    });
    expect(sim.activeSkillCount).toBe(3);
    sim.beginFight('bluefin');
    sim.skillCharges = [100, 100, 100];
    sim.distance = 40;
    const hp0 = sim.fishHp;

    // Skill 1: Power Strike (-12% Max HP & -10m)
    expect(sim.triggerSkill(1)).toBe(true);
    expect(sim.fishHp).toBeCloseTo(hp0 - sim.fishMaxHp * 0.12, 3);
    expect(sim.distance).toBeCloseTo(30, 3);

    // Skill 2: Interrupt / Shock cancels JUMPING -> STUNNED (3.0s * stage-1 1.18x = 3.54s)
    sim.forceBehavior('JUMPING');
    expect(sim.triggerSkill(2)).toBe(true);
    expect(sim.fishBehavior).toBe('STUNNED');
    expect(sim.behaviorTimer).toBeCloseTo(3.0 * 1.18, 3);
    expect(sim.timeScale).toBe(1.0);

    // Skill 3: Line Guard (-45 * stage-2 1.35x = -60.75 tension, cap <= 70 for 4.0s * 1.35x = 5.4s)
    sim.tension = 92;
    expect(sim.triggerSkill(3)).toBe(true);
    expect(sim.tension).toBeCloseTo(92 - 45 * 1.35, 3);
    expect(sim.lineGuardTimer).toBeCloseTo(4.0 * 1.35, 3);
    sim.tension = 95;
    sim.step(1 / 60);
    expect(sim.tension).toBeLessThanOrEqual(70);

    // Lose by LINE_SNAP when tension >= 100 (without Line Guard)
    const simSnap = new DeepSeaFishingSim({ island: 'coral_bay', seed: 1 });
    simSnap.beginFight('barracuda');
    simSnap.tension = 100;
    simSnap.step(1 / 60);
    expect(simSnap.state).toBe('LOSE');
    expect(simSnap.loseReason).toBe('LINE_SNAP');

    // Lose by FISH_ESCAPED when tension <= 0 continuously for > 2.0s
    const simSlack = new DeepSeaFishingSim({ island: 'coral_bay', seed: 2 });
    simSlack.beginFight('snapper_red');
    simSlack.tension = 0;
    simSlack.setReeling(false);
    for (let i = 0; i < 130 && simSlack.state === 'FIGHT'; i++) simSlack.step(1 / 60);
    expect(simSlack.state).toBe('LOSE');
    expect(simSlack.loseReason).toBe('FISH_ESCAPED');
  });

  it('keeps fishing_25d_atlas within 1024x1536 (<= 6 MB VRAM)', () => {
    const jsonPath = path.resolve(process.cwd(), 'public/assets/atlases/fishing_25d_atlas.json');
    expect(fs.existsSync(jsonPath)).toBe(true);
    const meta = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as { meta: { size: { w: number; h: number } }; frames: Record<string, unknown> };
    expect(meta.meta.size.w).toBeLessThanOrEqual(1024);
    expect(meta.meta.size.h).toBeLessThanOrEqual(1536);
    expect(meta.frames.island_coral_bay).toBeDefined();
    expect(meta.frames.island_deep_trench).toBeDefined();
    expect(meta.frames.island_emerald_abyss).toBeDefined();
    expect(meta.frames.fish_golden_marlin).toBeDefined();
  });
});

describe('v5.2.5 QA & Casting Animation Regressions', () => {
  it('exposes monotonic castFlyProgress (0..1) during CAST -> FLYING and resets on WAITING_BITE', () => {
    const sim = new DeepSeaFishingSim({ island: 'coral_bay', seed: 19 });
    expect(sim.snapshot().castFlyProgress).toBe(0);
    sim.startAim();
    sim.castPower = 0.78;
    sim.releaseCast();
    expect(sim.castSubPhase).toBe('FLYING');

    const samples: number[] = [];
    for (let i = 0; i < 60 && sim.castSubPhase === 'FLYING'; i++) {
      sim.step(1 / 60);
      if (sim.castSubPhase === 'FLYING') samples.push(sim.snapshot().castFlyProgress);
    }
    expect(samples.length).toBeGreaterThan(5);
    expect(samples[0]).toBeGreaterThan(0);
    expect(samples[samples.length - 1]).toBeGreaterThan(0.8);
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1]);
    }
    expect(sim.castSubPhase).toBe('WAITING_BITE');
    expect(sim.snapshot().castFlyProgress).toBe(0);
  });

  it('registers all 22 fish species in Compendium fish tab & excludes deep_sea fish from generic cooking', () => {
    const fishTab = COLLECTION_TABS.find(t => t.id === 'fish');
    expect(fishTab).toBeDefined();
    expect(fishTab!.items.length).toBe(Object.keys(FISH).length);
    expect(fishTab!.items.length).toBe(22);
    expect(fishTab!.items).toContain('fish_golden_marlin');

    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.inv.fish_snapper_red = 2; // Tier 1 deep_sea fish (350+ THB) — MUST NOT be cooked as generic fish
    s.inv.fish_golden_marlin = 1; // Tier 4 deep_sea fish
    s.inv.fish_nil = 2; // Freshwater Tier 1 fish — allowed
    const cookable = fishKeysSorted(s);
    expect(cookable).toContain('fish_nil');
    expect(cookable).not.toContain('fish_snapper_red');
    expect(cookable).not.toContain('fish_golden_marlin');

    const fishRecipe = Object.entries(RECIPES).find(([, r]) => (r.ing.fish ?? 0) > 0);
    expect(fishRecipe).toBeDefined();
    const maxNonDeepSeaFish = Math.max(
      ...Object.values(FISH)
        .filter(f => f.tier < 3 && !f.where.includes('deep_sea'))
        .map(f => f.price)
    );
    expect(maxRecipeRawCost(fishRecipe![0])).toBeLessThan(maxNonDeepSeaFish * 5);
  });

  it('fixes i18n keys (no_money, p42.pet_err.starred), elder chicken racing, rancher yarn gift, and feedPet fallback', () => {
    expect(TH.no_money).toBeTruthy();
    expect(EN.no_money).toBeTruthy();
    expect(TH.p42.pet_err.starred).toBeTruthy();
    expect(EN.p42.pet_err.starred).toBeTruthy();
    expect(NPCS.rancher.loved).toContain('yarn');

    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.player.money = 5000;
    const ch = s.chickens[0];
    ch.stage = 'elder';
    ch.sick = false;
    expect(raceEligible(s).some(x => x.id === ch.id)).toBe(true);
    expect(raceCanStart(s, ch.id, 0).ok).toBe(true);

    // feedPet should fall back to legacy food_cat when food_pet is starred AND qty === 0
    s.p3.pets.cat = true;
    s.inv.food_pet = 0;
    s.inv.food_cat = 2;
    toggleStar(s, 'food_pet');
    expect(feedPet(s, 'cat').ok).toBe(true);
    expect(s.inv.food_cat).toBe(1);

    // When food_pet > 0 and starred with no unstarred legacy food left, block with reason 'starred'
    s.p42.pets.cat.fed = false;
    s.inv.food_cat = 0;
    s.inv.food_pet = 1;
    expect(feedPet(s, 'cat')).toEqual({ ok: false, reason: 'starred' });
  });
});
