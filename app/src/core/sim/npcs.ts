/* NPCs, gifting (ALL paths enforce starred lock!), marriage, vet, fisher, blacksmith, shrine blessing.
 * Fixes Phase 4.36 bugs: #12 (star lock on giftNpc, giftPha, bless, upgradeTool, craftRing), #13 (sellFishToFisher strict positive int). */
import { BALANCE } from '../config/balance';
import { GIFT_AFF, HEART_EVENTS, NPCS, PHA_PREF } from '../data/npcs';
import { RECIPES } from '../data/recipes';
import { FISH, TOOL_UPGRADE } from '../data/world';
import type { AllNpcId, NpcId, UpgradableToolId } from '../types/data';
import type { ActionResult, GameState } from '../types/state';
import { aliveChickens } from './coop';
import { grantItem, invCount, invTake, matchCat, parseEggKey, takeEgg } from './inventory';
import { rand } from './rng';
import { aliveAnimals } from './ranch';
import { npcHearts } from './shop';
import { clamp, hasOwn, isStarred, parsePositiveInt } from './validators';

function affGain(s: GameState, base: number): number {
  if (base <= 0) return base;
  const mult = s.p50?.prestige?.prestige_festival ? 1 + BALANCE.PRESTIGE_BONUS.FESTIVAL_AFF_MULT : 1;
  return Math.round(base * mult);
}

export function isGiftable(k: string): boolean {
  return (
    k.startsWith('egg:') ||
    /^(crop_|fish_|dish_|ore_|gem_|forage_|milk_|cheese_|wool_|yarn_)/.test(k) ||
    k === 'stone' ||
    k === 'log'
  );
}

function giftCategory(k: string): string {
  const m = k.match(/^(milk|cheese|wool|yarn)_/);
  if (m) return m[1];
  return k.startsWith('dish_') ? k.replace(/:S{1,2}$/, '') : k;
}

export function giftReaction(id: AllNpcId, key: string): 'loved' | 'liked' | 'neutral' | 'disliked' {
  const d = id === 'pha' ? PHA_PREF : NPCS[id];
  const baseKey = key.startsWith('dish_') ? key.replace(/:S{1,2}$/, '') : key;
  const cat = giftCategory(baseKey);
  if (d.loved.some(c => matchCat(cat, c) || matchCat(baseKey, c))) return 'loved';
  if (d.disliked.some(c => matchCat(cat, c) || matchCat(baseKey, c))) return 'disliked';
  if (d.liked.some(c => matchCat(cat, c) || matchCat(baseKey, c))) return 'liked';
  return 'neutral';
}

export function talkNpc(s: GameState, id: AllNpcId): { first: boolean; event: number | null; eventBonus: number; learned: string[] } {
  const n = s.npc[id];
  if (!n) return { first: false, event: null, eventBonus: 0, learned: [] };
  const first = !n.talkedToday;
  if (first) {
    n.talkedToday = true;
    n.aff = clamp(n.aff + affGain(s, 10), 0, 1000);
  }
  const h = npcHearts(s, id);
  let event: number | null = null;
  let eventBonus = 0;
  if (id !== 'pha' && hasOwn(NPCS, id)) {
    for (const th of HEART_EVENTS) {
      if (h >= th && !n.events.includes(th)) {
        n.events.push(th);
        eventBonus = affGain(s, 30);
        n.aff = clamp(n.aff + eventBonus, 0, 1000);
        event = th;
        break;
      }
    }
  }
  // R5-A08-02: Maprang (cook) teaches heart-level recipes (2/4/6/8 hearts)
  const learned: string[] = [];
  if (id === 'cook') {
    const curHearts = npcHearts(s, id);
    for (const [rid, def] of Object.entries(RECIPES)) {
      if (def.learn > 0 && def.learn <= curHearts && def.learn < 99 && !s.recipes.includes(rid)) {
        s.recipes.push(rid);
        learned.push(rid);
      }
    }
  }
  return { first, event, eventBonus, learned };
}

export function giftPha(s: GameState, eggK: string): ActionResult {
  const p = s.npc.pha;
  if (p.giftedToday) return { ok: false, reason: 'already' };
  if (isStarred(s, `egg:${eggK}`)) return { ok: false, reason: 'starred' }; // Bug #12 fix!
  const e = parseEggKey(eggK);
  if (!e || !takeEgg(s, eggK, 1)) return { ok: false, reason: 'none' };
  const baseGain = { C: 15, B: 25, A: 40, S: 80 }[e.grade] + (e.breed === 'golden' ? 100 : 0);
  // Phase 5 (v6.0.0): Silkie silk eggs double NPC gift affection
  const rawGain = e.breed === 'silkie' ? baseGain * 2 : baseGain;
  const gain = affGain(s, rawGain);
  p.aff = clamp(p.aff + gain, 0, 1000);
  p.giftedToday = true;
  return { ok: true, gain, silkieBonus: e.breed === 'silkie' };
}

export function giftNpc(s: GameState, id: AllNpcId, key: string): ActionResult {
  const n = s.npc[id];
  if (!n) return { ok: false, reason: 'none' };
  if (n.giftedToday) return { ok: false, reason: 'already' };
  if (isStarred(s, key)) return { ok: false, reason: 'starred' }; // Bug #12 fix!
  if (!isGiftable(key) || !invTake(s, key, 1)) return { ok: false, reason: 'none' };
  let r = giftReaction(id, key);
  if (key.startsWith('egg:golden|')) r = 'loved';
  const isSilkieEgg = key.startsWith('egg:silkie|');
  const baseAff = GIFT_AFF[r] > 0 && isSilkieEgg ? GIFT_AFF[r] * 2 : GIFT_AFF[r];
  const gain = affGain(s, baseAff);
  n.aff = clamp(n.aff + gain, 0, 1000);
  n.giftedToday = true;
  return { ok: true, reaction: r, gain, silkieBonus: isSilkieEgg };
}

export function craftRing(s: GameState): ActionResult {
  const ownedRings = invCount(s, 'ring') + (s.p34?.chest?.ring ?? 0);
  if (s.spouse || s.wedding || ownedRings >= 1) return { ok: false, reason: 'already' };
  if (isStarred(s, 'ore_gold')) return { ok: false, reason: 'starred' }; // Bug #12 fix!
  if (invCount(s, 'ore_gold') < BALANCE.RING_GOLD) return { ok: false, reason: 'ore' };
  if (s.player.money < BALANCE.RING_MONEY) return { ok: false, reason: 'money' };
  const g = grantItem(s, 'ring', 1, { allowOverflow: true });
  if (!g.ok) return { ok: false, reason: 'bagFull' };
  invTake(s, 'ore_gold', BALANCE.RING_GOLD);
  s.player.money -= BALANCE.RING_MONEY;
  return { ok: true, where: g.where };
}

export function propose(s: GameState, id: NpcId): ActionResult {
  if (!hasOwn(NPCS, id) || !NPCS[id].marry) return { ok: false, reason: 'cannot' };
  if (s.spouse || s.wedding) return { ok: false, reason: 'married' };
  if (invCount(s, 'ring') < 1) return { ok: false, reason: 'noRing' };
  if (isStarred(s, 'ring')) return { ok: false, reason: 'starred' };
  if (npcHearts(s, id) < BALANCE.MARRY_HEARTS) return { ok: false, reason: 'notYet' };
  invTake(s, 'ring', 1);
  s.wedding = { npc: id, day: s.time.day + 1 };
  return { ok: true };
}

export function siamsi(s: GameState): ActionResult {
  if (s.luck.siamsiDay === s.time.day) return { ok: false, reason: 'already' };
  if (s.player.money < BALANCE.SIAMSI_PRICE) return { ok: false, reason: 'money' };
  s.player.money -= BALANCE.SIAMSI_PRICE;
  s.luck.siamsiDay = s.time.day;
  let bumped = false;
  if (s.luck.today < 0 && rand(s) < 0.3) {
    s.luck.today++;
    bumped = true;
  }
  const num = 1 + Math.floor(rand(s) * 28);
  s.luck.known = true;
  s.luck.siamsiNum = num;
  s.luck.siamsiBumped = bumped;
  return { ok: true, num, luck: s.luck.today, bumped };
}

export function tellFortune(s: GameState): ActionResult {
  if (s.luck.tellerDay === s.time.day) return { ok: false, reason: 'already' };
  if (s.player.money < BALANCE.FORTUNE_PRICE) return { ok: false, reason: 'money' };
  s.player.money -= BALANCE.FORTUNE_PRICE;
  s.luck.tellerDay = s.time.day;
  s.luck.known = true;
  s.luck.forecastKnown = true;
  return {
    ok: true,
    luck: s.luck.today,
    tomorrowLuck: s.luck.tomorrow,
    tomorrowWeather: s.weather.tomorrow,
  };
}

export function vetVisit(s: GameState): ActionResult {
  const all: Array<{ sick: boolean; health: number }> = [
    ...aliveChickens(s),
    ...aliveAnimals(s),
  ];
  const sick = all.filter(c => c.sick);
  if (!sick.length && all.every(c => c.health >= 100)) return { ok: false, reason: 'healthy' };
  if (s.player.money < BALANCE.VET_PRICE) return { ok: false, reason: 'money' };
  s.player.money -= BALANCE.VET_PRICE;
  let healed = 0;
  for (const c of all) {
    const need = c.sick || c.health < 100;
    c.sick = false;
    c.health = clamp(c.health + 20, 0, 100);
    if (need) healed++;
  }
  return { ok: true, n: sick.length || healed, sick: sick.length, healed };
}

/** Strict positive int + star lock on fish sale (Bug #13 fix: 0/1.5/NaN rejected!). */
export function sellFishToFisher(s: GameState, key: string, rawQty: number = 1): ActionResult {
  if (!key.startsWith('fish_')) return { ok: false, reason: 'invalid' };
  if (isStarred(s, key)) return { ok: false, reason: 'starred' };
  const fishId = key.slice(5);
  if (!hasOwn(FISH, fishId)) return { ok: false, reason: 'invalid' };
  const qty = parsePositiveInt(rawQty);
  if (qty === null) return { ok: false, reason: 'badAmount' };
  const take = Math.min(qty, invCount(s, key));
  if (take < 1) return { ok: false, reason: 'none' };
  invTake(s, key, take);
  const money = Math.round(FISH[fishId as keyof typeof FISH].price * 1.1) * take;
  s.player.money += money;
  s.stats.moneyEarned += money;
  return { ok: true, money, n: take };
}

export function bless(s: GameState, key: string): ActionResult {
  if (s.blessDay === s.time.day) return { ok: false, reason: 'already' };
  const isSilkieEgg = key.startsWith('egg:silkie|');
  if (!(key.startsWith('crop_') || key.startsWith('dish_') || isSilkieEgg)) return { ok: false, reason: 'offering' };
  if (isStarred(s, key)) return { ok: false, reason: 'starred' }; // Bug #12 fix!
  if (!invTake(s, key, 1)) return { ok: false, reason: 'none' };
  s.blessDay = s.time.day;
  const shrineRestored = !!s.p50?.prestige?.prestige_fountain;
  const xpGain = 2 + (isSilkieEgg ? 2 : 0) + (shrineRestored ? 2 : 0);
  for (const sp of s.spirits) {
    sp.happy = 100;
    sp.xp += xpGain;
    const th = BALANCE.SPIRIT_STAGE_XP;
    const target = sp.xp >= th[2] ? 2 : sp.xp >= th[1] ? 1 : 0;
    if (target > sp.stage && sp.happy >= 50) sp.stage = target;
  }
  if (isSilkieEgg) {
    s.luck.today = clamp(s.luck.today + 1, -2, 2);
    s.luck.known = true;
  }
  const phosopAff = 20 + (isSilkieEgg ? 15 : 0) + (shrineRestored ? 10 : 0);
  s.npc.phosop.aff = clamp(s.npc.phosop.aff + affGain(s, phosopAff), 0, 1000);
  return { ok: true, n: s.spirits.length, silkieBonus: isSilkieEgg, shrineRestored };
}

export function upgradeInfo(s: GameState, tool: UpgradableToolId) {
  const lvl = s.tools[tool];
  if (lvl >= 3) return null;
  const info = TOOL_UPGRADE[lvl + 1];
  return info ? { next: lvl + 1, ...info } : null;
}

export function upgradeTool(s: GameState, tool: UpgradableToolId): ActionResult {
  if (s.smith) return { ok: false, reason: 'busy' };
  const u = upgradeInfo(s, tool);
  if (!u) return { ok: false, reason: 'max' };
  if (isStarred(s, u.ore)) return { ok: false, reason: 'starred' }; // Bug #12 fix!
  if (invCount(s, u.ore) < u.n) return { ok: false, reason: 'ore' };
  if (s.player.money < u.money) return { ok: false, reason: 'money' };
  invTake(s, u.ore, u.n);
  s.player.money -= u.money;
  s.smith = { tool, ready: s.time.day + 1 };
  return { ok: true };
}

export function toolBusy(s: GameState, tool: string): boolean {
  return !!(s.smith && s.smith.tool === tool);
}

export function toolArea(
  tool: string,
  lvl: number,
  x: number,
  y: number,
  dx: number,
  dy: number
): Array<[number, number]> {
  const out: Array<[number, number]> = [[x, y]];
  if (tool === 'hoe') {
    for (let i = 1; i <= lvl; i++) out.push([x + dx * i, y + dy * i]);
  }
  if (tool === 'can') {
    if (lvl === 3) {
      out.length = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = 0; i <= 2; i++) {
          out.push(dx ? [x + dx * i, y + j] : [x + j, y + dy * i]);
        }
      }
    } else {
      for (let i = 1; i <= lvl * 2; i++) out.push([x + dx * i, y + dy * i]);
    }
  }
  return out;
}
