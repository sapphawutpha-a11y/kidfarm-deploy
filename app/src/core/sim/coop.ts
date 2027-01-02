/* Chicken coop logic: chickens, feeding, petting, carrying, incubating, coop level, festival.
 * Fixes Phase 4.36 bugs: #11 (s.coop.level written on upgrades), #24 (auto-fill/warn when buying chicken after fillTrough). */
import { BALANCE } from '../config/balance';
import { AFF, BREEDS, CHICKEN_NAMES, GRADES } from '../data/animals';
import type { BreedId, Grade, PetKind } from '../types/data';
import type { ActionResult, Chicken, GameState, LivestockAnimal } from '../types/state';
import { isChickenFestDay, isFestivalDay, calendar, useStamina } from './calendar';
import { eggKey, grantItem, invCount, parseEggKey, takeEgg } from './inventory';
import { rand } from './rng';
import { clamp, isStarred } from './validators';

export function aliveChickens(s: GameState): Chicken[] {
  return s.chickens.filter(c => c.alive);
}

export function hearts(entity: { aff: number }): number {
  return Math.floor(clamp(entity.aff, 0, 1000) / 100);
}

export function chickenStatus(c: Chicken): 'dead' | 'sick' | 'weak' | 'ok' {
  if (!c.alive) return 'dead';
  if (c.sick) return 'sick';
  if (c.health < 50) return 'weak';
  return 'ok';
}

export function coopFull(s: GameState): boolean {
  return aliveChickens(s).length >= s.coop.capacity;
}

export function isOutside(s: GameState, c: Chicken): boolean {
  return c.place === 'out' || (c.place === 'coop' && s.coop.doorOpen);
}

export function syncCoopLevel(s: GameState): 1 | 2 | 3 {
  if (s.coop.capacity >= BALANCE.COOP_CAPACITY_MAX) s.coop.level = 3;
  else if (s.coop.capacity >= BALANCE.COOP_CAPACITY_UPGRADED) s.coop.level = 2;
  else s.coop.level = 1;
  return s.coop.level;
}

export function pickChickenName(s: GameState): string {
  const used = new Set(s.chickens.map(c => c.name));
  const list = CHICKEN_NAMES[s.lang] ?? CHICKEN_NAMES.th;
  for (const n of list) if (!used.has(n)) return n;
  return `${list[Math.floor(rand(s) * list.length)]} ${s.nextChickenId}`;
}

export function addChicken(
  s: GameState,
  opts: Partial<Pick<Chicken, 'sex' | 'stage' | 'ageDays' | 'aff' | 'name'>> & { breed: BreedId }
): Chicken {
  const b = BREEDS[opts.breed];
  const ch: Chicken = {
    id: s.nextChickenId++,
    name: opts.name ?? pickChickenName(s),
    breed: opts.breed,
    sex: opts.sex ?? 'hen',
    stage: opts.stage ?? 'chick',
    ageDays: opts.ageDays ?? 0,
    lifespan: Math.round(b.life * (0.9 + rand(s) * 0.2)),
    aff: opts.aff ?? 0,
    health: 100,
    sick: false,
    pettedToday: false,
    fedToday: false,
    layCooldown: 0,
    alive: true,
    diedReason: null,
    place: 'coop',
    px: null,
    py: null,
    carriedToday: false,
  };
  s.chickens.push(ch);
  return ch;
}

export function killChicken(s: GameState, c: Chicken, reason: 'neglect' | 'age'): void {
  c.alive = false;
  c.diedReason = reason;
  s.stats.died++;
  const dead = s.chickens.filter(x => !x.alive);
  if (dead.length > 20) {
    const drop = new Set(dead.slice(0, dead.length - 20));
    s.chickens = s.chickens.filter(x => !drop.has(x));
  }
}

export function growthStage(c: Chicken): 'chick' | 'young' | 'adult' {
  if (c.stage !== 'chick') return 'adult';
  return (c.ageDays || 0) >= BALANCE.P34.YOUNG_FROM_DAY ? 'young' : 'chick';
}

export function petChicken(s: GameState, c: Chicken): ActionResult {
  if (!c.alive || c.pettedToday) return { ok: false, reason: 'already' };
  const alreadyLoved = !!c.carriedToday;
  c.pettedToday = true;
  if (!alreadyLoved) {
    c.aff = clamp(c.aff + Math.round(AFF.PET * BREEDS[c.breed].love), 0, 1000);
  }
  return { ok: true };
}

export function giveMedicine(s: GameState, c: Chicken): ActionResult {
  if (!c.alive || !c.sick) return { ok: false, reason: 'notSick' };
  if (isStarred(s, 'medicine')) return { ok: false, reason: 'starred' };
  if ((s.inv.medicine ?? 0) < 1) return { ok: false, reason: 'noMedicine' };
  s.inv.medicine--;
  if (s.inv.medicine <= 0) delete s.inv.medicine;
  c.sick = false;
  return { ok: true };
}

/** Total usable chicken feed across the coop feed silo and legacy bag stack (respecting star-lock on bag feed). */
export function totalFeed(s: GameState): number {
  const bag = isStarred(s, 'feed') ? 0 : (s.inv.feed ?? 0);
  return (s.coop.feedSilo ?? 0) + bag;
}

/** Consumes up to qty chicken feed from coop.feedSilo first, then legacy s.inv.feed (if unstarred). */
export function consumeFeed(s: GameState, qty: number): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  const want = Math.max(0, Math.floor(qty));
  if (want <= 0) return 0;
  let took = 0;
  const fromSilo = Math.min(want, s.coop.feedSilo ?? 0);
  if (fromSilo > 0) {
    s.coop.feedSilo = (s.coop.feedSilo ?? 0) - fromSilo;
    took += fromSilo;
  }
  const rem = want - took;
  if (rem > 0 && !isStarred(s, 'feed') && (s.inv.feed ?? 0) > 0) {
    const fromBag = Math.min(rem, s.inv.feed ?? 0);
    s.inv.feed = (s.inv.feed ?? 0) - fromBag;
    if (s.inv.feed <= 0) delete s.inv.feed;
    took += fromBag;
  }
  return took;
}

export function fillTrough(s: GameState): number {
  const need = Math.max(0, aliveChickens(s).length - s.coop.trough);
  if (need <= 0) return 0;
  const n = consumeFeed(s, need);
  s.coop.trough += n;
  return n;
}

export function cleanCoop(s: GameState): ActionResult {
  if (s.coop.clean >= 100) return { ok: false, reason: 'clean' };
  if (!useStamina(s, 'broom')) return { ok: false, reason: 'tired' };
  s.coop.clean = clamp(s.coop.clean + BALANCE.BROOM_CLEAN, 0, 100);
  return { ok: true };
}

export function recordEggCollection(s: GameState, grade: Grade, breed: BreedId): void {
  const key = breed === 'golden' ? 'eggG' : `egg${grade}`;
  const prev = s.collection.discovered[key];
  if (!prev) s.collection.discovered[key] = { count: 1, firstDay: s.time.day };
  else prev.count += 1;
}

export function collectNest(s: GameState): number {
  let collected = 0;
  const remaining = [];
  for (const e of s.nest) {
    const key = `egg:${eggKey(e.breed, e.grade, e.fertile)}`;
    const res = grantItem(s, key, 1);
    if (!res.ok) {
      remaining.push(e);
      continue;
    }
    collected++;
    s.stats.eggsCollected++;
    const gi = GRADES.indexOf(e.grade);
    if (gi > s.stats.bestGrade) s.stats.bestGrade = gi;
    if (e.grade === 'S') s.stats.sGrade++;
    recordEggCollection(s, e.grade, e.breed);
  }
  s.nest = remaining;
  return collected;
}

export function incubate(s: GameState, k: string): ActionResult {
  if (s.incubator.length >= s.coop.incubatorSlots) return { ok: false, reason: 'full' };
  if (k === 'golden_egg') {
    if (isStarred(s, 'golden_egg')) return { ok: false, reason: 'starred' };
    if ((s.inv.golden_egg ?? 0) < 1) return { ok: false, reason: 'none' };
    s.inv.golden_egg--;
    if (s.inv.golden_egg <= 0) delete s.inv.golden_egg;
    s.incubator.push({ breed: 'golden', grade: 'S', golden: true, daysLeft: BALANCE.INCUBATE_DAYS });
    return { ok: true };
  }
  if (isStarred(s, `egg:${k}`)) return { ok: false, reason: 'starred' };
  const e = parseEggKey(k);
  if (!e) return { ok: false, reason: 'none' };
  if (!e.fertile) return { ok: false, reason: 'notFertile' };
  if (!takeEgg(s, k)) return { ok: false, reason: 'none' };
  s.incubator.push({ breed: e.breed, grade: e.grade, golden: e.breed === 'golden', daysLeft: BALANCE.INCUBATE_DAYS });
  return { ok: true };
}

export function carriedChicken(s: GameState): Chicken | null {
  if (!s.player.carrying) return null;
  return s.chickens.find(c => c.id === s.player.carrying && c.alive) ?? null;
}

export function pickUp(s: GameState, c: Chicken | null): ActionResult {
  if (!c || !c.alive || s.player.carrying || s.player.carryingPet) return { ok: false, reason: 'busy' };
  s.player.carrying = c.id;
  let hug = false;
  if (!c.carriedToday) {
    const alreadyLoved = !!c.pettedToday;
    c.carriedToday = true;
    hug = true;
    if (!alreadyLoved) {
      c.aff = clamp(c.aff + Math.round(AFF.PET * BREEDS[c.breed].love), 0, 1000);
    }
  }
  return { ok: true, hug };
}

export function putDown(s: GameState, place: 'coop' | 'out', px: number | null = null, py: number | null = null): ActionResult {
  const c = carriedChicken(s);
  if (!c) {
    s.player.carrying = null;
    return { ok: false };
  }
  c.place = place;
  c.px = px;
  c.py = py;
  s.player.carrying = null;
  return { ok: true, c };
}

export function chickenPrice(c: Chicken): number {
  const breedBase = BREEDS[c.breed].price || 5000;
  const base = c.sex === 'rooster' ? Math.max(BALANCE.ROOSTER_PRICE, Math.round(breedBase * 0.8)) : breedBase;
  const mult = c.stage === 'chick' ? 0.3 : c.stage === 'elder' ? 0.25 : 0.5;
  return Math.round(base * mult * (1 + hearts(c) / 10));
}

export function sellCarried(s: GameState): ActionResult {
  const c = carriedChicken(s);
  if (!c) return { ok: false };
  const price = chickenPrice(c);
  s.chickens = s.chickens.filter(x => x.id !== c.id);
  s.player.carrying = null;
  s.player.money += price;
  s.stats.moneyEarned += price;
  s.stats.chickensSold++;
  return { ok: true, price, name: c.name };
}

export function enterFestival(s: GameState, eggK: string): ActionResult {
  if (!isFestivalDay(s)) return { ok: false, reason: 'notToday' };
  if (isStarred(s, `egg:${eggK}`)) return { ok: false, reason: 'starred' };
  const y = calendar(s.time.day).year;
  if (s.story.yearEval[`fest${y}`]) return { ok: false, reason: 'already' };
  const e = parseEggKey(eggK);
  if (!e || invCount(s, `egg:${eggK}`) < 1) return { ok: false, reason: 'none' };
  // R9-P2-12: 1 attempt per festival day (still return non-S egg on loss)
  s.story.yearEval[`fest${y}`] = true;
  if (e.grade === 'S') {
    takeEgg(s, eggK, 1);
    s.stats.festivalWins++;
    const festMult = s.p50?.prestige?.prestige_festival ? 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT : 1;
    const prize = Math.round(BALANCE.FESTIVAL_PRIZE * festMult);
    s.player.money += prize;
    s.stats.moneyEarned += prize;
    const g = grantItem(s, 'golden_egg', 1, { allowOverflow: true });
    return { ok: true, win: true, where: g.where, prize };
  }
  return { ok: true, win: false, grade: e.grade };
}

export function chickenFestival(s: GameState): ActionResult {
  const c = carriedChicken(s);
  if (!c) return { ok: false, reason: 'none' };
  // R6B-P2-10 fix: elder chickens are eligible just like Race, Arena, and Livestock contests!
  if ((c.stage !== 'adult' && c.stage !== 'elder') || c.sick) return { ok: false, reason: c.sick ? 'sick' : 'young' };
  if (!isChickenFestDay(s)) return { ok: false, reason: 'notToday' };
  const y = calendar(s.time.day).year;
  if (s.story.yearEval[`cfest${y}`]) return { ok: false, reason: 'already' };
  // R9-P2-12: 1 attempt per festival day
  s.story.yearEval[`cfest${y}`] = true;
  if (hearts(c) >= BALANCE.CHICKEN_FEST_HEARTS && c.health >= 80) {
    const festMult = s.p50?.prestige?.prestige_festival ? 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT : 1;
    const prize = Math.round(BALANCE.CHICKEN_FEST_PRIZE * festMult);
    s.player.money += prize;
    s.stats.moneyEarned += prize;
    s.stats.chickenFestWins++;
    s.stats.festivalWins++;
    c.aff = clamp(c.aff + 50, 0, 1000);
    return { ok: true, win: true, name: c.name, prize };
  }
  return { ok: true, win: false, hearts: hearts(c), name: c.name };
}

/** Daily affection level: petting OR holding/brushing gives full daily love (1). */
export const loveLevel = {
  chicken(c: Chicken | null | undefined): 0 | 0.5 | 1 {
    if (!c) return 0;
    return c.pettedToday || c.carriedToday ? 1 : 0;
  },
  animal(a: LivestockAnimal | null | undefined): 0 | 0.5 | 1 {
    if (!a) return 0;
    return a.pettedToday || a.brushedToday ? 1 : 0;
  },
  pet(s: GameState, k: PetKind): 0 | 0.5 | 1 {
    const p = s.p42?.pets?.[k];
    if (!p) return 0;
    return p.petted || p.heldDay === s.time.day ? 1 : 0;
  },
};

export const lovedToday = {
  chicken: (c: Chicken | null | undefined): boolean => loveLevel.chicken(c) >= 1,
  animal: (a: LivestockAnimal | null | undefined): boolean => loveLevel.animal(a) >= 1,
  pet: (s: GameState, k: PetKind): boolean => loveLevel.pet(s, k) >= 1,
};
