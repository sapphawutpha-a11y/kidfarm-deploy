/* Fishing, treasure chests, beach digging & First-Person Action-RPG Deep-Sea Fishing (Fishing Strike style). */
import { BALANCE } from '../config/balance';
import { NPC_HOURS, NPCS } from '../data/npcs';
import { DEEP_SEA_ISLANDS, FISH, FISH_PATTERN, FISH_TIER_W, FISH_ZONE_MULT, ISLAND_IDS, SHELL_W } from '../data/world';
import type { FishId, FishWhere, IslandId, SpiritType } from '../types/data';
import type { ActionResult, DigSpot, GameState } from '../types/state';
import { calendar, weekdayOf } from './calendar';
import { recordCollectionKey } from './farm';
import { canGrantItem, consumeItem, grantItem, invCount } from './inventory';
import { rand } from './rng';
import { clamp, isStarred } from './validators';

/** Central tuning table for First-Person Action-RPG Deep-Sea Fishing (Fishing Strike spec). */
export const GAME_CONFIG = {
  CAST: {
    PERFECT_MIN: 0.72,
    PERFECT_MAX: 0.88,
    GREAT_MIN: 0.52,
    GREAT_MAX: 1.0,
    AIM_SPEED: 1.05,
    FLY_DURATION: 0.42,
    BITE_MIN: 0.65,
    BITE_MAX: 1.25,
    PERFECT_DMG_MULT: 1.15,
  },
  FIGHT: {
    START_DISTANCE: 38,
    MAX_DISTANCE: 80,
    MIN_DISTANCE: 4,
    START_TENSION: 38,
    BASE_FISH_HP: 100,
    HP_PER_DIFF: 24,
    REEL_HP_DPS: 13.8,
    REEL_DIST_PULL: 6.2,
    SLACK_DRIFT_SPEED: 3.4,
    CALM_TENSION_RISE: 12.5,
    THRASH_TENSION_RISE: 32,
    TENSION_DECAY: 32,
    LOW_TENSION_WARN: 15,
    SAFE_MIN: 25,
    SAFE_MAX: 75,
    DANGER_MIN: 80,
    SLACK_ESCAPE_SEC: 2.0,
  },
  BEHAVIOR: {
    CALM_MIN_SEC: 2.0,
    CALM_MAX_SEC: 3.3,
    THRASH_DURATION_SEC: 2.6,
    THRASH_LATERAL_SPEED: 0.48,
    SWIPE_DMG_PCT: 0.09,
    SWIPE_TENSION_DROP: 20,
    SWIPE_PULL_M: 4.5,
    JUMP_TELEGRAPH_SEC: 0.62,
    JUMP_DURATION_SEC: 0.85,
    JUMP_TIME_SCALE: 0.42,
    JUMP_HEIGHT_PX: 138,
    JUMP_OVERREEL_GRACE_SEC: 0.58,
    JUMP_COUNTER_DMG_PCT: 0.15,
    JUMP_COUNTER_STUN_SEC: 2.2,
    JUMP_COUNTER_TENSION_DROP: 20,
    JUMP_FAIL_TENSION_ADD: 30,
    JUMP_FAIL_DIST_ADD: 12,
    WRONG_SWIPE_TENSION_ADD: 25,
    WRONG_SWIPE_DIST_ADD: 12,
    WRONG_SWIPE_ESCAPE_BASE: 0.35,
    WRONG_SWIPE_ESCAPE_PER_TIER: 0.08,
    SCREEN_SHAKE_SEC: 0.45,
    JUMPS_BY_TIER: {
      1: [2, 2],
      2: [2, 3],
      3: [3, 4],
    } as Readonly<Record<1 | 2 | 3, readonly [number, number]>>,
  },
  SKILLS: {
    BASE_CHARGE_PER_SEC: 14,
    REEL_CHARGE_MULT: 1.45,
    SPIRIT_OWNER_MULT: 1.25,
    SPIRIT_ENERGY_COST: 5,
    S1_DMG_PCT: 0.12,
    S1_PULL_M: 10,
    S2_STUN_SEC: 3.0,
    S3_TENSION_DROP: 45,
    S3_TENSION_CAP: 70,
    S3_DURATION_SEC: 4.0,
  },
  BAIT: {
    DEEP_SEA_NORMAL_BONUS_CHANCE: 0.30,
    DEEP_SEA_NORMAL_BONUS_MIN: 150,
    DEEP_SEA_NORMAL_BONUS_MAX: 260,
  },
} as const;

export const CAST_PERFECT_MIN = GAME_CONFIG.CAST.PERFECT_MIN;
export const CAST_PERFECT_MAX = GAME_CONFIG.CAST.PERFECT_MAX;
export const CAST_GREAT_MIN = GAME_CONFIG.CAST.GREAT_MIN;
export const CAST_GREAT_MAX = GAME_CONFIG.CAST.GREAT_MAX;

export function luckyActive(s: GameState): boolean {
  const e = s.p34?.equip?.lucky;
  return !!(e && e.days > 0);
}

export function fishPool(s: GameState, where: FishWhere): FishId[] {
  const season = calendar(s.time.day).season;
  return (Object.keys(FISH) as FishId[]).filter(
    k => FISH[k].where.includes(where) && FISH[k].seasons.includes(season)
  );
}

export function activeShoreBait(s: GameState): 'bait_gold' | 'bait' | null {
  if (invCount(s, 'bait_gold') > 0 && !isStarred(s, 'bait_gold')) return 'bait_gold';
  if (invCount(s, 'bait') > 0 && !isStarred(s, 'bait')) return 'bait';
  return null;
}

export function rollFish(s: GameState, where: FishWhere): FishId | null {
  const pool = fishPool(s, where);
  if (!pool.length) return null;
  const L = s.luck.today;
  const rod = s.tools.rod;
  const bait = activeShoreBait(s);
  const w = pool.map(k => {
    const tier = FISH[k].tier;
    let wt = Math.max(2, FISH_TIER_W[tier] + (tier === 3 ? 3 * L + 3 * rod : 0));
    // R6A-P2-09 fix: shoreline bait & golden bait attract higher-tier species cleanly
    if (bait === 'bait') {
      if (tier === 2) wt *= 1.6;
      else if (tier === 3) wt *= 2.1;
    } else if (bait === 'bait_gold') {
      if (tier === 2) wt *= 2.2;
      else if (tier === 3) wt *= 4.0;
    }
    return wt;
  });
  let r = rand(s) * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= w[i];
    if (r < 0) return pool[i];
  }
  return pool[0];
}

export function fishParams(s: GameState, fish: FishId, berryHelp = false) {
  const def = FISH[fish];
  const d = def.diff;
  const rod = s.tools.rod;
  const L = s.luck.today;
  let zone = clamp(0.34 - 0.045 * d + 0.04 * rod + 0.03 * L + (berryHelp ? 0.05 : 0), 0.08, 0.5);
  zone *= FISH_ZONE_MULT[def.tier] ?? 1;
  let treasure = BALANCE.P34.TREASURE_BASE + (luckyActive(s) ? 0.1 : 0);
  const bait = activeShoreBait(s);
  if (bait) {
    zone += bait === 'bait_gold' ? 0.08 : 0.04;
    treasure += bait === 'bait_gold' ? 0.66 : 0.18;
  }
  if (luckyActive(s)) zone += 0.02;
  return {
    zone: clamp(zone, 0.06, 0.54),
    speed: Math.max(0.45, 0.55 + 0.22 * d - 0.05 * rod),
    hits: 3,
    misses: 2,
    pattern: FISH_PATTERN[fish] ?? 'steady',
    treasure: clamp(treasure, 0, 0.9),
    bait,
    tier: def.tier,
  };
}

export function consumeBait(s: GameState, bait: string | null): void {
  if (bait && invCount(s, bait) > 0 && !isStarred(s, bait)) consumeItem(s, bait, 1);
}

export function catchFish(s: GameState, fish: FishId): { where?: 'bag' | 'chest' | 'overflow' } {
  const res = grantItem(s, `fish_${fish}`, 1, { allowOverflow: true });
  s.stats.fishCaught++;
  recordCollectionKey(s, `fish_${fish}`, 1);
  return { where: res.where };
}

export function treasureLoot(
  s: GameState,
  bait?: 'bait_gold' | 'bait' | null
): { money?: number; key?: string; n?: number; where?: 'bag' | 'chest' | 'overflow' } {
  const r = rand(s);
  let key: string;
  let n = 1;
  if (bait === 'bait_gold') {
    // R6A-P2-09 fix: Golden Bait draws premium sunken treasure so shoreline bait_gold has solid positive EV
    if (r < 0.42) {
      const gr = rand(s);
      key = gr < 0.4 ? 'gem_ruby' : gr < 0.75 ? 'gem_sapphire' : 'gem_moon';
      n = gr >= 0.75 ? 1 : 2;
    } else if (r < 0.65) {
      key = 'ore_gold';
      n = 3;
    } else {
      const money = Math.round(750 + rand(s) * 650);
      s.player.money += money;
      s.stats.moneyEarned += money;
      return { money };
    }
  } else if (r < 0.3) {
    const gr = rand(s);
    key = gr < 0.45 ? 'gem_ruby' : gr < 0.8 ? 'gem_sapphire' : 'gem_moon';
  } else if (r < 0.55) {
    key = 'ore_gold';
  } else if (r < 0.75) {
    key = 'ore_silver';
    n = 2;
  } else {
    const money = Math.round(300 + rand(s) * 900);
    s.player.money += money;
    s.stats.moneyEarned += money;
    return { money };
  }
  const res = grantItem(s, key, n, { allowOverflow: true });
  recordCollectionKey(s, key, n);
  return { key, n, where: res.where };
}

export function digSpots(s: GameState, cells: ReadonlyArray<readonly [number, number]>): DigSpot[] {
  const p = s.p42;
  if (p.dig.day !== s.time.day) {
    const [lo, hi] = BALANCE.P42.DIG_SPOTS;
    const n = lo + Math.floor(rand(s) * (hi - lo + 1));
    const pool = cells.slice();
    const out: DigSpot[] = [];
    for (let i = 0; i < n && pool.length; i++) {
      const [x, y] = pool.splice(Math.floor(rand(s) * pool.length), 1)[0];
      out.push({ x, y });
    }
    p.dig = { day: s.time.day, spots: out };
  }
  return p.dig.spots;
}

export function rollShell(s: GameState): string {
  const tot = Object.values(SHELL_W).reduce((a, b) => a + b, 0);
  let r = rand(s) * tot;
  for (const [k, w] of Object.entries(SHELL_W)) {
    r -= w;
    if (r < 0) return k;
  }
  return 'clam';
}

export function digAt(s: GameState, x: number, y: number): ActionResult {
  const p = s.p42;
  const i = p.dig.spots.findIndex(d => d.x === x && d.y === y);
  if (i < 0) return { ok: false, reason: 'nothing' };
  if (s.player.stamina < BALANCE.P42.DIG_STAMINA) return { ok: false, reason: 'tired' };
  const sh = `shell_${rollShell(s)}`;
  const isTreasure = rand(s) < BALANCE.P42.DIG_TREASURE;
  if (!isTreasure && !canGrantItem(s, sh)) return { ok: false, reason: 'bagFull' };
  s.player.stamina -= BALANCE.P42.DIG_STAMINA;
  p.dig.spots.splice(i, 1);
  if (isTreasure) {
    const loot = treasureLoot(s);
    return { ok: true, treasure: true, loot };
  }
  const res = grantItem(s, sh, 1);
  recordCollectionKey(s, sh, 1);
  return { ok: true, key: sh, where: res.where };
}

// ---------- Phase 5.2 Deep-Sea Pier, Tickets, Boat & 3-Island Progression ----------

export function hasPrivateBoat(s: GameState): boolean {
  return (s.p43?.done?.boat ?? 0) >= 1;
}

export function islandProgress(s: GameState, island: IslandId): { caught: number; total: number; complete: boolean } {
  const fish = DEEP_SEA_ISLANDS[island].fish;
  let caught = 0;
  for (const fid of fish) {
    if (s.collection.discovered[`fish_${fid}`]) caught++;
  }
  return { caught, total: fish.length, complete: caught >= fish.length };
}

export function isIslandUnlocked(s: GameState, island: IslandId): boolean {
  const idx = ISLAND_IDS.indexOf(island);
  if (idx <= 0) return true;
  return islandProgress(s, ISLAND_IDS[idx - 1]).complete;
}

export function unlockedIslands(s: GameState): IslandId[] {
  return ISLAND_IDS.filter(id => isIslandUnlocked(s, id));
}

export function canBoardWithFisher(s: GameState): { ok: boolean; reason?: 'closed_holiday' | 'closed_hours' } {
  const wd = weekdayOf(s.time.day);
  if (wd === NPCS.fisher.holiday) return { ok: false, reason: 'closed_holiday' };
  const [oh, om] = NPC_HOURS.fisher[0].split(':').map(Number);
  const [ch, cm] = NPC_HOURS.fisher[1].split(':').map(Number);
  const cur = ((Math.floor(s.time.min) % 1440) + 1440) % 1440;
  if (cur < oh * 60 + om || cur >= ch * 60 + cm) return { ok: false, reason: 'closed_hours' };
  return { ok: true };
}

export function buyBoatTicket(s: GameState): ActionResult {
  const price = BALANCE.DEEP_SEA.TICKET_PRICE;
  if (s.player.money < price) return { ok: false, reason: 'money' };
  if (!canGrantItem(s, 'boat_ticket')) return { ok: false, reason: 'bagFull' };
  s.player.money -= price;
  grantItem(s, 'boat_ticket', 1);
  return { ok: true, key: 'boat_ticket', price };
}

export function consumeTicketOrPay(s: GameState): { ok: boolean; usedTicket?: boolean; paid?: number; reason?: 'money' } {
  if (invCount(s, 'boat_ticket') > 0 && !isStarred(s, 'boat_ticket')) {
    consumeItem(s, 'boat_ticket', 1);
    return { ok: true, usedTicket: true };
  }
  const price = BALANCE.DEEP_SEA.TICKET_PRICE;
  if (s.player.money < price) return { ok: false, reason: 'money' };
  s.player.money -= price;
  return { ok: true, paid: price };
}

/** R6A-P1-01 fix: refund charter fare or boat ticket when deep-sea entry fails or atlas load aborts. */
export function refundTicketOrPay(s: GameState, usedTicket?: boolean, paid?: number): void {
  if (usedTicket) {
    grantItem(s, 'boat_ticket', 1, { allowOverflow: true });
  } else if (paid && Number.isFinite(paid) && paid > 0) {
    s.player.money += Math.round(paid);
  }
}

/**
 * Phase 6.1.0: Deduct -5 energy strictly from the cheering Berry spirit casting a fishing skill.
 * Returns { ok: false, reason: 'tired', energy } when that Berry spirit has < cost energy.
 */
export function spendBerrySkillEnergy(
  s: GameState,
  spiritId: number | null | undefined,
  cost: number = GAME_CONFIG.SKILLS.SPIRIT_ENERGY_COST
): { ok: boolean; energy: number; reason?: 'tired' } {
  if (spiritId == null) return { ok: true, energy: BALANCE.SPIRIT_ENERGY.MAX };
  const sp = s.spirits.find(x => x.id === spiritId && x.type === 'berry');
  if (!sp) return { ok: true, energy: BALANCE.SPIRIT_ENERGY.MAX };
  if (sp.en < cost) return { ok: false, energy: sp.en, reason: 'tired' };
  sp.en = clamp(sp.en - cost, 0, BALANCE.SPIRIT_ENERGY.MAX);
  return { ok: true, energy: sp.en };
}

/** R6A-P2-09: Regular deep-sea bait (50 THB) grants a small bonus coin pouch chance on catch for positive EV. */
export function rollDeepSeaBaitBonus(s: GameState): number {
  if (rand(s) >= GAME_CONFIG.BAIT.DEEP_SEA_NORMAL_BONUS_CHANCE) return 0;
  const min = GAME_CONFIG.BAIT.DEEP_SEA_NORMAL_BONUS_MIN;
  const max = GAME_CONFIG.BAIT.DEEP_SEA_NORMAL_BONUS_MAX;
  const bonus = Math.round(min + rand(s) * (max - min));
  s.player.money += bonus;
  s.stats.moneyEarned += bonus;
  return bonus;
}

export function rollIslandFish(s: GameState, island: IslandId): FishId {
  const pool = DEEP_SEA_ISLANDS[island].fish;
  const L = s.luck.today;
  const rod = s.tools.rod;
  const w = pool.map(k => {
    const tier = FISH[k].tier;
    return Math.max(4, FISH_TIER_W[tier] + (tier === 3 ? 4 * L + 4 * rod : tier === 2 ? 2 * rod : 0));
  });
  let r = rand(s) * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= w[i];
    if (r < 0) return pool[i];
  }
  return pool[0];
}

// ---------- 2.5D Perspective Projection (1/z Linear Depth) & Jump Parabola ----------

export interface Projected25D {
  y: number;
  scale: number;
  parallax: number;
}

export function project25D(z: number, yTop: number, yBot: number, zNear = 1.0, zFar = 8.0): Projected25D {
  const zClamped = Math.max(zNear, Math.min(zFar, z));
  const invZ = 1 / zClamped;
  const invNear = 1 / zNear;
  const invFar = 1 / zFar;
  const invNorm = (invZ - invFar) / Math.max(1e-6, invNear - invFar);
  const scale = zNear / zClamped;
  return {
    y: yTop + invNorm * (yBot - yTop),
    scale,
    parallax: scale,
  };
}

export interface JumpParabolaPoint {
  yOffset: number;
  vy: number;
  pitch: number; // radians, negative = nose up, positive = nose down
}

/** Exact parabola trajectory: yOffset = -4 * jumpHeight * t * (1 - t) + velocity pitch angle. */
export function evalJumpParabola(tRaw: number, jumpHeight: number = GAME_CONFIG.BEHAVIOR.JUMP_HEIGHT_PX, vx = 0.25): JumpParabolaPoint {
  const t = Math.max(0, Math.min(1, tRaw));
  const yOffset = -4 * jumpHeight * t * (1 - t);
  const vy = -4 * jumpHeight * (1 - 2 * t);
  const horiz = Math.max(95, Math.abs(vx) * 260);
  const pitch = clamp(Math.atan2(vy, horiz), -0.85, 0.85);
  return { yOffset, vy, pitch };
}

// ---------- Pure Action-RPG First-Person Fishing Simulation (Fishing Strike Spec) ----------

export type FishingMainState = 'CAST' | 'FIGHT' | 'WIN' | 'LOSE';
export type CastSubPhase = 'IDLE' | 'AIM' | 'FLYING' | 'WAITING_BITE';
export type FishBehavior = 'SWIM_CALM' | 'THRASH_SIDE' | 'JUMP_TELEGRAPH' | 'JUMPING' | 'STUNNED';
export type LoseReason = 'LINE_SNAP' | 'FISH_ESCAPED' | null;
export type CastGrade = 'perfect' | 'great' | 'good';
export type TensionZone = 'low' | 'safe' | 'caution' | 'danger';
export const SWIPE_DIRS = [
  'up',
  'down',
  'left',
  'right',
  'up_left',
  'up_right',
  'down_left',
  'down_right',
] as const;
export type SwipeDir = (typeof SWIPE_DIRS)[number];
export type ActiveSkillId = 1 | 2 | 3;

/** Screen-space clockwise angle (degrees, 0 = right, 90 = down) for each 8-way jump slash direction. */
export const SWIPE_DIR_ANGLE_DEG: Readonly<Record<SwipeDir, number>> = {
  right: 0,
  down_right: 45,
  down: 90,
  down_left: 135,
  left: 180,
  up_left: -135,
  up: -90,
  up_right: -45,
};

/** Classify a 2D swipe delta (dx, dy) into one of 8 directions, honoring ±38° tolerance toward an expected target. */
export function classifySwipeVector(dx: number, dy: number, expected?: SwipeDir, toleranceDeg = 38): SwipeDir {
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (expected) {
    const target = SWIPE_DIR_ANGLE_DEG[expected];
    let diff = Math.abs(deg - target);
    if (diff > 180) diff = 360 - diff;
    if (diff <= toleranceDeg) return expected;
  }
  const norm = ((deg + 360 + 22.5) % 360);
  const octant = Math.floor(norm / 45) % 8;
  const map: readonly SwipeDir[] = [
    'right',
    'down_right',
    'down',
    'down_left',
    'left',
    'up_left',
    'up',
    'up_right',
  ];
  return map[octant];
}

/**
 * R6A-P2-05 fix: Keyboard diagonal jump-counter parity.
 * Supports both simultaneous 2-key chords (e.g. W+D -> up_right) AND tolerant single-key
 * matching on either axis of a diagonal target (e.g. W or D counters up_right comfortably).
 */
export function resolveKeyboardSwipeDir(
  heldDirs: ReadonlySet<'up' | 'down' | 'left' | 'right'>,
  triggerDir: 'up' | 'down' | 'left' | 'right',
  expected?: SwipeDir
): SwipeDir {
  const up = heldDirs.has('up') || triggerDir === 'up';
  const down = heldDirs.has('down') || triggerDir === 'down';
  const left = heldDirs.has('left') || triggerDir === 'left';
  const right = heldDirs.has('right') || triggerDir === 'right';
  if (up && !down && left && !right) return 'up_left';
  if (up && !down && right && !left) return 'up_right';
  if (down && !up && left && !right) return 'down_left';
  if (down && !up && right && !left) return 'down_right';
  if (expected && expected.includes('_')) {
    const parts = expected.split('_');
    if (parts.includes(triggerDir)) return expected;
  }
  return triggerDir;
}

export interface FishingCompanion {
  id?: number;
  type: SpiritType;
  stage?: number;
}

export interface DeepSeaSnapshot {
  state: FishingMainState;
  castSubPhase: CastSubPhase;
  loseReason: LoseReason;
  island: IslandId;
  fishId: FishId | null;
  fishTier: 1 | 2 | 3;
  fishHp: number;
  fishMaxHp: number;
  fishHpPct: number;
  tension: number; // 0..100
  tensionZone: TensionZone;
  lowTensionTimer: number; // 0..2.0+
  lineGuardTimer: number; // >0 caps tension <= 70
  distance: number; // meters
  maxDistance: number;
  fishX: number; // -1..1
  fishVx: number;
  fishFacing: -1 | 1;
  fishBehavior: FishBehavior;
  behaviorTimer: number;
  thrashDir: -1 | 0 | 1;
  jumpSlashDir: SwipeDir;
  jumpProgress: number; // 0..1
  jumpYOffset: number; // <= 0 during JUMPING
  jumpPitch: number; // radians
  timeScale: number; // 0.35 slow-motion during JUMPING, 1.0 otherwise
  jumpsDone: number;
  maxJumps: number;
  rodLevel: number;
  activeSkillCount: number; // 0..3 matching real fishing-capable berry companions brought along!
  companionStages: readonly number[];
  companionIds: readonly (number | null)[];
  skillCharges: readonly [number, number, number]; // 0..100 for Skills 1, 2, 3
  ownedSpirits: readonly SpiritType[];
  reeling: boolean;
  castPower: number; // 0..1
  castFlyProgress: number; // 0..1 during CAST -> FLYING
  castGrade: CastGrade | null;
  castBuff: boolean;
  baitKind: 'none' | 'bait' | 'bait_gold';
  streak: number;
  screenShake: number;
  splashTakeoffSeq: number;
  splashLandingSeq: number;
  jumpCounterSeq: number;
  lastEvent: string | null;
  lastEventSeq: number;
}

const SIM_STEP = 1 / 60;
const BERRY_STAGE_MULT = [1.0, 1.18, 1.35] as const;
const VALID_ISLANDS = new Set<string>(ISLAND_IDS);

function sanitizeIsland(island: string | undefined): IslandId {
  return island && VALID_ISLANDS.has(island) ? (island as IslandId) : 'coral_bay';
}

function berryStageMult(stage: number | undefined): number {
  const idx = Math.max(0, Math.min(2, Math.floor(stage ?? 0)));
  return BERRY_STAGE_MULT[idx] ?? 1.0;
}

export class DeepSeaFishingSim {
  public state: FishingMainState = 'CAST';
  public castSubPhase: CastSubPhase = 'IDLE';
  public loseReason: LoseReason = null;
  public island: IslandId;
  public fishId: FishId | null = null;
  public fishTier: 1 | 2 | 3 = 1;
  public fishHp: number = GAME_CONFIG.FIGHT.BASE_FISH_HP;
  public fishMaxHp: number = GAME_CONFIG.FIGHT.BASE_FISH_HP;
  public tension = 0;
  public lowTensionTimer = 0;
  public lineGuardTimer = 0;
  public distance: number = GAME_CONFIG.FIGHT.START_DISTANCE;
  public readonly maxDistance: number = GAME_CONFIG.FIGHT.MAX_DISTANCE;
  public fishX = 0;
  public fishVx = 0.16;
  public fishFacing: -1 | 1 = 1;
  public fishBehavior: FishBehavior = 'SWIM_CALM';
  public behaviorTimer = 2.4;
  public thrashDir: -1 | 0 | 1 = 0;
  public jumpSlashDir: SwipeDir = 'down';
  public jumpProgress = 0;
  public jumpYOffset = 0;
  public jumpPitch = 0;
  public timeScale = 1.0;
  public jumpsDone = 0;
  public maxJumps = 2;
  public activeSkillCount = 0;
  public companionStages: number[] = [];
  public companionIds: Array<number | null> = [];
  public skillCharges: [number, number, number] = [0, 0, 0];
  public ownedSpirits: readonly SpiritType[];
  public reeling = false;
  public castPower = 0.08;
  public castGrade: CastGrade | null = null;
  public castBuff = false;
  public baitKind: 'none' | 'bait' | 'bait_gold' = 'none';
  public streak = 0;
  public screenShake = 0;
  public splashTakeoffSeq = 0;
  public splashLandingSeq = 0;
  public jumpCounterSeq = 0;
  public lastEvent: string | null = null;
  public lastEventSeq = 0;

  private acc = 0;
  private castTimer = 0;
  private castDir = 1;
  private calmWaveT = 0;
  private jumpOverReelTimer = 0;
  private lastWasJump = false;
  private rodLevel: number;
  private rngState: number;

  constructor(opts: {
    island: IslandId;
    rodLevel?: number;
    ownedSpirits?: readonly SpiritType[];
    companionSpirits?: readonly FishingCompanion[];
    baitKind?: 'none' | 'bait' | 'bait_gold';
    seed?: number;
  }) {
    this.island = sanitizeIsland(opts.island);
    this.rodLevel = Math.max(0, Math.min(4, opts.rodLevel ?? 0));
    this.ownedSpirits = opts.ownedSpirits ? [...opts.ownedSpirits] : [];
    this.baitKind = opts.baitKind ?? 'none';
    // ONLY fishing-capable Riceberry ('berry') spirits actively brought along unlock skill slots (0..3)!
    const fishingBerry = (opts.companionSpirits ?? []).filter(sp => sp.type === 'berry').slice(0, 3);
    this.activeSkillCount = fishingBerry.length;
    this.companionStages = fishingBerry.map(sp => Math.max(0, Math.min(2, sp.stage ?? 0)));
    this.companionIds = fishingBerry.map(sp => (typeof sp.id === 'number' ? sp.id : null));
    this.rngState = (opts.seed ?? 1337) >>> 0;
  }

  /** Set active bait kind for the current cast/fight ('none' | 'bait' | 'bait_gold'). */
  setBaitKind(kind: 'none' | 'bait' | 'bait_gold'): void {
    this.baitKind = kind;
  }

  /** Update active fishing-capable berry companions (used by QA/tests or live spirit sync). */
  setCompanionSpirits(companions: readonly FishingCompanion[]): void {
    const fishingBerry = companions.filter(sp => sp.type === 'berry').slice(0, 3);
    this.activeSkillCount = fishingBerry.length;
    this.companionStages = fishingBerry.map(sp => Math.max(0, Math.min(2, sp.stage ?? 0)));
    this.companionIds = fishingBerry.map(sp => (typeof sp.id === 'number' ? sp.id : null));
    for (let i = this.activeSkillCount; i < 3; i++) this.skillCharges[i] = 0;
  }

  private rnd(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private emit(ev: string): void {
    this.lastEvent = ev;
    this.lastEventSeq++;
  }

  setIsland(island: IslandId): void {
    this.island = sanitizeIsland(island);
    this.resetToCast();
  }

  resetToCast(): void {
    this.state = 'CAST';
    this.castSubPhase = 'IDLE';
    this.loseReason = null;
    this.fishId = null;
    this.tension = 0;
    this.lowTensionTimer = 0;
    this.lineGuardTimer = 0;
    this.distance = GAME_CONFIG.FIGHT.START_DISTANCE;
    this.fishX = 0;
    this.fishBehavior = 'SWIM_CALM';
    this.thrashDir = 0;
    this.jumpProgress = 0;
    this.jumpYOffset = 0;
    this.jumpPitch = 0;
    this.timeScale = 1.0;
    this.reeling = false;
    this.castPower = 0.08;
    this.castGrade = null;
    this.castBuff = false;
    this.screenShake = 0;
    this.jumpOverReelTimer = 0;
  }

  startAim(): void {
    if (this.state === 'WIN' || this.state === 'LOSE' || (this.state === 'CAST' && this.castSubPhase === 'IDLE')) {
      this.resetToCast();
      this.castSubPhase = 'AIM';
      this.castPower = 0.08;
      this.castDir = 1;
      this.emit('aim_start');
    }
  }

  releaseCast(): void {
    if (this.state !== 'CAST' || this.castSubPhase !== 'AIM') return;
    if (this.castPower >= GAME_CONFIG.CAST.PERFECT_MIN && this.castPower <= GAME_CONFIG.CAST.PERFECT_MAX) {
      this.castGrade = 'perfect';
      this.castBuff = true;
    } else if (this.castPower >= GAME_CONFIG.CAST.GREAT_MIN && this.castPower <= GAME_CONFIG.CAST.GREAT_MAX) {
      this.castGrade = 'great';
      this.castBuff = false;
    } else {
      this.castGrade = 'good';
      this.castBuff = false;
    }
    this.castSubPhase = 'FLYING';
    this.castTimer = GAME_CONFIG.CAST.FLY_DURATION;
    this.distance = clamp(24 + this.castPower * 24, 18, 52);
    this.fishX = (this.rnd() - 0.5) * 0.24;
    this.emit(this.castGrade === 'perfect' ? 'perfect_cast' : this.castGrade === 'great' ? 'great_cast' : 'cast');
  }

  private rollFightFish(): FishId {
    const pool = DEEP_SEA_ISLANDS[this.island].fish;
    const weights = pool.map(id => {
      const tier = FISH[id].tier;
      let w = FISH_TIER_W[tier];
      if (this.castBuff && tier >= 2) w *= tier === 3 ? 2.4 : 1.5;
      if (this.baitKind === 'bait' && tier >= 2) w *= tier === 3 ? 2.15 : 1.75;
      else if (this.baitKind === 'bait_gold' && tier >= 2) w *= tier === 3 ? 2.6 : 1.65;
      if (this.rodLevel > 0 && tier >= 2) w += this.rodLevel * 4;
      return Math.max(4, w);
    });
    let r = this.rnd() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r < 0) return pool[i];
    }
    return pool[0];
  }

  /** Enter FIGHT state directly with an optional deterministic fishId (useful for tests/QA). */
  beginFight(forcedFishId?: FishId): void {
    const fid = forcedFishId ?? this.rollFightFish();
    const def = FISH[fid];
    this.fishId = fid;
    this.fishTier = def.tier;
    this.fishMaxHp = GAME_CONFIG.FIGHT.BASE_FISH_HP + (def.diff - 1) * GAME_CONFIG.FIGHT.HP_PER_DIFF;
    this.fishHp = this.fishMaxHp;
    this.state = 'FIGHT';
    this.loseReason = null;
    this.tension = GAME_CONFIG.FIGHT.START_TENSION;
    this.lowTensionTimer = 0;
    this.lineGuardTimer = 0;
    this.distance = clamp(this.distance || GAME_CONFIG.FIGHT.START_DISTANCE, 24, 52);
    this.fishX = (this.rnd() - 0.5) * 0.3;
    this.fishVx = (this.rnd() < 0.5 ? -1 : 1) * 0.18;
    this.fishFacing = this.fishVx >= 0 ? 1 : -1;
    this.fishBehavior = 'SWIM_CALM';
    this.behaviorTimer = GAME_CONFIG.BEHAVIOR.CALM_MIN_SEC + this.rnd() * (GAME_CONFIG.BEHAVIOR.CALM_MAX_SEC - GAME_CONFIG.BEHAVIOR.CALM_MIN_SEC);
    this.thrashDir = 0;
    this.jumpProgress = 0;
    this.jumpYOffset = 0;
    this.jumpPitch = 0;
    this.timeScale = 1.0;
    this.jumpOverReelTimer = 0;
    this.lastWasJump = false;
    this.jumpsDone = 0;
    const [jMin, jMax] = GAME_CONFIG.BEHAVIOR.JUMPS_BY_TIER[def.tier];
    this.maxJumps = jMin + Math.floor(this.rnd() * (jMax - jMin + 1));
    this.skillCharges = [0, 0, 0];
    this.splashTakeoffSeq++;
    this.emit('fight_start');
  }

  /** Deterministic behavior override for unit tests and QA inspection. */
  forceBehavior(behavior: FishBehavior, thrashDir: -1 | 1 = 1, forcedSlashDir?: SwipeDir): void {
    if (this.state !== 'FIGHT') return;
    this.fishBehavior = behavior;
    this.jumpOverReelTimer = 0;
    if (behavior === 'SWIM_CALM') {
      this.thrashDir = 0;
      this.jumpProgress = 0;
      this.jumpYOffset = 0;
      this.jumpPitch = 0;
      this.timeScale = 1.0;
      this.behaviorTimer = GAME_CONFIG.BEHAVIOR.CALM_MIN_SEC;
    } else if (behavior === 'THRASH_SIDE') {
      this.thrashDir = thrashDir;
      this.fishFacing = thrashDir;
      this.jumpProgress = 0;
      this.jumpYOffset = 0;
      this.jumpPitch = 0;
      this.timeScale = 1.0;
      this.behaviorTimer = GAME_CONFIG.BEHAVIOR.THRASH_DURATION_SEC;
      this.emit('thrash_start');
    } else if (behavior === 'JUMP_TELEGRAPH') {
      this.thrashDir = 0;
      this.jumpProgress = 0;
      this.jumpYOffset = 0;
      this.jumpPitch = 0;
      this.timeScale = 1.0;
      this.behaviorTimer = GAME_CONFIG.BEHAVIOR.JUMP_TELEGRAPH_SEC;
      this.emit('jump_telegraph');
    } else if (behavior === 'JUMPING') {
      this.thrashDir = 0;
      this.jumpSlashDir = forcedSlashDir ?? SWIPE_DIRS[Math.floor(this.rnd() * SWIPE_DIRS.length)];
      this.jumpProgress = 0;
      this.timeScale = GAME_CONFIG.BEHAVIOR.JUMP_TIME_SCALE;
      this.behaviorTimer = GAME_CONFIG.BEHAVIOR.JUMP_DURATION_SEC;
      this.splashTakeoffSeq++;
      this.emit('jump_takeoff');
    } else {
      this.thrashDir = 0;
      this.jumpProgress = 0;
      this.jumpYOffset = 0;
      this.jumpPitch = 0;
      this.timeScale = 1.0;
      this.behaviorTimer = GAME_CONFIG.BEHAVIOR.JUMP_COUNTER_STUN_SEC;
    }
  }

  setReeling(on: boolean): void {
    this.reeling = on;
  }

  /** Airborne Jump-Only 8-Direction Slash QTE!
   * - Only active during JUMPING (clear sky above ocean — never clutters water during THRASH_SIDE).
   * - Correct slash direction -> big Counter Damage (-15% Max HP), STUNNED 2.2s, -20 tension.
   * - Wrong slash direction -> violent shake, tension/distance penalty + real chance fish escapes! */
  swipeCounter(dir: SwipeDir): boolean {
    if (this.state !== 'FIGHT' || this.fishBehavior !== 'JUMPING') return false;

    if (dir === this.jumpSlashDir) {
      const dmg = this.fishMaxHp * GAME_CONFIG.BEHAVIOR.JUMP_COUNTER_DMG_PCT;
      this.fishHp = Math.max(0, this.fishHp - dmg);
      this.tension = Math.max(0, this.tension - GAME_CONFIG.BEHAVIOR.JUMP_COUNTER_TENSION_DROP);
      this.lowTensionTimer = 0;
      this.jumpProgress = 0;
      this.jumpYOffset = 0;
      this.jumpPitch = 0;
      this.timeScale = 1.0;
      this.fishBehavior = 'STUNNED';
      this.behaviorTimer = GAME_CONFIG.BEHAVIOR.JUMP_COUNTER_STUN_SEC;
      this.splashLandingSeq++;
      this.jumpCounterSeq++;
      this.emit('jump_counter_ok');
      this.checkWinLose();
      return true;
    }

    // Wrong swipe direction during airborne jump -> risk of fish throwing hook & escaping!
    this.jumpProgress = 0;
    this.jumpYOffset = 0;
    this.jumpPitch = 0;
    this.timeScale = 1.0;
    this.jumpOverReelTimer = 0;
    this.splashLandingSeq++;
    this.screenShake = GAME_CONFIG.BEHAVIOR.SCREEN_SHAKE_SEC;

    const escapeChance =
      GAME_CONFIG.BEHAVIOR.WRONG_SWIPE_ESCAPE_BASE + (this.fishTier - 1) * GAME_CONFIG.BEHAVIOR.WRONG_SWIPE_ESCAPE_PER_TIER;
    if (this.rnd() < escapeChance) {
      this.state = 'LOSE';
      this.loseReason = 'FISH_ESCAPED';
      this.reeling = false;
      this.streak = 0;
      this.emit('fish_escaped');
      return false;
    }

    this.tension = Math.min(100, this.tension + GAME_CONFIG.BEHAVIOR.WRONG_SWIPE_TENSION_ADD);
    if (this.lineGuardTimer > 0) {
      this.tension = Math.min(GAME_CONFIG.SKILLS.S3_TENSION_CAP, this.tension);
    }
    this.distance = Math.min(this.maxDistance, this.distance + GAME_CONFIG.BEHAVIOR.WRONG_SWIPE_DIST_ADD);
    this.fishBehavior = 'SWIM_CALM';
    this.behaviorTimer = GAME_CONFIG.BEHAVIOR.CALM_MIN_SEC + this.rnd() * 0.9;
    this.emit('jump_wrong_swipe');
    this.checkWinLose();
    return false;
  }

  /** Activate Skill 1 (Power Strike), Skill 2 (Interrupt/Shock), or Skill 3 (Line Guard) when unlocked by berry companion & charge >= 100%. */
  triggerSkill(slot: ActiveSkillId): boolean {
    if (this.state !== 'FIGHT') return false;
    if (slot > this.activeSkillCount) return false;
    const idx = slot - 1;
    if (this.skillCharges[idx] < 100) return false;
    this.skillCharges[idx] = 0;
    const stageMult = berryStageMult(this.companionStages[idx]);

    if (slot === 1) {
      // Skill 1: Power Strike — 12% Max HP instant damage + pull 10m closer (scaled by Berry companion stage)
      this.fishHp = Math.max(0, this.fishHp - this.fishMaxHp * GAME_CONFIG.SKILLS.S1_DMG_PCT * stageMult);
      this.distance = Math.max(GAME_CONFIG.FIGHT.MIN_DISTANCE, this.distance - GAME_CONFIG.SKILLS.S1_PULL_M * stageMult);
      this.emit('skill_1');
      this.checkWinLose();
      return true;
    }

    if (slot === 2) {
      // Skill 2: Interrupt / Shock — cancel THRASH_SIDE / JUMPING / TELEGRAPH and force STUNNED (scaled by Berry stage)
      if (this.fishBehavior === 'JUMPING') this.splashLandingSeq++;
      this.thrashDir = 0;
      this.jumpProgress = 0;
      this.jumpYOffset = 0;
      this.jumpPitch = 0;
      this.timeScale = 1.0;
      this.fishBehavior = 'STUNNED';
      this.behaviorTimer = GAME_CONFIG.SKILLS.S2_STUN_SEC * stageMult;
      this.emit('skill_2');
      return true;
    }

    // Skill 3: Line Guard — reduce tension -45% & cap tension <= 70% for 4.0s (scaled by Berry stage)
    this.tension = Math.min(
      GAME_CONFIG.SKILLS.S3_TENSION_CAP,
      Math.max(0, this.tension - GAME_CONFIG.SKILLS.S3_TENSION_DROP * stageMult)
    );
    this.lowTensionTimer = 0;
    this.lineGuardTimer = GAME_CONFIG.SKILLS.S3_DURATION_SEC * stageMult;
    this.emit('skill_3');
    return true;
  }

  private applyJumpFailure(): void {
    this.jumpProgress = 0;
    this.jumpYOffset = 0;
    this.jumpPitch = 0;
    this.timeScale = 1.0;
    this.jumpOverReelTimer = 0;
    this.splashLandingSeq++;
    this.tension = Math.min(100, this.tension + GAME_CONFIG.BEHAVIOR.JUMP_FAIL_TENSION_ADD);
    if (this.lineGuardTimer > 0) {
      this.tension = Math.min(GAME_CONFIG.SKILLS.S3_TENSION_CAP, this.tension);
    }
    this.distance = Math.min(this.maxDistance, this.distance + GAME_CONFIG.BEHAVIOR.JUMP_FAIL_DIST_ADD);
    this.screenShake = GAME_CONFIG.BEHAVIOR.SCREEN_SHAKE_SEC;
    this.fishBehavior = 'SWIM_CALM';
    this.behaviorTimer = GAME_CONFIG.BEHAVIOR.CALM_MIN_SEC + this.rnd() * 0.9;
    this.emit('jump_fail');
    this.checkWinLose();
  }

  private checkWinLose(): boolean {
    if (this.state !== 'FIGHT') return true;
    if (this.fishHp <= 0) {
      this.fishHp = 0;
      this.state = 'WIN';
      this.reeling = false;
      this.timeScale = 1.0;
      this.jumpYOffset = 0;
      this.jumpPitch = 0;
      this.streak++;
      this.loseReason = null;
      this.emit('win');
      return true;
    }
    if (this.tension >= 100 && this.lineGuardTimer <= 0) {
      this.tension = 100;
      this.state = 'LOSE';
      this.loseReason = 'LINE_SNAP';
      this.reeling = false;
      this.timeScale = 1.0;
      this.streak = 0;
      this.emit('line_snap');
      return true;
    }
    if (this.lowTensionTimer >= GAME_CONFIG.FIGHT.SLACK_ESCAPE_SEC || this.distance >= this.maxDistance) {
      this.state = 'LOSE';
      this.loseReason = 'FISH_ESCAPED';
      this.reeling = false;
      this.timeScale = 1.0;
      this.streak = 0;
      this.emit('fish_escaped');
      return true;
    }
    return false;
  }

  step(dtRaw: number): void {
    const dt = Number.isFinite(dtRaw) ? Math.max(0, Math.min(0.05, dtRaw)) : 0;
    if (dt <= 0) return;
    this.acc += dt;
    while (this.acc >= SIM_STEP) {
      this.acc -= SIM_STEP;
      this.fixedTick(SIM_STEP);
    }
  }

  private pickNextActiveBehavior(): void {
    const hpPct = this.fishHp / Math.max(1, this.fishMaxHp);
    // Cap total jumps per fight to 2–4 based on fish difficulty/tier!
    const canJump = this.jumpsDone < this.maxJumps;
    const jumpChance = this.lastWasJump ? 0.28 : hpPct < 0.65 ? 0.58 : 0.44;
    if (canJump && this.rnd() < jumpChance) {
      this.lastWasJump = true;
      this.jumpsDone++;
      this.forceBehavior('JUMP_TELEGRAPH');
    } else {
      this.lastWasJump = false;
      const dir: -1 | 1 = this.fishX > 0.2 ? -1 : this.fishX < -0.2 ? 1 : (this.rnd() < 0.5 ? -1 : 1);
      this.forceBehavior('THRASH_SIDE', dir);
    }
  }

  private fixedTick(dt: number): void {
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt);

    if (this.state === 'CAST') {
      if (this.castSubPhase === 'AIM') {
        this.castPower += this.castDir * dt * GAME_CONFIG.CAST.AIM_SPEED;
        if (this.castPower >= 1) { this.castPower = 1; this.castDir = -1; }
        if (this.castPower <= 0.05) { this.castPower = 0.05; this.castDir = 1; }
      } else if (this.castSubPhase === 'FLYING') {
        this.castTimer -= dt;
        if (this.castTimer <= 0) {
          this.castSubPhase = 'WAITING_BITE';
          this.castTimer = GAME_CONFIG.CAST.BITE_MIN + this.rnd() * (GAME_CONFIG.CAST.BITE_MAX - GAME_CONFIG.CAST.BITE_MIN);
          this.splashLandingSeq++;
          this.emit('cast_splash');
        }
      } else if (this.castSubPhase === 'WAITING_BITE') {
        this.castTimer -= dt;
        if (this.castTimer <= 0) {
          this.beginFight();
        }
      }
      return;
    }

    if (this.state !== 'FIGHT') return;

    if (this.lineGuardTimer > 0) {
      this.lineGuardTimer = Math.max(0, this.lineGuardTimer - dt);
    }
    if (this.tension >= 100 && this.lineGuardTimer <= 0) {
      this.checkWinLose();
      return;
    }

    const scaledDt = dt * this.timeScale;
    const def = FISH[this.fishId ?? 'snapper_red'];
    const diff = def.diff;
    const rodMult = 1 + this.rodLevel * 0.14;
    const castMult = this.castBuff ? GAME_CONFIG.CAST.PERFECT_DMG_MULT : 1.0;
    const baitResistMult = this.baitKind === 'bait_gold' ? 0.85 : this.baitKind === 'bait' ? 0.92 : 1.0;

    // Charge ONLY unlocked berry fishing companion slots (0..3), scaled by companion growth stage (0..2)!
    const chargeMult = this.reeling ? GAME_CONFIG.SKILLS.REEL_CHARGE_MULT : 0.65;
    for (let i = 0; i < this.activeSkillCount; i++) {
      const stageBoost = berryStageMult(this.companionStages[i]);
      this.skillCharges[i] = Math.min(
        100,
        this.skillCharges[i] + GAME_CONFIG.SKILLS.BASE_CHARGE_PER_SEC * chargeMult * GAME_CONFIG.SKILLS.SPIRIT_OWNER_MULT * stageBoost * dt
      );
    }

    // Behavior state machine
    if (this.fishBehavior === 'SWIM_CALM') {
      this.timeScale = 1.0;
      this.calmWaveT += scaledDt;
      this.fishVx = Math.cos(this.calmWaveT * 1.15) * 0.24;
      this.fishX = clamp(this.fishX + this.fishVx * scaledDt, -0.78, 0.78);
      this.fishFacing = this.fishVx >= 0 ? 1 : -1;

      if (this.reeling) {
        this.fishHp = Math.max(0, this.fishHp - GAME_CONFIG.FIGHT.REEL_HP_DPS * rodMult * castMult * scaledDt);
        this.distance = Math.max(GAME_CONFIG.FIGHT.MIN_DISTANCE, this.distance - GAME_CONFIG.FIGHT.REEL_DIST_PULL * rodMult * scaledDt);
        this.tension += (GAME_CONFIG.FIGHT.CALM_TENSION_RISE + diff * 1.8) * baitResistMult * scaledDt;
      } else {
        this.distance = Math.min(this.maxDistance, this.distance + GAME_CONFIG.FIGHT.SLACK_DRIFT_SPEED * scaledDt);
        this.tension -= GAME_CONFIG.FIGHT.TENSION_DECAY * scaledDt;
      }

      this.behaviorTimer -= dt;
      if (this.behaviorTimer <= 0) {
        this.pickNextActiveBehavior();
      }
    } else if (this.fishBehavior === 'THRASH_SIDE') {
      this.timeScale = 1.0;
      this.fishVx = this.thrashDir * GAME_CONFIG.BEHAVIOR.THRASH_LATERAL_SPEED;
      this.fishX = clamp(this.fishX + this.fishVx * scaledDt, -0.92, 0.92);
      this.fishFacing = this.thrashDir >= 0 ? 1 : -1;

      if (this.reeling) {
        // Fighting against thrash spikes tension sharply, but honors rod upgrade & PERFECT CAST multipliers!
        this.tension += (GAME_CONFIG.FIGHT.THRASH_TENSION_RISE + diff * 3.5) * baitResistMult * scaledDt;
        this.fishHp = Math.max(0, this.fishHp - GAME_CONFIG.FIGHT.REEL_HP_DPS * 0.45 * rodMult * castMult * scaledDt);
      } else {
        this.distance = Math.min(this.maxDistance, this.distance + (GAME_CONFIG.FIGHT.SLACK_DRIFT_SPEED + 2.2) * scaledDt);
        this.tension -= GAME_CONFIG.FIGHT.TENSION_DECAY * 0.65 * scaledDt;
      }

      this.behaviorTimer -= dt;
      if (this.behaviorTimer <= 0) {
        this.thrashDir = 0;
        this.fishBehavior = 'SWIM_CALM';
        this.behaviorTimer = GAME_CONFIG.BEHAVIOR.CALM_MIN_SEC + this.rnd() * 1.0;
      }
    } else if (this.fishBehavior === 'JUMP_TELEGRAPH') {
      this.timeScale = 1.0;
      this.fishVx *= 0.92;
      if (this.reeling) {
        this.tension += GAME_CONFIG.FIGHT.CALM_TENSION_RISE * baitResistMult * scaledDt;
      } else {
        this.tension -= GAME_CONFIG.FIGHT.TENSION_DECAY * 0.5 * scaledDt;
      }
      this.behaviorTimer -= dt;
      if (this.behaviorTimer <= 0) {
        this.forceBehavior('JUMPING');
      }
    } else if (this.fishBehavior === 'JUMPING') {
      this.timeScale = GAME_CONFIG.BEHAVIOR.JUMP_TIME_SCALE;
      // TRUE slow-motion: progress jump using scaledDt (0.85s / 0.35 ≈ 2.43s real time!) so player has clear slow-mo QTE window!
      this.jumpProgress = Math.min(1, this.jumpProgress + scaledDt / GAME_CONFIG.BEHAVIOR.JUMP_DURATION_SEC);
      const jumpVx = (this.fishFacing >= 0 ? 1 : -1) * 0.22;
      this.fishVx = jumpVx;
      this.fishX = clamp(this.fishX + jumpVx * scaledDt, -0.86, 0.86);
      const traj = evalJumpParabola(this.jumpProgress, GAME_CONFIG.BEHAVIOR.JUMP_HEIGHT_PX, jumpVx);
      this.jumpYOffset = traj.yOffset;
      this.jumpPitch = this.fishFacing >= 0 ? traj.pitch : -traj.pitch;

      // Forgiving reaction grace while holding reel button so player can swipe down without unfair instant penalty
      if (this.reeling) {
        this.jumpOverReelTimer += dt;
        if (this.jumpOverReelTimer >= GAME_CONFIG.BEHAVIOR.JUMP_OVERREEL_GRACE_SEC) {
          this.applyJumpFailure();
          return;
        }
      } else {
        this.jumpOverReelTimer = Math.max(0, this.jumpOverReelTimer - dt);
      }

      if (this.jumpProgress >= 1.0) {
        this.applyJumpFailure();
        return;
      }
    } else if (this.fishBehavior === 'STUNNED') {
      // Free reeling: drains HP & distance rapidly with ZERO tension rise!
      this.timeScale = 1.0;
      this.fishVx = 0;
      if (this.reeling) {
        this.fishHp = Math.max(0, this.fishHp - GAME_CONFIG.FIGHT.REEL_HP_DPS * 1.35 * rodMult * castMult * scaledDt);
        this.distance = Math.max(GAME_CONFIG.FIGHT.MIN_DISTANCE, this.distance - GAME_CONFIG.FIGHT.REEL_DIST_PULL * 1.4 * rodMult * scaledDt);
      } else {
        this.tension -= GAME_CONFIG.FIGHT.TENSION_DECAY * 0.45 * scaledDt;
      }
      this.behaviorTimer -= dt;
      if (this.behaviorTimer <= 0) {
        this.fishBehavior = 'SWIM_CALM';
        this.behaviorTimer = GAME_CONFIG.BEHAVIOR.CALM_MIN_SEC + this.rnd() * 1.2;
      }
    }

    // Clamp tension & apply Line Guard <= 70% cap
    this.tension = clamp(this.tension, 0, 100);
    if (this.lineGuardTimer > 0 && this.tension > GAME_CONFIG.SKILLS.S3_TENSION_CAP) {
      this.tension = GAME_CONFIG.SKILLS.S3_TENSION_CAP;
    }

    // Track continuous zero-tension slack escape timer (> 2.0s loses fish)
    if (this.tension <= 0) {
      this.lowTensionTimer += dt;
    } else {
      this.lowTensionTimer = 0;
    }

    this.checkWinLose();
  }

  snapshot(): DeepSeaSnapshot {
    const tensionZone: TensionZone =
      this.tension > GAME_CONFIG.FIGHT.DANGER_MIN
        ? 'danger'
        : this.tension < GAME_CONFIG.FIGHT.LOW_TENSION_WARN
          ? 'low'
          : this.tension >= GAME_CONFIG.FIGHT.SAFE_MIN && this.tension <= GAME_CONFIG.FIGHT.SAFE_MAX
            ? 'safe'
            : 'caution';
    return {
      state: this.state,
      castSubPhase: this.castSubPhase,
      loseReason: this.loseReason,
      island: this.island,
      fishId: this.fishId,
      fishTier: this.fishTier,
      fishHp: this.fishHp,
      fishMaxHp: this.fishMaxHp,
      fishHpPct: Math.max(0, Math.min(100, (this.fishHp / Math.max(1, this.fishMaxHp)) * 100)),
      tension: this.tension,
      tensionZone,
      lowTensionTimer: this.lowTensionTimer,
      lineGuardTimer: this.lineGuardTimer,
      distance: this.distance,
      maxDistance: this.maxDistance,
      fishX: this.fishX,
      fishVx: this.fishVx,
      fishFacing: this.fishFacing,
      fishBehavior: this.fishBehavior,
      behaviorTimer: this.behaviorTimer,
      thrashDir: this.thrashDir,
      jumpSlashDir: this.jumpSlashDir,
      jumpProgress: this.jumpProgress,
      jumpYOffset: this.jumpYOffset,
      jumpPitch: this.jumpPitch,
      timeScale: this.timeScale,
      jumpsDone: this.jumpsDone,
      maxJumps: this.maxJumps,
      rodLevel: this.rodLevel,
      activeSkillCount: this.activeSkillCount,
      companionStages: [...this.companionStages],
      companionIds: [...this.companionIds],
      skillCharges: [this.skillCharges[0], this.skillCharges[1], this.skillCharges[2]],
      ownedSpirits: this.ownedSpirits,
      reeling: this.reeling,
      castPower: this.castPower,
      castFlyProgress:
        this.state === 'CAST' && this.castSubPhase === 'FLYING'
          ? clamp(1 - this.castTimer / Math.max(0.01, GAME_CONFIG.CAST.FLY_DURATION), 0, 1)
          : 0,
      castGrade: this.castGrade,
      castBuff: this.castBuff,
      baitKind: this.baitKind,
      streak: this.streak,
      screenShake: this.screenShake,
      splashTakeoffSeq: this.splashTakeoffSeq,
      splashLandingSeq: this.splashLandingSeq,
      jumpCounterSeq: this.jumpCounterSeq,
      lastEvent: this.lastEvent,
      lastEventSeq: this.lastEventSeq,
    };
  }
}
