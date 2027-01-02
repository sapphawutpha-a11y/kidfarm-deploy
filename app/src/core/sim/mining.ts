/* Mining generation, rocks, rich veins, chests, checkpoints, lift, and ladders. */
import { BALANCE } from '../config/balance';
import { ROCKS } from '../data/world';
import type { RockType } from '../types/data';
import type { ActionResult, GameState } from '../types/state';
import { luckOf } from './calendar';
import { recordCollectionKey } from './farm';
import { luckyActive } from './fishing';
import { consumeItem, grantItem } from './inventory';
import { makeSeededRng, rand } from './rng';
import { hasOwn } from './validators';

export function syncMineDay(s: GameState): void {
  if (s.mine.claimedDay !== s.time.day) {
    s.mine.claimedDay = s.time.day;
    s.mine.claimedChests = [];
    s.mine.claimedVeins = {};
  }
  if (!Array.isArray(s.mine.claimedChests)) s.mine.claimedChests = [];
  if (!s.mine.claimedVeins || typeof s.mine.claimedVeins !== 'object') s.mine.claimedVeins = {};
}

export function markChestClaimed(s: GameState, floor: number): void {
  syncMineDay(s);
  if (!s.mine.claimedChests!.includes(floor)) s.mine.claimedChests!.push(floor);
}

export function markVeinClaimed(s: GameState, floor: number, x: number, y: number): void {
  syncMineDay(s);
  const key = `${x},${y}`;
  const list = (s.mine.claimedVeins![floor] = s.mine.claimedVeins![floor] ?? []);
  if (!list.includes(key)) list.push(key);
}

export interface MineRock {
  x: number;
  y: number;
  type: RockType;
  hp: number;
  ladder?: boolean;
  rich?: boolean;
}

export function mineGen(
  s: GameState,
  floor: number,
  cells: ReadonlyArray<readonly [number, number]>
): { rocks: MineRock[]; chest: { x: number; y: number } | null } {
  syncMineDay(s);
  const claimedVeinSet = new Set(s.mine.claimedVeins?.[floor] ?? []);
  const chestAlreadyClaimed = (s.mine.claimedChests ?? []).includes(floor);
  const r = makeSeededRng(s.time.day * 7919 + floor * 104729 + 17);
  const rocks: MineRock[] = [];
  for (const [x, y] of cells) {
    if (r() > 0.32) continue;
    let type: RockType = 'stone';
    const q = r();
    if (floor >= 10 && q < 0.1) type = 'gold';
    else if (floor >= 8 && q < (floor >= 10 ? 0.24 : 0.14)) type = 'gem';
    else if (floor >= 5 && q < (floor >= 10 ? 0.34 : 0.26)) type = 'silver';
    else if (q < 0.45) type = 'copper';
    const isRich = type !== 'stone' && r() < BALANCE.P34.RICH_VEIN && !claimedVeinSet.has(`${x},${y}`);
    rocks.push({ x, y, type, hp: 0, ...(isRich ? { rich: true } : {}) });
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of cells) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const inSafe = (x: number, y: number, m: number) =>
    x >= minX + m && x <= maxX - m && y >= minY + m && y <= maxY - m;
  let safeRocks = rocks.filter(rk => inSafe(rk.x, rk.y, 2));
  if (!safeRocks.length) {
    const safeCells = cells.filter(([x, y]) => inSafe(x, y, 2) && !rocks.some(k => k.x === x && k.y === y));
    if (safeCells.length) {
      const [sx, sy] = safeCells[Math.floor(r() * safeCells.length)];
      const extra: MineRock = { x: sx, y: sy, type: 'stone', hp: 0 };
      rocks.push(extra);
      safeRocks = [extra];
    } else {
      safeRocks = rocks.filter(rk => inSafe(rk.x, rk.y, 1));
    }
  }
  if (!rocks.length && cells.length) {
    const mid = cells[Math.floor(cells.length / 2)];
    rocks.push({ x: mid[0], y: mid[1], type: 'stone', hp: 0 });
  }
  const pool = safeRocks.length ? safeRocks : rocks;
  // R14-MINE-F20-LADDER: never spawn a downward ladder on the bottom floor (F20)
  if (floor < BALANCE.MINE_MAX_FLOOR && pool.length) pool[Math.floor(r() * pool.length)].ladder = true;

  let chest: { x: number; y: number } | null = null;
  if (floor >= 3 && r() < 0.35) {
    const free = cells.filter(([x, y]) => !rocks.some(k => k.x === x && k.y === y));
    if (free.length) {
      const [cx, cy] = free[Math.floor(r() * free.length)];
      if (!chestAlreadyClaimed) chest = { x: cx, y: cy };
    }
  }
  return { rocks, chest };
}

export function rockHits(s: GameState, type: RockType, power = 1): number {
  return Math.max(1, Math.ceil((ROCKS[type].hard - s.tools.hammer) / power));
}

export function rockDrop(
  s: GameState,
  type: RockType,
  allowOverflow = false
): { key: string; n: number; where?: 'bag' | 'chest' | 'overflow'; full?: boolean; partial?: boolean } {
  const d = ROCKS[type].drop;
  let key = d;
  if (d === 'gem') {
    const g = rand(s);
    key = g < 0.4 ? 'gem_ruby' : g < 0.8 ? 'gem_sapphire' : 'gem_moon';
  }
  let n = 1;
  if (type !== 'stone' && rand(s) < 0.25 + 0.05 * luckOf(s)) n++;
  if (type !== 'stone' && luckyActive(s) && rand(s) < 0.2) n++;
  const g = grantItem(s, key, n, allowOverflow ? { allowOverflow: true } : undefined);
  if (!g.ok) return { key, n: 0, full: true };
  recordCollectionKey(s, key, n);
  return { key, n, where: g.where };
}

export function veinDrop(
  s: GameState,
  type: RockType,
  floor?: number,
  x?: number,
  y?: number,
  allowOverflow = false
): { key: string; n: number; where?: 'bag' | 'chest' | 'overflow'; full?: boolean; partial?: boolean } {
  const d = rockDrop(s, type, allowOverflow);
  if (d.full) return d;
  const [lo, hi] = BALANCE.P34.RICH_MULT;
  const extra = lo + Math.floor(rand(s) * (hi - lo + 1)) - 1;
  if (extra > 0) {
    const g = grantItem(s, d.key, extra, allowOverflow ? { allowOverflow: true } : undefined);
    if (g.ok) {
      if (floor != null && x != null && y != null) markVeinClaimed(s, floor, x, y);
      recordCollectionKey(s, d.key, extra);
      return { key: d.key, n: d.n + extra, where: g.where ?? d.where };
    }
    return { key: d.key, n: d.n, where: d.where, partial: true };
  }
  if (floor != null && x != null && y != null) markVeinClaimed(s, floor, x, y);
  return { key: d.key, n: d.n, where: d.where };
}

export function chestLoot(s: GameState, floor: number): { money?: number; key?: string; where?: 'bag' | 'chest' | 'overflow' } {
  markChestClaimed(s, floor);
  if (rand(s) < 0.6) {
    const money = Math.round((300 + rand(s) * 900) * (1 + floor / 10));
    s.player.money += money;
    s.stats.moneyEarned += money;
    return { money };
  }
  const gr = rand(s);
  const g = gr < 0.5 ? 'gem_ruby' : gr < 0.8 ? 'gem_sapphire' : 'gem_moon';
  const res = grantItem(s, g, 1, { allowOverflow: true });
  recordCollectionKey(s, g, 1);
  return { key: g, where: res.where };
}

export function enterFloor(s: GameState, f: number): void {
  if (f > s.mine.deepest) s.mine.deepest = f;
}

export function noteFloor(s: GameState, f: number): boolean {
  const p = s.p42;
  if (hasOwn(BALANCE.P42.LIFT, f) && !p.checkpoints.includes(f)) {
    p.checkpoints.push(f);
    p.checkpoints.sort((a, b) => a - b);
    return true;
  }
  return false;
}

export function liftOptions(s: GameState): Array<{ floor: number; fee: number }> {
  const out: Array<{ floor: number; fee: number }> = [
    { floor: 0, fee: 0 }, // Surface exit (P0 soft-lock failsafe)
    { floor: 1, fee: 0 }, // Floor 1 free return
  ];
  for (const f of s.p42.checkpoints) {
    out.push({ floor: f, fee: BALANCE.P42.LIFT[f] ?? 0 });
  }
  return out;
}

export function rideLift(s: GameState, f: number, currentFloor?: number): ActionResult {
  if (currentFloor !== undefined && f === currentFloor) return { ok: false, reason: 'alreadyHere' };
  if (f === 0 || f === 1) return { ok: true, floor: f, fee: 0 };
  const p = s.p42;
  if (!p.checkpoints.includes(f)) return { ok: false, reason: 'locked' };
  const fee = BALANCE.P42.LIFT[f] ?? 0;
  if (s.player.money < fee) return { ok: false, reason: 'money' };
  s.player.money -= fee;
  return { ok: true, floor: f, fee };
}

export function useLadder(s: GameState, floor: number): ActionResult {
  const p = s.p42;
  if (p.ladderDay === s.time.day) return { ok: false, reason: 'today' };
  if ((s.inv.ladder ?? 0) < 1) return { ok: false, reason: 'none' };
  let to = Math.min(BALANCE.MINE_MAX_FLOOR, floor + BALANCE.P42.LADDER_FLOORS);
  const next = Object.keys(BALANCE.P42.LIFT)
    .map(Number)
    .sort((a, b) => a - b)
    .find(c => c > floor && !p.checkpoints.includes(c));
  if (next !== undefined && to > next) to = next;
  if (to <= floor) return { ok: false, reason: 'bottom' };
  const took = consumeItem(s, 'ladder', 1);
  if (!took.ok) return took;
  p.ladderDay = s.time.day;
  return { ok: true, to, floor: to };
}
