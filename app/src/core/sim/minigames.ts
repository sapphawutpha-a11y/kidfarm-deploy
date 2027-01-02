/* Minigames, contests, quests, album stats, story chapters, farmScore/farmRank (expanded 8 tiers!).
 * Fixes Phase 4.36 bugs: #11 (s.coop.level score), L11 (contestDay null-guard). */
import { BALANCE } from '../config/balance';
import { CROPS } from '../data/crops';
import { FISH } from '../data/world';
import {
  ARENA_OPPONENTS,
  CHAPTERS,
  COLLECTION_MILESTONES,
  COLLECTION_TABS,
  PRESTIGE_PROJECTS,
  QUEST_POOL,
  RACE_BREED,
  RACE_TIERS,
  RANKS,
} from '../data/story';
import type { AllNpcId, LivestockKind } from '../types/data';
import type { ActionResult, ArenaBattle, ArenaTurnEvent, Chicken, GameState, LivestockAnimal, QuestEntry } from '../types/state';
import { calendar } from './calendar';
import { aliveChickens, hearts } from './coop';
import { allItems, grantItem, invTake, itemSellValue, parseEggKey } from './inventory';
import { rand } from './rng';
import { barnReady } from './ranch';
import { clamp, hasOwn } from './validators';

// ---------- Collection / Compendium ----------
export function collectionStats(s: GameState) {
  let total = 0;
  let found = 0;
  const byTab: Record<string, { found: number; total: number; pct: number }> = {};
  for (const tab of COLLECTION_TABS) {
    let tf = 0;
    for (const k of tab.items) {
      total++;
      if (s.collection.discovered[k]) {
        found++;
        tf++;
      }
    }
    byTab[tab.id] = { found: tf, total: tab.items.length, pct: Math.round((tf / tab.items.length) * 100) };
  }
  return { found, total, pct: total ? Math.round((found / total) * 100) : 0, byTab };
}

export function claimCollectionReward(s: GameState, pct: number): ActionResult {
  const ms = COLLECTION_MILESTONES.find(m => m.pct === pct);
  if (!ms) return { ok: false, reason: 'invalid' };
  if (s.collection.rewardsClaimed.includes(pct)) return { ok: false, reason: 'already' };
  if (collectionStats(s).pct < pct) return { ok: false, reason: 'locked' };
  s.collection.rewardsClaimed.push(pct);
  s.player.money += ms.prize;
  s.stats.moneyEarned += ms.prize;
  return { ok: true, prize: ms.prize, pct };
}

// ---------- Score & Expanded Rank (0..7) ----------
export function farmScore(s: GameState): number {
  const alive = aliveChickens(s);
  const ranchAlive = s.ranch.animals.filter(a => a.alive);
  const barnLevel = s.ranch.built ? (s.ranch.cap > 6 ? 2 : 1) : 0;
  const ranchScore =
    ranchAlive.reduce((a, x) => a + 40 + Math.floor((x.aff || 0) / 100) * 10, 0) + barnLevel * 120;
  const petsOwned = Object.values(s.p3.pets).filter(Boolean).length;
  const petAffScore = (['cat', 'dog'] as const).reduce(
    (sum, k) => sum + (s.p3.pets[k] ? Math.floor((s.p42?.pets?.[k]?.aff ?? 0) / 100) * 10 : 0),
    0
  );
  const compendiumScore = collectionStats(s).pct * 4;
  const houseLv = Number(s.p43.done.house ?? 0);
  const coopLv = s.coop.level ?? 1; // Bug #11 fix!
  const upgScore = (coopLv > 1 ? (coopLv - 1) * 100 : 0) + houseLv * 150 + petsOwned * 80 + petAffScore + compendiumScore;
  const prestigeScore = PRESTIGE_PROJECTS.reduce(
    (sum, p) => sum + (s.p50.prestige[p.id] ? p.score : 0),
    0
  );
  return (
    s.stats.eggsShipped * 2 +
    alive.reduce((a, c) => a + hearts(c) * 10, 0) +
    alive.length * 30 +
    Math.floor(s.stats.moneyEarned / 100) +
    s.stats.hatched * 20 +
    alive.filter(c => c.breed === 'golden').length * 300 +
    s.spirits.length * 20 +
    (s.spouse ? 200 : 0) +
    (s.stats.fishCaught || 0) * 3 +
    (s.p3.stats.questsDone || 0) * 25 +
    (s.mine.deepest || 0) * 10 +
    Object.values(s.npc).reduce((a, n) => a + Math.floor(n.aff / 100) * 5, 0) +
    ranchScore +
    upgScore +
    prestigeScore
  );
}

export function farmRank(score: number): string {
  let r = RANKS[0];
  for (const x of RANKS) if (score >= x.min) r = x;
  return r.key;
}

export function checkStory(s: GameState): string[] {
  const done: string[] = [];
  while (s.story.chapter < CHAPTERS.length && CHAPTERS[s.story.chapter].check(s)) {
    done.push(CHAPTERS[s.story.chapter].id);
    s.story.chapter++;
  }
  if (s.story.chapter >= CHAPTERS.length && !s.story.ending) {
    s.story.ending = true;
    done.push('ending');
  }
  return done;
}

// ---------- Livestock Contest (null-guard fix L11) ----------
export function contestDay(s: GameState, kind?: LivestockKind | null): boolean {
  if (!kind || (kind !== 'cow' && kind !== 'sheep')) return false;
  const c = calendar(s.time.day);
  const d = BALANCE.P42.CONTEST[kind];
  return c.season === d.season && c.date === d.date;
}

export function enterContest(s: GameState, animal: LivestockAnimal): ActionResult {
  const kind = animal.kind;
  const key = `${kind}-y${calendar(s.time.day).year}`;
  if (!contestDay(s, kind)) return { ok: false, reason: 'notToday' };
  if (s.p42.contest[key]) return { ok: false, reason: 'already' };
  if (!animal.alive || animal.stage === 'baby') return { ok: false, reason: 'young' };
  if (animal.sick) return { ok: false, reason: 'sick' };
  const C = BALANCE.P42.CONTEST;
  const h = Math.floor(clamp(animal.aff, 0, 1000) / 100);
  // P2-28 fix: transparent deterministic baseline (no hidden RNG failure when meeting Gold hearts + health)
  // and enforce minimum health (>= 50%) for Silver too
  const score = h * 10 + animal.health * 0.3 + Math.max(0, s.luck.today || 0) * 2;
  // R7-P2-04 fix: align Gold score threshold with documented MIN_HEARTS (7) + MIN_HEALTH (80): 7*10 + 80*0.3 = 94
  const win = h >= C.MIN_HEARTS && animal.health >= C.MIN_HEALTH && score >= 94;
  const second = !win && h >= 5 && animal.health >= 50;
  const result = win ? 'gold' : second ? 'silver' : 'lose';
  // R6B-P2-12 Cozy rule: only lock the year on medal win (gold/silver) so player can retry another animal on loss!
  if (win || second) {
    s.p42.contest[key] = result;
  }
  // R6B-P1-04 fix: apply prestige_festival (+10%) prize bonus AND increment stats.festivalWins on win!
  const festMult = s.p50?.prestige?.prestige_festival ? 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT : 1;
  let prize = 0;
  if (win) {
    prize = Math.round(C.PRIZE * festMult);
    s.player.money += prize;
    s.stats.moneyEarned += prize;
    s.stats.festivalWins++;
    grantItem(s, 'ribbon_gold', 1, { allowOverflow: true });
    animal.gradeBonus = Math.min(3, (animal.gradeBonus ?? 0) + 1);
  } else if (second) {
    prize = Math.round((C.PRIZE / 3) * festMult);
    s.player.money += prize;
    s.stats.moneyEarned += prize;
    grantItem(s, 'ribbon_silver', 1, { allowOverflow: true });
  }
  return { ok: true, result, name: animal.name, prize };
}

export type ContestOutcome = 'gold' | 'silver' | 'lose';

export interface ContestRivalEntry {
  ownerNpc: AllNpcId;
  entryNameTh: string;
  entryNameEn: string;
  spriteKey: string;
  scores: [number, number, number];
  total: number;
}

export interface ContestStagePlan {
  category: 'egg' | 'chicken' | 'cow' | 'sheep';
  playerEntryName: string;
  playerSpriteKey: string;
  playerScores: [number, number, number];
  playerTotal: number;
  rivals: [ContestRivalEntry, ContestRivalEntry];
  outcome: ContestOutcome;
  prize: number;
  bonusItem?: 'golden_egg' | 'ribbon_gold' | 'ribbon_silver';
  judges: [AllNpcId, AllNpcId, AllNpcId];
}

const CONTEST_RIVALS: Record<
  'egg' | 'chicken' | 'cow' | 'sheep',
  ReadonlyArray<{ ownerNpc: AllNpcId; th: string; en: string; spriteKey: string }>
> = {
  egg: [
    { ownerNpc: 'cook',      th: 'ไข่เป็ดน้ำค้าง', en: 'Dewdrop Egg',   spriteKey: 'eggA' },
    { ownerNpc: 'carpenter', th: 'ไข่บ้านไร่',     en: 'Teak Farm Egg', spriteKey: 'eggB' },
  ],
  chicken: [
    { ownerNpc: 'smith',     th: 'เจ้าทับทิม',   en: 'Ruby',   spriteKey: 'roo_rir_0' },
    { ownerNpc: 'cook',      th: 'น้องทองม้วน', en: 'Goldie', spriteKey: 'hen_golden_0' },
  ],
  cow: [
    { ownerNpc: 'carpenter', th: 'แม่น้ำผึ้ง', en: 'Honeybell', spriteKey: 'cow_0' },
    { ownerNpc: 'smith',     th: 'เจ้านมข้น',   en: 'Creamy',    spriteKey: 'cow_0' },
  ],
  sheep: [
    { ownerNpc: 'teller',    th: 'น้องปุยฝ้าย', en: 'Cotton', spriteKey: 'sheep_0' },
    { ownerNpc: 'cook',      th: 'เจ้าสำลี',    en: 'Fluffy', spriteKey: 'sheep_0' },
  ],
};

const CONTEST_JUDGES: Record<'egg' | 'chicken' | 'cow' | 'sheep', [AllNpcId, AllNpcId, AllNpcId]> = {
  egg:     ['pha', 'cook', 'vet'],
  chicken: ['pha', 'vet', 'rancher'],
  cow:     ['rancher', 'vet', 'pha'],
  sheep:   ['rancher', 'cook', 'pha'],
};

/** Pure deterministic 3-judge scoreboard builder aligned with core enterFestival/chickenFestival/enterContest outcome. */
export function buildContestStagePlan(opts: {
  category: 'egg' | 'chicken' | 'cow' | 'sheep';
  playerEntryName: string;
  playerSpriteKey: string;
  outcome: ContestOutcome;
  prize: number;
  bonusItem?: 'golden_egg' | 'ribbon_gold' | 'ribbon_silver';
  qualityHint?: number; // 0..10 (e.g. hearts or egg grade strength)
}): ContestStagePlan {
  const q = clamp(opts.qualityHint ?? (opts.outcome === 'gold' ? 9.5 : opts.outcome === 'silver' ? 8.2 : 6.4), 4, 10);
  const round1 = (v: number) => Math.round(clamp(v, 5.0, 10.0) * 10) / 10;

  let pScores: [number, number, number];
  let r1Scores: [number, number, number];
  let r2Scores: [number, number, number];

  if (opts.outcome === 'gold') {
    pScores  = [round1(9.3 + (q - 8) * 0.25), round1(9.5 + (q - 8) * 0.2), round1(9.4 + (q - 8) * 0.22)];
    r1Scores = [8.7, 8.9, 8.8];
    r2Scores = [8.2, 8.4, 8.3];
  } else if (opts.outcome === 'silver') {
    pScores  = [round1(8.5 + (q - 6) * 0.12), round1(8.7 + (q - 6) * 0.1), round1(8.6 + (q - 6) * 0.1)];
    r1Scores = [9.2, 9.4, 9.3];
    r2Scores = [7.9, 8.1, 8.0];
  } else {
    pScores  = [round1(6.8 + (q - 4) * 0.2), round1(7.1 + (q - 4) * 0.18), round1(6.9 + (q - 4) * 0.18)];
    r1Scores = [9.1, 9.3, 9.2];
    r2Scores = [8.4, 8.6, 8.5];
  }

  const sum = (a: [number, number, number]) => Math.round((a[0] + a[1] + a[2]) * 10) / 10;
  const defs = CONTEST_RIVALS[opts.category];
  const r1: ContestRivalEntry = {
    ownerNpc: defs[0].ownerNpc,
    entryNameTh: defs[0].th,
    entryNameEn: defs[0].en,
    spriteKey: defs[0].spriteKey,
    scores: r1Scores,
    total: sum(r1Scores),
  };
  const r2: ContestRivalEntry = {
    ownerNpc: defs[1].ownerNpc,
    entryNameTh: defs[1].th,
    entryNameEn: defs[1].en,
    spriteKey: defs[1].spriteKey,
    scores: r2Scores,
    total: sum(r2Scores),
  };

  return {
    category: opts.category,
    playerEntryName: opts.playerEntryName,
    playerSpriteKey: opts.playerSpriteKey,
    playerScores: pScores,
    playerTotal: sum(pScores),
    rivals: [r1, r2],
    outcome: opts.outcome,
    prize: opts.prize,
    bonusItem: opts.bonusItem,
    judges: CONTEST_JUDGES[opts.category],
  };
}

// ---------- Chicken Race ----------
export function raceEligible(s: GameState): Chicken[] {
  return aliveChickens(s).filter(c => (c.stage === 'adult' || c.stage === 'elder') && !c.sick);
}

export function raceSpeed(c: Chicken): number {
  const b = RACE_BREED[c.breed] ?? 1;
  const h = hearts(c);
  const hp = clamp(c.health, 1, 100) / 100;
  return 14 * b * (0.85 + h * 0.03) * Math.sqrt(hp);
}

export function raceCanStart(s: GameState, cid: number, tierIdx: number): ActionResult {
  const tier = RACE_TIERS[tierIdx];
  const c = s.chickens.find(x => x.id === cid && x.alive);
  if (!tier) return { ok: false, reason: 'tier' };
  if (!c || (c.stage !== 'adult' && c.stage !== 'elder')) return { ok: false, reason: 'young' };
  if (c.sick) return { ok: false, reason: 'sick' };
  if (s.p3.race.today >= BALANCE.RACE_MAX_PER_DAY) return { ok: false, reason: 'limit' };
  if (s.player.money < tier.fee) return { ok: false, reason: 'money' };
  return { ok: true, c, tier };
}

export function raceStart(s: GameState, cid: number, tierIdx: number): ActionResult {
  const chk = raceCanStart(s, cid, tierIdx);
  if (!chk.ok) return chk;
  const tier = RACE_TIERS[tierIdx];
  const c = chk.c as Chicken;
  s.player.money -= tier.fee;
  s.p3.race.today++;
  s.p3.race.races++;
  const base = 14;
  const ai = tier.ai.map(m => base * m * (0.96 + rand(s) * 0.08));
  return { ok: true, you: raceSpeed(c), ai, tier, tierIdx };
}

export function raceFinish(s: GameState, cid: number, tierIdx: number, place: number): { money: number; place: number } {
  const tier = RACE_TIERS[tierIdx];
  const c = s.chickens.find(x => x.id === cid);
  let money = 0;
  if (place === 1) {
    money = tier.prize;
    s.p3.race.wins++;
    s.p3.race.best[tier.id] = 1;
  } else if (place === 2) {
    money = tier.fee;
  }
  if (money) {
    s.player.money += money;
    s.stats.moneyEarned += money;
  }
  if (c) c.aff = clamp(c.aff + (place === 1 ? 30 : 10), 0, 1000);
  return { money, place };
}

export interface RaceTrackGimmick {
  lane: number;
  kind: 'gust' | 'mud';
  start: number;
  end: number;
}

export const RACE_TRACK_CONFIG = {
  GOLD_MIN: 0.37,
  GOLD_MAX: 0.63,
  TURBO_BOOST: 8.5,
  TURBO_DURATION: 1.25,
  COZY_CHEER_BOOST: 2.6,
  COZY_CHEER_DURATION: 0.72,
  CHEER_COOLDOWN: 0.82,
  GUST_MULT: 1.38,
  MUD_MULT: 0.72,
} as const;

/** Evaluate single-button Golden-Zone timing cheer (Cozy rule: zero penalty on miss!). */
export function evaluateRaceCheer(cursorPos: number): { golden: boolean; boost: number; duration: number } {
  const pos = clamp(cursorPos, 0, 1);
  if (pos >= RACE_TRACK_CONFIG.GOLD_MIN && pos <= RACE_TRACK_CONFIG.GOLD_MAX) {
    return { golden: true, boost: RACE_TRACK_CONFIG.TURBO_BOOST, duration: RACE_TRACK_CONFIG.TURBO_DURATION };
  }
  return { golden: false, boost: RACE_TRACK_CONFIG.COZY_CHEER_BOOST, duration: RACE_TRACK_CONFIG.COZY_CHEER_DURATION };
}

/** Merge a cheer boost onto a racer without letting a weaker cheer extend Turbo timer or clear mud immunity. */
export function applyRaceCheerBoost(
  cur: { boost: number; boostTimer: number; turboActive: boolean },
  res: { boost: number; duration: number; golden: boolean }
): { boost: number; boostTimer: number; turboActive: boolean } {
  if (cur.boostTimer <= 0 || res.boost >= cur.boost) {
    return {
      boost: res.boost,
      boostTimer: Math.max(cur.boostTimer, res.duration),
      turboActive: (cur.boostTimer > 0 && cur.turboActive) || res.golden,
    };
  }
  return {
    boost: cur.boost,
    boostTimer: cur.boostTimer,
    turboActive: cur.turboActive || res.golden,
  };
}

/** Speed multiplier from track gimmicks in a lane (Turbo Dash skims cleanly over mud puddles!). */
export function raceGimmickSpeedMult(
  progressPct: number,
  laneGimmicks: ReadonlyArray<{ kind: 'gust' | 'mud'; start: number; end: number }>,
  turboActive: boolean
): { mult: number; activeKind: 'gust' | 'mud' | null } {
  for (const g of laneGimmicks) {
    if (progressPct >= g.start && progressPct <= g.end) {
      if (g.kind === 'gust') return { mult: RACE_TRACK_CONFIG.GUST_MULT, activeKind: 'gust' };
      return { mult: turboActive ? 1.0 : RACE_TRACK_CONFIG.MUD_MULT, activeKind: 'mud' };
    }
  }
  return { mult: 1.0, activeKind: null };
}

/** Generate balanced per-lane tailwind gusts and mud puddles so every 4-lane race feels fair and lively. */
export function buildRaceTrackGimmicks(tierIdx: number): RaceTrackGimmick[] {
  const shift = (tierIdx % 3) * 4;
  return [
    { lane: 0, kind: 'gust', start: 26 + shift, end: 37 + shift },
    { lane: 0, kind: 'mud',  start: 62 + shift, end: 72 + shift },
    { lane: 1, kind: 'mud',  start: 30 + shift, end: 40 + shift },
    { lane: 1, kind: 'gust', start: 66 + shift, end: 77 + shift },
    { lane: 2, kind: 'gust', start: 22 + shift, end: 33 + shift },
    { lane: 2, kind: 'mud',  start: 56 + shift, end: 66 + shift },
    { lane: 3, kind: 'mud',  start: 35 + shift, end: 45 + shift },
    { lane: 3, kind: 'gust', start: 69 + shift, end: 80 + shift },
  ];
}

// ---------- Daily Quests ----------
export function genQuests(s: GameState): void {
  const p = s.p3;
  p.questDay = s.time.day;
  const cal = calendar(s.time.day);
  const ids = Object.keys(QUEST_POOL);
  const out: QuestEntry[] = [];
  const hasBarn = barnReady(s);
  const hasCow = hasBarn && s.ranch.animals.some(a => a.alive && a.kind === 'cow');
  const hasSheep = hasBarn && s.ranch.animals.some(a => a.alive && a.kind === 'sheep');

  for (let i = 0; i < BALANCE.QUESTS_PER_DAY && ids.length; i++) {
    const npc = ids.splice(Math.floor(rand(s) * ids.length), 1)[0] as AllNpcId;
    const rawPool = QUEST_POOL[npc];
    const filt = rawPool.filter(([cat]) => {
      if ((cat === 'milk' || cat === 'cheese') && !hasCow) return false;
      if (cat === 'wool' && !hasSheep) return false;
      if (!cat.startsWith('crop_')) return true;
      const cid = cat.slice(5);
      return !hasOwn(CROPS, cid) || CROPS[cid as keyof typeof CROPS].seasons.includes(cal.season);
    });
    const pool = filt.length ? filt : rawPool;
    const [cat, a, b, unit] = pool[Math.floor(rand(s) * pool.length)];
    const qty = a + Math.floor(rand(s) * (b - a + 1));
    out.push({
      id: s.time.day * 10 + i,
      npc,
      cat,
      qty,
      money: Math.round((qty * unit * 1.5) / 10) * 10,
      aff: 40,
      done: false,
    });
  }
  p.quests = out;
}

export function questItems(s: GameState, cat: string): Array<[string, number]> {
  const star = s.p34.starred;
  return allItems(s)
    .filter(([k]) => {
      if (star[k]) return false;
      if (cat === 'eggB') {
        if (!k.startsWith('egg:')) return false;
        const e = parseEggKey(k.slice(4));
        return !!e && e.grade !== 'C' && e.breed !== 'golden';
      }
      if (cat === 'fish') {
        if (!k.startsWith('fish_')) return false;
        const fid = k.slice(5);
        if (!hasOwn(FISH, fid)) return true;
        const def = FISH[fid as keyof typeof FISH];
        // R3-P2-03 fix: protect deep-sea and Tier-3 trophy fish from generic fish quests (matches cooking protection)
        return def.tier < 3 && !def.where.includes('deep_sea');
      }
      if (cat === 'dish') return k.startsWith('dish_');
      if (cat === 'milk') return k.startsWith('milk_');
      if (cat === 'wool') return k.startsWith('wool_');
      if (cat === 'cheese') return k.startsWith('cheese_');
      return k === cat;
    })
    .sort((x, y) => itemSellValue(x[0]) - itemSellValue(y[0]));
}

export function questHave(s: GameState, q: QuestEntry): number {
  return questItems(s, q.cat).reduce((a, [, n]) => a + n, 0);
}

export function deliverQuest(s: GameState, qid: number): ActionResult {
  const q = s.p3.quests.find(x => x.id === qid);
  if (!q || q.done) return { ok: false, reason: 'none' };
  const have = questHave(s, q);
  if (have < q.qty) return { ok: false, reason: 'missing', have };
  let left = q.qty;
  for (const [k, n] of questItems(s, q.cat)) {
    const take = Math.min(n, left);
    invTake(s, k, take);
    left -= take;
    if (!left) break;
  }
  q.done = true;
  s.player.money += q.money;
  s.stats.moneyEarned += q.money;
  const affMult = s.p50?.prestige?.prestige_festival ? 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT : 1;
  const affGain = Math.round(q.aff * affMult);
  s.npc[q.npc].aff = clamp(s.npc[q.npc].aff + affGain, 0, 1000);
  s.p3.stats.questsDone++;
  return { ok: true, money: q.money, npc: q.npc, aff: affGain };
}

// ---------- Rooster Arena ----------
export function fighterStats(s: GameState, c: Chicken) {
  const h = hearts(c);
  const isRooster = c.sex === 'rooster';
  const breedBonus = {
    native:  { hp: 1.05, atk: 1.05, def: 1.00, spd: 1.15, crit: 0.14 },
    leghorn: { hp: 0.95, atk: 1.00, def: 0.95, spd: 1.25, crit: 0.16 },
    rir:     { hp: 1.12, atk: 1.22, def: 1.05, spd: 0.95, crit: 0.12 },
    silkie:  { hp: 1.05, atk: 0.98, def: 1.22, spd: 1.05, crit: 0.22 },
    golden:  { hp: 1.22, atk: 1.25, def: 1.20, spd: 1.18, crit: 0.25 },
  }[c.breed];
  const sexMult = isRooster ? 1.22 : 1.0;
  const healthMult = 0.5 + 0.5 * (Math.max(10, c.health) / 100);
  const luckBonus = (s.luck.today || 0) * 1.5;
  return {
    maxHp: Math.round((58 + h * 9 + Math.min(24, c.ageDays * 0.6)) * breedBonus.hp * sexMult * healthMult),
    atk: Math.round((12 + h * 2.2 + Math.min(8, c.ageDays * 0.2)) * breedBonus.atk * sexMult * healthMult + Math.max(0, luckBonus)),
    def: Math.round((7 + h * 1.5) * breedBonus.def * sexMult * healthMult),
    spd: Math.round((10 + h * 1.2) * breedBonus.spd),
    crit: Math.min(0.45, breedBonus.crit + h * 0.012 + Math.max(0, (s.luck.today || 0) * 0.03)),
  };
}

export function startArenaMatch(s: GameState, chickenId: number, tierIdx: number): ActionResult {
  if (s.arena.foughtToday >= BALANCE.ARENA_MAX_PER_DAY) return { ok: false, reason: 'arena_limit' };
  const c = s.chickens.find(x => x.id === chickenId && x.alive);
  if (!c) return { ok: false, reason: 'no_chicken' };
  if (c.stage === 'chick') return { ok: false, reason: 'too_young' };
  if (c.sick) return { ok: false, reason: 'sick' };
  const opp = ARENA_OPPONENTS[tierIdx];
  if (!opp) return { ok: false, reason: 'invalid' };
  if (s.player.money < opp.entry) return { ok: false, reason: 'money' };
  s.player.money -= opp.entry;
  s.arena.foughtToday++;
  const ps = fighterStats(s, c);
  const battle: ArenaBattle = {
    turn: 1,
    done: false,
    winner: null,
    tierIdx,
    opp,
    player: {
      id: c.id, name: c.name, breed: c.breed, sex: c.sex,
      hp: ps.maxHp, maxHp: ps.maxHp, atk: ps.atk, def: ps.def, spd: ps.spd, crit: ps.crit,
      sp: 25, guarding: false,
    },
    enemy: {
      id: opp.id, hp: opp.hp, maxHp: opp.hp, atk: opp.atk, def: opp.def, spd: opp.spd, crit: 0.12,
      sp: 20, guarding: false,
    },
    log: [],
  };
  return { ok: true, battle };
}

function calcDamage(
  attacker: { atk: number; crit: number },
  defender: { def: number; guarding: boolean },
  mult: number,
  varRng: number,
  critRng: number
) {
  const raw = attacker.atk * mult - defender.def * 0.45;
  const variance = 0.9 + varRng * 0.22;
  let dmg = Math.max(4, Math.round(raw * variance));
  const isCrit = critRng < attacker.crit;
  if (isCrit) dmg = Math.round(dmg * 1.45);
  if (defender.guarding) dmg = Math.max(2, Math.round(dmg * 0.4));
  return { dmg, isCrit };
}

export function arenaTurn(s: GameState, b: ArenaBattle, move: 'peck' | 'wing' | 'guard' | 'special'): ActionResult {
  if (!b || b.done) return { ok: false, reason: 'done' };
  const p = b.player;
  const e = b.enemy;
  p.guarding = false;
  e.guarding = false;
  const events: ArenaTurnEvent[] = [];
  const er = rand(s);
  const eMove: 'peck' | 'wing' | 'guard' | 'special' =
    e.sp >= 100 ? 'special' : er < 0.52 ? 'peck' : er < 0.8 ? 'wing' : 'guard';
  if (move === 'guard') p.guarding = true;
  if (eMove === 'guard') e.guarding = true;

  const pFirst = move === 'guard' ? true : eMove === 'guard' ? false : p.spd >= e.spd;
  const order: Array<['player' | 'enemy', typeof move]> = pFirst
    ? [['player', move], ['enemy', eMove]]
    : [['enemy', eMove], ['player', move]];

  for (const [who, mv] of order) {
    if (p.hp <= 0 || e.hp <= 0) break;
    const atk = who === 'player' ? p : e;
    const def = who === 'player' ? e : p;
    const rv = rand(s);
    const cv = rand(s);
    if (mv === 'guard') {
      atk.sp = Math.min(100, atk.sp + 28);
      events.push({ who, mv, dmg: 0, spGain: 28 });
    } else if (mv === 'peck') {
      const { dmg, isCrit } = calcDamage(atk, def, 1.0, rv, cv);
      def.hp = Math.max(0, def.hp - dmg);
      atk.sp = Math.min(100, atk.sp + 22);
      events.push({ who, mv, dmg, isCrit });
    } else if (mv === 'wing') {
      const { dmg, isCrit } = calcDamage(atk, def, 1.4, rv, cv);
      def.hp = Math.max(0, def.hp - dmg);
      const recoil = Math.max(2, Math.round(atk.maxHp * 0.05));
      atk.hp = Math.max(1, atk.hp - recoil);
      atk.sp = Math.min(100, atk.sp + 30);
      events.push({ who, mv, dmg, isCrit, recoil });
    } else {
      if (atk.sp < 100) {
        const { dmg, isCrit } = calcDamage(atk, def, 1.0, rv, cv);
        def.hp = Math.max(0, def.hp - dmg);
        atk.sp = Math.min(100, atk.sp + 22);
        events.push({ who, mv: 'peck', dmg, isCrit });
      } else {
        atk.sp = 0;
        const { dmg, isCrit } = calcDamage(atk, def, 2.05, rv, cv);
        def.hp = Math.max(0, def.hp - dmg);
        events.push({ who, mv: 'special', dmg, isCrit });
      }
    }
    if (mv !== 'guard' && def.guarding && def.hp > 0) {
      const counter = Math.max(3, Math.round(def.atk * 0.55));
      atk.hp = Math.max(0, atk.hp - counter);
      events.push({ who: who === 'player' ? 'enemy' : 'player', mv: 'counter', dmg: counter });
    }
  }

  b.log.push({ turn: b.turn, events });
  b.turn++;
  if (e.hp <= 0 || p.hp <= 0) {
    b.done = true;
    if (e.hp <= 0) {
      b.winner = 'player';
      s.player.money += b.opp.prize;
      s.stats.moneyEarned += b.opp.prize;
      s.arena.wins++;
      s.arena.streak++;
      s.stats.arenaWins++;
      if (b.opp.tier > s.arena.bestTier) s.arena.bestTier = b.opp.tier;
      if (!s.arena.trophies.includes(b.opp.id)) s.arena.trophies.push(b.opp.id);
      const ch = s.chickens.find(x => x.id === p.id);
      if (ch) ch.aff = Math.min(1000, ch.aff + 25);
    } else {
      b.winner = 'enemy';
      s.arena.streak = 0;
    }
  }
  return { ok: true, events, done: b.done, winner: b.winner };
}
