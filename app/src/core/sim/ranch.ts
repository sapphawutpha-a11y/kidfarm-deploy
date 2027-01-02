/* Barn & livestock (cows & sheep) simulation.
 * Fixes Phase 4.36 bugs:
 *   #8  SINGLE gradeFor() incorporating animal.gradeBonus (used by BOTH endDayRanch and harvestAnimal!)
 *   #9  Chill aging: cows/sheep enter 'elder' at LIVESTOCK_ELDER_DAYS, NEVER die of old age
 *   #22 Dead livestock pruned to MAX_DEAD_HISTORY (20), matching chickens. */
import { BALANCE, PASTURE2 } from '../config/balance';
import { GRADES, LIVESTOCK } from '../data/animals';
import { getAnimalNames } from '../../i18n';
import type { Grade, LivestockKind, WeatherType } from '../types/data';
import type { ActionResult, CalendarDate, DayReportEntry, GameState, LivestockAnimal, MachineQueueEntry } from '../types/state';
import { isBadWeather, luckOf } from './calendar';
import { consumeItem, grantItem, invTake } from './inventory';
import { rand } from './rng';
import { clamp, isStarred } from './validators';

export function barnReady(s: GameState): boolean {
  return s.ranch.built && s.time.day >= s.ranch.buildDay;
}

export function aliveAnimals(s: GameState): LivestockAnimal[] {
  return s.ranch.animals.filter(a => a.alive);
}

export function barnFull(s: GameState): boolean {
  const alive = aliveAnimals(s);
  return alive.length + alive.filter(a => a.pregnant > 0).length >= s.ranch.cap;
}

export function animalHearts(a: LivestockAnimal): number {
  return Math.floor(clamp(a.aff, 0, 1000) / 100);
}

/** Resale value for cows & sheep (prevents permanent barn lock under K8 immortality). */
export function animalSellPrice(a: LivestockAnimal): number {
  const base = LIVESTOCK[a.kind].price;
  const heartMult = 0.5 + animalHearts(a) * 0.05; // 50% at 0 hearts -> 100% at 10 hearts
  const stageMult = a.stage === 'baby' ? 0.6 : a.stage === 'elder' ? 0.75 : 1;
  const healthMult = a.sick ? 0.5 : 1;
  return Math.max(Math.round(base * 0.25), Math.round(base * heartMult * stageMult * healthMult));
}

export function renameAnimal(s: GameState, animalId: string, rawName: string): ActionResult {
  const a = s.ranch.animals.find(x => x.id === animalId && x.alive);
  if (!a) return { ok: false, reason: 'none' };
  const clean = rawName.trim().slice(0, 16);
  if (!clean) return { ok: false, reason: 'empty' };
  a.name = clean;
  return { ok: true, name: clean };
}

export function sellAnimal(s: GameState, animalId: string): ActionResult {
  const idx = s.ranch.animals.findIndex(x => x.id === animalId && x.alive);
  if (idx < 0) return { ok: false, reason: 'none' };
  const a = s.ranch.animals[idx];
  const price = animalSellPrice(a);
  s.ranch.animals.splice(idx, 1);
  s.player.money += price;
  s.stats.moneyEarned += price;
  return { ok: true, price, name: a.name };
}

/** Single unified grade function including contest gradeBonus (Bug #8 fix). */
export function gradeFor(s: GameState, a: LivestockAnimal, luck?: number): Grade {
  const h = animalHearts(a);
  const L = luck ?? luckOf(s);
  let idx = h >= 8 && a.health >= 80 ? 3 : h >= 5 ? 2 : h >= 2 ? 1 : 0;
  if (L > 0 && idx < 3 && rand(s) < 0.05 * L) idx++;
  // R9B-P1-01: brushing grants a slight bonus chance for higher-grade milk/wool
  if (a.brushedToday && idx < 3 && rand(s) < 0.15) idx++;
  idx = Math.min(3, idx + (a.gradeBonus ?? 0));
  return GRADES[idx];
}

export function addAnimal(
  s: GameState,
  kind: LivestockKind,
  opts?: Partial<Omit<LivestockAnimal, 'id' | 'kind'>>
): LivestockAnimal {
  const r = s.ranch;
  const names = getAnimalNames(s.lang);
  const used = new Set(r.animals.map(a => a.name));
  const name = opts?.name ?? names.find(n => !used.has(n)) ?? `${names[0]}${r.nextId}`;
  const a: LivestockAnimal = {
    id: `a${r.nextId++}`,
    kind,
    name,
    stage: opts?.stage ?? 'adult',
    ageDays: opts?.ageDays ?? 30,
    aff: opts?.aff ?? 0,
    health: opts?.health ?? 100,
    sick: opts?.sick ?? false,
    alive: true,
    diedReason: null,
    ready: opts?.ready ?? false,
    readyGrade: opts?.readyGrade ?? null,
    woolDays: opts?.woolDays ?? (kind === 'sheep' && (opts?.stage ?? 'adult') === 'adult' ? 2 : 0),
    pregnant: opts?.pregnant ?? 0,
    pettedToday: false,
    brushedToday: false,
    fedToday: opts?.fedToday ?? true,
    grazedToday: false,
    place: opts?.place ?? 'barn',
    gradeBonus: opts?.gradeBonus ?? 0,
  };
  r.animals.push(a);
  return a;
}

/** Keeps dead livestock history capped at MAX_DEAD_HISTORY (Bug #22 fix). */
export function pruneDeadAnimals(s: GameState): void {
  const maxDead = BALANCE.RANCH.MAX_DEAD_HISTORY;
  const dead = s.ranch.animals.filter(a => !a.alive);
  if (dead.length > maxDead) {
    const drop = new Set(dead.slice(0, dead.length - maxDead));
    s.ranch.animals = s.ranch.animals.filter(a => !drop.has(a));
  }
}

export function pastureKeys(): string[] {
  const out: string[] = [];
  for (let y = PASTURE2.y0; y <= PASTURE2.y1; y++) {
    for (let x = PASTURE2.x0; x <= PASTURE2.x1; x++) out.push(`${x},${y}`);
  }
  return out;
}

export function isPasture(x: number, y: number): boolean {
  return x >= PASTURE2.x0 && x <= PASTURE2.x1 && y >= PASTURE2.y0 && y <= PASTURE2.y1;
}

export function pastureTile(s: GameState, x: number, y: number) {
  return s.ranch.pasture[`${x},${y}`] ?? null;
}

export function plantGrass(s: GameState, x: number, y: number): ActionResult {
  if (!isPasture(x, y)) return { ok: false, reason: 'cant_here' };
  const k = `${x},${y}`;
  if (s.ranch.pasture[k]) return { ok: false, reason: 'occupied' };
  const took = consumeItem(s, 'grass_seed', 1);
  if (!took.ok) return { ok: false, reason: took.reason === 'starred' ? 'starred' : 'noSeed' };
  s.ranch.pasture[k] = { stage: 0, planted: true };
  return { ok: true };
}

export function cutGrass(s: GameState, x: number, y: number): ActionResult {
  const k = `${x},${y}`;
  const g = s.ranch.pasture[k];
  if (!g || g.stage < 2) return { ok: false, reason: 'notReady' };
  if (s.ranch.hay >= BALANCE.RANCH.HAY_SILO_MAX) return { ok: false, reason: 'siloFull' };
  s.ranch.hay++;
  if (g.planted) g.stage = 1;
  else delete s.ranch.pasture[k];
  return { ok: true, hay: s.ranch.hay };
}

export function tallGrass(s: GameState): string[] {
  return Object.entries(s.ranch.pasture)
    .filter(([, g]) => g.stage >= 2)
    .map(([k]) => k);
}

export function fillBarnTrough(s: GameState): number {
  const r = s.ranch;
  const need = Math.max(0, aliveAnimals(s).length - r.trough);
  const n = Math.min(need, r.hay);
  r.trough += n;
  r.hay -= n;
  return n;
}

export function petAnimal(s: GameState, a: LivestockAnimal): ActionResult {
  if (!a.alive || a.pettedToday) return { ok: false, reason: 'already' };
  a.pettedToday = true;
  const R = BALANCE.RANCH;
  a.aff = clamp(a.aff + Math.round(R.AFF.PET * LIVESTOCK[a.kind].love), 0, 1000);
  return { ok: true };
}

export function brushAnimal(s: GameState, a: LivestockAnimal): ActionResult {
  if (!s.ranch.tools.brush) return { ok: false, reason: 'noBrush' };
  if (!a.alive || a.brushedToday) return { ok: false, reason: 'already' };
  a.brushedToday = true;
  const R = BALANCE.RANCH;
  a.aff = clamp(a.aff + Math.round(R.AFF.BRUSH * LIVESTOCK[a.kind].love), 0, 1000);
  return { ok: true };
}

export function medicateAnimal(s: GameState, a: LivestockAnimal): ActionResult {
  if (!a.alive || !a.sick) return { ok: false, reason: 'notSick' };
  if (isStarred(s, 'medicine')) return { ok: false, reason: 'starred' };
  if ((s.inv.medicine ?? 0) < 1) return { ok: false, reason: 'noMedicine' };
  s.inv.medicine--;
  if (s.inv.medicine <= 0) delete s.inv.medicine;
  a.sick = false;
  return { ok: true };
}

export function harvestAnimal(s: GameState, a: LivestockAnimal, tool: 'pail' | 'shears'): ActionResult {
  const r = s.ranch;
  const d = LIVESTOCK[a.kind];
  const need = a.kind === 'cow' ? 'pail' : 'shears';
  if (tool !== need) return { ok: false, reason: 'wrongTool', need };
  if (!r.tools[need]) return { ok: false, reason: 'noTool', need };
  if (!a.alive || !a.ready) return { ok: false, reason: 'notReady' };
  if (a.sick) return { ok: false, reason: 'sick' };
  const g = a.readyGrade ?? gradeFor(s, a);
  const key = `${d.product}_${g}`;
  const res = grantItem(s, key, 1);
  if (!res.ok) return { ok: false, reason: 'bagFull' };
  a.ready = false;
  a.readyGrade = null;
  if (a.kind === 'sheep') a.woolDays = 0;
  a.aff = clamp(a.aff + 5, 0, 1000);
  r.stats[d.product]++;
  recordRanchCollection(s, key);
  return { ok: true, key, where: res.where };
}

export function breed(s: GameState, a: LivestockAnimal): ActionResult {
  if (!a.alive) return { ok: false, reason: 'none' };
  if (a.sick) return { ok: false, reason: 'sick' };
  if (a.stage === 'elder') return { ok: false, reason: 'elder' };
  if (a.stage !== 'adult') return { ok: false, reason: 'young' };
  if (a.pregnant > 0) return { ok: false, reason: 'pregnant' };
  if (animalHearts(a) < BALANCE.RANCH.BREED_MIN_HEARTS) return { ok: false, reason: 'hearts' };
  if (barnFull(s)) return { ok: false, reason: 'barnFull' };
  const took = consumeItem(s, 'breed_kit', 1);
  if (!took.ok) return { ok: false, reason: took.reason === 'starred' ? 'starred' : 'noKit' };
  a.pregnant = BALANCE.RANCH.PREG_DAYS;
  return { ok: true, days: BALANCE.RANCH.PREG_DAYS };
}

export type MachineKind = 'press' | 'wheel';

export interface CollectMachineResult {
  ok: boolean;
  collected: string[];
  remaining: number;
  bagFull: boolean;
}

export function machineFor(key: string): MachineKind | null {
  if (typeof key !== 'string') return null;
  if (/^milk_[CBAS]$/.test(key)) return 'press';
  if (/^wool_[CBAS]$/.test(key)) return 'wheel';
  return null;
}

export function outputOf(key: string): string {
  const prefix = key.startsWith('milk_') ? 'cheese_' : 'yarn_';
  const rawG = key.split('_')[1] ?? 'C';
  const grade = (GRADES as readonly string[]).includes(rawG) ? rawG : 'C';
  return `${prefix}${grade}`;
}

/** Finished machine outputs waiting on the machine for the player to collect (days <= 0). */
export function readyMachineItems(s: GameState, m: MachineKind): MachineQueueEntry[] {
  return s.ranch[m].filter(q => machineFor(q.key) === m && Number.isFinite(q.days) && q.days <= 0);
}

/** In-progress machine queue entries still processing overnight (days > 0). */
export function processingMachineItems(s: GameState, m: MachineKind): MachineQueueEntry[] {
  return s.ranch[m].filter(q => machineFor(q.key) === m && Number.isFinite(q.days) && q.days > 0);
}

export function process(s: GameState, key: string): ActionResult {
  const m = machineFor(key);
  if (!m) return { ok: false, reason: 'cant' };
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  const q = s.ranch[m];
  if (q.length >= BALANCE.RANCH.MACHINE_QUEUE) return { ok: false, reason: 'full' };
  if (!invTake(s, key, 1)) return { ok: false, reason: 'none' };
  q.push({ key, days: BALANCE.RANCH.PROCESS_DAYS });
  return { ok: true, machine: m, days: BALANCE.RANCH.PROCESS_DAYS };
}

/**
 * Manually collects all finished (days <= 0) processed items from a barn machine.
 * Items that cannot fit in the bag remain safely on the machine until space is freed.
 */
export function collectMachine(s: GameState, m: MachineKind): CollectMachineResult {
  const collected: string[] = [];
  const nextQueue: MachineQueueEntry[] = [];
  let bagFull = false;

  for (const q of s.ranch[m]) {
    if (!q || machineFor(q.key) !== m || !Number.isFinite(q.days)) continue;
    if (q.days > 0) {
      nextQueue.push(q);
      continue;
    }
    const out = outputOf(q.key);
    const res = grantItem(s, out, 1);
    if (res.ok) {
      recordRanchCollection(s, out);
      collected.push(out);
    } else {
      bagFull = true;
      nextQueue.push(q);
    }
  }

  s.ranch[m] = nextQueue;
  const remaining = nextQueue.filter(q => q.days <= 0).length;
  return { ok: collected.length > 0, collected, remaining, bagFull };
}

function recordRanchCollection(s: GameState, rawKey: string): void {
  const k = /^(cheese|yarn)_/.test(rawKey) ? rawKey.split('_')[0] : rawKey;
  const prev = s.collection.discovered[k];
  if (!prev) s.collection.discovered[k] = { count: 1, firstDay: s.time.day };
  else prev.count += 1;
}

export function endDayRanch(
  s: GameState,
  report: DayReportEntry[],
  cal: CalendarDate,
  today: WeatherType,
  pre: { L: number; mult: number }
): void {
  const r = s.ranch;
  if (!r.built) return;
  const R = BALANCE.RANCH;
  const winter = cal.season === 3;
  const bad = isBadWeather(today);

  if (!winter) {
    for (const g of Object.values(r.pasture)) if (g.stage < 2) g.stage = (g.stage + 1) as 0 | 1 | 2;
    for (const k of pastureKeys()) {
      if (!r.pasture[k] && rand(s) < R.GRASS_WILD_CHANCE) r.pasture[k] = { stage: 1, planted: false };
    }
  }

  if (!barnReady(s)) return;
  if (!r.builtNotified) {
    r.builtNotified = true;
    report.push({ key: 'rpt_barn_built', p: {} });
  }

  const grass = tallGrass(s);
  let trough = r.trough;
  let products = 0;
  const born: LivestockAnimal[] = [];
  let diedAny = false;

  for (const a of r.animals) {
    if (!a.alive) continue;
    const d = LIVESTOCK[a.kind];
    const outside = r.doorOpen;
    const outsideBad = outside && bad;
    let fed = false;
    let grazed = false;

    if (outside && !winter && !bad && grass.length) {
      const k = grass.pop()!;
      const g = r.pasture[k];
      if (g?.planted) g.stage = 1;
      else delete r.pasture[k];
      fed = true;
      grazed = true;
    } else if (trough > 0) {
      trough--;
      fed = true;
    }

    a.fedToday = fed;
    a.grazedToday = grazed;
    if (fed) {
      a.health += R.HEALTH.FED;
      a.aff += R.AFF.FED * d.love;
    } else {
      a.health += R.HEALTH.UNFED;
      a.aff += R.AFF.UNFED;
    }
    if (grazed) a.aff += R.AFF.GRAZE * d.love;
    if (outsideBad) {
      a.health += R.HEALTH.BAD_WEATHER_OUT;
      a.aff += R.AFF.BAD_WEATHER_OUT;
    }
    if (a.sick) {
      a.health += R.HEALTH.SICK;
      a.aff += R.AFF.SICK;
    }
    a.health = clamp(Math.round(a.health), 0, 100);
    a.aff = clamp(Math.round(a.aff), 0, 1000);

    if (!a.sick) {
      const p =
        d.sick *
        (a.health < 50 ? 2 : 1) *
        (winter ? 1.5 : 1) *
        (outsideBad ? 2 : 1) *
        (fed ? 1 : 2) *
        (a.brushedToday ? 0.5 : 1) *
        pre.mult;
      if (rand(s) < p) {
        a.sick = true;
        report.push({ key: 'rpt_animal_sick', p: { name: a.name } });
      }
    }

    a.ageDays++;
    if (a.stage === 'baby' && a.ageDays >= R.BABY_DAYS) {
      a.stage = 'adult';
      report.push({ key: 'rpt_animal_grown', p: { name: a.name } });
    }
    // Chill aging (#9): enter elder stage, never die of old age!
    const elderDay = BALANCE.P45.LIVESTOCK_ELDER_DAYS[a.kind];
    if (a.stage === 'adult' && a.ageDays >= elderDay) {
      a.stage = 'elder';
      report.push({ key: 'rpt_animal_elder', p: { name: a.name } });
    }

    // Only dies if neglected/sick until health hits 0
    if (a.health <= 0) {
      a.alive = false;
      a.diedReason = 'neglect';
      r.stats.died++;
      diedAny = true;
      report.push({ key: 'rpt_animal_died', p: { name: a.name } });
      continue;
    }

    if (!fed) report.push({ key: 'rpt_animal_hungry', p: { name: a.name } });
    const wasPregnant = a.pregnant > 0;
    if (wasPregnant) {
      a.pregnant--;
      if (a.pregnant === 0) born.push(a);
    }

    const productive =
      (a.stage === 'adult' || a.stage === 'elder') &&
      fed &&
      !a.sick &&
      a.health >= 30 &&
      !wasPregnant &&
      (a.stage !== 'elder' || rand(s) < BALANCE.P45.ELDER_YIELD_CHANCE);

    if (a.kind === 'cow') {
      if (productive && !a.ready) {
        a.ready = true;
        a.readyGrade = gradeFor(s, a, pre.L); // Bug #8 fix!
        products++;
      } else if (!a.ready) {
        a.readyGrade = null;
      }
    } else {
      if (productive) {
        a.woolDays = Math.min(d.every, (a.woolDays || 0) + 1);
        if (a.woolDays >= d.every && !a.ready) {
          a.ready = true;
          a.readyGrade = gradeFor(s, a, pre.L); // Bug #8 + R6-A07-05 fix!
          products++;
        }
      }
    }
    a.pettedToday = false;
    a.brushedToday = false;
  }

  r.trough = trough;
  if (diedAny) pruneDeadAnimals(s);

  for (const mom of born) {
    if (aliveAnimals(s).length >= r.cap) {
      mom.pregnant = 1; // Delay birth until barn has space rather than exceeding r.cap
      continue;
    }
    const baby = addAnimal(s, mom.kind, { stage: 'baby', ageDays: 0, aff: 200, place: 'barn', gradeBonus: mom.gradeBonus ?? 0 });
    r.stats.born++;
    report.push({ key: 'rpt_animal_born', p: { name: mom.name, baby: baby.name } });
  }
  if (products) report.push({ key: 'rpt_animal_ready', p: { n: products } });

  // Finished goods stay on the machine (days = 0) until the player manually collects them.
  for (const m of ['press', 'wheel'] as const) {
    const cleanQ: MachineQueueEntry[] = [];
    for (const q of r[m]) {
      if (!q || machineFor(q.key) !== m || !Number.isFinite(q.days)) continue;
      if (q.days > 0) {
        q.days--;
        if (q.days <= 0) {
          q.days = 0;
          report.push({ key: 'rpt_machine_done', p: { item: outputOf(q.key) } });
        }
      }
      cleanQ.push(q);
    }
    r[m] = cleanQ;
  }
}
