/* Crafting queue, charms, and recipe status.
 * Fixes Phase 4.36 bug #15: Object.prototype.hasOwnProperty guard against '__proto__'. */
import { BALANCE } from '../config/balance';
import { GRADES } from '../data/animals';
import { CRAFT, FISH } from '../data/world';
import type { Grade } from '../types/data';
import type { ActionResult, GameState } from '../types/state';
import { bagCap, chestAdd, grantItem, invCount, invTake, itemSellValue, parseEggKey } from './inventory';
import { hasOwn, isStarred } from './validators';

export function ingKeys(s: GameState, tok: string): string[] {
  const eggs = (minG: Grade) =>
    Object.keys(s.eggs)
      .filter(k => {
        const e = parseEggKey(k);
        return (
          !!e &&
          s.eggs[k] > 0 &&
          e.breed !== 'golden' &&
          GRADES.indexOf(e.grade) >= GRADES.indexOf(minG) &&
          !isStarred(s, `egg:${k}`)
        );
      })
      .sort((a, b) => {
        const A = parseEggKey(a)!;
        const B = parseEggKey(b)!;
        return Number(A.fertile) - Number(B.fertile) || itemSellValue(`egg:${a}`) - itemSellValue(`egg:${b}`);
      })
      .map(k => `egg:${k}`);

  let keys: string[];
  if (tok === 'egg') keys = eggs('C');
  else if (tok === 'eggA') keys = eggs('A');
  else if (tok === 'eggS') keys = eggs('S');
  else if (tok === 'fish') {
    keys = Object.keys(s.inv)
      .filter(k => {
        if (!k.startsWith('fish_') || s.inv[k] <= 0) return false;
        const fid = k.slice(5);
        if (!hasOwn(FISH, fid)) return false;
        const def = FISH[fid as keyof typeof FISH];
        return def.tier < 3 && !def.where.includes('deep_sea');
      })
      .sort((a, b) => FISH[a.slice(5) as keyof typeof FISH].price - FISH[b.slice(5) as keyof typeof FISH].price);
  } else if (tok === 'fishRare') {
    keys = Object.keys(s.inv).filter(
      k => k.startsWith('fish_') && s.inv[k] > 0 && hasOwn(FISH, k.slice(5)) && FISH[k.slice(5) as keyof typeof FISH].tier === 3
    );
  } else if (tok === 'crop') {
    keys = Object.keys(s.inv)
      .filter(k => k.startsWith('crop_') && s.inv[k] > 0)
      .sort((a, b) => itemSellValue(a) - itemSellValue(b));
  } else if (tok === 'forage') {
    keys = Object.keys(s.inv)
      .filter(k => k.startsWith('forage_') && s.inv[k] > 0)
      .sort((a, b) => itemSellValue(a) - itemSellValue(b));
  } else {
    return !isStarred(s, tok) && invCount(s, tok) > 0 ? [tok] : [];
  }
  return keys.filter(k => !isStarred(s, k));
}

export function ingHave(s: GameState, tok: string): number {
  return ingKeys(s, tok).reduce((a, k) => a + invCount(s, k), 0);
}

const RANK: Record<string, number> = {
  eggS: 0,
  eggA: 1,
  egg: 2,
  fishRare: 0,
  fish: 3,
  crop: 3,
  forage: 3,
};

function tokRank(tok: string): number {
  return hasOwn(RANK, tok) ? RANK[tok] : -1;
}

export interface CraftStatusResult {
  ok: boolean;
  unlocked?: boolean;
  need?: Array<{ tok: string; n: number; have: number }>;
  moneyOk?: boolean;
  done?: boolean;
  reason: string | null;
}

export function craftStatus(s: GameState, id: string): CraftStatusResult {
  if (!hasOwn(CRAFT, id)) return { ok: false, reason: 'unknown' }; // Bug #15 fix!
  const r = CRAFT[id];
  const p = s.p34;
  const unlocked = !!r.unlock(s);
  const need = Object.entries(r.ing).map(([tok, n]) => ({ tok, n, have: ingHave(s, tok) }));
  const eggNeed = (r.ing.egg ?? 0) + (r.ing.eggA ?? 0) + (r.ing.eggS ?? 0);
  const poolOk = eggNeed === 0 || ingHave(s, 'egg') >= eggNeed;
  const done = !!(r.once && p.onceDone[id]);
  const moneyOk = !r.money || s.player.money >= r.money;
  const ok = unlocked && !done && moneyOk && poolOk && need.every(x => x.have >= x.n);
  return {
    ok,
    unlocked,
    need,
    moneyOk,
    done,
    reason: !unlocked ? 'locked' : done ? 'done' : !moneyOk ? 'money' : !ok ? 'ingredients' : null,
  };
}

export function craft(s: GameState, id: string, where: string): ActionResult {
  const st = craftStatus(s, id);
  if (!st.ok) return { ok: false, reason: st.reason ?? 'unknown' };
  if (where !== 'home') return { ok: false, reason: 'where' };
  const r = CRAFT[id];
  const p = s.p34;
  const order = Object.entries(r.ing).sort(([a], [b]) => tokRank(a) - tokRank(b));

  // Atomic pre-plan: verify full ingredient availability BEFORE mutating state (P3 fix!)
  const plan: Array<{ key: string; take: number }> = [];
  const used: Record<string, number> = {};
  for (const [tok, n] of order) {
    let left = n;
    for (const k of ingKeys(s, tok)) {
      if (left <= 0) break;
      const avail = invCount(s, k) - (used[k] ?? 0);
      if (avail <= 0) continue;
      const take = Math.min(left, avail);
      used[k] = (used[k] ?? 0) + take;
      plan.push({ key: k, take });
      left -= take;
    }
    if (left > 0) return { ok: false, reason: 'ingredients' };
  }
  for (const step of plan) invTake(s, step.key, step.take);

  if (r.money) s.player.money -= r.money;
  if (r.once) p.onceDone[id] = true;
  p.crafted++;
  if (id === 'bag_1' || id === 'bag_2') {
    p.bagLv = id === 'bag_1' ? 1 : 2;
    return { ok: true, bag: bagCap(s) };
  }
  if (r.days > 0) {
    const daysLeft = r.days - (s.p43?.done?.workbench ? 1 : 0);
    if (daysLeft <= 0) {
      const g = grantItem(s, id, r.out, { allowOverflow: true });
      return { ok: true, n: r.out, where: g.where };
    }
    p.craftQ.push({ id, daysLeft });
    return { ok: true, queued: daysLeft };
  }
  const g = grantItem(s, id, r.out, { allowOverflow: true });
  return { ok: true, n: r.out, where: g.where };
}

export function useCharm(s: GameState, key: string): ActionResult {
  const p = s.p34;
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  if (invCount(s, key) < 1) return { ok: false, reason: 'none' };
  if (key === 'charm_kaechong') {
    if (p.kaechongDay > s.time.day - BALANCE.P34.KAECHONG_COOLDOWN) return { ok: false, reason: 'cooldown' };
    if (s.luck.today >= 0) return { ok: false, reason: 'notBad' };
    invTake(s, key, 1);
    p.kaechongDay = s.time.day;
    const from = s.luck.today;
    s.luck.today = 0;
    return { ok: true, from, to: 0 };
  }
  if (key === 'charm_neck') {
    if (p.equip.neck && p.equip.neck.days > 0) return { ok: false, reason: 'wearing' };
    invTake(s, key, 1);
    p.equip.neck = { days: BALANCE.P34.NECK_DAYS };
    return { ok: true, days: BALANCE.P34.NECK_DAYS };
  }
  if (key === 'charm_lucky') {
    if (p.equip.lucky && p.equip.lucky.days > 0) return { ok: false, reason: 'wearing' };
    invTake(s, key, 1);
    p.equip.lucky = { days: BALANCE.P34.LUCKY_DAYS };
    return { ok: true, days: BALANCE.P34.LUCKY_DAYS };
  }
  if (key === 'charm_amulet') {
    if (p.equip.amulet) return { ok: false, reason: 'wearing' };
    invTake(s, key, 1);
    p.equip.amulet = true;
    if (s.luck.today < -1) s.luck.today = -1;
    return { ok: true, permanent: true };
  }
  return { ok: false, reason: 'unknown' };
}

export { chestAdd };
