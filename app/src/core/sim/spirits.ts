/* Rice spirits: squad, throw order, energy, auto-jobs + XP, quarrels, Mae Phosop group blessing, pets. */
import { BALANCE } from '../config/balance';
import { FORAGE } from '../data/crops';
import { RECIPES } from '../data/recipes';
import { FISH, JUNK, SPIRITS } from '../data/world';
import type { ForageId, PetKind, SpiritJob } from '../types/data';
import type { ActionResult, DayReportEntry, GameState, Spirit, SpiritGrowthEvent, SpiritJobLogEntry } from '../types/state';
import { aliveChickens, consumeFeed } from './coop';
import { recordCollectionKey } from './farm';
import { fishPool, rollFish, rollShell, treasureLoot } from './fishing';
import { allItems, consumeItem, grantItem, hasBagRoom, invAdd, invTake, itemSellValue, matchCat, parseDishKey } from './inventory';
import { pick, rand } from './rng';
import { clamp, hasOwn, hasTvItem, isStarred } from './validators';

export function updateSpiritStage(sp: Spirit): boolean {
  const th = BALANCE.SPIRIT_STAGE_XP;
  const target: 0 | 1 | 2 = sp.xp >= th[2] ? 2 : sp.xp >= th[1] ? 1 : 0;
  if (target > sp.stage && sp.happy >= 50) {
    sp.stage = target;
    return true;
  }
  return false;
}

export function spiritXP(s: GameState, id: number, n = 1): boolean {
  const sp = s.spirits.find(x => x.id === id);
  if (!sp) return false;
  sp.xp += n;
  return updateSpiritStage(sp);
}

export function befriend(s: GameState, wildId: number, key: string): ActionResult {
  const w = s.wild.find(x => x.id === wildId);
  if (!w) return { ok: false, reason: 'gone' };
  if (s.spirits.length >= BALANCE.MAX_SPIRITS) return { ok: false, reason: 'full' };
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  if (!matchCat(key, w.fav)) return { ok: false, reason: 'notFav' };
  if (!invTake(s, key, 1)) return { ok: false, reason: 'none' };
  s.wild = s.wild.filter(x => x !== w);
  const sp: Spirit = {
    id: s.nextSpiritId++,
    type: w.type,
    stage: 0,
    xp: 0,
    happy: BALANCE.SPIRIT_HAPPY_START,
    en: BALANCE.SPIRIT_ENERGY.MAX,
  };
  s.spirits.push(sp);
  syncSpiritOrder(s);
  return { ok: true, sp };
}

export function findFavItem(s: GameState, fav: string): string | null {
  return allItems(s).find(([k]) => !isStarred(s, k) && matchCat(k, fav))?.[0] ?? null;
}

export function putRice(s: GameState, n: number): number {
  if (isStarred(s, 'rice')) return 0;
  const room = Math.max(0, BALANCE.GRANARY_MAX - s.granary);
  const qty = Math.min(room, Math.max(0, Math.floor(Number.isFinite(n) ? n : 0)), s.inv.rice ?? 0);
  if (qty <= 0) return 0;
  s.inv.rice -= qty;
  if (s.inv.rice <= 0) delete s.inv.rice;
  s.granary += qty;
  return qty;
}

/** Withdraw rice from Spirit Granary back into player's bag (R6-A03-04). */
export function takeRice(s: GameState, n: number): ActionResult {
  const qty = Math.min(s.granary, Math.max(0, Math.floor(Number.isFinite(n) ? n : 0)));
  if (qty <= 0) return { ok: false, reason: 'none' };
  if (!hasBagRoom(s, 'rice')) return { ok: false, reason: 'bagFull' };
  s.granary -= qty;
  invAdd(s, 'rice', qty);
  return { ok: true, n: qty };
}

export function spawnWild(s: GameState, spotCount = BALANCE.WILD_SPOTS): void {
  s.wild = [];
  if (!spotCount) return;
  const [a, b] = BALANCE.WILD_SPIRITS_PER_DAY;
  const n = a + Math.floor(rand(s) * (b - a + 1));
  const used = new Set<number>();
  for (let i = 0; i < n; i++) {
    let spot = Math.floor(rand(s) * spotCount);
    let g = 0;
    while (used.has(spot) && g++ < 10) spot = Math.floor(rand(s) * spotCount);
    used.add(spot);
    const r = rand(s);
    const type = r < 0.45 ? 'hom' : r < 0.75 ? 'niao' : 'berry';
    s.wild.push({ id: s.nextWildId++, type, fav: pick(s, SPIRITS[type].fav), spot });
  }
}

export function spiritTrough(s: GameState): boolean {
  if (s.coop.trough >= aliveChickens(s).length) return false;
  if (consumeFeed(s, 1) <= 0) return false;
  s.coop.trough++;
  return true;
}

export function spiritTroughFull(s: GameState): boolean {
  let n = 0;
  while (spiritTrough(s)) n++;
  return n > 0;
}

export function spiritSwimCatch(
  s: GameState,
  where: 'pond' | 'river' | 'sea',
  sp?: Spirit,
  grew?: SpiritGrowthEvent[]
): string | null {
  if (sp && !spiritCanWork(sp, s)) return null;
  const pool = fishPool(s, where).filter(f => FISH[f].tier === 1);
  if (!pool.length) return null;
  const f = pick(s, pool);
  // Check bag capacity BEFORE deducting spirit energy
  const res = grantItem(s, `fish_${f}`, 1);
  if (!res.ok) return null;
  if (sp) {
    spiritWork(s, sp, 'fish');
    if (spiritXP(s, sp.id, BALANCE.P45.SP_JOB_XP) && grew) {
      grew.push({ id: sp.id, type: sp.type, stage: sp.stage });
    }
  }
  s.stats.fishCaught++;
  recordCollectionKey(s, `fish_${f}`, 1);
  return f;
}

export function spiritFortune(s: GameState, sp: Spirit | null): ActionResult {
  if (!sp || sp.stage < 2) return { ok: false, reason: 'young' };
  s.luck.known = true;
  return { ok: true, luck: s.luck.today };
}

// ---------- Energy ----------
export function spiritCost(kind: string): number {
  const E = BALANCE.SPIRIT_ENERGY;
  return kind === 'rock' ? E.COST_ROCK : kind === 'fish' ? E.COST_FISH : E.COST;
}

export function spiritWork(s: GameState, sp: Spirit, kind: string): number {
  sp.en = clamp((sp.en ?? BALANCE.SPIRIT_ENERGY.MAX) - spiritCost(kind), 0, BALANCE.SPIRIT_ENERGY.MAX);
  return sp.en;
}

export function inQuarrel(s: GameState, id: number): boolean {
  const q = s.p42.quarrel;
  return !!(q && (q.a === id || q.b === id) && !q.fed[id]);
}

export function spiritCanWork(sp: Spirit, s?: GameState): boolean {
  if (s && inQuarrel(s, sp.id)) return false;
  return (sp.en ?? BALANCE.SPIRIT_ENERGY.MAX) > 0;
}

export function spiritSpeedMult(sp: Spirit): number {
  return (sp.en ?? BALANCE.SPIRIT_ENERGY.MAX) < BALANCE.SPIRIT_ENERGY.LOW ? BALANCE.SPIRIT_ENERGY.LOW_SPEED : 1;
}

export function spiritGroups(s: GameState): Record<string, { n: number; sum: number; tired: number; avg: number }> {
  const out: Record<string, { n: number; sum: number; tired: number; avg: number }> = {};
  for (const sp of s.spirits) {
    const g = out[sp.type] ?? (out[sp.type] = { n: 0, sum: 0, tired: 0, avg: 0 });
    const e = sp.en ?? BALANCE.SPIRIT_ENERGY.MAX;
    g.n++;
    g.sum += e;
    if (e <= 0) g.tired++;
  }
  for (const g of Object.values(out)) g.avg = Math.round(g.sum / g.n);
  return out;
}

export function spiritFoodOptions(s: GameState, sp: Spirit): Array<{ key: string; n: number; gain: number }> {
  const fav = SPIRITS[sp.type].fav;
  const tierRank = (k: string): number => (k.endsWith(':SS') ? 2 : k.endsWith(':S') ? 1 : 0);
  return allItems(s)
    .filter(([k]) => {
      if (isStarred(s, k)) return false;
      if (k.startsWith('dish_')) {
        const parsed = parseDishKey(k);
        return !!parsed && hasOwn(RECIPES, parsed.id);
      }
      return fav.some(c => matchCat(k, c));
    })
    .map(([k, n]) => {
      if (k.startsWith('dish_')) {
        const parsed = parseDishKey(k)!;
        const mult =
          parsed.tier === 'SS'
            ? BALANCE.GOURMET.MASTERWORK_STAMINA_MULT
            : parsed.tier === 'S'
              ? BALANCE.GOURMET.STAMINA_MULT
              : 1;
        return { key: k, n, gain: Math.round(RECIPES[parsed.id].stamina * mult) };
      }
      return { key: k, n, gain: BALANCE.SPIRIT_ENERGY.FAV_GAIN };
    })
    .sort((a, b) => {
      const td = tierRank(a.key) - tierRank(b.key);
      if (td !== 0) return td;
      const vd = itemSellValue(a.key) - itemSellValue(b.key);
      if (vd !== 0) return vd;
      return a.key.localeCompare(b.key);
    });
}

export function feedSpirit(s: GameState, sp: Spirit | null, key: string): ActionResult {
  if (!sp) return { ok: false, reason: 'none' };
  const maxE = BALANCE.SPIRIT_ENERGY.MAX;
  const prevEn = sp.en ?? maxE;
  const prevHappy = sp.happy ?? 0;
  if (prevEn >= maxE && prevHappy >= 100) return { ok: false, reason: 'full' };
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  const opt = spiritFoodOptions(s, sp).find(o => o.key === key);
  if (!opt) return { ok: false, reason: 'notFood' };
  if (!invTake(s, key, 1)) return { ok: false, reason: 'none' };
  sp.en = clamp(prevEn + opt.gain, 0, maxE);
  sp.happy = clamp(prevHappy + BALANCE.SPIRIT_ENERGY.HAPPY_FEED_GAIN, 0, 100);
  return {
    ok: true,
    en: sp.en,
    gain: sp.en - prevEn,
    happy: sp.happy,
    happyGain: sp.happy - prevHappy,
  };
}

export function blessCost(s: GameState): { free: boolean; rice: number } {
  return s.p41.blessFreeDay !== s.time.day
    ? { free: true, rice: 0 }
    : { free: false, rice: s.spirits.length * BALANCE.SPIRIT_ENERGY.BLESS_RICE_PER_SPIRIT };
}

export function blessAll(s: GameState): ActionResult {
  if (!s.spirits.length) return { ok: false, reason: 'noSpirits' };
  const needsRestore = s.spirits.some(
    sp => (sp.en ?? BALANCE.SPIRIT_ENERGY.MAX) < BALANCE.SPIRIT_ENERGY.MAX || (sp.happy ?? 0) < 100
  );
  if (!needsRestore) return { ok: false, reason: 'full' };
  const c = blessCost(s);
  if (!c.free && s.granary < c.rice) return { ok: false, reason: 'rice', need: c.rice };
  if (c.free) s.p41.blessFreeDay = s.time.day;
  else s.granary -= c.rice;
  for (const sp of s.spirits) {
    sp.en = BALANCE.SPIRIT_ENERGY.MAX;
    sp.happy = 100;
  }
  const festMult = s.p50?.prestige?.prestige_festival ? 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT : 1;
  s.npc.phosop.aff = clamp(s.npc.phosop.aff + Math.round((c.free ? 10 : 5) * festMult), 0, 1000);
  return { ok: true, free: c.free, rice: c.rice, n: s.spirits.length };
}

// ---------- Throw-line order ----------
export function syncSpiritOrder(s: GameState): number[] {
  const ids = s.spirits.map(x => x.id);
  const idSet = new Set(ids);
  const kept = s.p45.spiritOrder.filter(id => idSet.has(id));
  const seen = new Set(kept);
  for (const id of ids) if (!seen.has(id)) { kept.push(id); seen.add(id); }
  s.p45.spiritOrder = kept;
  return kept;
}

export function orderedSpirits(s: GameState): Spirit[] {
  const order = syncSpiritOrder(s);
  const rank = new Map(order.map((id, idx) => [id, idx]));
  return s.spirits.slice().sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
}

export function moveSpiritOrder(s: GameState, spId: number, delta: number): ActionResult {
  const order = syncSpiritOrder(s);
  const i = order.indexOf(spId);
  if (i < 0) return { ok: false, reason: 'missing' };
  const j = i + (delta < 0 ? -1 : 1);
  if (j < 0 || j >= order.length) return { ok: false, reason: 'edge' };
  const tmp = order[i];
  order[i] = order[j];
  order[j] = tmp;
  return { ok: true, order: order.slice() };
}

// ---------- Auto jobs ----------
export function setJob(s: GameState, spId: number, job: SpiritJob | null): ActionResult {
  const sp = s.spirits.find(x => x.id === spId);
  if (!sp) return { ok: false, reason: 'none' };
  if (job && job !== 'water' && job !== 'fish') return { ok: false, reason: 'job' };
  if (job === 'fish' && sp.type !== 'berry') return { ok: false, reason: 'fishBerry' };
  if (job === 'water' && !SPIRITS[sp.type]?.jobs.includes('water')) return { ok: false, reason: 'job' };
  if (job) s.p42.jobs[String(spId)] = job;
  else delete s.p42.jobs[String(spId)];
  return { ok: true };
}

export function spiritFishOnce(
  s: GameState,
  sp: Spirit,
  grew?: SpiritGrowthEvent[]
): string | null {
  if (!sp || sp.type !== 'berry') return null;
  if (!spiritCanWork(sp, s)) return null;
  const r = rand(s);
  const F = BALANCE.P42.SP_FISH;
  const mult = 1 + BALANCE.P45.SP_FISH_STAGE_BONUS * (sp.stage || 0);
  const fishChance = Math.min(0.85, F.fish * mult);
  if (r < fishChance) {
    let fish = rollFish(s, 'pond');
    if (fish && FISH[fish].tier === 3 && rand(s) < 0.5) fish = rollFish(s, 'pond');
    if (fish && FISH[fish].tier === 3 && rand(s) < 0.5) fish = 'nil';
    if (fish) {
      const res = grantItem(s, `fish_${fish}`, 1);
      if (!res.ok) return 'nothing';
      spiritWork(s, sp, 'fish');
      s.stats.fishCaught++;
      recordCollectionKey(s, `fish_${fish}`, 1);
      if (spiritXP(s, sp.id, BALANCE.P45.SP_JOB_XP) && grew) {
        grew.push({ id: sp.id, type: sp.type, stage: sp.stage });
      }
      return `fish_${fish}`;
    }
  }
  if (r < fishChance + F.junk) {
    const j = pick(s, JUNK);
    const res = grantItem(s, j, 1);
    if (!res.ok) return 'nothing';
    spiritWork(s, sp, 'fish');
    if (spiritXP(s, sp.id, BALANCE.P45.SP_JOB_XP) && grew) {
      grew.push({ id: sp.id, type: sp.type, stage: sp.stage });
    }
    return j;
  }
  spiritWork(s, sp, 'fish');
  return 'nothing';
}

export function spiritWaterOnce(
  s: GameState,
  sp: Spirit,
  grew?: SpiritGrowthEvent[]
): string | null {
  if (!SPIRITS[sp.type]?.jobs.includes('water')) return null;
  if (!spiritCanWork(sp, s)) return null;
  if (s.weather.today === 'rain' || s.weather.today === 'storm') return 'idle';
  const k = Object.keys(s.fields).find(key => {
    const f = s.fields[key];
    return !!f.crop && !f.crop.ripe && !f.crop.wilted && !f.watered;
  });
  if (!k) return 'idle';
  s.fields[k].watered = true;
  spiritWork(s, sp, 'water');
  if (spiritXP(s, sp.id, BALANCE.P45.SP_JOB_XP) && grew) {
    grew.push({ id: sp.id, type: sp.type, stage: sp.stage });
  }
  return 'water';
}

export function jobsTick(
  s: GameState,
  minutes: number,
  grew?: SpiritGrowthEvent[]
): SpiritJobLogEntry[] {
  if (!Number.isFinite(minutes) || minutes <= 0) return [];
  const p = s.p42;
  p.jobClock += minutes;
  const log: SpiritJobLogEntry[] = [];
  while (p.jobClock >= BALANCE.P42.SP_JOB_EVERY) {
    p.jobClock -= BALANCE.P42.SP_JOB_EVERY;
    for (const [idStr, job] of Object.entries(p.jobs)) {
      const sp = s.spirits.find(x => x.id === Number(idStr));
      if (!sp) {
        delete p.jobs[idStr];
        continue;
      }
      const out = job === 'fish' ? spiritFishOnce(s, sp, grew) : spiritWaterOnce(s, sp, grew);
      if (out) log.push({ id: sp.id, job, out });
    }
  }
  return log;
}

// ---------- Quarrels ----------
/** Resolves an active overnight quarrel BEFORE spirit departure checks (R9-P3-12). */
export function resolveOvernightQuarrel(s: GameState, report: DayReportEntry[]): boolean {
  const p = s.p42;
  if (!p.quarrel) return false;
  // R14-A05-01: unresolved overnight quarrel applies -10 happiness penalty to unfed spirits
  for (const id of [p.quarrel.a, p.quarrel.b]) {
    if (!p.quarrel.fed[id]) {
      const sp = s.spirits.find(x => x.id === id);
      if (sp) sp.happy = clamp((sp.happy ?? 0) - 10, 0, 100);
    }
  }
  p.quarrel = null;
  report.push({ key: 'rpt_quarrel_over', p: {} });
  return true;
}

export function maybeQuarrel(s: GameState, report: DayReportEntry[]): void {
  const p = s.p42;
  if (resolveOvernightQuarrel(s, report)) return;
  if (s.spirits.length < 2 || s.time.day - p.lastQuarrelDay < BALANCE.P42.QUARREL_MIN_GAP) return;
  if (rand(s) >= BALANCE.P42.QUARREL_CHANCE) return;
  const ids = s.spirits.map(x => x.id);
  const a = pick(s, ids);
  let b = pick(s, ids);
  let guard = 0;
  while (b === a && guard++ < 10) b = pick(s, ids);
  if (a === b) return;
  p.quarrel = { a, b, day: s.time.day, fed: {} };
  p.lastQuarrelDay = s.time.day; // R6-A07-04 fix: s.time.day is already the new day
  report.push({ key: 'rpt_quarrel', p: {} });
}

export function calmSpirit(s: GameState, spId: number, key: string): ActionResult {
  const q = s.p42.quarrel;
  if (!q || (q.a !== spId && q.b !== spId) || q.fed[spId]) return { ok: false, reason: 'notQuarrel' };
  const sp = s.spirits.find(x => x.id === spId);
  if (!sp || !spiritFoodOptions(s, sp).some(o => o.key === key)) return { ok: false, reason: 'notFood' };
  if (!invTake(s, key, 1)) return { ok: false, reason: 'none' };
  q.fed[spId] = true;
  // R14-A05-02 + Carryover: soothing a quarreling spirit restores energy & happiness (+dish bonus!)
  const isDish = key.startsWith('dish_');
  sp.en = clamp((sp.en ?? 0) + (isDish ? 45 : 30), 0, BALANCE.SPIRIT_ENERGY.MAX);
  sp.happy = clamp((sp.happy ?? 0) + (isDish ? 25 : 15), 0, 100);
  if (q.fed[q.a] && q.fed[q.b]) {
    s.p42.quarrel = null;
    return { ok: true, done: true };
  }
  return { ok: true, done: false };
}

export function endQuarrel(s: GameState): void {
  s.p42.quarrel = null;
}

// ---------- Pets ----------
export function petOwned(s: GameState, k: PetKind): boolean {
  return !!s.p3.pets[k];
}

export function petPet(s: GameState, k: PetKind): ActionResult {
  if (!petOwned(s, k)) return { ok: false, reason: 'none' };
  const pt = s.p42.pets[k];
  if (pt.petted) return { ok: false, reason: 'already' };
  const alreadyLoved = pt.heldDay === s.time.day;
  pt.petted = true;
  if (!alreadyLoved) {
    pt.aff = clamp(pt.aff + BALANCE.P42.PET.PET_AFF, 0, 1000);
    pt.happy = clamp(pt.happy + BALANCE.P42.PET.PET_HAPPY, 0, 100);
  }
  return { ok: true, gained: !alreadyLoved };
}

export function feedPet(s: GameState, k: PetKind): ActionResult {
  if (!petOwned(s, k)) return { ok: false, reason: 'none' };
  const pt = s.p42.pets[k];
  if (pt.fed) return { ok: false, reason: 'already' };
  const hasUnified = (s.inv.food_pet ?? 0) > 0;
  const unifiedStarred = hasUnified && isStarred(s, 'food_pet');
  const took = hasUnified && !unifiedStarred ? consumeItem(s, 'food_pet', 1) : { ok: false as const, reason: unifiedStarred ? 'starred' : 'none' };
  if (!took.ok) {
    const legacy = consumeItem(s, `food_${k}`, 1);
    if (!legacy.ok) {
      return { ok: false, reason: legacy.reason === 'starred' || unifiedStarred ? 'starred' : 'noFood' };
    }
  }
  pt.fed = true;
  pt.aff = clamp(pt.aff + BALANCE.P42.PET.FEED_AFF, 0, 1000);
  pt.happy = clamp(pt.happy + BALANCE.P42.PET.FEED_HAPPY, 0, 100);
  return { ok: true };
}

export function carriedPet(s: GameState): PetKind | null {
  const k = s.player.carryingPet;
  if (k !== 'cat' && k !== 'dog') return null;
  return petOwned(s, k) ? k : null;
}

export function pickUpPet(s: GameState, k: PetKind): ActionResult {
  if (!petOwned(s, k)) return { ok: false, reason: 'none' };
  if (s.player.carrying || s.player.carryingPet) return { ok: false, reason: 'busy' };
  s.player.carryingPet = k;
  const pt = s.p42.pets[k];
  let hug = false;
  if (pt.heldDay !== s.time.day) {
    const alreadyLoved = !!pt.petted;
    pt.heldDay = s.time.day;
    hug = true;
    if (!alreadyLoved) {
      pt.aff = clamp(pt.aff + BALANCE.P42.PET.PET_AFF, 0, 1000);
      pt.happy = clamp(pt.happy + BALANCE.P42.PET.PET_HAPPY, 0, 100);
    }
  }
  return { ok: true, hug, kind: k };
}

export function putDownPet(s: GameState): ActionResult {
  const k = carriedPet(s);
  s.player.carryingPet = null;
  return k ? { ok: true, kind: k } : { ok: false };
}

export function holdPet(s: GameState, k: PetKind): ActionResult {
  if (!petOwned(s, k)) return { ok: false, reason: 'none' };
  const pt = s.p42.pets[k];
  if (pt.heldDay === s.time.day) return { ok: true, hug: false, gained: false };
  const alreadyLoved = !!pt.petted;
  pt.heldDay = s.time.day;
  if (!alreadyLoved) {
    pt.aff = clamp(pt.aff + BALANCE.P42.PET.PET_AFF, 0, 1000);
    pt.happy = clamp(pt.happy + BALANCE.P42.PET.PET_HAPPY, 0, 100);
  }
  return { ok: true, hug: true, gained: !alreadyLoved };
}

export function petGift(s: GameState, k: PetKind): string[] | null {
  const pt = s.p42.pets[k];
  if (pt.happy < 20) return null;
  const h = Math.floor(pt.aff / 100);
  const q = (h / 10 + pt.happy / 100) / 2;
  const n = 1 + (rand(s) < q ? 1 : 0) + (rand(s) < q * 0.6 ? 1 : 0);
  const rare = 0.25 * q;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    if (k === 'cat') {
      out.push(
        rand(s) < rare
          ? pick(s, ['ore_copper', 'ore_silver', 'ore_gold', 'gem_ruby'])
          : `forage_${pick(s, ['hed_fang', 'tomato', 'chili', 'mango'] as const)}`
      );
    } else {
      out.push(rand(s) < rare * 0.4 ? 'TREASURE' : `shell_${rollShell(s)}`);
    }
  }
  return out;
}

export function petsEndDay(s: GameState, report: DayReportEntry[], prevDay?: number): void {
  const P = BALANCE.P42.PET;
  const hasBall = hasTvItem(s, 'ball');
  const checkDay = prevDay ?? s.time.day; // R4-A08-N1: compare against the day that just ended!
  for (const k of ['cat', 'dog'] as const) {
    if (!petOwned(s, k)) continue;
    const pt = s.p42.pets[k];
    const cared = !!(pt.petted || pt.fed || pt.heldDay === checkDay);
    if (!cared) {
      pt.happy = clamp(pt.happy - (hasBall ? P.BALL_DECAY : P.DECAY), 0, 100);
    } else if (hasBall) {
      // R4-P3-23 fix: ball toy grants +5 nightly happiness only when pet was fed, petted, or held today
      pt.happy = clamp(pt.happy + 5, 0, 100);
    }
    const gifts = petGift(s, k);
    if (gifts) {
      for (const it of gifts) {
        if (it === 'TREASURE') {
          const loot = treasureLoot(s);
          report.push({
            key: 'rpt_dog_treasure',
            p: loot.money ? { money: loot.money } : { item: loot.key ?? '' },
          });
          continue;
        }
        if (!(it.startsWith('forage_') && !hasOwn(FORAGE, it.slice(7) as ForageId))) {
          grantItem(s, it, 1, { allowOverflow: true });
          recordCollectionKey(s, it, 1);
          report.push({ key: k === 'cat' ? 'rpt_pet_cat_item' : 'rpt_dog_dig', p: { item: it } });
        }
      }
    }
    pt.petted = false;
    pt.fed = false;
  }
}
