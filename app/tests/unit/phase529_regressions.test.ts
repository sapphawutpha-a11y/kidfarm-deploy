import { describe, expect, it } from 'vitest';
import {
  DeepSeaFishingSim,
  endDay,
  farmScore,
  feedPet,
  genQuests,
  ingKeys,
  migrateState,
  newGame,
  petsEndDay,
  questItems,
  serialize,
  deserialize,
  type GameState,
} from '../../src/core';
import { EN } from '../../src/i18n/en';
import { TH } from '../../src/i18n/th';
import { canPlaceSprinklerAt } from '../../src/game/world/houseFurniture';
import { buildWorldMap } from '../../src/game/world/map';
import { ALL_SHOP_COUNTERS } from '../../src/game/world/interiors';
import { HOUSE423 } from '../../src/game/world/roomZones';
import { itemIconSrc } from '../../src/assets';
import { npcRichChat } from '../../src/ui/npcChat';

describe('v5.2.9 Regressions — Comprehensive QA R3/R4 Sweep', () => {
  it('R4-P0-01: preserves active carpenter job (minLeft & legacy daysLeft) across migrateState and save roundtrip', () => {
    const s = newGame();
    s.p43.job = { id: 'barn', minLeft: 840, startDay: 5 };
    const loaded = deserialize(serialize(s));
    expect(loaded).not.toBeNull();
    expect(loaded!.p43.job).toEqual({ id: 'barn', minLeft: 840, startDay: 5 });

    // Legacy save with daysLeft only converts cleanly into minLeft
    const legacy = newGame();
    (legacy.p43 as unknown as { job: unknown }).job = { id: 'coop1', daysLeft: 2, startDay: 3 };
    const mig = migrateState(legacy);
    expect(mig.p43.job).not.toBeNull();
    expect(mig.p43.job!.id).toBe('coop1');
    expect(mig.p43.job!.minLeft).toBeGreaterThan(0);
    expect(mig.p43.job!.startDay).toBe(3);
  });

  it('R4-P2-16/R4-P3-14/R4-P3-24: sanitizes quarrel.fed, legacy boolean collection.discovered, bagOrder, and craftQ', () => {
    const raw = newGame();
    raw.spirits.push(
      { id: 1, type: 'hom', stage: 0, xp: 0, en: 100, happy: 60 },
      { id: 2, type: 'niao', stage: 0, xp: 0, en: 100, happy: 60 }
    );
    (raw.p42 as unknown as { quarrel: unknown }).quarrel = { a: 1, b: 2, day: 4, fed: { 1: true, 2: 'yes' } };
    (raw.collection as unknown as { discovered: unknown }).discovered = { fish_taphian: true, bad_entry: null };
    (raw.p34 as unknown as { bagOrder: unknown }).bagOrder = ['feed', 123, '', 'rice'];
    (raw.p34 as unknown as { craftQ: unknown }).craftQ = [
      { id: 'mayo', daysLeft: 2 },
      { id: 'jam', days: 1 },
      { id: 'broken', daysLeft: -5 },
      { id: 'nan', daysLeft: Number.NaN },
    ];
    const mig = migrateState(raw as GameState);
    expect(mig.p42.quarrel?.day).toBe(4);
    expect(mig.p42.quarrel?.fed[1]).toBe(true);
    expect(mig.collection.discovered.fish_taphian).toEqual({ count: 1, firstDay: 1 });
    expect(mig.collection.discovered.bad_entry).toBeUndefined();
    expect(mig.p34.bagOrder).toEqual(['feed', 'rice']);
    expect(mig.p34.craftQ).toEqual([
      { id: 'mayo', daysLeft: 2 },
      { id: 'jam', daysLeft: 1 },
    ]);
  });

  it('R4-P1-01/R4-P2-08: canPlaceSprinklerAt() restricts placement to west farm, blocking aprons, village/pasture2, and NPC spots', () => {
    const map = buildWorldMap();
    const s = newGame();
    expect(canPlaceSprinklerAt(map, s, 12, 16)).toBe(true);
    // Door exit aprons blocked (house [5,5], coop [13,5])
    expect(canPlaceSprinklerAt(map, s, 5, 5)).toBe(false);
    expect(canPlaceSprinklerAt(map, s, 13, 5)).toBe(false);
    // Courier spot [5,6] blocked
    expect(canPlaceSprinklerAt(map, s, 5, 6)).toBe(false);
    // East of west-farm boundary (pasture2 / village / rancher / carpenter yards) blocked
    expect(canPlaceSprinklerAt(map, s, 22, 16)).toBe(false);
    expect(canPlaceSprinklerAt(map, s, 25, 18)).toBe(false);
    expect(canPlaceSprinklerAt(map, s, 28, 18)).toBe(false);
  });

  it('R4-P1-03/R3-P3-01/R4-P1-02/R4-P2-10/R4-P2-11/R4-P3-22: DeepSeaFishingSim guards NaN dt, unknown island, bait, Berry stages, THRASH_SIDE rod/cast mult, and 0.97..1.0 great cast', () => {
    // Unknown island safely falls back to coral_bay
    const sim = new DeepSeaFishingSim({ island: 'nonexistent_island' as 'coral_bay', rodLevel: 2, seed: 11 });
    expect(sim.island).toBe('coral_bay');

    // Non-finite dt is a safe no-op
    sim.startAim();
    sim.step(Number.NaN);
    sim.step(Number.POSITIVE_INFINITY);
    expect(Number.isFinite(sim.castPower)).toBe(true);

    // 0.97..1.00 remains 'great' instead of downgrading to 'good'
    sim.castPower = 0.99;
    sim.releaseCast();
    expect(sim.castGrade).toBe('great');

    // Bait kind configures cleanly
    const simGoldBait = new DeepSeaFishingSim({ island: 'coral_bay', rodLevel: 1, seed: 22 });
    simGoldBait.setBaitKind('bait_gold');
    expect(simGoldBait.baitKind).toBe('bait_gold');

    // Berry Stage 2 deals stronger skill 1 damage than Stage 0
    const simStage0 = new DeepSeaFishingSim({ island: 'coral_bay', rodLevel: 1, companionSpirits: [{ type: 'berry', stage: 0 }], seed: 33 });
    const simStage2 = new DeepSeaFishingSim({ island: 'coral_bay', rodLevel: 1, companionSpirits: [{ type: 'berry', stage: 2 }], seed: 33 });
    simStage0.beginFight('snapper_red');
    simStage2.beginFight('snapper_red');
    simStage0.skillCharges[0] = 100;
    simStage2.skillCharges[0] = 100;
    simStage0.triggerSkill(1);
    simStage2.triggerSkill(1);
    expect(simStage2.fishHp).toBeLessThan(simStage0.fishHp);

    // THRASH_SIDE reeling applies rodLevel & PERFECT CAST buff
    const simWeak = new DeepSeaFishingSim({ island: 'coral_bay', rodLevel: 0, seed: 44 });
    const simStrong = new DeepSeaFishingSim({ island: 'coral_bay', rodLevel: 3, seed: 44 });
    simWeak.beginFight('snapper_red');
    simStrong.beginFight('snapper_red');
    simWeak.castBuff = false;
    simStrong.castBuff = true;
    for (const inst of [simWeak, simStrong]) {
      inst.forceBehavior('THRASH_SIDE', 1);
      inst.tension = 55;
      inst.setReeling(true);
    }
    simWeak.step(0.5);
    simStrong.step(0.5);
    expect(simStrong.fishHp).toBeLessThan(simWeak.fishHp);
  });

  it('R3-P2-03/R4-P2-14: protects deep-sea/Tier-3 fish from generic quests & crafting, gates ranch quests on owned animals, and caps carpenter log quest pay', () => {
    const s = newGame();
    s.inv.fish_taphian = 2; // Tier 1 river fish
    s.inv.fish_buek = 2; // Tier 3 Mekong giant catfish
    s.inv.fish_bluefin = 2; // Deep-sea fish
    const qFish = questItems(s, 'fish').map(([k]) => k);
    expect(qFish).toContain('fish_taphian');
    expect(qFish).not.toContain('fish_buek');
    expect(qFish).not.toContain('fish_bluefin');

    const cFish = ingKeys(s, 'fish');
    expect(cFish).toContain('fish_taphian');
    expect(cFish).not.toContain('fish_buek');
    expect(cFish).not.toContain('fish_bluefin');

    // Barn built with 0 cows/sheep should never roll milk/cheese/wool quests
    s.ranch.built = true;
    s.ranch.animals = [];
    for (let d = 1; d <= 40; d++) {
      s.time.day = d;
      genQuests(s);
      for (const q of s.p3.quests) {
        expect(['milk', 'cheese', 'wool']).not.toContain(q.cat);
        if (q.npc === 'carpenter' && q.cat === 'log') {
          expect(q.money).toBeLessThanOrEqual(350);
        }
      }
    }
  });

  it('R4-P3-23 & carryover: farmScore includes pet affinity & Compendium; ball toy requires daily pet care; feedPet falls back to legacy food when food_pet is starred; dog +3 HP saves low-HP chicken', () => {
    const s = newGame();
    const baseScore = farmScore(s);
    s.p3.pets.dog = true;
    s.p42.pets.dog.aff = 200;
    s.collection.discovered.fish_taphian = { count: 1, firstDay: 1 };
    expect(farmScore(s)).toBeGreaterThan(baseScore);

    // Ball toy does not grant +5 happiness if pet was ignored
    s.p42.owned.ball = true;
    s.p42.pets.dog.happy = 60;
    s.p42.pets.dog.petted = false;
    s.p42.pets.dog.fed = false;
    petsEndDay(s, [], s.time.day);
    expect(s.p42.pets.dog.happy).toBeLessThan(60);

    // feedPet falls back to unstarred legacy food_dog when food_pet is starred
    s.inv.food_pet = 1;
    s.p34.starred.food_pet = true;
    s.inv.food_dog = 1;
    s.p42.pets.dog.fed = false;
    const fedRes = feedPet(s, 'dog');
    expect(fedRes.ok).toBe(true);
    expect(s.inv.food_pet).toBe(1);

    // Dog +3 HP applied BEFORE daily survival check prevents death of unfed chicken at 24 HP (24 + 3 - 25 = 2 alive)
    const s2 = newGame();
    s2.p3.pets.dog = true;
    s2.coop.trough = 0;
    s2.chickens[0].sick = false;
    s2.chickens[0].health = 24;
    endDay(s2);
    expect(s2.chickens[0].alive).toBe(true);
  });

  it('R4-P2-06/R4-P3-18/R4-P3-19/R4-P2-04/R3-P3-05/R4-P2-12: standardized 12x9 shop, House Lv2 furniture scale, painterly icons, spaced TH greetings & i18n polish', () => {
    const map = buildWorldMap();
    expect(map.interiors.shop).toEqual({ x0: 36, y0: 42, w: 12, h: 9 });
    expect(map.rooms.shop).toEqual({ x0: 36, y0: 42, x1: 47, y1: 50 });
    const shopCounter = ALL_SHOP_COUNTERS.find(c => c.room === 'shop');
    expect(shopCounter?.w).toBe(12);
    expect(shopCounter?.h).toBe(9);

    expect(HOUSE423[2].slots423?.workbench.w).toBeGreaterThanOrEqual(2.0);
    expect(HOUSE423[2].slots423?.diary.w).toBeGreaterThanOrEqual(1.5);

    // Painterly WebP icon for mango_sticky_rice (no inline data:image/svg+xml)
    expect(itemIconSrc('dish_mango_sticky_rice')).toContain('i_dish_mango_sticky_rice.webp');

    // Spaced TH greetings across shopkeepers
    const s = newGame();
    s.player.name = 'QAPloy';
    s.lang = 'th';
    for (const id of ['pha', 'vet', 'fisher', 'smith', 'cook', 'teller', 'rancher', 'carpenter'] as const) {
      const line = npcRichChat(id, 'greet', s, 0);
      if (line.includes('QAPloy')) {
        expect(line).not.toMatch(/[\u0E00-\u0E7F]QAPloy/);
      }
    }

    // Localized TH cast badges, removed dead keys, kept ไนค์ / Nice
    expect(TH.default_name_m).toBe('ไนค์');
    expect(EN.default_name_m).toBe('Nice');
    expect(TH.deep_sea.cast_perfect_badge).not.toContain('PERFECT');
    expect(TH.deep_sea.cast_great_badge).not.toContain('GREAT');
    expect((TH.deep_sea as Record<string, unknown>).btn_smart).toBeUndefined();
    expect((EN.deep_sea as Record<string, unknown>).btn_smart).toBeUndefined();
    expect(TH.deep_sea.load_error).toBeTruthy();
    expect(EN.deep_sea.load_error).toBeTruthy();
    expect(TH.deep_sea.bait_used).toBeTruthy();
    expect(EN.deep_sea.bait_used).toBeTruthy();
  });
});
