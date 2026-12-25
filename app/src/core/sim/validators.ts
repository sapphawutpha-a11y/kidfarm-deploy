/* Centralized validation helpers (Phase 5.0).
 * ALL quantity parsing, starred checks, bag capacity checks, and own-property lookups MUST go here. */
import { BALANCE } from '../config/balance';
import type { GameState } from '../types/state';

/** Strict positive integer validator. Rejects NaN, Infinity, <= 0, decimals (e.g. 1.5), and non-numbers. */
export function parsePositiveInt(n: unknown): number | null {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

/** Strict own-property check preventing prototype-chain crashes (e.g. '__proto__', 'constructor'). */
export function hasOwn<T extends object>(obj: T, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Checks if an item key is locked (starred ★) by the player. */
export function isStarred(s: GameState, key: string): boolean {
  return !!(s.p34 && s.p34.starred && s.p34.starred[key]);
}

/** Checks whether the player owns a TV shop item. */
export function hasTvItem(s: GameState, id: keyof NonNullable<GameState['p42']>['owned']): boolean {
  return !!(s.p42 && s.p42.owned && s.p42.owned[id]);
}

/** Fridge exempts dishes, milk, cheese, and eggs from bag slot count once owned. */
export function fridgeExempt(s: GameState, key: string): boolean {
  if (!hasTvItem(s, 'fridge')) return false;
  return /^(dish_|milk_|cheese_)/.test(key) || key.startsWith('egg:');
}

export function bagCap(s: GameState): number {
  const levels = BALANCE.P34.BAG_LEVELS;
  const lv = Math.max(0, Math.min(levels.length - 1, s.p34?.bagLv ?? 0));
  return levels[lv];
}

export function rawBagKeys(s: GameState): string[] {
  const out: string[] = [];
  for (const [k, n] of Object.entries(s.eggs)) if (n > 0) out.push(`egg:${k}`);
  for (const [k, n] of Object.entries(s.inv)) {
    if (n > 0 && !BALANCE.P34.BAG_EXEMPT.includes(k)) out.push(k);
  }
  return out;
}

export function bagKeys(s: GameState): string[] {
  return rawBagKeys(s).filter(k => !fridgeExempt(s, k));
}

export function bagUsed(s: GameState): number {
  return bagKeys(s).length;
}

export function isBagExempt(s: GameState, key: string): boolean {
  return BALANCE.P34.BAG_EXEMPT.includes(key) || fridgeExempt(s, key);
}

/** Single bag capacity check used by shop buy, rancher buy, carpenter log buy, unship, and chest take. */
export function hasBagRoom(s: GameState, key: string): boolean {
  if (isBagExempt(s, key)) return true;
  if (key.startsWith('egg:')) {
    if ((s.eggs[key.slice(4)] ?? 0) > 0) return true;
  } else if ((s.inv[key] ?? 0) > 0) {
    return true;
  }
  return bagUsed(s) < bagCap(s);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Safe number coercion for save migration (replaces NaN/Infinity with fallback). */
export function finiteOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
