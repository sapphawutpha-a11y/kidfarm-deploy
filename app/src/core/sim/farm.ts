/* Farming, orchard (winter dormancy + no Day 1 premature advance), foraging (kept chill!), tree chopping. */
import { BALANCE } from '../config/balance';
import { CROPS, FORAGE, FORAGE_IDS, ORCHARD_TREES } from '../data/crops';
import type { CropId, OrchardTreeId } from '../types/data';
import type { ActionResult, FieldTile, GameState } from '../types/state';
import { calendar, useStamina } from './calendar';
import { canGrantItem, consumeItem, grantItem } from './inventory';
import { rand } from './rng';
import { hasOwn, hasTvItem, isStarred, parsePositiveInt } from './validators';

export function fkey(x: number, y: number): string {
  return `${x},${y}`;
}

export function getField(s: GameState, x: number, y: number): FieldTile | undefined {
  return s.fields[fkey(x, y)];
}

export function till(s: GameState, x: number, y: number, free = false): ActionResult {
  if (getField(s, x, y)) return { ok: false, reason: 'already' };
  if (!free && !useStamina(s, 'hoe')) return { ok: false, reason: 'tired' };
  s.fields[fkey(x, y)] = {
    watered: s.weather.today === 'rain' || s.weather.today === 'storm',
    crop: null,
  };
  return { ok: true };
}

export function water(s: GameState, x: number, y: number, free = false): ActionResult {
  const f = getField(s, x, y);
  if (!f) return { ok: false, reason: 'notTilled' };
  if (!free && !useStamina(s, 'can')) return { ok: false, reason: 'tired' };
  f.watered = true;
  return { ok: true };
}

export function plant(s: GameState, x: number, y: number, type: CropId): ActionResult {
  const f = getField(s, x, y);
  if (!f) return { ok: false, reason: 'notTilled' };
  if (f.crop) return { ok: false, reason: 'occupied' };
  const season = calendar(s.time.day).season;
  if (!CROPS[type].seasons.includes(season)) return { ok: false, reason: 'season' };
  const seedKey = `seed_${type}`;
  if (isStarred(s, seedKey)) return { ok: false, reason: 'starred' };
  if ((s.inv[seedKey] ?? 0) < 1) return { ok: false, reason: 'noSeed' };
  if (!useStamina(s, 'seed')) return { ok: false, reason: 'tired' };
  consumeItem(s, seedKey, 1);
  f.crop = { type, age: 0, ripe: false, harvests: 0 };
  return { ok: true };
}

/** Clear a wilted out-of-season crop from a tilled tile (R6-A03-01). */
export function clearWilted(s: GameState, x: number, y: number): ActionResult {
  const f = getField(s, x, y);
  if (!f || !f.crop || !f.crop.wilted) return { ok: false, reason: 'none' };
  f.crop = null;
  return { ok: true };
}

export function recordCollectionKey(s: GameState, key: string, count = 1): boolean {
  const prev = s.collection.discovered[key];
  const isNew = !prev;
  if (isNew) s.collection.discovered[key] = { count, firstDay: s.time.day };
  else prev.count += count;
  return isNew;
}

export function harvest(s: GameState, x: number, y: number): ActionResult {
  const f = getField(s, x, y);
  if (!f || !f.crop) return { ok: false, reason: 'notRipe' };
  if (f.crop.wilted) {
    f.crop = null;
    return { ok: true, clearedWilted: true };
  }
  if (!f.crop.ripe) return { ok: false, reason: 'notRipe' };
  const type = f.crop.type;
  const def = CROPS[type];
  const key = `crop_${type}`;
  if (!canGrantItem(s, key)) return { ok: false, reason: 'bagFull' };
  const res = grantItem(s, key, 1);
  recordCollectionKey(s, key, 1);
  let bonus = false;
  if (hasTvItem(s, 'scarecrow') && rand(s) < 0.15) {
    const bRes = grantItem(s, key, 1);
    if (bRes.ok) {
      recordCollectionKey(s, key, 1);
      bonus = true;
    }
  }
  if (def.regrow) {
    f.crop.ripe = false;
    f.crop.age = def.days - def.regrow;
    f.crop.harvests++;
  } else {
    f.crop = null;
  }
  return { ok: true, type, crop: type, bonus, where: res.where };
}

/** Mill corn into chicken feed. Supports optional qty + explicit starred error (R6-A03-03). */
export function millCorn(s: GameState, rawQty?: number): number {
  const res = millCornDetail(s, rawQty);
  return res.ok ? Number(res.n ?? 0) : 0;
}

export function millCornDetail(s: GameState, rawQty?: number): ActionResult {
  if (isStarred(s, 'crop_corn')) return { ok: false, reason: 'starred' };
  const have = s.inv.crop_corn ?? 0;
  if (have <= 0) return { ok: false, reason: 'none' };
  const req = rawQty === undefined ? have : parsePositiveInt(rawQty);
  if (req === null) return { ok: false, reason: 'badAmount' };
  const n = Math.min(have, req);
  if (n <= 0) return { ok: false, reason: 'none' };
  const feedGain = n * (CROPS.corn.feed ?? 10);
  const siloSpace = Math.max(0, BALANCE.FEED_SILO_MAX - (s.coop.feedSilo ?? 0));
  if (feedGain > siloSpace && isStarred(s, 'feed')) {
    return { ok: false, reason: 'siloFull' };
  }
  consumeItem(s, 'crop_corn', n);
  const toSilo = Math.min(feedGain, siloSpace);
  const toBag = feedGain - toSilo;
  s.coop.feedSilo = (s.coop.feedSilo ?? 0) + toSilo;
  if (toBag > 0) s.inv.feed = (s.inv.feed ?? 0) + toBag;
  return { ok: true, n, feed: feedGain };
}

// ---------- Orchard ----------
export function plantOrchard(s: GameState, idx: number, treeType: OrchardTreeId, requireSapling = false): ActionResult {
  if (idx < 0 || idx >= s.orchard.length) return { ok: false, reason: 'invalid' };
  if (s.orchard[idx]) return { ok: false, reason: 'occupied' };
  if (!hasOwn(ORCHARD_TREES, treeType)) return { ok: false, reason: 'invalid' };
  const def = ORCHARD_TREES[treeType];
  const sk = `sapling_${treeType}`;
  if ((s.inv[sk] ?? 0) > 0) {
    if (isStarred(s, sk)) return { ok: false, reason: 'starred' };
    consumeItem(s, sk, 1);
    s.orchard[idx] = { type: treeType, stage: 0, age: 0 };
    return { ok: true, type: treeType, cost: 0, fromSapling: true };
  }
  if (requireSapling) return { ok: false, reason: 'noSapling' };
  if (s.player.money < def.cost) return { ok: false, reason: 'money' };
  s.player.money -= def.cost;
  s.orchard[idx] = { type: treeType, stage: 0, age: 0 };
  return { ok: true, type: treeType, cost: def.cost };
}

export function harvestOrchard(s: GameState, idx: number): ActionResult {
  const slot = s.orchard[idx];
  if (!slot) return { ok: false, reason: 'empty' };
  const def = ORCHARD_TREES[slot.type];
  if (slot.stage < 2) {
    const daysLeft = Math.max(1, (slot.stage === 0 ? def.growDays : def.fruitDays) - slot.age);
    return { ok: false, reason: 'notRipe', daysLeft };
  }
  if (!canGrantItem(s, def.drop)) return { ok: false, reason: 'bagFull' };
  const qty = def.qty[0] + Math.floor(rand(s) * (def.qty[1] - def.qty[0] + 1));
  const res = grantItem(s, def.drop, qty);
  const isNew = recordCollectionKey(s, def.drop, qty);
  if (slot.type === 'mango' && !s.recipes.includes('mango_sticky_rice')) s.recipes.push('mango_sticky_rice');
  slot.stage = 1;
  slot.age = 0;
  return { ok: true, key: def.drop, qty, isNew, type: slot.type, where: res.where };
}

/** Orchard trees pause fruiting during winter (season === 3) (Low #11 fix). */
export function advanceOrchard(s: GameState, seasonOverride?: number): void {
  const season = seasonOverride ?? calendar(s.time.day).season;
  if (season === 3) return;
  for (const slot of s.orchard) {
    if (!slot || slot.stage >= 2) continue;
    const def = ORCHARD_TREES[slot.type];
    slot.age += 1;
    if (slot.stage === 0 && slot.age >= def.growDays) {
      slot.stage = 1;
      slot.age = 0;
    } else if (slot.stage === 1 && slot.age >= def.fruitDays) {
      slot.stage = 2;
      slot.age = 0;
    }
  }
}

// ---------- Forest foraging (chill!) ----------
export function spawnForage(s: GameState) {
  const season = calendar(s.time.day).season;
  const pool = FORAGE_IDS.filter(id => FORAGE[id].seasons.includes(season));
  const totalW = pool.reduce((a, id) => a + FORAGE[id].weight, 0);
  const [lo, hi] = BALANCE.FORAGE_PER_DAY;
  const n = lo + Math.floor(rand(s) * (hi - lo + 1));
  const spots: number[] = [];
  for (let i = 0; i < BALANCE.FORAGE_SPOTS; i++) spots.push(i);
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    const tmp = spots[i];
    spots[i] = spots[j];
    spots[j] = tmp;
  }
  const out = [];
  for (let i = 0; i < Math.min(n, spots.length); i++) {
    let r = rand(s) * totalW;
    let pickId = pool[0];
    for (const id of pool) {
      r -= FORAGE[id].weight;
      if (r <= 0) {
        pickId = id;
        break;
      }
    }
    out.push({ id: s.time.day * 100 + i + 1, type: pickId, spot: spots[i], picked: false });
  }
  s.forage = out;
  return out;
}

export function pickForage(s: GameState, id: number): ActionResult {
  const f = s.forage.find(x => x.id === id && !x.picked);
  if (!f) return { ok: false, reason: 'gone' };
  const key = `forage_${f.type}`;
  if (!canGrantItem(s, key)) return { ok: false, reason: 'bagFull' };
  f.picked = true;
  const res = grantItem(s, key, 1);
  s.stats.foraged = (s.stats.foraged ?? 0) + 1;
  const isNew = recordCollectionKey(s, key, 1);
  if (f.type === 'hed_khon' && !s.recipes.includes('tom_hed')) s.recipes.push('tom_hed');
  if ((f.type === 'truffle' || f.type === 'honey') && !s.recipes.includes('phat_hed_truffle')) s.recipes.push('phat_hed_truffle');
  if ((f.type === 'tomato' || f.type === 'chili') && !s.recipes.includes('som_tam')) s.recipes.push('som_tam');
  if (f.type === 'mango' && !s.recipes.includes('mango_sticky_rice')) s.recipes.push('mango_sticky_rice');
  return { ok: true, type: f.type, key, isNew, where: res.where };
}

// ---------- Tree chopping ----------
export function isStump(s: GameState, key: string): boolean {
  return s.p43.stumps[key] !== undefined;
}

export function chop(s: GameState, key: string): ActionResult {
  if (!s.p43.axe) return { ok: false, reason: 'noAxe' };
  if (isStump(s, key)) return { ok: false, reason: 'stump' };
  if (!canGrantItem(s, 'log')) return { ok: false, reason: 'bagFull' };
  if (!useStamina(s, 'axe')) return { ok: false, reason: 'tired' };
  s.p43.stumps[key] = s.time.day;
  const res = grantItem(s, 'log', BALANCE.P43.LOGS_PER_TREE);
  return { ok: true, logs: BALANCE.P43.LOGS_PER_TREE, where: res.where };
}
