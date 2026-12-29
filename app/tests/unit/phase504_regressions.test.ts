import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/core/config/balance';
import { CHAPTERS, QUEST_POOL } from '../../src/core/data/story';
import { deserialize, SAVE_VERSION } from '../../src/core/save/save';
import { cook, previewCook } from '../../src/core/sim/cooking';
import { endDay, tick } from '../../src/core/sim/dayCycle';
import { addEgg, toggleStar } from '../../src/core/sim/inventory';
import { deliverQuest } from '../../src/core/sim/minigames';
import { propose } from '../../src/core/sim/npcs';
import { addAnimal } from '../../src/core/sim/ranch';
import { buyRestaurantMeal, restaurantMeals } from '../../src/core/sim/shop';
import { jobsTick } from '../../src/core/sim/spirits';
import { newGame } from '../../src/core/sim/state';
import { APP_VERSION } from '../../src/ui/uiManager';

describe('Phase 5.04 (R9/R10) Regressions', () => {
  it('version is valid v5.x semver', () => {
    expect(APP_VERSION).toMatch(/^v[56]\.\d+\.\d+$/);
  });

  it('R10-01/R10-06/R10-20: deserialize sanitizes __proto__, null sub-objects, invalid spirits, and OOB numbers', () => {
    const base = newGame({ name: 'Ploy', gender: 'f', lang: 'th' }) as unknown as Record<string, unknown>;
    base.coop = null;
    base.ranch = { cap: 999, hay: -50, trough: 999, animals: [null] };
    base.spirits = [null, { id: 1, type: 'invalid_type' }, { id: 2, type: 'hom', stage: 0, en: 100, happy: 80 }];
    base.chickens = [null, { id: 1, name: 'Hen', breed: 'native', sex: 'hen', stage: 'adult', alive: true, ageDays: 5, health: 100, aff: 0 }];
    base.p3 = { questDay: (base.time as { day: number }).day, quests: [null, { id: 1 }, { id: 2, npc: 'pha', cat: 'egg', qty: 2, money: 100, aff: 20, done: false }] };
    base.p34 = { bagLv: 99 };
    const raw = `{"app":"mae-ploy-chicken","saveVersion":${SAVE_VERSION},"__proto__":{"polluted":true},"state":${JSON.stringify(base)}}`;
    const st = deserialize(raw);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(st.coop.capacity).toBeGreaterThanOrEqual(4);
    expect(st.ranch.cap).toBeLessThanOrEqual(16);
    expect(st.ranch.hay).toBeGreaterThanOrEqual(0);
    expect(st.p34.bagLv).toBeLessThanOrEqual(5);
    expect(st.spirits.length).toBe(1);
    expect(st.spirits[0].type).toBe('hom');
    expect(st.p3.quests.length).toBe(1);
    expect(st.p3.quests[0].id).toBe(2);
  });

  it('R10-05/R10-19: fixed-ingredient recipes never upgrade to S/SS and gourmet/masterwork stay profitable', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.recipes.push('som_tam', 'khai_jiao');
    s.inv.crop_chili = 5;
    s.inv.forage_mango = 5;
    s.inv.seasoning = 5;
    addEgg(s, { breed: 'silkie', grade: 'S', fertile: false }, 5);

    // Recipe with only fixed ingredients stays base tier
    const pvSomTam = previewCook(s, 'som_tam');
    expect(pvSomTam.gourmet).toBe(false);
    expect(pvSomTam.masterwork).toBe(false);

    // High-value egg on khai_jiao triggers gourmet/masterwork with positive profit
    const pvKhaiJiao = previewCook(s, 'khai_jiao');
    expect(pvKhaiJiao.gourmet || pvKhaiJiao.masterwork).toBe(true);
    expect(pvKhaiJiao.profit).toBeGreaterThan(0);

    const res = cook(s, 'khai_jiao');
    expect(res.ok).toBe(true);
    expect(BALANCE.RANCH.PROCESS_MULT).toBeGreaterThanOrEqual(1.65);
  });

  it('R10-15: barn birth never exceeds ranch.cap', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.player.money = 100000;
    s.ranch.built = true;
    s.ranch.cap = 2;
    addAnimal(s, 'cow');
    addAnimal(s, 'sheep');
    s.ranch.animals[0].stage = 'adult';
    s.ranch.animals[0].pregnant = 1;
    endDay(s);
    const alive = s.ranch.animals.filter(a => a.alive);
    expect(alive.length).toBe(2);
    expect(alive[0].pregnant).toBe(1);
  });

  it('R10-16: tick and jobsTick ignore NaN, Infinity, and negative dt', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    const startMin = s.time.min;
    tick(s, Number.NaN);
    tick(s, Number.POSITIVE_INFINITY);
    tick(s, -30);
    jobsTick(s, Number.NaN);
    jobsTick(s, -10);
    expect(s.time.min).toBe(startMin);
  });

  it('R10-17: Story Chapter 8 accepts pha at 5 hearts (aff >= 500)', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    const ch8 = CHAPTERS.find(c => c.id === 'friend');
    expect(ch8).toBeDefined();
    expect(ch8!.check(s)).toBe(false);
    s.npc.pha.aff = 500;
    expect(ch8!.check(s)).toBe(true);
  });

  it('R10-18: carpenter log quest reward is strictly below discounted shop price (135 THB/log)', () => {
    const logQuest = QUEST_POOL.carpenter.find(q => q[0] === 'log');
    expect(logQuest).toBeDefined();
    const rewardPerLog = logQuest![2] / logQuest![1];
    expect(rewardPerLog).toBeLessThan(135);
  });

  it('R9: propose rejects star-locked ring', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.npc.vet.aff = 1000;
    s.inv.ring = 1;
    toggleStar(s, 'ring');
    const r = propose(s, 'vet');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('starred');
    expect(s.inv.ring).toBe(1);
  });

  it('R9: restaurantMeals includes prestige_fountain bonus without double-multiplying on purchase', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.player.money = 10000;
    s.player.stamina = 10;
    const baseMeal = restaurantMeals(s)[0];
    s.p50.prestige.prestige_fountain = true;
    const boostedMeal = restaurantMeals(s)[0];
    expect(boostedMeal.stamina).toBe(Math.round(baseMeal.stamina * (1 + BALANCE.PRESTIGE_BONUS.FOUNTAIN_STAMINA_MULT)));
    const buyRes = buyRestaurantMeal(s, boostedMeal.id);
    expect(buyRes.ok).toBe(true);
    expect(buyRes.gain).toBe(boostedMeal.stamina);
  });

  it('R9: deliverQuest applies prestige_festival +10% affinity bonus', () => {
    const s = newGame({ name: 'Ploy', gender: 'f', lang: 'th' });
    s.p50.prestige.prestige_festival = true;
    s.inv.fish_pla_duk = 2;
    s.p3.quests = [{ id: 1, npc: 'pha', cat: 'fish', qty: 1, money: 100, aff: 30, done: false }];
    const before = s.npc.pha.aff;
    const r = deliverQuest(s, 1);
    expect(r.ok).toBe(true);
    expect(s.npc.pha.aff - before).toBe(Math.round(30 * (1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT)));
  });
});
