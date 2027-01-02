/* Inventory, eggs, shipping bin, storage chest, starred lock, sell-all, and Gourmet dish pricing.
 * Fixes Phase 4.36 bugs: #3 (NaN chest), #12 (star lock), #13 (decimals/0), #14 (bagCap), L11 (null-guards). */
import { BALANCE } from '../config/balance';
import { BREEDS, GRADE_MULT } from '../data/animals';
import { CROPS, FORAGE } from '../data/crops';
import { RECIPES } from '../data/recipes';
import { FISH, MATERIALS } from '../data/world';
import type { BreedId, Grade } from '../types/data';
import type { ActionResult, GameState } from '../types/state';
import {
  bagCap,
  bagKeys,
  bagUsed,
  hasBagRoom,
  hasOwn,
  isStarred,
  parsePositiveInt,
} from './validators';

export function eggKey(breed: BreedId, grade: Grade, fertile: boolean): string {
  return `${breed}|${grade}|${fertile ? 1 : 0}`;
}

export interface ParsedEggKey {
  breed: BreedId;
  grade: Grade;
  fertile: boolean;
}

export function parseEggKey(k: string): ParsedEggKey | null {
  if (typeof k !== 'string') return null;
  const [breed, grade, f] = k.split('|');
  if (!breed || !grade || !hasOwn(BREEDS, breed) || !hasOwn(GRADE_MULT, grade)) return null;
  return { breed: breed as BreedId, grade: grade as Grade, fertile: f === '1' };
}

export function eggValue(breed: string, grade: string): number {
  if (!hasOwn(BREEDS, breed) || !hasOwn(GRADE_MULT, grade)) return 0;
  return Math.round(BREEDS[breed as BreedId].egg * GRADE_MULT[grade as Grade]);
}

export function addEgg(s: GameState, e: { breed: BreedId; grade: Grade; fertile: boolean }, n = 1): void {
  const qty = parsePositiveInt(n);
  if (qty === null) return;
  if (!hasOwn(BREEDS, e.breed) || !hasOwn(GRADE_MULT, e.grade)) return;
  const k = eggKey(e.breed, e.grade, e.fertile);
  s.eggs[k] = (s.eggs[k] ?? 0) + qty;
}

export function takeEgg(s: GameState, k: string, n = 1): boolean {
  const qty = parsePositiveInt(n);
  if (qty === null || (s.eggs[k] ?? 0) < qty) return false;
  s.eggs[k] -= qty;
  if (s.eggs[k] <= 0) delete s.eggs[k];
  return true;
}

export function eggCount(s: GameState): number {
  return Object.values(s.eggs).reduce((a, b) => a + b, 0);
}

export function invCount(s: GameState, key: string): number {
  if (key.startsWith('egg:')) return s.eggs[key.slice(4)] ?? 0;
  return s.inv[key] ?? 0;
}

export function invAdd(s: GameState, key: string, n = 1): void {
  const qty = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : 0;
  if (qty <= 0) return;
  if (key.startsWith('egg:')) {
    const parsed = parseEggKey(key.slice(4));
    if (parsed) addEgg(s, parsed, qty);
    return;
  }
  s.inv[key] = (s.inv[key] ?? 0) + qty;
}

export function invTake(s: GameState, key: string, n = 1): boolean {
  const qty = parsePositiveInt(n);
  if (qty === null) return false;
  if (key.startsWith('egg:')) return takeEgg(s, key.slice(4), qty);
  if ((s.inv[key] ?? 0) < qty) return false;
  s.inv[key] -= qty;
  if (s.inv[key] <= 0) delete s.inv[key];
  return true;
}

export function allItems(s: GameState): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  for (const [k, n] of Object.entries(s.eggs)) if (n > 0) out.push([`egg:${k}`, n]);
  for (const [k, n] of Object.entries(s.inv)) if (n > 0) out.push([k, n]);
  return out;
}

export function matchCat(key: string, cat: string): boolean {
  if (key === cat) return true;
  if (key.startsWith('egg:')) {
    const parsed = parseEggKey(key.slice(4));
    if (!parsed) return false;
    if (cat === 'egg') return true;
    if (cat === 'eggA') return parsed.grade === 'A' || parsed.grade === 'S';
    if (cat === 'eggS') return parsed.grade === 'S';
    return false;
  }
  if (cat === 'fish') return key.startsWith('fish_');
  if (cat === 'fishRare') {
    if (!key.startsWith('fish_')) return false;
    const f = FISH[key.slice(5) as keyof typeof FISH];
    return !!f && f.tier === 3;
  }
  if (cat === 'crop') return key.startsWith('crop_');
  if (cat === 'dish') return key.startsWith('dish_');
  if (cat === 'ore') return key.startsWith('ore_');
  if (cat === 'gem') return key.startsWith('gem_');
  return false;
}

export function parseDishKey(k: string): { id: string; tier: 'base' | 'S' | 'SS' } | null {
  if (!k || typeof k !== 'string' || !k.startsWith('dish_')) return null;
  if (k.endsWith(':SS')) return { id: k.slice(5, -3), tier: 'SS' };
  if (k.endsWith(':S')) return { id: k.slice(5, -2), tier: 'S' };
  return { id: k.slice(5), tier: 'base' };
}

/** Max non-golden raw ingredient value for a recipe (used to guarantee Masterwork :SS never loses money). */
export function maxRecipeRawCost(rid: string): number {
  if (!hasOwn(RECIPES, rid)) return 0;
  const r = RECIPES[rid];
  const maxEgg = eggValue('silkie', 'S');
  const maxFish = Math.max(
    60,
    ...Object.values(FISH)
      .filter(f => f.tier < 3 && !f.where.includes('deep_sea'))
      .map(f => f.price)
  );
  const maxMilk = MATERIALS.milk_S ?? 520;
  const maxCheese = MATERIALS.cheese_S ?? 780;
  let total = 0;
  for (const [k, n] of Object.entries(r.ing)) {
    if (k === 'egg' || k === 'eggA') total += n * maxEgg;
    else if (k === 'fish') total += n * maxFish;
    else if (k === 'milk') total += n * maxMilk;
    else if (k === 'cheese') total += n * maxCheese;
    else total += n * (itemSellValue(k) || BALANCE.SHOP2[k] || 0);
  }
  return total;
}

export function masterworkSellValue(rid: string): number {
  if (!hasOwn(RECIPES, rid)) return 0;
  const base = RECIPES[rid].sell;
  const rawMax = maxRecipeRawCost(rid);
  return Math.max(
    Math.round(base * BALANCE.GOURMET.MASTERWORK_MULT),
    Math.round(rawMax * BALANCE.GOURMET.MASTERWORK_FLOOR_MULT)
  );
}

/** Null-safe sell value lookup supporting Gourmet (:S) and Masterwork (:SS) dishes. */
export function itemSellValue(k: string): number {
  if (!k || typeof k !== 'string') return 0;
  if (k.startsWith('egg:')) {
    const e = parseEggKey(k.slice(4));
    return e ? eggValue(e.breed, e.grade) : 0;
  }
  if (k.startsWith('forage_')) {
    const id = k.slice(7);
    return hasOwn(FORAGE, id) ? FORAGE[id as keyof typeof FORAGE].price : 0;
  }
  if (k.startsWith('crop_')) {
    const id = k.slice(5);
    return hasOwn(CROPS, id) ? CROPS[id as keyof typeof CROPS].sell : 0;
  }
  if (k.startsWith('fish_')) {
    const id = k.slice(5);
    return hasOwn(FISH, id) ? FISH[id as keyof typeof FISH].price : 0;
  }
  if (k.startsWith('dish_')) {
    const parsed = parseDishKey(k);
    if (!parsed || !hasOwn(RECIPES, parsed.id)) return 0;
    const base = RECIPES[parsed.id].sell;
    if (parsed.tier === 'SS') return masterworkSellValue(parsed.id);
    if (parsed.tier === 'S') return Math.round(base * BALANCE.GOURMET.SELL_MULT);
    return base;
  }
  return hasOwn(MATERIALS, k) ? MATERIALS[k] : 0;
}

export interface GrantItemResult {
  ok: boolean;
  where?: 'bag' | 'chest' | 'overflow';
  reason?: 'bagFull' | 'badAmount';
}

export function canGrantItem(s: GameState, key: string): boolean {
  return hasBagRoom(s, key) || chestRoom(s, key);
}

/** Canonical item-granting pipeline: bag -> auto-overflow to chest -> block (or allowOverflow for rewards). */
export function grantItem(
  s: GameState,
  key: string,
  n: number = 1,
  opts?: { allowOverflow?: boolean }
): GrantItemResult {
  const qty = parsePositiveInt(n);
  if (qty === null) return { ok: false, reason: 'badAmount' };
  if (hasBagRoom(s, key)) {
    invAdd(s, key, qty);
    if (!s.p34.bagOrder.includes(key) && !BALANCE.P34.BAG_EXEMPT.includes(key)) {
      s.p34.bagOrder.push(key);
    }
    return { ok: true, where: 'bag' };
  }
  if (chestRoom(s, key)) {
    chestAdd(s, key, qty);
    return { ok: true, where: 'chest' };
  }
  if (opts?.allowOverflow) {
    chestAdd(s, key, qty);
    return { ok: true, where: 'overflow' };
  }
  return { ok: false, reason: 'bagFull' };
}

/** Canonical item-consumption helper enforcing starred lock & positive integer validation. */
export function consumeItem(s: GameState, key: string, n: number = 1): ActionResult {
  const qty = parsePositiveInt(n);
  if (qty === null) return { ok: false, reason: 'badAmount' };
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  if (!invTake(s, key, qty)) return { ok: false, reason: 'none' };
  return { ok: true, n: qty };
}

/** Ship item strictly validates positive integer & starred lock (fixes #13 & L11). */
export function shipItem(s: GameState, key: string, n: number = 1): boolean {
  const qty = parsePositiveInt(n);
  if (qty === null) return false;
  if (isStarred(s, key)) return false;
  if (itemSellValue(key) <= 0) return false;
  if (!invTake(s, key, qty)) return false;
  s.ship[key] = (s.ship[key] ?? 0) + qty;
  return true;
}

export function unshipItem(s: GameState, key: string, n: number = 1): boolean {
  const qty = parsePositiveInt(n);
  if (qty === null || (s.ship[key] ?? 0) < qty) return false;
  if (!hasBagRoom(s, key)) return false;
  s.ship[key] -= qty;
  if (s.ship[key] <= 0) delete s.ship[key];
  invAdd(s, key, qty);
  return true;
}

export function chestCap(s: GameState): number {
  const base = s.p43?.chestBase ?? BALANCE.P43.CHEST_BASE;
  const upgrades = s.p43?.done?.storage ?? 0;
  return base + upgrades * BALANCE.P43.CHEST_STEP;
}

export function chestAdd(s: GameState, key: string, n: number): void {
  const qty = parsePositiveInt(n);
  if (qty === null) return;
  const c = s.p34.chest;
  c[key] = (c[key] ?? 0) + qty;
}

export function chestRoom(s: GameState, key: string): boolean {
  const c = s.p34.chest;
  if ((c[key] ?? 0) > 0) return true;
  const used = Object.keys(c).filter(k => (c[k] ?? 0) > 0).length;
  return used < chestCap(s);
}

/** Strict chestPut rejecting NaN, Infinity, 0, negative, and decimals (#3, #13). */
export function chestPut(s: GameState, key: string, n?: number): ActionResult {
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  const have = invCount(s, key);
  const raw = n === undefined || n === null ? have : n;
  const qty = parsePositiveInt(raw);
  if (qty === null) return { ok: false, reason: 'badAmount' };
  const take = Math.min(qty, have);
  if (take <= 0) return { ok: false, reason: 'none' };
  if (!chestRoom(s, key)) return { ok: false, reason: 'chestFull' };
  invTake(s, key, take);
  chestAdd(s, key, take);
  return { ok: true, n: take };
}

/** Strict chestTake rejecting NaN, Infinity, 0, negative, and decimals (#3, #13). */
export function chestTake(s: GameState, key: string, n?: number): ActionResult {
  const p = s.p34;
  const have = p.chest[key] ?? 0;
  const raw = n === undefined || n === null ? have : n;
  const qty = parsePositiveInt(raw);
  if (qty === null) return { ok: false, reason: 'badAmount' };
  const take = Math.min(qty, have);
  if (take <= 0) return { ok: false, reason: 'none' };
  if (!hasBagRoom(s, key)) return { ok: false, reason: 'bagFull' };
  p.chest[key] = have - take;
  if (p.chest[key] <= 0) delete p.chest[key];
  invAdd(s, key, take);
  if (!p.bagOrder.includes(key) && !BALANCE.P34.BAG_EXEMPT.includes(key)) p.bagOrder.push(key);
  return { ok: true, n: take };
}

export function enforceBag(s: GameState): Array<[string, number]> {
  const p = s.p34;
  const keys = bagKeys(s);
  const have = new Set(keys);
  p.bagOrder = p.bagOrder.filter(k => have.has(k));
  for (const k of keys) if (!p.bagOrder.includes(k)) p.bagOrder.push(k);
  const moved: Array<[string, number]> = [];
  const cap = bagCap(s);
  for (let i = p.bagOrder.length - 1; i >= 0 && p.bagOrder.length > cap; i--) {
    const k = p.bagOrder[i];
    if (isStarred(s, k) || !chestRoom(s, k)) continue;
    p.bagOrder.splice(i, 1);
    const n = invCount(s, k);
    if (n > 0) {
      invTake(s, k, n);
      chestAdd(s, k, n);
      moved.push([k, n]);
    }
  }
  return moved;
}

export function quickStack(s: GameState): number {
  const p = s.p34;
  let moved = 0;
  const questNeeds = new Set<string>();
  for (const q of s.p3.quests) {
    if (!q || q.done) continue;
    questNeeds.add(q.cat);
  }
  const isQuestNeed = (k: string): boolean => {
    if (questNeeds.has(k)) return true;
    if (k.startsWith('egg:')) {
      if (questNeeds.has('egg')) return true;
      if (questNeeds.has('eggB')) {
        const e = parseEggKey(k.slice(4));
        return !!e && e.grade !== 'C' && e.breed !== 'golden';
      }
    }
    return (
      (k.startsWith('crop_') && questNeeds.has('crop')) ||
      (k.startsWith('fish_') && questNeeds.has('fish')) ||
      (k.startsWith('forage_') && questNeeds.has('forage')) ||
      (k.startsWith('dish_') && questNeeds.has('dish')) ||
      (k.startsWith('milk_') && questNeeds.has('milk')) ||
      (k.startsWith('wool_') && questNeeds.has('wool')) ||
      (k.startsWith('cheese_') && questNeeds.has('cheese'))
    );
  };
  for (const k of bagKeys(s)) {
    if ((p.chest[k] ?? 0) > 0 && !isStarred(s, k) && !isQuestNeed(k)) {
      if (chestPut(s, k).ok) moved++;
    }
  }
  return moved;
}

const CAT_ORDER = [
  'egg:', 'crop_', 'fish_', 'forage_', 'milk_', 'wool_', 'cheese_', 'yarn_',
  'dish_', 'ore_', 'bar_', 'gem_', 'charm_', 'ring_', 'pendant_', 'crown_', 'seed_',
];

function sortKey(k: string): string {
  const i = CAT_ORDER.findIndex(prefix => k.startsWith(prefix));
  return `${String(i < 0 ? 99 : i).padStart(2, '0')}${k}`;
}

export function chestSorted(s: GameState): Array<[string, number]> {
  return Object.entries(s.p34.chest)
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => (sortKey(a) < sortKey(b) ? -1 : 1));
}

export function toggleStar(s: GameState, key: string): boolean {
  if (s.p34.starred[key]) {
    delete s.p34.starred[key];
    return false;
  }
  s.p34.starred[key] = true;
  return true;
}

export function sellAllPreview(s: GameState): Array<[string, number]> {
  return allItems(s).filter(([k]) => itemSellValue(k) > 0 && !isStarred(s, k));
}

export function sellAll(s: GameState): { n: number; value: number } {
  let n = 0;
  let value = 0;
  for (const [k, c] of sellAllPreview(s)) {
    if (shipItem(s, k, c)) {
      n += c;
      value += itemSellValue(k) * c;
    }
  }
  for (const k of Object.keys(s.inv)) if (s.inv[k] <= 0) delete s.inv[k];
  return { n, value };
}

export { bagCap, bagKeys, bagUsed, hasBagRoom, isStarred };
