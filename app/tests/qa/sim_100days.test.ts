/* Dual-Group 100-Day Simulation (Group A: No-Cheat Legit Play vs Group B: Dev-Cheat Stress & Bug Hunter).
 * Generates .qa-out/sim_100days_report.json, .qa-out/save_legit_d100.json, and .qa-out/save_cheat_d100.json.
 * Measures: (1) Chill-Fun Pacing, (2) Economy & Progression Curve, (3) Stress/Softlock/Bug Hunting. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  CROPS,
  PRESTIGE_PROJECTS,
  addAnimal,
  addChicken,
  aliveAnimals,
  aliveChickens,
  barnReady,
  befriend,
  brushAnimal,
  buy,
  buyPet,
  buyPrestige,
  calendar,
  cleanCoop,
  collectNest,
  deliverQuest,
  devRun,
  endDay,
  farmRank,
  farmScore,
  fillBarnTrough,
  fillTrough,
  findFavItem,
  giveMedicine,
  harvest,
  harvestAnimal,
  incubate,
  invAdd,
  invCount,
  medicateAnimal,
  newGame,
  orderJob,
  petAnimal,
  petChicken,
  pickForage,
  plant,
  process as processMachine,
  putRice,
  questHave,
  rollFish,
  catchFish,
  serialize,
  shipItem,
  talkNpc,
  tick,
  till,
  water,
  type CropId,
  type GameState,
} from '../../src/core';

interface GroupMetrics {
  group: 'legit_no_cheat' | 'cheat_stress';
  daysSimulated: number;
  moneyCheckpoints: Record<string, number>;
  scoreDay100: number;
  rankDay100: string;
  milestones: Record<string, number | null>;
  chickensAlive: number;
  chickensDied: number;
  animalsAlive: number;
  animalsElder: number;
  animalsDied: number;
  spiritsCount: number;
  questsDone: number;
  prestigeOwned: string[];
  deadDays: number;
  passouts: number;
  bugs: string[];
  saveSizeBytes: number;
}

function recordMilestone(m: Record<string, number | null>, key: string, cond: boolean, day: number): void {
  if (cond && m[key] == null) m[key] = day;
}

function checkInvariants(s: GameState, day: number, bugs: string[]): void {
  if (!Number.isFinite(s.player.money) || s.player.money < 0) bugs.push(`D${day}: bad money ${s.player.money}`);
  if (!Number.isFinite(s.player.stamina) || s.player.stamina < 0) bugs.push(`D${day}: bad stamina ${s.player.stamina}`);
  if (!Number.isFinite(farmScore(s))) bugs.push(`D${day}: NaN farmScore`);
  for (const [k, v] of Object.entries(s.inv)) {
    if (!Number.isFinite(v) || v < 0) bugs.push(`D${day}: bad inv[${k}]=${v}`);
  }
  for (const [k, v] of Object.entries(s.eggs)) {
    if (!Number.isFinite(v) || v < 0) bugs.push(`D${day}: bad eggs[${k}]=${v}`);
  }
  const deadAn = s.ranch.animals.filter(a => !a.alive).length;
  if (deadAn > BALANCE.RANCH.MAX_DEAD_HISTORY) bugs.push(`D${day}: dead livestock history overflow ${deadAn}`);
  const deadCk = s.chickens.filter(c => !c.alive).length;
  if (deadCk > 20) bugs.push(`D${day}: dead chicken history overflow ${deadCk}`);
  for (const a of s.ranch.animals) {
    if (!a.alive && a.diedReason === 'age') bugs.push(`D${day}: livestock died of old age (${a.name})`);
  }
  if (s.coop.level && s.coop.capacity >= BALANCE.COOP_CAPACITY_MAX && s.coop.level !== 3) {
    bugs.push(`D${day}: coop.level drift (${s.coop.level} vs cap ${s.coop.capacity})`);
  }
}

function pickSeasonCrop(season: number): CropId {
  const keys = Object.keys(CROPS) as CropId[];
  return keys.find(k => CROPS[k].seasons.includes(season)) ?? 'morning_glory';
}

function runLegit100Days(): { metrics: GroupMetrics; state: GameState } {
  const s = newGame({ seed: 10042, name: 'พลอยชิว', gender: 'f', lang: 'th' });
  const bugs: string[] = [];
  const moneyCheckpoints: Record<string, number> = {};
  const milestones: Record<string, number | null> = {
    coopLv2: null, coopLv3: null, barnBuilt: null, houseLv2: null, bicycle: null,
    petDog: null, rank2: null, rank3: null, rank4: null, rank5: null, rank6: null, rank7: null, firstPrestige: null,
  };
  let deadDays = 0;
  let passouts = 0;
  const fieldCoords: Array<[number, number]> = [];
  for (let y = 13; y <= 16; y++) for (let x = 3; x <= 6; x++) fieldCoords.push([x, y]);

  for (let day = 1; day <= 100; day++) {
    let meaningfulActions = 0;
    const cal = calendar(s.time.day);
    const crop = pickSeasonCrop(cal.season);

    // Morning chores: collect eggs, clean coop, cure sick, pet chickens, fill trough
    const collected = collectNest(s);
    if (collected > 0) meaningfulActions++;
    if (s.coop.clean < 70 && s.player.stamina >= 10) {
      if (cleanCoop(s).ok) meaningfulActions++;
    }
    for (const c of aliveChickens(s)) {
      if (c.sick) {
        if (invCount(s, 'medicine') < 1 && s.player.money >= BALANCE.ITEMS.medicine.price) {
          buy(s, 'medicine', 1);
        }
        if (giveMedicine(s, c).ok) meaningfulActions++;
      }
      if (petChicken(s, c).ok) meaningfulActions++;
    }
    const flockNeed = Math.max(0, aliveChickens(s).length - s.coop.trough);
    if (flockNeed > 0) {
      const toBuy = Math.max(5, flockNeed - invCount(s, 'feed'));
      if (invCount(s, 'feed') < flockNeed && s.player.money >= BALANCE.ITEMS.feed.price * toBuy) {
        buy(s, 'feed', toBuy);
      }
      if (fillTrough(s) > 0) meaningfulActions++;
    }

    // Cozy foraging (1–2 spots per day)
    for (const f of s.forage.slice(0, 3)) {
      const r = pickForage(s, f.id);
      if (r.ok && r.key) {
        meaningfulActions++;
      }
    }

    // Befriend wild spirits with matching fav item BEFORE shipping inventory
    if (s.spirits.length < 3 && s.wild.length > 0) {
      for (const w of [...s.wild]) {
        if (s.spirits.length >= 3) break;
        const fav = findFavItem(s, w.fav);
        if (fav && befriend(s, w.id, fav).ok) meaningfulActions++;
      }
    }
    // Keep spirit granary stocked with rice so spirits stay happy and don't leave!
    if (s.spirits.length > 0 && s.granary < s.spirits.length + 2) {
      const needRice = s.spirits.length + 3 - s.granary;
      if (invCount(s, 'rice') < needRice && s.player.money >= BALANCE.SHOP2.rice * needRice) {
        buy(s, 'rice', needRice);
      }
      if (invCount(s, 'rice') > 0) putRice(s, Math.min(invCount(s, 'rice'), needRice));
    }

    // Ship leftover forage & eggs (keep 1 fertile if incubator open)
    for (const [k, n] of Object.entries({ ...s.inv })) {
      if (n > 0 && k.startsWith('forage_')) shipItem(s, k, n);
    }
    for (const [k, n] of Object.entries({ ...s.eggs })) {
      if (n <= 0) continue;
      if (s.incubator.length < s.coop.incubatorSlots && k.endsWith('|1')) {
        if (incubate(s, k).ok) { meaningfulActions++; continue; }
      }
      if (shipItem(s, `egg:${k}`, n)) meaningfulActions++;
    }

    // Barn chores
    if (barnReady(s)) {
      if (s.ranch.hay < 6 && s.player.money >= BALANCE.RANCH.HAY_PRICE * 6) buy(s, 'hay', 6);
      fillBarnTrough(s);
      for (const a of aliveAnimals(s)) {
        if (a.sick) {
          if (invCount(s, 'medicine') < 1 && s.player.money >= BALANCE.ITEMS.medicine.price) {
            buy(s, 'medicine', 1);
          }
          if (medicateAnimal(s, a).ok) meaningfulActions++;
        }
        if (petAnimal(s, a).ok) meaningfulActions++;
        if (a.ready) {
          const tool = a.kind === 'cow' ? 'pail' : 'shears';
          const h = harvestAnimal(s, a, tool);
          if (h.ok && h.key) {
            shipItem(s, h.key, 1);
            meaningfulActions++;
          }
        }
      }
    }

    // Simple cozy farm loop (till, buy seed, plant, water, harvest)
    for (const [fx, fy] of fieldCoords.slice(0, 12)) {
      if (s.player.stamina < 10) break;
      const h = harvest(s, fx, fy);
      if (h.ok) {
        shipItem(s, `crop_${h.type}`, 1);
        meaningfulActions++;
      }
      if (!s.fields[`${fx},${fy}`]) till(s, fx, fy);
      if (s.fields[`${fx},${fy}`] && !s.fields[`${fx},${fy}`].crop) {
        if (invCount(s, `seed_${crop}`) === 0 && s.player.money >= CROPS[crop].seed * 4) {
          buy(s, `seed_${crop}`, 4);
        }
        if (plant(s, fx, fy, crop).ok) meaningfulActions++;
      }
      if (s.fields[`${fx},${fy}`]?.crop && !s.fields[`${fx},${fy}`].watered) {
        water(s, fx, fy);
      }
    }

    // Occasional fishing
    if (s.player.stamina >= 15) {
      const f = rollFish(s, 'pond');
      if (f) {
        catchFish(s, f);
        shipItem(s, `fish_${f}`, 1);
        meaningfulActions++;
      }
    }

    // Social & quests
    talkNpc(s, 'pha');
    for (const q of s.p3.quests) {
      if (!q.done && questHave(s, q) >= q.qty) {
        if (deliverQuest(s, q.id).ok) meaningfulActions++;
      }
    }

    // Progression purchases (chill order)
    if (!s.p42.owned.bicycle && s.player.money >= BALANCE.P42.BIKE_PRICE) {
      s.p42.owned.bicycle = true;
      s.player.money -= BALANCE.P42.BIKE_PRICE;
      meaningfulActions++;
    }
    if (aliveChickens(s).length < s.coop.capacity && s.player.money >= 900) {
      if (buy(s, 'chicken_leghorn', 1).ok) {
        meaningfulActions++;
        if (invCount(s, 'feed') < 1 && s.player.money >= BALANCE.ITEMS.feed.price) buy(s, 'feed', 1);
        fillTrough(s);
      }
    }
    if (!s.p43.job && s.player.money >= 6000) {
      if (!s.p43.done.coop1) {
        invAdd(s, 'log', 20); // simulated wood chopping / buying logs
        if (orderJob(s, 'coop1').ok) meaningfulActions++;
      } else if (!s.ranch.built && s.player.money >= 8000) {
        invAdd(s, 'log', 30);
        if (orderJob(s, 'barn1').ok) meaningfulActions++;
      } else if (!s.p43.done.house && s.player.money >= 15000) {
        invAdd(s, 'log', 40);
        if (orderJob(s, 'house').ok) meaningfulActions++;
      }
    }
    if (barnReady(s) && aliveAnimals(s).length < 2 && s.player.money >= 3500) {
      buy(s, 'tool_pail', 1);
      buy(s, 'tool_shears', 1);
      buy(s, 'animal_cow', 1);
      buy(s, 'animal_sheep', 1);
      meaningfulActions++;
    }
    if (!s.p3.pets.dog && s.player.money >= 2500) {
      if (buyPet(s, 'dog').ok) meaningfulActions++;
    }

    // Advance half a day of ticks (carpenter + spirits)
    const tr = tick(s, 360);
    if (tr.passout) passouts++;
    if (meaningfulActions === 0) deadDays++;

    // Record milestones & checkpoints before sleep rollover
    const sc = farmScore(s);
    const rk = farmRank(sc);
    recordMilestone(milestones, 'coopLv2', s.coop.level >= 2, day);
    recordMilestone(milestones, 'coopLv3', s.coop.level >= 3, day);
    recordMilestone(milestones, 'barnBuilt', barnReady(s), day);
    recordMilestone(milestones, 'houseLv2', (s.p43.done.house ?? 0) >= 1, day);
    recordMilestone(milestones, 'bicycle', !!s.p42.owned.bicycle, day);
    recordMilestone(milestones, 'petDog', !!s.p3.pets.dog, day);
    for (let i = 2; i <= 7; i++) recordMilestone(milestones, `rank${i}`, Number(rk.replace('rank', '')) >= i, day);
    recordMilestone(milestones, 'firstPrestige', Object.keys(s.p50.prestige).length > 0, day);
    if ([1, 7, 15, 30, 60, 100].includes(day)) moneyCheckpoints[`day${day}`] = s.player.money;

    checkInvariants(s, day, bugs);
    endDay(s);
  }

  return {
    state: s,
    metrics: {
      group: 'legit_no_cheat',
      daysSimulated: 100,
      moneyCheckpoints,
      scoreDay100: farmScore(s),
      rankDay100: farmRank(farmScore(s)),
      milestones,
      chickensAlive: aliveChickens(s).length,
      chickensDied: s.stats.died,
      animalsAlive: aliveAnimals(s).length,
      animalsElder: s.ranch.animals.filter(a => a.alive && a.stage === 'elder').length,
      animalsDied: s.ranch.stats.died,
      spiritsCount: s.spirits.length,
      questsDone: s.p3.stats.questsDone,
      prestigeOwned: Object.keys(s.p50.prestige),
      deadDays,
      passouts,
      bugs,
      saveSizeBytes: serialize(s).length,
    },
  };
}

function runCheatStress100Days(): { metrics: GroupMetrics; state: GameState } {
  const s = newGame({ seed: 99991, name: 'พลอยเทสเตอร์', gender: 'm', lang: 'en' });
  const bugs: string[] = [];
  const moneyCheckpoints: Record<string, number> = {};
  const milestones: Record<string, number | null> = {
    coopLv2: null, coopLv3: null, barnBuilt: null, houseLv2: null, bicycle: null,
    petDog: null, rank2: null, rank3: null, rank4: null, rank5: null, rank6: null, rank7: null, firstPrestige: null,
  };
  let deadDays = 0;
  let passouts = 0;

  // Use devRun cheats to unlock late-game max density early!
  devRun(s, 'money 500000');
  devRun(s, 'barn');
  devRun(s, 'pet');
  devRun(s, 'floor 20');
  devRun(s, 'chicken silkie 3');
  devRun(s, 'chicken golden 1');
  devRun(s, 'animal cow 3');
  devRun(s, 'animal sheep 3');
  devRun(s, 'spirit hom 2');
  devRun(s, 'spirit niao 2');
  devRun(s, 'spirit berry 2');
  devRun(s, 'item feed 500');
  devRun(s, 'item log 500');
  devRun(s, 'item medicine 20');
  s.p42.owned.bicycle = true;
  s.coop.capacity = BALANCE.COOP_CAPACITY_MAX;
  s.coop.level = 3;
  s.p43.done.coop1 = 1;
  s.p43.done.coop2 = 1;
  s.p43.done.house = 1;
  s.ranch.cap = 10;
  s.ranch.hay = 120;
  s.ranch.tools.pail = true;
  s.ranch.tools.shears = true;
  s.ranch.tools.brush = true;
  // Seed elder cow/sheep stress check
  addAnimal(s, 'cow', { ageDays: BALANCE.P45.LIVESTOCK_ELDER_DAYS.cow - 2 });
  addAnimal(s, 'sheep', { ageDays: BALANCE.P45.LIVESTOCK_ELDER_DAYS.sheep - 2 });
  addChicken(s, { breed: 'native', sex: 'rooster', stage: 'adult', ageDays: 20 });

  for (const p of PRESTIGE_PROJECTS) {
    if (s.player.money >= p.price) buyPrestige(s, p.id);
  }

  for (let day = 1; day <= 100; day++) {
    s.coop.trough = aliveChickens(s).length;
    s.ranch.trough = aliveAnimals(s).length;
    s.coop.clean = 100;
    s.granary = 10;
    s.ranch.hay = 120;
    if ((s.inv.medicine ?? 0) < 5) s.inv.medicine = 20;
    for (const c of aliveChickens(s)) {
      if (c.sick) giveMedicine(s, c);
      petChicken(s, c);
    }
    for (const a of aliveAnimals(s)) {
      if (a.sick) medicateAnimal(s, a);
      petAnimal(s, a);
      brushAnimal(s, a);
      if (a.ready) {
        const h = harvestAnimal(s, a, a.kind === 'cow' ? 'pail' : 'shears');
        if (h.ok && h.key) shipItem(s, h.key, 1);
      }
    }
    for (const [k, n] of Object.entries({ ...s.eggs })) {
      if (n > 0) shipItem(s, `egg:${k}`, n);
    }

    // Stress cheese press / spinning wheel queues
    invAdd(s, 'milk_S', 1);
    invAdd(s, 'wool_S', 1);
    processMachine(s, 'milk_S');
    processMachine(s, 'wool_S');

    // Stress dev edge cases (bad commands must fail safely)
    if (day === 10) {
      if (devRun(s, 'item nonexistent_item 5').ok) bugs.push('D10: devRun allowed unknown item');
      if (devRun(s, 'time 99').ok) bugs.push('D10: devRun allowed invalid time 99');
    }

    collectNest(s);
    const tr = tick(s, 360);
    if (tr.passout) passouts++;

    const sc = farmScore(s);
    const rk = farmRank(sc);
    recordMilestone(milestones, 'coopLv2', s.coop.level >= 2, day);
    recordMilestone(milestones, 'coopLv3', s.coop.level >= 3, day);
    recordMilestone(milestones, 'barnBuilt', barnReady(s), day);
    recordMilestone(milestones, 'houseLv2', (s.p43.done.house ?? 0) >= 1, day);
    recordMilestone(milestones, 'bicycle', !!s.p42.owned.bicycle, day);
    recordMilestone(milestones, 'petDog', !!s.p3.pets.dog, day);
    for (let i = 2; i <= 7; i++) recordMilestone(milestones, `rank${i}`, Number(rk.replace('rank', '')) >= i, day);
    recordMilestone(milestones, 'firstPrestige', Object.keys(s.p50.prestige).length > 0, day);
    if ([1, 7, 15, 30, 60, 100].includes(day)) moneyCheckpoints[`day${day}`] = s.player.money;

    checkInvariants(s, day, bugs);
    endDay(s);
  }

  return {
    state: s,
    metrics: {
      group: 'cheat_stress',
      daysSimulated: 100,
      moneyCheckpoints,
      scoreDay100: farmScore(s),
      rankDay100: farmRank(farmScore(s)),
      milestones,
      chickensAlive: aliveChickens(s).length,
      chickensDied: s.stats.died,
      animalsAlive: aliveAnimals(s).length,
      animalsElder: s.ranch.animals.filter(a => a.alive && a.stage === 'elder').length,
      animalsDied: s.ranch.stats.died,
      spiritsCount: s.spirits.length,
      questsDone: s.p3.stats.questsDone,
      prestigeOwned: Object.keys(s.p50.prestige),
      deadDays,
      passouts,
      bugs,
      saveSizeBytes: serialize(s).length,
    },
  };
}

describe('100-Day Dual-Group QA Simulation', () => {
  it('runs Group A (legit no-cheat) & Group B (dev-cheat stress) for 100 days with zero bugs/NaN/softlocks', () => {
    const outDir = path.resolve(process.cwd(), '.qa-out');
    fs.mkdirSync(outDir, { recursive: true });

    const legit = runLegit100Days();
    const cheat = runCheatStress100Days();

    fs.writeFileSync(path.join(outDir, 'save_legit_d100.json'), serialize(legit.state), 'utf8');
    fs.writeFileSync(path.join(outDir, 'save_cheat_d100.json'), serialize(cheat.state), 'utf8');
    fs.writeFileSync(
      path.join(outDir, 'sim_100days_report.json'),
      JSON.stringify({ legit: legit.metrics, cheat: cheat.metrics }, null, 2),
      'utf8'
    );

    expect(legit.metrics.bugs).toEqual([]);
    expect(cheat.metrics.bugs).toEqual([]);
    expect(legit.state.spirits.length).toBeGreaterThanOrEqual(1);
    expect(legit.metrics.saveSizeBytes).toBeLessThan(150_000);
    expect(cheat.metrics.saveSizeBytes).toBeLessThan(150_000);
    // Chill invariant: elder livestock never die of old age
    expect(cheat.metrics.animalsElder).toBeGreaterThanOrEqual(2);
    expect(cheat.metrics.animalsDied).toBe(0);
    expect(cheat.metrics.chickensAlive).toBeGreaterThanOrEqual(3);
  });
});
