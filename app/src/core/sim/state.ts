/* Unified GameState creation & Phase 4.36 -> 5.0 save migration.
 * Single place where every sub-state (p3, p34, ranch, p41, p42, p43, p45, p420, p50) is initialized and sanitized. */
import { BALANCE } from '../config/balance';
import { CHICKEN_NAMES } from '../data/animals';
import { CROPS, ORCHARD_IDS } from '../data/crops';
import { NPC_IDS } from '../data/npcs';
import { RECIPES } from '../data/recipes';
import { QUEST_POOL } from '../data/story';
import { SPIRIT_TYPES, VILLAGE_BLOCKED_45 } from '../data/world';
import type { Gender, Lang, PrestigeId } from '../types/data';
import type { GameState } from '../types/state';
import { rollLuck, rollWeather } from './calendar';
import { addChicken, syncCoopLevel } from './coop';
import { spawnForage } from './farm';
import { invAdd } from './inventory';
import { genQuests } from './minigames';
import { spawnWild, syncSpiritOrder } from './spirits';
import { clamp, finiteOr, hasOwn } from './validators';

export interface NewGameOptions {
  seed?: number;
  name?: string;
  gender?: Gender;
  lang?: Lang;
}

export const MAX_QUICK_TOOLS = 9;
export const DEFAULT_QUICK_TOOLS: readonly string[] = ['hand', 'hoe', 'can', 'seed', 'feed', 'broom', 'rod', 'hammer'];

/** Resolves the active 1..9 quick-swap tool list against currently unlocked tools. */
export function resolveQuickTools(s: GameState, availableTools: readonly string[]): string[] {
  const avail = new Set(availableTools);
  const raw = Array.isArray(s.p420?.quickTools) && s.p420.quickTools.length > 0 ? s.p420.quickTools : DEFAULT_QUICK_TOOLS;
  const out: string[] = [];
  for (const id of raw) {
    if (avail.has(id) && !out.includes(id) && out.length < MAX_QUICK_TOOLS) out.push(id);
  }
  if (!out.length) {
    for (const id of DEFAULT_QUICK_TOOLS) {
      if (avail.has(id) && out.length < MAX_QUICK_TOOLS) out.push(id);
    }
  }
  if (!out.length && availableTools.length > 0) out.push(availableTools[0]);
  return out;
}

/** Returns the next tool ID in the quick-swap list after currentTool. */
export function nextQuickTool(s: GameState, availableTools: readonly string[], currentTool: string): string {
  const list = resolveQuickTools(s, availableTools);
  if (!list.length) return currentTool;
  const idx = list.indexOf(currentTool);
  if (idx < 0) return list[0];
  return list[(idx + 1) % list.length];
}

const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_QUEST_NPCS = new Set<string>(['pha', ...NPC_IDS]);
const VALID_QUEST_CATS = new Set<string>([
  'egg', 'eggB', 'eggA', 'eggS',
  ...Object.values(QUEST_POOL).flat().map(([cat]) => cat),
]);

function stripReservedKeys<T extends object>(rec: T): T {
  for (const k of Object.keys(rec)) {
    if (RESERVED_KEYS.has(k)) delete (rec as Record<string, unknown>)[k];
  }
  return rec;
}

const isPlainObj = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === 'object' && !Array.isArray(v));

function maxNumericId(list: readonly unknown[]): number {
  let best = 0;
  for (const item of list) {
    if (!isPlainObj(item)) continue;
    const n = Number(item.id);
    if (Number.isFinite(n) && n > best) best = Math.floor(n);
  }
  return best;
}

const objOr = <T extends object>(v: unknown, fallback: T): T =>
  isPlainObj(v) ? stripReservedKeys(v as T) : fallback;

export function migrateState(raw: GameState): GameState {
  const s = raw;
  s.lang = s.lang === 'en' ? 'en' : 'th';
  s.player = Object.assign(
    { name: 'Ploy', gender: 'f' as Gender, stamina: BALANCE.BASE_MAX_STAMINA, money: BALANCE.START_MONEY, carrying: null, carryingPet: null },
    objOr(s.player, {})
  );
  s.player.money = Math.max(0, Math.floor(finiteOr(s.player.money, BALANCE.START_MONEY)));
  s.player.stamina = Math.max(0, Math.floor(finiteOr(s.player.stamina, BALANCE.BASE_MAX_STAMINA)));
  s.time = Object.assign({ day: 1, min: BALANCE.DAY_START_MIN }, objOr(s.time, {}));
  s.time.day = Math.max(1, Math.floor(finiteOr(s.time.day, 1)));
  s.time.min = clamp(finiteOr(s.time.min, BALANCE.DAY_START_MIN), 0, BALANCE.DAY_END_MIN);
  s.coop = Object.assign(
    { clean: 100, trough: 0, feedSilo: 0, doorOpen: false, capacity: BALANCE.COOP_CAPACITY, incubatorSlots: BALANCE.INCUBATOR_SLOTS, level: 1 as const },
    objOr(s.coop, {})
  );
  s.coop.clean = clamp(finiteOr(s.coop.clean, 100), 0, 100);
  s.coop.capacity = clamp(Math.floor(finiteOr(s.coop.capacity, BALANCE.COOP_CAPACITY)), BALANCE.COOP_CAPACITY, BALANCE.COOP_CAPACITY_MAX);
  s.coop.incubatorSlots = clamp(Math.floor(finiteOr(s.coop.incubatorSlots, BALANCE.INCUBATOR_SLOTS)), 1, 8);
  s.coop.trough = clamp(Math.floor(finiteOr(s.coop.trough, 0)), 0, 999);
  s.coop.feedSilo = clamp(Math.floor(finiteOr(s.coop.feedSilo, 0)), 0, BALANCE.FEED_SILO_MAX);
  s.chickens = Array.isArray(s.chickens) ? s.chickens.filter(c => isPlainObj(c)) : [];
  for (const c of s.chickens) {
    c.health = clamp(Math.round(finiteOr(c.health, 100)), 0, 100);
    c.aff = clamp(Math.round(finiteOr(c.aff, 0)), 0, 1000);
    c.ageDays = Math.max(0, Math.floor(finiteOr(c.ageDays, 0)));
    c.lifespan = Math.max(1, Math.floor(finiteOr(c.lifespan, 60)));
  }
  s.tools = Object.assign({ hoe: 0, can: 0, rod: 0, hammer: 0 }, objOr(s.tools, {}));
  s.tools.hoe = clamp(Math.floor(finiteOr(s.tools.hoe, 0)), 0, 4);
  s.tools.can = clamp(Math.floor(finiteOr(s.tools.can, 0)), 0, 4);
  s.tools.rod = clamp(Math.floor(finiteOr(s.tools.rod, 0)), 0, 4);
  s.tools.hammer = clamp(Math.floor(finiteOr(s.tools.hammer, 0)), 0, 4);
  s.luck = Object.assign({ today: 0, tomorrow: 0, known: false, forecastKnown: false, weatherForecastKnown: false, siamsiDay: 0, tellerDay: 0 }, objOr(s.luck, {}));
  s.luck.today = clamp(Math.round(finiteOr(s.luck.today, 0)), -2, 2);
  s.luck.tomorrow = clamp(Math.round(finiteOr(s.luck.tomorrow, 0)), -2, 2);
  s.luck.forecastKnown = Boolean(s.luck.forecastKnown);
  s.luck.weatherForecastKnown = Boolean(s.luck.weatherForecastKnown);
  s.luck.siamsiDay = Math.floor(finiteOr(s.luck.siamsiDay, 0));
  s.luck.tellerDay = Math.floor(finiteOr(s.luck.tellerDay, 0));
  s.story = Object.assign({ chapter: 0, introDone: false, ending: false, yearEval: {} }, objOr(s.story, {}));
  s.story.yearEval = objOr(s.story.yearEval, {});

  s.settings = Object.assign({ music: true, sfx: true, toasts: true, pauseOnBlur: true }, objOr(s.settings, {}));
  s.flags = Object.assign({ passedOut: false }, objOr(s.flags, {}));
  if (s.flags.benchRestDay != null) {
    s.flags.benchRestDay = Number.isFinite(s.flags.benchRestDay) ? Math.floor(s.flags.benchRestDay) : undefined;
  }
  s.ship = objOr(s.ship, {});
  s.nest = Array.isArray(s.nest) ? s.nest.filter(x => isPlainObj(x)) : [];
  s.incubator = Array.isArray(s.incubator) ? s.incubator.filter(x => isPlainObj(x)) : [];
  s.fields = objOr(s.fields, {});
  for (const [fk, fv] of Object.entries(s.fields)) {
    if (!isPlainObj(fv)) {
      delete s.fields[fk];
      continue;
    }
    fv.watered = Boolean(fv.watered);
    if (fv.crop != null) {
      if (
        !isPlainObj(fv.crop) ||
        typeof fv.crop.type !== 'string' ||
        !hasOwn(CROPS, fv.crop.type)
      ) {
        fv.crop = null;
      } else {
        const cropDef = CROPS[fv.crop.type];
        fv.crop.age = clamp(Math.floor(finiteOr(fv.crop.age, 0)), 0, cropDef.days);
        fv.crop.wilted = Boolean(fv.crop.wilted);
        fv.crop.ripe = fv.crop.wilted ? false : Boolean(fv.crop.ripe);
        fv.crop.harvests = Math.max(0, Math.floor(finiteOr(fv.crop.harvests, 0)));
      }
    }
  }
  s.inv = objOr(s.inv, {});
  s.eggs = objOr(s.eggs, {});
  s.recipes = Array.isArray(s.recipes) ? s.recipes.filter((r): r is string => typeof r === 'string' && r.length > 0) : [];
  s.spirits = Array.isArray(s.spirits) ? s.spirits.filter(x => isPlainObj(x)) : [];
  s.wild = Array.isArray(s.wild) ? s.wild.filter(x => isPlainObj(x)) : [];
  s.mine = Object.assign({ deepest: 0 }, objOr(s.mine, {}));
  s.mine.deepest = Math.max(0, Math.floor(finiteOr(s.mine.deepest, 0)));
  if (s.mine.claimedDay != null) s.mine.claimedDay = Math.floor(finiteOr(s.mine.claimedDay, -1));
  if (!Array.isArray(s.mine.claimedChests)) s.mine.claimedChests = [];
  s.mine.claimedVeins = objOr(s.mine.claimedVeins, {});
  s.granary = clamp(Math.floor(finiteOr(s.granary, 0)), 0, BALANCE.GRANARY_MAX);
  s.blessDay = finiteOr(s.blessDay, 0);
  s.nextWildId = Math.max(1, Math.floor(finiteOr(s.nextWildId, 1)), maxNumericId(s.wild) + 1);
  s.nextSpiritId = Math.max(1, Math.floor(finiteOr(s.nextSpiritId, 1)), maxNumericId(s.spirits) + 1);
  s.nextChickenId = Math.max(1, Math.floor(finiteOr(s.nextChickenId, 1)), maxNumericId(s.chickens) + 1);

  if (s.player.carryingPet !== 'cat' && s.player.carryingPet !== 'dog') {
    s.player.carryingPet = null;
  }

  // Sanitize any NaN/Infinity left behind by legacy Phase 4.36 chestPut/ship bugs (#3, R5-A09-01)
  for (const [k, v] of Object.entries(s.inv)) {
    if (!Number.isFinite(v) || v <= 0) delete s.inv[k];
    else s.inv[k] = Math.floor(v);
  }
  for (const [k, v] of Object.entries(s.eggs)) {
    if (!Number.isFinite(v) || v <= 0) delete s.eggs[k];
    else s.eggs[k] = Math.floor(v);
  }
  const cleanShip: Record<string, number> = {};
  for (const [rawKey, rawVal] of Object.entries(s.ship)) {
    if (!Number.isFinite(rawVal) || rawVal <= 0) continue;
    const qty = Math.floor(rawVal);
    if (qty <= 0) continue;
    // Remap legacy food_cat/food_dog back to inv.food_pet instead of settling for 0g
    if (rawKey === 'food_cat' || rawKey === 'food_dog' || rawKey === 'food_pet') {
      s.inv.food_pet = (s.inv.food_pet ?? 0) + qty;
      continue;
    }
    cleanShip[rawKey] = (cleanShip[rawKey] ?? 0) + qty;
  }
  s.ship = cleanShip;

  // Normalize legacy weather values (e.g. Phase 4.36/imported 'sun' -> 'sunny')
  const normWeather = (w: unknown): GameState['weather']['today'] => {
    if (w === 'rain' || w === 'storm' || w === 'snow' || w === 'sunny') return w;
    return 'sunny';
  };
  s.weather = {
    today: normWeather(s.weather?.today),
    tomorrow: normWeather(s.weather?.tomorrow),
  };

  // Stats
  s.stats = Object.assign(
    {
      eggsCollected: 0,
      eggsShipped: 0,
      hatched: 0,
      bestGrade: -1,
      festivalWins: 0,
      moneyEarned: 0,
      died: 0,
      sGrade: 0,
      fishCaught: 0,
      dishesCooked: 0,
      upgrades: 0,
      chickensSold: 0,
      chickenFestWins: 0,
      foraged: 0,
      arenaWins: 0,
    },
    objOr(s.stats, {})
  );
  for (const [sk, sv] of Object.entries(s.stats)) {
    if (sk === 'bestGrade') {
      s.stats.bestGrade = clamp(Math.floor(finiteOr(sv, -1)), -1, 3);
    } else {
      (s.stats as unknown as Record<string, number>)[sk] = Math.max(0, Math.floor(finiteOr(sv, 0)));
    }
  }

  // NPCs (ensure all 10 including rancher, carpenter, courier exist)
  s.npc = objOr(s.npc, {});
  for (const id of ['pha', ...NPC_IDS]) {
    const n = (s.npc[id] = Object.assign(
      { aff: 0, talkedToday: false, giftedToday: false, events: [] },
      objOr(s.npc[id], {})
    ));
    if (!Array.isArray(n.events)) n.events = [];
    n.aff = clamp(Math.round(finiteOr(n.aff, 0)), 0, 1000);
  }

  // Spirits filtering & energy/happiness/stage sanitization (R10-01, R10-06, R4-A08-N3)
  s.spirits = s.spirits.filter(
    sp => Boolean(sp && typeof sp === 'object' && SPIRIT_TYPES.includes(sp.type))
  );
  for (const sp of s.spirits) {
    sp.happy = clamp(Math.round(finiteOr(sp.happy, 100)), 0, 100);
    sp.en = clamp(Math.round(finiteOr(sp.en, BALANCE.SPIRIT_ENERGY.MAX)), 0, BALANCE.SPIRIT_ENERGY.MAX);
    sp.xp = Math.max(0, Math.floor(finiteOr(sp.xp, 0)));
    const stg = Math.floor(finiteOr(sp.stage, 0));
    sp.stage = (stg >= 2 ? 2 : stg >= 1 ? 1 : 0) as 0 | 1 | 2;
  }

  // Phase 3
  s.collection = objOr(s.collection, { discovered: {}, rewardsClaimed: [] });
  const rawDisc = objOr(s.collection.discovered, {});
  const cleanDisc: GameState['collection']['discovered'] = {};
  for (const [dk, dv] of Object.entries(rawDisc)) {
    if (dv === true) {
      cleanDisc[dk] = { count: 1, firstDay: s.time.day };
    } else if (dv && typeof dv === 'object' && !Array.isArray(dv)) {
      const rec = dv as { count?: unknown; firstDay?: unknown };
      cleanDisc[dk] = {
        count: Math.max(1, Math.floor(finiteOr(rec.count, 1))),
        firstDay: Math.max(1, Math.floor(finiteOr(rec.firstDay, s.time.day))),
      };
    }
  }
  s.collection.discovered = cleanDisc;
  s.collection.rewardsClaimed = Array.isArray(s.collection.rewardsClaimed) ? s.collection.rewardsClaimed : [];
  s.forage = Array.isArray(s.forage) ? s.forage.filter(f => isPlainObj(f)) : [];
  s.arena = Object.assign({ wins: 0, streak: 0, bestTier: 0, foughtToday: 0, trophies: [] }, objOr(s.arena, {}));
  s.arena.wins = Math.max(0, Math.floor(finiteOr(s.arena.wins, 0)));
  s.arena.streak = Math.max(0, Math.floor(finiteOr(s.arena.streak, 0)));
  s.arena.bestTier = clamp(Math.floor(finiteOr(s.arena.bestTier, 0)), 0, 10);
  s.arena.foughtToday = Math.max(0, Math.floor(finiteOr(s.arena.foughtToday, 0)));
  s.arena.trophies = Array.isArray(s.arena.trophies)
    ? s.arena.trophies.filter((x): x is string => typeof x === 'string' && x.length > 0)
    : [];
  if (!Array.isArray(s.orchard) || s.orchard.length < 6) {
    s.orchard = [
      { type: 'mango', stage: 2, age: 0 },
      { type: 'durian', stage: 2, age: 0 },
      null, null, null, null,
    ];
  } else {
    s.orchard = s.orchard.map(slot => {
      if (!isPlainObj(slot) || !(ORCHARD_IDS as readonly string[]).includes(slot.type as string)) return null;
      slot.stage = clamp(Math.floor(finiteOr(slot.stage as number, 0)), 0, 2) as 0 | 1 | 2;
      slot.age = Math.max(0, Math.floor(finiteOr(slot.age as number, 0)));
      return slot as unknown as NonNullable<GameState['orchard'][number]>;
    });
  }

  s.p3 = objOr(s.p3, {
    deco: [],
    quests: [],
    questDay: 0,
    race: { today: 0, day: 0, wins: 0, races: 0, best: {} },
    stats: { questsDone: 0, decoPlaced: 0 },
    pets: { cat: false, dog: false },
  });
  s.p3.deco = Array.isArray(s.p3.deco) ? s.p3.deco.filter(d => isPlainObj(d)) : [];
  s.p3.quests = Array.isArray(s.p3.quests)
    ? s.p3.quests
        .filter(
          q =>
            Boolean(
              q &&
                typeof q === 'object' &&
                typeof q.id === 'number' &&
                Number.isInteger(q.id) &&
                q.id >= 0 &&
                typeof q.npc === 'string' &&
                VALID_QUEST_NPCS.has(q.npc) &&
                typeof q.cat === 'string' &&
                VALID_QUEST_CATS.has(q.cat) &&
                typeof q.qty === 'number' &&
                Number.isInteger(q.qty) &&
                q.qty > 0 &&
                (q.money === undefined || (typeof q.money === 'number' && Number.isFinite(q.money) && q.money >= 0))
            )
        )
        .map(q => ({
          ...q,
          money: Math.floor(finiteOr(q.money, 0)),
          aff: clamp(Math.floor(finiteOr(q.aff, 40)), 0, 200),
          done: Boolean(q.done),
        }))
    : [];
  s.p3.race = Object.assign({ today: 0, day: 0, wins: 0, races: 0, best: {} }, objOr(s.p3.race, {}));
  s.p3.race.today = Math.max(0, Math.floor(finiteOr(s.p3.race.today, 0)));
  s.p3.race.day = Math.max(0, Math.floor(finiteOr(s.p3.race.day, 0)));
  s.p3.race.wins = Math.max(0, Math.floor(finiteOr(s.p3.race.wins, 0)));
  s.p3.race.races = Math.max(0, Math.floor(finiteOr(s.p3.race.races, 0)));
  s.p3.race.best = objOr(s.p3.race.best, {});
  for (const [bk, bv] of Object.entries(s.p3.race.best)) {
    if (typeof bv !== 'number' || !Number.isFinite(bv) || bv <= 0) {
      delete s.p3.race.best[bk];
    } else {
      s.p3.race.best[bk] = Math.floor(bv);
    }
  }
  s.p3.stats = Object.assign({ questsDone: 0, decoPlaced: 0 }, objOr(s.p3.stats, {}));
  s.p3.stats.questsDone = Math.max(0, Math.floor(finiteOr(s.p3.stats.questsDone, 0)));
  s.p3.stats.decoPlaced = Math.max(0, Math.floor(finiteOr(s.p3.stats.decoPlaced, 0)));
  s.p3.pets = Object.assign({ cat: false, dog: false }, objOr(s.p3.pets, {}));
  if (s.p3.race.day !== s.time.day) {
    s.p3.race.day = s.time.day;
    s.p3.race.today = 0;
  }

  // Phase 3.4
  s.p34 = objOr(s.p34, {
    bagLv: 0,
    chest: {},
    starred: {},
    bagOrder: [],
    equip: { neck: null, lucky: null, amulet: false },
    kaechongDay: -99,
    craftQ: [],
    onceDone: {},
    crafted: 0,
    seenRecipes: {},
  });
  s.p34.bagLv = clamp(Math.floor(finiteOr(s.p34.bagLv, 0)), 0, 5);
  s.p34.chest = objOr(s.p34.chest, {});
  for (const [k, v] of Object.entries(s.p34.chest)) {
    if (!Number.isFinite(v) || v <= 0) delete s.p34.chest[k];
    else s.p34.chest[k] = Math.floor(v);
  }
  s.p34.starred = objOr(s.p34.starred, {});
  s.p34.bagOrder = Array.isArray(s.p34.bagOrder) ? s.p34.bagOrder.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
  s.p34.equip = Object.assign({ neck: null, lucky: null, amulet: false }, objOr(s.p34.equip, {}));
  s.p34.kaechongDay = finiteOr(s.p34.kaechongDay, -99);
  s.p34.craftQ = Array.isArray(s.p34.craftQ)
    ? s.p34.craftQ
        .map(x => {
          if (!x || typeof x !== 'object') return null;
          const raw = x as { id?: unknown; daysLeft?: unknown; days?: unknown };
          if (typeof raw.id !== 'string' || !raw.id) return null;
          const rawDays = typeof raw.daysLeft === 'number' ? raw.daysLeft : raw.days;
          if (typeof rawDays !== 'number' || !Number.isFinite(rawDays) || rawDays <= 0) return null;
          return { id: raw.id, daysLeft: Math.max(1, Math.floor(rawDays)) };
        })
        .filter((x): x is { id: string; daysLeft: number } => x !== null)
    : [];
  s.p34.onceDone = objOr(s.p34.onceDone, {});
  s.p34.crafted = Math.max(0, Math.floor(finiteOr(s.p34.crafted, 0)));
  s.p34.seenRecipes = objOr(s.p34.seenRecipes, {});

  // Phase 4.0 ranch
  s.ranch = objOr(s.ranch, {
    built: false,
    buildDay: 0,
    doorOpen: false,
    trough: 0,
    hay: 0,
    cap: BALANCE.RANCH.BARN_CAP,
    animals: [],
    pasture: {},
    press: [],
    wheel: [],
    tools: { pail: false, shears: false, brush: false },
    nextId: 1,
    stats: { milk: 0, wool: 0, born: 0, died: 0 },
  });
  s.ranch.cap = clamp(Math.floor(finiteOr(s.ranch.cap, BALANCE.RANCH.BARN_CAP)), BALANCE.RANCH.BARN_CAP, 16);
  s.ranch.hay = clamp(Math.floor(finiteOr(s.ranch.hay, 0)), 0, BALANCE.RANCH.HAY_SILO_MAX);
  s.ranch.trough = clamp(Math.floor(finiteOr(s.ranch.trough, 0)), 0, 999);
  s.ranch.animals = Array.isArray(s.ranch.animals) ? s.ranch.animals.filter(a => isPlainObj(a)) : [];
  for (const a of s.ranch.animals) {
    a.health = clamp(Math.round(finiteOr(a.health, 100)), 0, 100);
    a.aff = clamp(Math.round(finiteOr(a.aff, 0)), 0, 1000);
    a.ageDays = Math.max(0, Math.floor(finiteOr(a.ageDays, 0)));
    a.pregnant = Math.max(0, Math.floor(finiteOr(a.pregnant, 0)));
  }
  s.ranch.pasture = objOr(s.ranch.pasture, {});
  const sanitizeMachineQ = (arr: unknown, re: RegExp) =>
    Array.isArray(arr)
      ? arr
          .filter(
            (x): x is { key: string; days: number } =>
              isPlainObj(x) &&
              typeof x.key === 'string' &&
              re.test(x.key) &&
              typeof x.days === 'number' &&
              Number.isFinite(x.days) &&
              x.days >= 0
          )
          .map(x => ({ key: x.key, days: Math.floor(x.days) }))
          .slice(0, BALANCE.RANCH.MACHINE_QUEUE)
      : [];
  s.ranch.press = sanitizeMachineQ(s.ranch.press, /^milk_[CBAS]$/);
  s.ranch.wheel = sanitizeMachineQ(s.ranch.wheel, /^wool_[CBAS]$/);
  s.ranch.tools = Object.assign({ pail: false, shears: false, brush: false }, objOr(s.ranch.tools, {}));
  s.ranch.nextId = Math.max(1, Math.floor(finiteOr(s.ranch.nextId, 1)), maxNumericId(s.ranch.animals) + 1);
  s.ranch.stats = Object.assign({ milk: 0, wool: 0, born: 0, died: 0 }, objOr(s.ranch.stats, {}));
  s.ranch.stats.milk = Math.max(0, Math.floor(finiteOr(s.ranch.stats.milk, 0)));
  s.ranch.stats.wool = Math.max(0, Math.floor(finiteOr(s.ranch.stats.wool, 0)));
  s.ranch.stats.born = Math.max(0, Math.floor(finiteOr(s.ranch.stats.born, 0)));
  s.ranch.stats.died = Math.max(0, Math.floor(finiteOr(s.ranch.stats.died, 0)));

  // Phase 4.1
  s.p41 = Object.assign({ blessFreeDay: -1, dev: false, devLog: [] }, objOr(s.p41, {}));
  if (!Array.isArray(s.p41.devLog)) s.p41.devLog = [];

  // Phase 4.2
  s.p42 = objOr(s.p42, {
    owned: {},
    orders: [],
    lastSaveMin: null,
    jobs: {},
    jobClock: 0,
    quarrel: null,
    lastQuarrelDay: 0,
    checkpoints: [],
    ladderDay: -1,
    dig: { day: -1, spots: [] },
    pets: {
      cat: { aff: 0, happy: 60, petted: false, fed: false },
      dog: { aff: 0, happy: 60, petted: false, fed: false },
    },
    contest: {},
    recipesBought: [],
    pinned: [],
  });
  s.p42.owned = objOr(s.p42.owned, {});
  s.p42.orders = Array.isArray(s.p42.orders) ? s.p42.orders.filter(x => Boolean(x && typeof x === 'object')) : [];
  s.p42.lastSaveMin = typeof s.p42.lastSaveMin === 'number' && Number.isFinite(s.p42.lastSaveMin) ? s.p42.lastSaveMin : null;
  s.p42.jobs = objOr(s.p42.jobs, {});
  s.p42.jobClock = Math.max(0, finiteOr(s.p42.jobClock, 0));
  // R1-P1-08, R4-P2-16 & R9B-P3 fix: validate nested quarrel IDs against existing spirits and fed map
  const spiritIdSet = new Set(s.spirits.map(sp => sp.id));
  const rawQuarrel = s.p42.quarrel as unknown;
  if (
    rawQuarrel &&
    typeof rawQuarrel === 'object' &&
    typeof (rawQuarrel as { a?: unknown }).a === 'number' &&
    typeof (rawQuarrel as { b?: unknown }).b === 'number' &&
    Number.isInteger((rawQuarrel as { a: number }).a) &&
    Number.isInteger((rawQuarrel as { b: number }).b) &&
    (rawQuarrel as { a: number }).a > 0 &&
    (rawQuarrel as { b: number }).b > 0 &&
    (rawQuarrel as { a: number }).a !== (rawQuarrel as { b: number }).b &&
    spiritIdSet.has((rawQuarrel as { a: number }).a) &&
    spiritIdSet.has((rawQuarrel as { b: number }).b)
  ) {
    const rq = rawQuarrel as { a: number; b: number; day?: unknown; fed?: unknown };
    const cleanFed: Record<string, boolean> = {};
    for (const [fk, fv] of Object.entries(objOr(rq.fed, {}))) {
      if (fv) cleanFed[fk] = true;
    }
    s.p42.quarrel = { a: rq.a, b: rq.b, day: Math.floor(finiteOr(rq.day, s.time.day)), fed: cleanFed };
  } else {
    s.p42.quarrel = null;
  }
  s.p42.lastQuarrelDay = finiteOr(s.p42.lastQuarrelDay, 0);
  s.p42.checkpoints = Array.isArray(s.p42.checkpoints) ? s.p42.checkpoints : [];
  s.p42.ladderDay = finiteOr(s.p42.ladderDay, -1);
  s.p42.dig = objOr(s.p42.dig, { day: -1, spots: [] });
  if (!Array.isArray(s.p42.dig.spots)) s.p42.dig.spots = [];
  s.p42.pets = objOr(s.p42.pets, {
    cat: { aff: 0, happy: 60, petted: false, fed: false },
    dog: { aff: 0, happy: 60, petted: false, fed: false },
  });
  for (const k of ['cat', 'dog'] as const) {
    const pt = Object.assign({ aff: 0, happy: 60, petted: false, fed: false }, objOr(s.p42.pets[k], {}));
    pt.aff = clamp(Math.round(finiteOr(pt.aff, 0)), 0, 1000);
    pt.happy = clamp(Math.round(finiteOr(pt.happy, 60)), 0, 100);
    s.p42.pets[k] = pt;
  }
  const rawSprinkler = s.p42.sprinklerPos as unknown;
  if (Array.isArray(rawSprinkler) && rawSprinkler.length === 2 && Number.isFinite(rawSprinkler[0]) && Number.isFinite(rawSprinkler[1])) {
    s.p42.sprinklerPos = [Number(rawSprinkler[0]), Number(rawSprinkler[1])];
  } else {
    s.p42.sprinklerPos = null;
  }
  s.p42.contest = objOr(s.p42.contest, {});
  s.p42.recipesBought = Array.isArray(s.p42.recipesBought) ? s.p42.recipesBought : [];
  s.p42.pinned = Array.isArray(s.p42.pinned) ? s.p42.pinned : [];

  // Phase 4.3 carpenter (grandfather chest capacity)
  const chestCount = Object.keys(s.p34.chest).filter(k => (s.p34.chest[k] ?? 0) > 0).length;
  s.p43 = objOr(s.p43, {
    done: {},
    job: null,
    stumps: {},
    axe: false,
    chestBase: Math.max(BALANCE.P43.CHEST_BASE, chestCount),
  });
  s.p43.done = objOr(s.p43.done, {});
  s.p43.stumps = objOr(s.p43.stumps, {});
  // R4-P0-01 fix: CarpenterJob stores `minLeft` (NOT `daysLeft`) — preserve active jobs cleanly on reload/import!
  const rawJob = s.p43.job as unknown;
  if (rawJob && typeof rawJob === 'object' && typeof (rawJob as { id?: unknown }).id === 'string') {
    const rj = rawJob as { id: string; minLeft?: unknown; daysLeft?: unknown; startDay?: unknown };
    const minLeft =
      typeof rj.minLeft === 'number' && Number.isFinite(rj.minLeft) && rj.minLeft > 0
        ? rj.minLeft
        : typeof rj.daysLeft === 'number' && Number.isFinite(rj.daysLeft) && rj.daysLeft > 0
          ? rj.daysLeft * (BALANCE.P43.WORK_END - BALANCE.P43.WORK_START) * 60
          : 0;
    s.p43.job =
      minLeft > 0
        ? { id: rj.id as NonNullable<typeof s.p43.job>['id'], minLeft, startDay: Math.max(1, Math.floor(finiteOr(rj.startDay, s.time.day))) }
        : null;
  } else {
    s.p43.job = null;
  }
  if (s.p43.axe == null) s.p43.axe = false;
  s.p43.chestBase = clamp(
    Math.floor(finiteOr(s.p43.chestBase, Math.max(BALANCE.P43.CHEST_BASE, chestCount))),
    BALANCE.P43.CHEST_BASE,
    50
  );

  // Sync carpenter builds & legacy coop/barn levels
  if (s.coop.capacity >= BALANCE.COOP_CAPACITY_UPGRADED && !s.p43.done.coop1) s.p43.done.coop1 = 1;
  if (s.coop.capacity >= BALANCE.COOP_CAPACITY_MAX && !s.p43.done.coop2) s.p43.done.coop2 = 1;
  if (s.ranch.built && !s.p43.done.barn) s.p43.done.barn = 1;
  if (s.ranch.cap >= 8 && !s.p43.done.barn2) s.p43.done.barn2 = 1;
  if (s.p43.done.coop1 && s.coop.capacity < BALANCE.COOP_CAPACITY_UPGRADED) {
    s.coop.capacity = BALANCE.COOP_CAPACITY_UPGRADED;
  }
  if (s.p43.done.coop2 && s.coop.capacity < BALANCE.COOP_CAPACITY_MAX) {
    s.coop.capacity = BALANCE.COOP_CAPACITY_MAX;
  }
  if (s.p43.done.barn && !s.ranch.built) {
    s.ranch.built = true;
    s.ranch.buildDay = s.time.day;
    s.ranch.hay = Math.max(s.ranch.hay, 10);
  }
  if ((s.p43.done.barn2 ?? 0) >= 1 && s.ranch.cap < 8) {
    s.ranch.cap = 8;
  }
  syncCoopLevel(s);

  // Phase 4.5
  s.p45 = objOr(s.p45, {
    spiritOrder: [],
    courierToday: false,
    lastReport: [],
    returnedDecos: 0,
    villageMigrated: false,
    savedAt: null,
  });
  if (!Array.isArray(s.p45.spiritOrder)) s.p45.spiritOrder = [];
  syncSpiritOrder(s);
  if (!Array.isArray(s.p45.lastReport)) s.p45.lastReport = [];
  s.p45.returnedDecos = Math.max(0, Math.floor(finiteOr(s.p45.returnedDecos, 0)));

  // Village decoration migration (runs once per save)
  if (!s.p45.villageMigrated) {
    s.p45.villageMigrated = true;
    if (s.p3.deco.length) {
      const keep = [];
      let returned = 0;
      for (const d of s.p3.deco) {
        const inVillage = d.x >= 34 && d.x <= 56 && d.y >= 0 && d.y <= 30;
        if (inVillage && VILLAGE_BLOCKED_45.has(`${d.x},${d.y}`)) {
          // R6B-P1-02 fix: guard typeof d.id === 'string' so malformed numeric/object IDs never crash invAdd!
          if (typeof d.id === 'string' && d.id) invAdd(s, d.id, 1);
          returned++;
        } else {
          keep.push(d);
        }
      }
      if (returned > 0) {
        s.p3.deco = keep;
        s.p45.returnedDecos += returned;
      }
    }
  }

  // Phase 4.20
  s.p420 = objOr(s.p420, { bell: false, slot: BALANCE.P420.SLOT_DEFAULT, bikeAt: null });
  if (s.p420.bell == null) s.p420.bell = false;
  if (typeof s.p420.slot !== 'string' || !s.p420.slot) s.p420.slot = BALANCE.P420.SLOT_DEFAULT;
  if (Array.isArray(s.p420.quickTools)) {
    const clean: string[] = [];
    for (const raw of s.p420.quickTools) {
      const mapped = raw === 'food_dog' || raw === 'food_cat' ? 'food_pet' : String(raw ?? '').trim();
      if (mapped && !clean.includes(mapped) && clean.length < MAX_QUICK_TOOLS) clean.push(mapped);
    }
    s.p420.quickTools = clean.length ? clean : undefined;
  } else {
    delete s.p420.quickTools;
  }
  const rawBikeAt = s.p420.bikeAt as unknown;
  if (Array.isArray(rawBikeAt) && rawBikeAt.length === 2 && Number.isFinite(rawBikeAt[0]) && Number.isFinite(rawBikeAt[1])) {
    s.p420.bikeAt = [Number(rawBikeAt[0]), Number(rawBikeAt[1])];
  } else if (rawBikeAt && typeof rawBikeAt === 'object') {
    const o = rawBikeAt as Record<string, unknown>;
    if (typeof o.x === 'number' && typeof o.y === 'number' && Number.isFinite(o.x) && Number.isFinite(o.y)) {
      s.p420.bikeAt = [o.x, o.y];
    } else {
      s.p420.bikeAt = null;
    }
  } else {
    s.p420.bikeAt = null;
  }
  if (s.p420.bikeAt) {
    const btx = Math.floor(s.p420.bikeAt[0] / 16);
    const bty = Math.floor((s.p420.bikeAt[1] - 2) / 16);
    const inCurvedRiver = btx >= 52 && btx <= 57 && bty >= 14 && bty <= 29;
    const onNewLandmark =
      (btx === 42 && bty === 11) ||
      (btx === 44 && bty === 11) ||
      (btx === 12 && bty === 9) ||
      (btx === 38 && bty === 17);
    if (inCurvedRiver || onNewLandmark) {
      s.p420.bikeAt = [104, 110];
    }
  }

  // Canonical v4.36 furniture schema (s.p42.furnPos[houseLv][id] & s.p42.furnDir[houseLv][id])
  s.p42.furnPos = objOr(s.p42.furnPos, {});
  s.p42.furnDir = objOr(s.p42.furnDir, {});
  // R6B-P2-16, R7-P3-05 & R9B-P3 fix: enforce /^[1-9]\d*$/ level keys and validate position tuples / facing enums
  const VALID_FACINGS = new Set(['front', 'back', 'left', 'right']);
  for (const lvlKey of Object.keys(s.p42.furnPos)) {
    if (!/^[1-9]\d*$/.test(lvlKey)) {
      delete (s.p42.furnPos as Record<string, unknown>)[lvlKey];
      continue;
    }
    const k = Number(lvlKey);
    const cleanedPos: Record<string, [number, number]> = {};
    for (const [id, val] of Object.entries(objOr(s.p42.furnPos[k], {}))) {
      if (
        Array.isArray(val) &&
        val.length === 2 &&
        typeof val[0] === 'number' &&
        typeof val[1] === 'number' &&
        Number.isFinite(val[0]) &&
        Number.isFinite(val[1])
      ) {
        cleanedPos[id] = [val[0], val[1]];
      }
    }
    s.p42.furnPos[k] = cleanedPos;
  }
  for (const lvlKey of Object.keys(s.p42.furnDir)) {
    if (!/^[1-9]\d*$/.test(lvlKey)) {
      delete (s.p42.furnDir as Record<string, unknown>)[lvlKey];
      continue;
    }
    const k = Number(lvlKey);
    const cleanedDir: Record<string, 'front' | 'back' | 'left' | 'right'> = {};
    for (const [id, val] of Object.entries(objOr(s.p42.furnDir[k], {}))) {
      if (typeof val === 'string' && VALID_FACINGS.has(val)) {
        cleanedDir[id] = val as 'front' | 'back' | 'left' | 'right';
      }
    }
    s.p42.furnDir[k] = cleanedDir;
  }
  const houseLv = (s.p43.done.house ?? 0) >= 1 ? 2 : 1;
  const p420Rec = s.p420 as unknown as Record<string, unknown>;
  const legacyFurn = p420Rec.furnPos;
  if (legacyFurn && typeof legacyFurn === 'object' && !Array.isArray(legacyFurn)) {
    const posLvl: Record<string, [number, number]> = (s.p42.furnPos[houseLv] = objOr<Record<string, [number, number]>>(
      s.p42.furnPos[houseLv],
      {}
    ));
    const dirLvl: Record<string, 'front' | 'back' | 'left' | 'right'> = (s.p42.furnDir[houseLv] = objOr<
      Record<string, 'front' | 'back' | 'left' | 'right'>
    >(s.p42.furnDir[houseLv], {}));
    for (const [id, val] of Object.entries(legacyFurn as Record<string, unknown>)) {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const entry = val as Record<string, unknown>;
        if (!posLvl[id] && typeof entry.x === 'number' && typeof entry.y === 'number' && Number.isFinite(entry.x) && Number.isFinite(entry.y)) {
          posLvl[id] = [entry.x, entry.y];
        }
        const d = entry.dir;
        if (!dirLvl[id] && (d === 'front' || d === 'back' || d === 'left' || d === 'right')) {
          dirLvl[id] = d;
        }
      }
    }
    delete p420Rec.furnPos;
  }

  // Phase 5.0
  s.p50 = objOr(s.p50, { prestige: {} });
  s.p50.prestige = objOr(s.p50.prestige, {}) as Partial<Record<PrestigeId, boolean>>;

  // Unify legacy food_cat / food_dog into single food_pet (save v2 backward-compatible)
  const legacyInvPetFood = (s.inv.food_cat ?? 0) + (s.inv.food_dog ?? 0);
  if (legacyInvPetFood > 0) {
    s.inv.food_pet = (s.inv.food_pet ?? 0) + legacyInvPetFood;
  }
  delete s.inv.food_cat;
  delete s.inv.food_dog;
  const legacyChestPetFood = (s.p34.chest.food_cat ?? 0) + (s.p34.chest.food_dog ?? 0);
  if (legacyChestPetFood > 0) {
    s.p34.chest.food_pet = (s.p34.chest.food_pet ?? 0) + legacyChestPetFood;
  }
  delete s.p34.chest.food_cat;
  delete s.p34.chest.food_dog;
  if (s.p34.starred.food_cat || s.p34.starred.food_dog) {
    s.p34.starred.food_pet = true;
    delete s.p34.starred.food_cat;
    delete s.p34.starred.food_dog;
  }
  if (s.p34.bagOrder.some(k => k === 'food_cat' || k === 'food_dog')) {
    const nextOrder: string[] = [];
    for (const k of s.p34.bagOrder) {
      const mapped = k === 'food_cat' || k === 'food_dog' ? 'food_pet' : k;
      if (!nextOrder.includes(mapped)) nextOrder.push(mapped);
    }
    s.p34.bagOrder = nextOrder;
  }
  if (s.p420.slot === 'tool:food_dog' || s.p420.slot === 'tool:food_cat') {
    s.p420.slot = 'tool:food_pet';
  }

  // Phase 5 / v6.0.0 optional flags sanitization (backward-compatible with v2/v3 saves)
  if (s.flags.foodBuff != null) {
    const fb = s.flags.foodBuff as unknown;
    if (
      fb &&
      typeof fb === 'object' &&
      ((fb as { kind?: unknown }).kind === 'speed' || (fb as { kind?: unknown }).kind === 'luck') &&
      Number.isFinite((fb as { day?: unknown }).day)
    ) {
      s.flags.foodBuff = {
        kind: (fb as { kind: 'speed' | 'luck' }).kind,
        day: Math.max(1, Math.floor(Number((fb as { day: number }).day))),
      };
    } else {
      delete s.flags.foodBuff;
    }
  }
  if ('petGiftDay' in s.flags && (typeof s.flags.petGiftDay !== 'number' || !Number.isFinite(s.flags.petGiftDay))) {
    delete s.flags.petGiftDay;
  }
  if ('homestayGiftDay' in s.flags && (typeof s.flags.homestayGiftDay !== 'number' || !Number.isFinite(s.flags.homestayGiftDay))) {
    delete s.flags.homestayGiftDay;
  }

  // Ensure quests exist for current day
  if (s.p3.questDay !== s.time.day) genQuests(s);

  return s;
}

export function newGame(opts: NewGameOptions = {}): GameState {
  const lang: Lang = opts.lang === 'en' ? 'en' : 'th';
  const s: GameState = {
    version: 1,
    rng: (opts.seed != null ? opts.seed : Date.now()) >>> 0,
    lang,
    player: {
      name: opts.name ?? 'Ploy',
      gender: opts.gender === 'm' ? 'm' : 'f',
      stamina: BALANCE.BASE_MAX_STAMINA,
      money: BALANCE.START_MONEY,
      carrying: null,
      carryingPet: null,
    },
    time: { day: 1, min: BALANCE.DAY_START_MIN },
    weather: { today: 'sunny', tomorrow: 'sunny' },
    inv: {
      seed_morning_glory: 10,
      rice: 5,
      seasoning: 3,
    },
    eggs: {},
    chickens: [],
    nextChickenId: 1,
    nest: [],
    incubator: [],
    coop: {
      clean: 100,
      trough: 0,
      feedSilo: BALANCE.START_FEED,
      doorOpen: false,
      capacity: BALANCE.COOP_CAPACITY,
      incubatorSlots: BALANCE.INCUBATOR_SLOTS,
      level: 1,
    },
    fields: {},
    ship: {},
    stats: {
      eggsCollected: 0,
      eggsShipped: 0,
      hatched: 0,
      bestGrade: -1,
      festivalWins: 0,
      moneyEarned: 0,
      died: 0,
      sGrade: 0,
      fishCaught: 0,
      dishesCooked: 0,
      upgrades: 0,
      chickensSold: 0,
      chickenFestWins: 0,
      foraged: 0,
      arenaWins: 0,
    },
    story: { chapter: 0, introDone: false, ending: false, yearEval: {} },
    npc: { pha: { aff: 0, talkedToday: false, giftedToday: false, events: [] } },
    flags: { passedOut: false },
    settings: { music: true, sfx: true, toasts: true, pauseOnBlur: true },
    tools: { hoe: 0, can: 0, rod: 0, hammer: 0 },
    smith: null,
    spirits: [],
    nextSpiritId: 1,
    granary: 3,
    wild: [],
    nextWildId: 1,
    luck: { today: 0, tomorrow: 0, known: false, forecastKnown: false, weatherForecastKnown: false, siamsiDay: 0, tellerDay: 0 },
    spouse: null,
    wedding: null,
    recipes: Object.keys(RECIPES).filter(k => RECIPES[k].learn === 0),
    mine: { deepest: 0 },
    blessDay: 0,
    collection: { discovered: {}, rewardsClaimed: [] },
    forage: [],
    arena: { wins: 0, streak: 0, bestTier: 0, foughtToday: 0, trophies: [] },
    orchard: [
      { type: 'mango', stage: 2, age: 0 },
      { type: 'durian', stage: 2, age: 0 },
      null, null, null, null,
    ],
    p3: {
      deco: [],
      quests: [],
      questDay: 0,
      race: { today: 0, day: 1, wins: 0, races: 0, best: {} },
      stats: { questsDone: 0, decoPlaced: 0 },
      pets: { cat: false, dog: false },
    },
    p34: {
      bagLv: 0,
      chest: {},
      starred: {},
      bagOrder: [],
      equip: { neck: null, lucky: null, amulet: false },
      kaechongDay: -99,
      craftQ: [],
      onceDone: {},
      crafted: 0,
      seenRecipes: {},
    },
    ranch: {
      built: false,
      buildDay: 0,
      doorOpen: false,
      trough: 0,
      hay: 0,
      cap: BALANCE.RANCH.BARN_CAP,
      animals: [],
      pasture: {},
      press: [],
      wheel: [],
      tools: { pail: false, shears: false, brush: false },
      nextId: 1,
      stats: { milk: 0, wool: 0, born: 0, died: 0 },
    },
    p41: { blessFreeDay: -1, dev: false, devLog: [] },
    p42: {
      owned: {},
      orders: [],
      lastSaveMin: null,
      jobs: {},
      jobClock: 0,
      quarrel: null,
      lastQuarrelDay: 0,
      checkpoints: [],
      ladderDay: -1,
      dig: { day: -1, spots: [] },
      pets: {
        cat: { aff: 0, happy: 60, petted: false, fed: false },
        dog: { aff: 0, happy: 60, petted: false, fed: false },
      },
      contest: {},
      recipesBought: [],
      pinned: [],
    },
    p43: {
      done: {},
      job: null,
      stumps: {},
      axe: false,
      chestBase: BALANCE.P43.CHEST_BASE,
    },
    p45: {
      spiritOrder: [],
      courierToday: false,
      lastReport: [],
      returnedDecos: 0,
      villageMigrated: true,
      savedAt: null,
    },
    p420: { bell: false, slot: BALANCE.P420.SLOT_DEFAULT, bikeAt: null },
    p50: { prestige: {} },
  };

  for (const id of NPC_IDS) {
    s.npc[id] = { aff: 0, talkedToday: false, giftedToday: false, events: [] };
  }

  s.luck.today = 0;
  s.luck.tomorrow = rollLuck(s);
  s.weather.tomorrow = rollWeather(s, 0);
  spawnWild(s, BALANCE.WILD_SPOTS);
  spawnForage(s);
  genQuests(s);
  // Note (Low #11): newGame() deliberately does NOT call advanceOrchard() on Day 1!

  addChicken(s, {
    breed: 'native',
    sex: 'hen',
    stage: 'adult',
    ageDays: 30,
    name: CHICKEN_NAMES[lang][0],
  });

  return s;
}
