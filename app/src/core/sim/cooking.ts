/* Cooking & eating with Gourmet dish quality bonus (Phase 5.0 balance fix!).
 * Eliminates the S-grade ingredient loss trap: when consumed ingredient value >= 75% of base sell price,
 * cook() outputs `dish_<rid>:S` (worth 2.2x sell price and +25% stamina), never exploiting cheap C-grade inputs. */
import { BALANCE } from '../config/balance';
import { GRADES } from '../data/animals';
import { FORAGE } from '../data/crops';
import { RECIPES } from '../data/recipes';
import { FISH } from '../data/world';
import type { ForageId, Grade } from '../types/data';
import type { ActionResult, GameState } from '../types/state';
import { activeFoodBuff, maxStamina } from './calendar';
import {
  eggValue,
  grantItem,
  invTake,
  itemSellValue,
  masterworkSellValue,
  maxRecipeRawCost,
  parseDishKey,
  parseEggKey,
  takeEgg,
} from './inventory';
import { rand } from './rng';
import { hasOwn, hasTvItem, isStarred } from './validators';

function ingredientBaseCost(k: string): number {
  return itemSellValue(k) || BALANCE.SHOP2[k] || 0;
}

const VARIABLE_ING = new Set(['egg', 'eggA', 'fish', 'milk', 'cheese']);

function hasVariableIngredient(rid: string): boolean {
  const r = RECIPES[rid];
  return !!r && Object.keys(r.ing).some(k => VARIABLE_ING.has(k));
}

function dishTierForCost(rid: string, consumedCost: number): 'base' | 'S' | 'SS' {
  if (!hasVariableIngredient(rid)) return 'base';
  const baseSell = RECIPES[rid].sell;
  const gourmetSell = Math.round(baseSell * BALANCE.GOURMET.SELL_MULT);
  const mwSell = masterworkSellValue(rid);
  const rawMax = maxRecipeRawCost(rid);
  const mwThreshold = Math.round(rawMax * BALANCE.GOURMET.MASTERWORK_TRIGGER_RATIO);
  if (mwSell > gourmetSell && (consumedCost >= mwThreshold || consumedCost > gourmetSell)) {
    return 'SS';
  }
  if (consumedCost >= baseSell * BALANCE.GOURMET.COST_RATIO_THRESHOLD || consumedCost >= rawMax * 0.55) {
    return 'S';
  }
  return 'base';
}

export function eggKeysSorted(s: GameState, minGrade: Grade = 'C'): string[] {
  const gi = GRADES.indexOf(minGrade);
  return Object.keys(s.eggs)
    .filter(k => {
      const e = parseEggKey(k);
      return !!e && e.breed !== 'golden' && GRADES.indexOf(e.grade) >= gi && s.eggs[k] > 0 && !isStarred(s, `egg:${k}`);
    })
    .sort((a, b) => {
      const A = parseEggKey(a)!;
      const B = parseEggKey(b)!;
      return Number(A.fertile) - Number(B.fertile) || eggValue(A.breed, A.grade) - eggValue(B.breed, B.grade);
    });
}

export function fishKeysSorted(s: GameState): string[] {
  return Object.keys(s.inv)
    .filter(k => {
      if (!k.startsWith('fish_') || s.inv[k] <= 0 || isStarred(s, k)) return false;
      const id = k.slice(5);
      if (!hasOwn(FISH, id)) return false;
      const f = FISH[id as keyof typeof FISH];
      return f.tier < 3 && !f.where.includes('deep_sea');
    })
    .sort((a, b) => {
      const fa = FISH[a.slice(5) as keyof typeof FISH];
      const fb = FISH[b.slice(5) as keyof typeof FISH];
      return fa.price - fb.price;
    });
}

export function gradedRanchKeys(s: GameState, prefix: 'milk' | 'cheese'): string[] {
  return GRADES.map(g => `${prefix}_${g}`).filter(k => (s.inv[k] ?? 0) > 0 && !isStarred(s, k));
}

export function ingCount(s: GameState, ing: string): number {
  if (ing === 'egg') return eggKeysSorted(s, 'C').reduce((a, k) => a + s.eggs[k], 0);
  if (ing === 'eggA') return eggKeysSorted(s, 'A').reduce((a, k) => a + s.eggs[k], 0);
  if (ing === 'fish') return fishKeysSorted(s).reduce((a, k) => a + s.inv[k], 0);
  if (ing === 'milk' || ing === 'cheese') return gradedRanchKeys(s, ing).reduce((a, k) => a + s.inv[k], 0);
  return isStarred(s, ing) ? 0 : (s.inv[ing] ?? 0);
}

export function canCook(s: GameState, rid: string): boolean {
  if (!hasOwn(RECIPES, rid) || !s.recipes.includes(rid)) return false;
  const r = RECIPES[rid];
  for (const [k, n] of Object.entries(r.ing)) {
    if (ingCount(s, k) < n) return false;
  }
  if (r.ing.egg && r.ing.eggA && ingCount(s, 'egg') < r.ing.egg + r.ing.eggA) return false;
  return true;
}

/** Exact ingredient cost that cook() will consume (eggA before egg, lowest-value unstarred items first). */
function previewCookPlan(s: GameState, rid: string): { cost: number; usedRirEgg: boolean } {
  if (!hasOwn(RECIPES, rid)) return { cost: 0, usedRirEgg: false };
  const r = RECIPES[rid];
  const order = Object.entries(r.ing).sort(([a], [b]) => (a === 'eggA' ? -1 : b === 'eggA' ? 1 : 0));
  const eggUsed: Record<string, number> = {};
  const invUsed: Record<string, number> = {};
  let v = 0;
  let usedRirEgg = false;
  for (const [k, n] of order) {
    if (k === 'egg' || k === 'eggA') {
      const ks = eggKeysSorted(s, k === 'eggA' ? 'A' : 'C');
      let left = n;
      for (const ek of ks) {
        const avail = (s.eggs[ek] ?? 0) - (eggUsed[ek] ?? 0);
        if (avail <= 0) continue;
        const e = parseEggKey(ek)!;
        const u = Math.min(left, avail);
        eggUsed[ek] = (eggUsed[ek] ?? 0) + u;
        if (e.breed === 'rir') usedRirEgg = true;
        v += u * eggValue(e.breed, e.grade);
        left -= u;
        if (!left) break;
      }
      if (left > 0) v += left * eggValue('native', k === 'eggA' ? 'A' : 'C');
    } else if (k === 'fish') {
      const ks = fishKeysSorted(s);
      let left = n;
      for (const fk of ks) {
        const avail = (s.inv[fk] ?? 0) - (invUsed[fk] ?? 0);
        if (avail <= 0) continue;
        const u = Math.min(left, avail);
        invUsed[fk] = (invUsed[fk] ?? 0) + u;
        v += u * itemSellValue(fk);
        left -= u;
        if (!left) break;
      }
      if (left > 0) v += left * 60;
    } else if (k === 'milk' || k === 'cheese') {
      const ks = gradedRanchKeys(s, k);
      let left = n;
      for (const gk of ks) {
        const avail = (s.inv[gk] ?? 0) - (invUsed[gk] ?? 0);
        if (avail <= 0) continue;
        const u = Math.min(left, avail);
        invUsed[gk] = (invUsed[gk] ?? 0) + u;
        v += u * itemSellValue(gk);
        left -= u;
        if (!left) break;
      }
      if (left > 0) v += left * itemSellValue(`${k}_C`);
    } else {
      v += n * ingredientBaseCost(k);
    }
  }
  return { cost: v, usedRirEgg };
}

export function cookCost(s: GameState, rid: string): number {
  return previewCookPlan(s, rid).cost;
}

export function previewCook(s: GameState, rid: string): {
  cost: number;
  baseSell: number;
  expectedSell: number;
  gourmet: boolean;
  masterwork: boolean;
  tier: 'base' | 'S' | 'SS';
  profit: number;
  lossWarning: boolean;
} {
  if (!hasOwn(RECIPES, rid)) {
    return { cost: 0, baseSell: 0, expectedSell: 0, gourmet: false, masterwork: false, tier: 'base', profit: 0, lossWarning: false };
  }
  const baseSell = RECIPES[rid].sell;
  const { cost, usedRirEgg } = previewCookPlan(s, rid);
  let tier = dishTierForCost(rid, cost);
  if (tier === 'base' && usedRirEgg) {
    tier = 'S';
  }
  const expectedSell =
    tier === 'SS'
      ? masterworkSellValue(rid)
      : tier === 'S'
        ? Math.round(baseSell * BALANCE.GOURMET.SELL_MULT)
        : baseSell;
  const profit = expectedSell - cost;
  return {
    cost,
    baseSell,
    expectedSell,
    gourmet: tier !== 'base',
    masterwork: tier === 'SS',
    tier,
    profit,
    lossWarning: profit < 0,
  };
}

export function cook(s: GameState, rid: string): ActionResult {
  if (!canCook(s, rid)) return { ok: false, reason: 'ingredients' };
  const r = RECIPES[rid];
  const order = Object.entries(r.ing).sort(([a], [b]) => (a === 'eggA' ? -1 : b === 'eggA' ? 1 : 0));

  // Atomic pre-plan: resolve exact items & verify availability BEFORE mutating state
  const plan: Array<{ kind: 'egg' | 'inv'; key: string; cost: number }> = [];
  const eggUsed: Record<string, number> = {};
  const invUsed: Record<string, number> = {};
  for (const [k, n] of order) {
    for (let i = 0; i < n; i++) {
      if (k === 'egg' || k === 'eggA') {
        const ek = eggKeysSorted(s, k === 'eggA' ? 'A' : 'C').find(
          cand => (s.eggs[cand] ?? 0) - (eggUsed[cand] ?? 0) > 0
        );
        if (!ek) return { ok: false, reason: 'ingredients' };
        const e = parseEggKey(ek)!;
        eggUsed[ek] = (eggUsed[ek] ?? 0) + 1;
        plan.push({ kind: 'egg', key: ek, cost: eggValue(e.breed, e.grade) });
      } else if (k === 'fish') {
        const fk = fishKeysSorted(s).find(cand => (s.inv[cand] ?? 0) - (invUsed[cand] ?? 0) > 0);
        if (!fk) return { ok: false, reason: 'ingredients' };
        invUsed[fk] = (invUsed[fk] ?? 0) + 1;
        plan.push({ kind: 'inv', key: fk, cost: itemSellValue(fk) });
      } else if (k === 'milk' || k === 'cheese') {
        const gk = gradedRanchKeys(s, k).find(cand => (s.inv[cand] ?? 0) - (invUsed[cand] ?? 0) > 0);
        if (!gk) return { ok: false, reason: 'ingredients' };
        invUsed[gk] = (invUsed[gk] ?? 0) + 1;
        plan.push({ kind: 'inv', key: gk, cost: itemSellValue(gk) });
      } else {
        if ((s.inv[k] ?? 0) - (invUsed[k] ?? 0) <= 0 || isStarred(s, k)) {
          return { ok: false, reason: 'ingredients' };
        }
        invUsed[k] = (invUsed[k] ?? 0) + 1;
        plan.push({ kind: 'inv', key: k, cost: ingredientBaseCost(k) });
      }
    }
  }

  const consumedCost = plan.reduce((sum, p) => sum + p.cost, 0);
  const usedRirEgg = plan.some(p => p.kind === 'egg' && parseEggKey(p.key)?.breed === 'rir');
  let tier = dishTierForCost(rid, consumedCost);
  // Phase 5 (v6.0.0): Rhode Island Red rich large eggs elevate standard dishes to Gourmet (:S, +25% stamina)
  if (usedRirEgg && tier === 'base') tier = 'S';
  const outKey = tier === 'SS' ? `dish_${rid}:SS` : tier === 'S' ? `dish_${rid}:S` : `dish_${rid}`;

  // Commit ingredient deductions atomically
  for (const step of plan) {
    if (step.kind === 'egg') takeEgg(s, step.key, 1);
    else invTake(s, step.key, 1);
  }

  const grant = grantItem(s, outKey, 1, { allowOverflow: true });
  s.stats.dishesCooked++;

  let bonus = false;
  if (hasTvItem(s, 'cookware') && rand(s) < 0.25) {
    grantItem(s, outKey, 1, { allowOverflow: true });
    bonus = true;
  }
  return {
    ok: true,
    key: outKey,
    gourmet: tier !== 'base',
    masterwork: tier === 'SS',
    tier,
    bonus,
    rirBonus: usedRirEgg,
    consumedCost,
    where: grant.where,
  };
}

/** Eat dish or forage item. Blocks starred items (Bug #12 fix!). Supports :S, :SS dishes & daily food buffs. */
export function eat(s: GameState, key: string): ActionResult {
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  const maxSt = maxStamina(s);
  const fountainMult = s.p50?.prestige?.prestige_fountain ? 1 + BALANCE.PRESTIGE_BONUS.FOUNTAIN_STAMINA_MULT : 1;
  if (key.startsWith('forage_')) {
    const id = key.slice(7);
    if (!hasOwn(FORAGE, id)) return { ok: false };
    const f = FORAGE[id as ForageId];
    if ((s.inv[key] ?? 0) < 1) return { ok: false, reason: 'none' };
    if (s.player.stamina >= maxSt) return { ok: false, reason: 'full' };
    invTake(s, key, 1);
    const before = s.player.stamina;
    s.player.stamina = Math.min(maxSt, before + Math.round(f.stamina * fountainMult));
    return { ok: true, gain: s.player.stamina - before };
  }
  if (!key.startsWith('dish_')) return { ok: false };
  const parsed = parseDishKey(key);
  if (!parsed || !hasOwn(RECIPES, parsed.id)) return { ok: false };
  const rec = RECIPES[parsed.id];
  if (s.player.stamina >= maxSt && !rec.buff) return { ok: false, reason: 'full' };
  if (!invTake(s, key, 1)) return { ok: false, reason: 'none' };
  const tierMult =
    parsed.tier === 'SS'
      ? BALANCE.GOURMET.MASTERWORK_STAMINA_MULT
      : parsed.tier === 'S'
        ? BALANCE.GOURMET.STAMINA_MULT
        : 1;
  // RIR farm flock trait: egg-based dishes restore +25% stamina when raising Rhode Island Reds
  const hasEggIng = Boolean(rec.ing.egg || rec.ing.eggA);
  const rirMult = hasEggIng && parsed.tier === 'base' && s.chickens.some(c => c.alive && c.breed === 'rir') ? 1.25 : 1;
  const raw = Math.round(rec.stamina * tierMult * fountainMult * rirMult);
  const before = s.player.stamina;
  s.player.stamina = Math.min(maxSt, before + raw);
  let replacedBuff: 'speed' | 'luck' | undefined;
  if (rec.buff) {
    const prevBuff = activeFoodBuff(s);
    if (prevBuff && prevBuff !== rec.buff) {
      replacedBuff = prevBuff;
    }
    s.flags.foodBuff = { kind: rec.buff, day: s.time.day };
  }
  return { ok: true, gain: s.player.stamina - before, buff: rec.buff, replacedBuff };
}
