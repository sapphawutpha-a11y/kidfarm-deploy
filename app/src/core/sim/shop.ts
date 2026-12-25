/* Shops: Grandma Pha, Uncle Sek (5-heart discount on ALL rancher & barn items!),
 * Carpenter Kaew (all building jobs + logs + axe), TV Shop, Maprang recipes, Pets, Prestige Gold Sinks.
 * Fixes Phase 4.36 bugs:
 *   #11 s.coop.level written on coop1/coop2
 *   #14 food_cat/food_dog/log respect hasBagRoom(); medicine exempt (BAG_EXEMPT)
 *   #24 buying chicken after fillTrough auto-fills 1 feed or warns
 *   L11 Uncle Sek 5-heart discount applies to barn items (hay, cow, sheep, breed_kit, tools) too! */
import { BALANCE } from '../config/balance';
import { BREEDS, LIVESTOCK, PETS } from '../data/animals';
import { CROPS, ORCHARD_IDS, ORCHARD_TREES } from '../data/crops';
import { NPCS } from '../data/npcs';
import { RECIPES } from '../data/recipes';
import { PRESTIGE_PROJECTS } from '../data/story';
import { CARP_JOBS, DECOS, TV_SHOP } from '../data/world';
import type { BreedId, CarpJobId, LivestockKind, PetKind, PrestigeId, ShopCatalogItem, TvItemId } from '../types/data';
import type { ActionResult, GameState } from '../types/state';
import { calendar, maxStamina, weekdayOf } from './calendar';
import { addChicken, aliveChickens, consumeFeed, coopFull, hearts, syncCoopLevel } from './coop';
import { consumeItem, grantItem, invAdd, invTake } from './inventory';
import { addAnimal, barnFull, barnReady } from './ranch';
import { clamp, hasBagRoom, hasOwn, isStarred, parsePositiveInt } from './validators';

export function npcHearts(s: GameState, id: string): number {
  return s.npc[id] ? Math.floor(clamp(s.npc[id].aff, 0, 1000) / 100) : 0;
}

export function priceFor(s: GameState, base: number): number {
  const disc = hearts(s.npc.pha ?? { aff: 0 }) >= BALANCE.NPC_DISCOUNT_HEARTS ? BALANCE.NPC_DISCOUNT : 0;
  return Math.round(base * (1 - disc));
}

export function npcPrice(s: GameState, id: string, base: number): number {
  const disc = npcHearts(s, id) >= BALANCE.NPC_DISCOUNT_HEARTS ? BALANCE.NPC_DISCOUNT : 0;
  return Math.round(base * (1 - disc));
}

export function shopOpen(s: GameState): boolean {
  const min = ((s.time.min % 1440) + 1440) % 1440;
  return min >= BALANCE.SHOP_OPEN && min < BALANCE.SHOP_CLOSE;
}

export function phaCatalog(s: GameState): ShopCatalogItem[] {
  const season = calendar(s.time.day).season;
  const list: ShopCatalogItem[] = [
    { id: 'feed', price: BALANCE.ITEMS.feed.price },
    { id: 'medicine', price: BALANCE.ITEMS.medicine.price },
  ];
  for (const [k, p] of Object.entries(BALANCE.SHOP2)) list.push({ id: k, price: p });
  for (const [k, d] of Object.entries(CROPS)) {
    if (d.seasons.includes(season)) list.push({ id: `seed_${k}`, price: d.seed });
  }
  for (const k of ORCHARD_IDS) list.push({ id: `sapling_${k}`, price: ORCHARD_TREES[k].cost });
  if (s.coop.incubatorSlots < BALANCE.INCUBATOR_SLOTS_UPGRADED) {
    list.push({ id: 'up_incubator', price: BALANCE.UPGRADES.incubator.price, once: true });
  }
  if (!s.p420.bell) list.push({ id: 'tool_bell', price: BALANCE.P420.BELL_PRICE, once: true });
  return list.map(i => ({ ...i, price: priceFor(s, i.price) }));
}

/** Uncle Sek's catalog — 5-heart discount applies to ALL items incl. barn (L11 fix!). */
export function rancherCatalog(s: GameState): ShopCatalogItem[] {
  const rp = (base: number) => npcPrice(s, 'rancher', base);
  const list: ShopCatalogItem[] = [
    { id: 'feed', price: rp(BALANCE.ITEMS.feed.price) },
  ];
  for (const [k, d] of Object.entries(BREEDS)) {
    if (d.shop) list.push({ id: `chicken_${k}`, price: rp(d.price), animal: true });
  }
  list.push({ id: 'rooster', price: rp(BALANCE.ROOSTER_PRICE), animal: true });
  if (barnReady(s)) {
    for (const [k, d] of Object.entries(LIVESTOCK)) {
      list.push({ id: `animal_${k}`, price: rp(d.price), animal: true, ranch: true });
    }
    list.push({ id: 'hay', price: rp(BALANCE.RANCH.HAY_PRICE), ranch: true });
    list.push({ id: 'grass_seed', price: rp(BALANCE.RANCH.GRASS_SEED_PRICE), ranch: true });
    list.push({ id: 'breed_kit', price: rp(BALANCE.RANCH.BREED_KIT_PRICE), ranch: true });
    for (const tl of ['pail', 'shears', 'brush'] as const) {
      if (!s.ranch.tools[tl]) {
        list.push({ id: `tool_${tl}`, price: rp(BALANCE.RANCH.TOOL_PRICE[tl]), once: true, ranch: true });
      }
    }
  }
  list.push({ id: 'food_pet', price: rp(BALANCE.P42.PET.FOOD_PRICE) });
  return list;
}

/** Dr. Prae's Clinic pharmacy & pet supplies catalog (5-heart discount applies). */
export function clinicCatalog(s: GameState): ShopCatalogItem[] {
  const vp = (base: number) => npcPrice(s, 'vet', base);
  return [
    { id: 'medicine', price: vp(BALANCE.ITEMS.medicine.price) },
    { id: 'food_pet', price: vp(BALANCE.P42.PET.FOOD_PRICE) },
  ];
}

export function buy(s: GameState, rawId: string, rawQty: number = 1, shopId?: 'pha' | 'rancher' | 'clinic'): ActionResult {
  const qtyParsed = parsePositiveInt(rawQty);
  if (qtyParsed === null) return { ok: false, reason: 'badAmount' };

  // Normalize legacy food_cat/food_dog aliases to unified food_pet
  const id = rawId === 'food_cat' || rawId === 'food_dog' ? 'food_pet' : rawId;

  // Uncle Sek no longer buys logs / Pha no longer sells coop1 or logs
  if (id === 'up_coop' || id === 'log') return { ok: false, reason: 'unavailable' };

  const item =
    shopId === 'rancher'
      ? rancherCatalog(s).find(i => i.id === id)
      : shopId === 'pha'
        ? phaCatalog(s).find(i => i.id === id)
        : shopId === 'clinic'
          ? clinicCatalog(s).find(i => i.id === id)
          : (phaCatalog(s).find(i => i.id === id) ?? rancherCatalog(s).find(i => i.id === id) ?? clinicCatalog(s).find(i => i.id === id));
  if (!item) return { ok: false, reason: 'unavailable' };

  const qty = item.animal || item.once ? 1 : qtyParsed;

  // R14-SILO-TOAST: clamp hay & feed purchases to remaining silo capacity and charge only for actualQty
  if (id === 'hay' && item.ranch) {
    const space = Math.max(0, BALANCE.RANCH.HAY_SILO_MAX - s.ranch.hay);
    if (space <= 0) return { ok: false, reason: 'siloFull' };
    const actualQty = Math.min(qty, space);
    const actualCost = item.price * actualQty;
    if (s.player.money < actualCost) return { ok: false, reason: 'money' };
    s.player.money -= actualCost;
    s.ranch.hay += actualQty;
    return { ok: true, cost: actualCost, qty: actualQty, clamped: actualQty < qty };
  }
  if (id === 'feed') {
    const space = Math.max(0, BALANCE.FEED_SILO_MAX - (s.coop.feedSilo ?? 0));
    if (space <= 0) return { ok: false, reason: 'feedSiloFull' };
    const actualQty = Math.min(qty, space);
    const actualCost = item.price * actualQty;
    if (s.player.money < actualCost) return { ok: false, reason: 'money' };
    s.player.money -= actualCost;
    s.coop.feedSilo = (s.coop.feedSilo ?? 0) + actualQty;
    return { ok: true, cost: actualCost, qty: actualQty, clamped: actualQty < qty };
  }

  const cost = item.price * qty;
  if (s.player.money < cost) return { ok: false, reason: 'money' };

  if (id === 'tool_bell') {
    if (s.p420.bell) return { ok: false, reason: 'unavailable' };
    s.player.money -= cost;
    s.p420.bell = true;
    return { ok: true, cost };
  }

  // Ranch items
  if (item.ranch) {
    if (item.animal && barnFull(s)) return { ok: false, reason: 'barnFull' };
    if ((id === 'grass_seed' || id === 'breed_kit') && !hasBagRoom(s, id)) return { ok: false, reason: 'bagFull' };
    s.player.money -= cost;
    if (item.animal) {
      const animal = addAnimal(s, id.slice(7) as LivestockKind);
      return { ok: true, cost, animal, ranchAnimal: animal };
    }
    if (id.startsWith('tool_')) s.ranch.tools[id.slice(5) as 'pail' | 'shears' | 'brush'] = true;
    else invAdd(s, id, qty);
    return { ok: true, cost };
  }

  if (item.animal && coopFull(s)) return { ok: false, reason: 'coopFull' };
  if (id === 'medicine' && (s.inv.medicine ?? 0) + qty > BALANCE.MEDICINE_MAX) {
    return { ok: false, reason: 'medMax' };
  }

  const isInvItem =
    id === 'medicine' ||
    id === 'food_pet' ||
    id.startsWith('seed_') ||
    id.startsWith('sapling_') ||
    hasOwn(BALANCE.SHOP2, id);

  // Unified bag check (Bug #14 fix: food_pet checked; medicine/feed are BAG_EXEMPT!)
  if (isInvItem && !hasBagRoom(s, id)) return { ok: false, reason: 'bagFull' };

  s.player.money -= cost;
  if (isInvItem) {
    invAdd(s, id, qty);
    return { ok: true, cost };
  }

  if (id.startsWith('chicken_') || id === 'rooster') {
    const prevAlive = aliveChickens(s).length;
    const troughWasFilled = s.coop.trough >= prevAlive && prevAlive > 0;
    const chicken =
      id === 'rooster'
        ? addChicken(s, { breed: 'native', sex: 'rooster', stage: 'adult', ageDays: 20 })
        : addChicken(s, { breed: id.slice(8) as BreedId, sex: 'hen', stage: 'adult', ageDays: 20 });

    // Bug #24 fix: if player already filled the trough today, auto-consume 1 feed or warn!
    let troughAutoFilled = false;
    let troughNeedsRefill = false;
    if (troughWasFilled) {
      if (consumeFeed(s, 1) > 0) {
        s.coop.trough++;
        troughAutoFilled = true;
      } else {
        troughNeedsRefill = true;
      }
    }
    return { ok: true, cost, chicken, troughAutoFilled, troughNeedsRefill };
  }

  if (id === 'up_incubator') {
    s.coop.incubatorSlots = BALANCE.INCUBATOR_SLOTS_UPGRADED;
  }
  return { ok: true, cost };
}

// ---------- TV Shop ----------
export function tvBuy(s: GameState, id: string): ActionResult {
  if (!hasOwn(TV_SHOP, id)) return { ok: false, reason: 'unknown' };
  const tvId = id as TvItemId;
  const d = TV_SHOP[tvId];
  const p = s.p42;
  if (p.owned[tvId] || p.orders.some(o => o.id === tvId)) return { ok: false, reason: 'owned' };
  if (s.player.money < d.price) return { ok: false, reason: 'money' };
  s.player.money -= d.price;
  p.orders.push({ id: tvId, day: s.time.day + 1 });
  return { ok: true, day: s.time.day + 1 };
}

// ---------- Recipes from Maprang ----------
export function recipePrice(rid: string): number {
  return hasOwn(RECIPES, rid) ? RECIPES[rid].sell * BALANCE.P42.RECIPE_PRICE_MULT : 0;
}

export function recipeShop(s: GameState): Array<{ id: string; price: number }> {
  return Object.keys(RECIPES)
    .filter(r => !s.recipes.includes(r))
    .map(r => ({ id: r, price: recipePrice(r) }));
}

export function buyRecipe(s: GameState, rid: string): ActionResult {
  if (!hasOwn(RECIPES, rid) || s.recipes.includes(rid)) return { ok: false, reason: 'owned' };
  const price = recipePrice(rid);
  if (s.player.money < price) return { ok: false, reason: 'money' };
  s.player.money -= price;
  s.recipes.push(rid);
  s.p42.recipesBought.push(rid);
  return { ok: true, price };
}

// ---------- Maprang's Restaurant Ready-to-Eat Stamina Meals (R4-A09-N1) ----------
export function restaurantMeals(s: GameState): Array<{ id: string; price: number; stamina: number }> {
  const fountainMult = s.p50?.prestige?.prestige_fountain ? 1 + BALANCE.PRESTIGE_BONUS.FOUNTAIN_STAMINA_MULT : 1;
  return BALANCE.RESTAURANT_MEALS.map(m => ({
    id: m.id,
    price: npcPrice(s, 'cook', m.price),
    stamina: Math.round(m.stamina * fountainMult),
  }));
}

export function buyRestaurantMeal(s: GameState, mealId: string): ActionResult {
  const meal = restaurantMeals(s).find(m => m.id === mealId);
  if (!meal) return { ok: false, reason: 'unavailable' };
  const maxSt = maxStamina(s);
  if (s.player.stamina >= maxSt) return { ok: false, reason: 'full' };
  if (s.player.money < meal.price) return { ok: false, reason: 'money' };
  s.player.money -= meal.price;
  const before = s.player.stamina;
  s.player.stamina = Math.min(maxSt, before + meal.stamina);
  return { ok: true, price: meal.price, gain: s.player.stamina - before, id: meal.id };
}

// ---------- Decorations ----------
export function buyDeco(s: GameState, id: string): ActionResult {
  if (!hasOwn(DECOS, id)) return { ok: false, reason: 'unavailable' };
  if (!hasBagRoom(s, id)) return { ok: false, reason: 'bagFull' };
  const d = DECOS[id];
  if (s.player.money < d.price) return { ok: false, reason: 'money' };
  s.player.money -= d.price;
  invAdd(s, id, 1);
  return { ok: true };
}

export function placeDeco(
  s: GameState,
  id: string,
  x: number,
  y: number,
  canPlace?: (x: number, y: number) => boolean
): ActionResult {
  if (!hasOwn(DECOS, id)) return { ok: false, reason: 'unavailable' };
  if (isStarred(s, id)) return { ok: false, reason: 'starred' };
  if ((s.inv[id] ?? 0) < 1) return { ok: false, reason: 'none' };
  if (s.p3.deco.some(d => d.x === x && d.y === y)) return { ok: false, reason: 'occupied' };
  if (canPlace && !canPlace(x, y)) return { ok: false, reason: 'cant_here' };
  consumeItem(s, id, 1);
  s.p3.deco.push({ id, x, y });
  s.p3.stats.decoPlaced++;
  return { ok: true };
}

export function removeDeco(s: GameState, x: number, y: number): ActionResult {
  const i = s.p3.deco.findIndex(d => d.x === x && d.y === y);
  if (i < 0) return { ok: false };
  const d = s.p3.deco[i];
  const res = grantItem(s, d.id, 1);
  if (!res.ok) return { ok: false, reason: 'bagFull' };
  s.p3.deco.splice(i, 1);
  return { ok: true, id: d.id, where: res.where };
}

// ---------- Pets ----------
export function petsUnlocked(s: GameState): boolean {
  return s.time.day >= 3 || aliveChickens(s).length >= 2 || !!(s.p3.pets.cat || s.p3.pets.dog);
}

export function buyPet(s: GameState, type: PetKind): ActionResult {
  if (!hasOwn(PETS, type)) return { ok: false, reason: 'unavailable' };
  if (!petsUnlocked(s)) return { ok: false, reason: 'locked' };
  if (s.p3.pets[type]) return { ok: false, reason: 'owned' };
  const price = PETS[type].price;
  if (s.player.money < price) return { ok: false, reason: 'money' };
  s.player.money -= price;
  s.p3.pets[type] = true;
  return { ok: true, type, price };
}

// ---------- Carpenter Kaew ----------
export const WORK_MIN_PER_DAY = (BALANCE.P43.WORK_END - BALANCE.P43.WORK_START) * 60;

export function isCarpenterDayOff(s: GameState): boolean {
  const hol = NPCS.carpenter.holiday;
  return hol >= 0 && weekdayOf(s.time.day) === hol;
}

export function carpenterAt(s: GameState): 'work' | 'shop' | 'home' {
  const h = (((s.time.min % 1440) + 1440) % 1440) / 60;
  if (isCarpenterDayOff(s) || h < BALANCE.P43.WORK_START || h >= BALANCE.P43.WORK_END) return 'home';
  return s.p43.job ? 'work' : 'shop';
}

export function jobPrice(s: GameState, id: CarpJobId): number {
  const j = CARP_JOBS[id];
  return j ? npcPrice(s, 'carpenter', j.price) : 0;
}

export function logPriceCarp(s: GameState): number {
  return npcPrice(s, 'carpenter', BALANCE.P43.LOG_PRICE_CARP);
}

export function axePriceCarp(s: GameState): number {
  return npcPrice(s, 'carpenter', BALANCE.P43.AXE_PRICE);
}

export function buyLogCarp(s: GameState, rawQty: number = 1): ActionResult {
  const qty = parsePositiveInt(rawQty);
  if (qty === null) return { ok: false, reason: 'badAmount' };
  if (!hasBagRoom(s, 'log')) return { ok: false, reason: 'bagFull' }; // Bug #14 fix!
  const price = logPriceCarp(s);
  const cost = price * qty;
  if (s.player.money < cost) return { ok: false, reason: 'money' };
  s.player.money -= cost;
  invAdd(s, 'log', qty);
  return { ok: true, cost, price };
}

export function buyAxe(s: GameState): ActionResult {
  if (s.p43.axe) return { ok: false, reason: 'owned' };
  const price = axePriceCarp(s);
  if (s.player.money < price) return { ok: false, reason: 'money' };
  s.player.money -= price;
  s.p43.axe = true;
  return { ok: true, price };
}

export function jobStatus(s: GameState, id: CarpJobId): ActionResult {
  if (!hasOwn(CARP_JOBS, id)) return { ok: false, reason: 'unknown' };
  const j = CARP_JOBS[id];
  const p = s.p43;
  const n = p.done[id] ?? 0;
  if ((j.once && n >= 1) || (j.max && n >= j.max)) return { ok: false, reason: 'done' };
  if (p.job) return { ok: false, reason: 'busy' };
  if (j.need && !j.need(s)) return { ok: false, reason: 'need', needKey: j.needKey };
  if (s.player.money < jobPrice(s, id)) return { ok: false, reason: 'money' };
  if (j.logs > 0 && isStarred(s, 'log')) return { ok: false, reason: 'starred' };
  if ((s.inv.log ?? 0) < j.logs) return { ok: false, reason: 'logs' };
  return { ok: true };
}

export function orderJob(s: GameState, id: CarpJobId): ActionResult {
  const st = jobStatus(s, id);
  if (!st.ok) return st;
  const j = CARP_JOBS[id];
  s.player.money -= jobPrice(s, id);
  invTake(s, 'log', j.logs);
  s.p43.job = { id, minLeft: j.days * WORK_MIN_PER_DAY, startDay: s.time.day };
  return { ok: true, days: j.days };
}

export function finishCarpJob(s: GameState): CarpJobId | null {
  const p = s.p43;
  if (!p.job) return null;
  const id = p.job.id;
  p.done[id] = (p.done[id] ?? 0) + 1;
  p.job = null;
  if (id === 'coop1') {
    s.coop.capacity = Math.max(s.coop.capacity, BALANCE.COOP_CAPACITY_UPGRADED);
    syncCoopLevel(s); // Bug #11 fix!
  } else if (id === 'coop2') {
    s.coop.capacity = BALANCE.COOP_CAPACITY_MAX;
    syncCoopLevel(s); // Bug #11 fix!
  } else if (id === 'barn') {
    s.ranch.built = true;
    s.ranch.buildDay = s.time.day;
    s.ranch.hay = Math.max(s.ranch.hay, 10);
    for (const rid of ['cha_yen', 'khanom_khai', 'khai_cheese', 'khaopad_cheese']) {
      if (!s.recipes.includes(rid)) s.recipes.push(rid);
    }
  } else if (id === 'barn2') {
    s.ranch.cap = BALANCE.RANCH.BARN_CAP_UPGRADED;
  } else if (id === 'house' || id === 'bed') {
    const bonus = id === 'house' ? BALANCE.P43.STAMINA_HOUSE : BALANCE.P43.STAMINA_BED;
    s.player.stamina = Math.min(maxStamina(s), s.player.stamina + bonus);
  }
  return id;
}

export function carpWorkMinutes(s: GameState, fromMin: number, toMin: number): number {
  if (isCarpenterDayOff(s)) return 0;
  const a = Math.max(fromMin, BALANCE.P43.WORK_START * 60);
  const b = Math.min(toMin, BALANCE.P43.WORK_END * 60);
  return Math.max(0, b - a);
}

export function progressCarpJob(s: GameState, mins: number): CarpJobId | null {
  const job = s.p43.job;
  if (!job || mins <= 0) return null;
  job.minLeft -= mins;
  return job.minLeft <= 0 ? finishCarpJob(s) : null;
}

export function jobProgress(s: GameState): { id: CarpJobId; pct: number; daysLeft: number } | null {
  const job = s.p43.job;
  if (!job) return null;
  const tot = CARP_JOBS[job.id].days * WORK_MIN_PER_DAY;
  return {
    id: job.id,
    pct: clamp(Math.round((1 - job.minLeft / tot) * 100), 0, 99),
    daysLeft: Math.ceil(job.minLeft / WORK_MIN_PER_DAY),
  };
}

// ---------- Endgame Prestige Gold Sinks (Phase 5.0) ----------
export function buyPrestige(s: GameState, id: PrestigeId): ActionResult {
  const def = PRESTIGE_PROJECTS.find(p => p.id === id);
  if (!def) return { ok: false, reason: 'unknown' };
  if (s.p50.prestige[id]) return { ok: false, reason: 'owned' };
  if (s.player.money < def.price) return { ok: false, reason: 'money' };
  s.player.money -= def.price;
  s.p50.prestige[id] = true;
  return { ok: true, id, price: def.price, score: def.score };
}
