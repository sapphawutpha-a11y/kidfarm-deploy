/* Single explicit tick() and endDay() orchestrator (Phase 5.0).
 * Replaces 9 nested monkey-patch wrappers from sim.js..sim11.js with one clear deterministic pipeline. */
import { BALANCE } from '../config/balance';
import { AFF, BREEDS, GRADES, HEALTH } from '../data/animals';
import { CROPS } from '../data/crops';
import { CRAFT } from '../data/world';
import type { CarpJobId } from '../types/data';
import type { DayReportEntry, GameState, NestEgg, SimTransientEvents } from '../types/state';
import {
  calendar,
  isBadWeather,
  luckOf,
  maxStamina,
  rollLuck,
  rollWeather,
  sickLuckMult,
  todayFestival,
  tomorrowFestival,
} from './calendar';
import {
  addChicken,
  aliveChickens,
  coopFull,
  totalFeed,
  hearts,
  isOutside,
  killChicken,
  syncCoopLevel,
} from './coop';
import { advanceOrchard, spawnForage } from './farm';
import { enforceBag, grantItem, itemSellValue } from './inventory';
import { checkStory, farmRank, farmScore, genQuests } from './minigames';
import { aliveAnimals, barnReady, endDayRanch, fillBarnTrough } from './ranch';
import { pick, rand } from './rng';
import { carpWorkMinutes, progressCarpJob } from './shop';
import {
  jobsTick,
  maybeQuarrel,
  petsEndDay,
  resolveOvernightQuarrel,
  spawnWild,
  spiritTroughFull,
  syncSpiritOrder,
  updateSpiritStage,
} from './spirits';
import { clamp, hasOwn, hasTvItem } from './validators';

export function autosaveDue(s: GameState): boolean {
  const p = s.p42;
  const now = s.time.day * 1440 + s.time.min;
  if (p.lastSaveMin == null) {
    p.lastSaveMin = now;
    return false;
  }
  if (now - p.lastSaveMin >= BALANCE.P42.AUTOSAVE_MIN) {
    p.lastSaveMin = now;
    return true;
  }
  return false;
}

export interface TickResult {
  passout: boolean;
  events: SimTransientEvents;
}

export function tick(s: GameState, minutes: number): TickResult {
  const events: SimTransientEvents = { carpDone: [], spiritGrew: [], jobLog: [] };
  if (!Number.isFinite(minutes) || minutes <= 0) return { passout: false, events };
  // R6A-P2-10 fix: clamp effective delta to DAY_END_MIN so huge midnight steps never wrap into 09:00 for free carpenter work!
  const remainingToday = Math.max(0, BALANCE.DAY_END_MIN - s.time.min);
  const effMinutes = Math.min(minutes, remainingToday);
  const from = s.time.min;
  s.time.min += effMinutes;
  const passout = s.time.min >= BALANCE.DAY_END_MIN;
  if (passout) s.time.min = BALANCE.DAY_END_MIN;

  // Spirit auto-jobs (every 30 in-game minutes)
  if (s.spirits.length && effMinutes > 0) {
    events.jobLog = jobsTick(s, effMinutes, events.spiritGrew);
  }

  // Carpenter job progress during working hours (Tuesday off, unified with NPCS.carpenter.holiday)
  if (s.p43.job && effMinutes > 0) {
    const done = progressCarpJob(s, carpWorkMinutes(s, from, from + effMinutes));
    if (done) events.carpDone.push(done);
  }

  return { passout, events };
}

export interface EndDayOptions {
  passedOut?: boolean;
}

export function endDay(s: GameState, opts: EndDayOptions = {}): DayReportEntry[] {
  const report: DayReportEntry[] = [];
  const cal = calendar(s.time.day);
  const today = s.weather.today;
  const preLuck = luckOf(s);
  const preSickMult = sickLuckMult(s);
  const carpDoneToday: CarpJobId[] = [];

  // 0) Carpenter finishes any remaining work hours for today even if player sleeps early (R6-A07-01: no modulo-wrap after midnight!)
  if (s.p43.job && s.time.min < 1440) {
    const finished = progressCarpJob(s, carpWorkMinutes(s, s.time.min, 24 * 60));
    if (finished) carpDoneToday.push(finished);
  }

  // 1) Shipping bin payout (with Prestige passive multipliers)
  let income = 0;
  let eggsSold = 0;
  const gardenMult = s.p50?.prestige?.prestige_garden ? BALANCE.PRESTIGE_BONUS.GARDEN_CROP_MULT : 0;
  const monumentMult = s.p50?.prestige?.prestige_monument ? BALANCE.PRESTIGE_BONUS.MONUMENT_ANIMAL_MULT : 0;
  const estateMult = s.p50?.prestige?.prestige_estate ? BALANCE.PRESTIGE_BONUS.ESTATE_SHIP_MULT : 0;
  const shippedItems: Array<{ item: string; n: number; money: number }> = [];
  for (const [rawKey, n] of Object.entries(s.ship)) {
    if (!Number.isFinite(n) || n <= 0) continue;
    const k = hasOwn(CROPS, rawKey) ? `crop_${rawKey}` : rawKey;
    const baseVal = itemSellValue(k);
    if (baseVal <= 0) continue;
    let bonusMult = 1 + estateMult;
    if (k.startsWith('crop_') || k.startsWith('forage_')) bonusMult += gardenMult;
    else if (k.startsWith('egg:') || /^(milk|wool|cheese|yarn)_/.test(k)) bonusMult += monumentMult;
    const money = Math.round(baseVal * n * bonusMult);
    if (money <= 0) continue;
    income += money;
    shippedItems.push({ item: k, n, money });
    if (k.startsWith('egg:')) eggsSold += n;
  }
  if (income > 0) report.push({ key: 'rpt_income', p: { money: income } });
  shippedItems.sort((a, b) => b.money - a.money);
  for (const si of shippedItems) {
    report.push({ key: 'rpt_ship_item', p: { item: si.item, n: si.n, money: si.money } });
  }
  s.player.money += income;
  s.stats.moneyEarned += income;
  s.stats.eggsShipped += eggsSold;
  s.ship = {};

  // 2) Chickens (R13-CARRY-RAIN: return carried chicken safely to coop BEFORE rain/outside checks!)
  if (s.player.carrying) {
    const carried = s.chickens.find(x => x.id === s.player.carrying && x.alive);
    if (carried) {
      carried.place = 'coop';
      carried.px = null;
      carried.py = null;
    }
    s.player.carrying = null;
  }
  const alive = aliveChickens(s);
  const hasRooster = alive.some(c => c.sex === 'rooster' && c.stage !== 'chick');
  const grazeOk = cal.season !== 3 && !isBadWeather(today);
  if (isBadWeather(today) && alive.some(c => isOutside(s, c))) {
    report.push({ key: 'rpt_outside_bad', p: {} });
  }
  const dirty = s.coop.clean < 40;
  let trough = s.coop.trough;
  const layQueue: NestEgg[] = [];

  const hens = alive.filter(c => c.sex === 'hen').length;
  const nestCap = Math.max(hens, 1);

  const hasDogBonus = !!(s.p3.pets.dog && alive.length > 0);
  if (hasDogBonus) report.push({ key: 'rpt_pet_dog', p: {} });
  // Phase 5 (v6.0.0): Golden chicken legendary aura gently lifts coop-mates' morale & health each morning
  const hasGoldenAura = alive.length > 1 && alive.some(c => c.breed === 'golden' && !c.sick);

  for (const c of alive) {
    const b = BREEDS[c.breed];
    const outside = isOutside(s, c);
    // Phase 5 (v6.0.0): Native Thai chickens are rain-hardy (light tropical rain never harms them outdoors)
    const rainProtected = c.breed === 'native' && today === 'rain';
    const outsideBad = outside && isBadWeather(today) && !rainProtected;
    let fed = false;
    let grazed = false;
    if (outside && (grazeOk || rainProtected)) {
      fed = true;
      grazed = true;
    } else if (trough > 0) {
      trough--;
      fed = true;
    }
    c.fedToday = fed;

    if (fed) {
      c.health += HEALTH.FED;
      c.aff += AFF.FED * b.love;
    } else {
      c.health += HEALTH.UNFED;
      c.aff += AFF.UNFED;
    }
    if (grazed) c.aff += AFF.GRAZE * b.love;
    if (outsideBad) {
      c.health += HEALTH.BAD_WEATHER_OUT;
      c.aff += AFF.BAD_WEATHER_OUT;
    }
    if (s.coop.clean < 30) c.aff += AFF.DIRTY;
    if (c.sick) {
      c.health += HEALTH.SICK;
      c.aff += AFF.SICK;
    }
    // R6A-P3-09: apply Dog (+3 HP) & Golden aura (+5 HP) AFTER decay and BEFORE survival check so full-HP chickens don't clip and lose the buffer
    if (hasDogBonus && !c.sick) {
      c.aff += 3;
      c.health += 3;
    }
    if (hasGoldenAura && c.breed !== 'golden' && !c.sick) {
      c.aff += 10;
      c.health += 5;
    }
    c.health = clamp(Math.round(c.health), 0, 100);
    c.aff = clamp(Math.round(c.aff), 0, 1000);

    if (!c.sick) {
      const p =
        b.sick *
        (dirty && c.place === 'coop' ? 3 : 1) *
        (c.health < 50 ? 2 : 1) *
        (cal.season === 3 ? 1.5 : 1) *
        (outsideBad ? 2 : 1) *
        (c.carriedToday ? 0.5 : 1) *
        preSickMult;
      if (rand(s) < p) {
        c.sick = true;
        report.push({ key: 'rpt_sick', p: { name: c.name } });
      }
    }

    c.ageDays++;
    if (c.stage === 'chick' && c.ageDays >= BALANCE.CHICK_DAYS) {
      c.stage = 'adult';
      report.push({ key: 'rpt_grown', p: { name: c.name } });
    }
    if (c.stage === 'adult' && c.ageDays >= c.lifespan * BALANCE.ELDER_RATIO) {
      c.stage = 'elder';
      report.push({ key: 'rpt_elder', p: { name: c.name } });
    }

    if (c.health <= 0) {
      killChicken(s, c, 'neglect');
      report.push({ key: 'rpt_died_neglect', p: { name: c.name } });
      continue;
    }
    if (c.ageDays >= c.lifespan) {
      killChicken(s, c, 'age');
      report.push({ key: 'rpt_died_age', p: { name: c.name } });
      continue;
    }
    if (!fed) report.push({ key: 'rpt_hungry', p: { name: c.name } });
    else if (c.health < 50) report.push({ key: 'rpt_weak', p: { name: c.name } });

    if ((c.layCooldown || 0) > 0) {
      c.layCooldown--;
    } else if (
      c.sex === 'hen' &&
      (c.stage === 'adult' || c.stage === 'elder') &&
      fed &&
      !c.sick &&
      c.health >= 30 &&
      s.nest.length + layQueue.length < nestCap
    ) {
      const rate = b.layRate * (c.stage === 'elder' ? 0.5 : 1) * (0.8 + (0.4 * hearts(c)) / 10) * (1 + 0.05 * preLuck);
      if (rand(s) < rate) {
        const h = hearts(c);
        let grade = h >= 8 && c.health >= 80 ? 'S' : h >= 5 ? 'A' : h >= 2 ? 'B' : 'C';
        if (preLuck > 0 && grade !== 'S' && rand(s) < 0.05 * preLuck) {
          grade = GRADES[GRADES.indexOf(grade as (typeof GRADES)[number]) + 1];
        }
        // Phase 5 (v6.0.0): Leghorn clean-coop positive bonus (+25% chance to bump grade when coop >= 80%)
        if (c.breed === 'leghorn' && s.coop.clean >= 80 && grade !== 'S' && rand(s) < 0.25) {
          grade = GRADES[GRADES.indexOf(grade as (typeof GRADES)[number]) + 1];
        }
        layQueue.push({
          breed: c.breed,
          grade: grade as (typeof GRADES)[number],
          fertile: hasRooster && rand(s) < BALANCE.FERTILE_CHANCE,
        });
        c.layCooldown = b.noRest ? 0 : 1;
      }
    }
    c.pettedToday = false;
    c.carriedToday = false;
  }

  s.coop.trough = trough;
  for (const e of layQueue) s.nest.push(e);
  if (layQueue.length) report.push({ key: 'rpt_eggs', p: { n: layQueue.length } });

  const roomy = Math.min(1, BALANCE.COOP_CAPACITY / Math.max(BALANCE.COOP_CAPACITY, s.coop.capacity || 0));
  s.coop.clean = clamp(s.coop.clean - aliveChickens(s).length * BALANCE.COOP_DIRT_PER_CHICKEN * roomy, 0, 100);
  if (s.coop.clean < 40) report.push({ key: 'rpt_dirty', p: {} });
  const aliveCount = aliveChickens(s).length;
  if (aliveCount > 0 && totalFeed(s) + s.coop.trough < aliveCount) {
    report.push({ key: 'rpt_feed_low', p: { need: aliveCount } });
  }

  // 3) Incubator
  const still = [];
  for (const e of s.incubator) {
    e.daysLeft = Math.max(0, e.daysLeft - 1);
    if (e.daysLeft > 0) {
      still.push(e);
      continue;
    }
    if (coopFull(s)) {
      still.push(e);
      report.push({ key: 'rpt_hatch_blocked', p: {} });
      continue;
    }
    let breed = e.breed;
    if (e.golden || (e.grade === 'S' && rand(s) < BALANCE.GOLDEN_FROM_S_CHANCE)) breed = 'golden';
    const ch = addChicken(s, { breed, sex: rand(s) < 0.5 ? 'hen' : 'rooster', stage: 'chick' });
    s.stats.hatched++;
    report.push({ key: breed === 'golden' ? 'rpt_hatch_golden' : 'rpt_hatch', p: { name: ch.name } });
  }
  s.incubator = still;

  // 4) Crops (R6-A03-01: out-of-season crops wilt visually instead of vanishing, and tilled empty soil is preserved)
  const prevDay = s.time.day;
  const nextDay = prevDay + 1;
  const nextCal = calendar(nextDay);
  const tomorrow = s.weather.tomorrow;
  let wilted = 0;
  for (const f of Object.values(s.fields)) {
    const wet = f.watered || today === 'rain' || today === 'storm';
    if (f.crop && !f.crop.wilted && !f.crop.ripe && wet) {
      f.crop.age++;
      if (f.crop.age >= CROPS[f.crop.type].days) f.crop.ripe = true;
    }
    if (f.crop && !f.crop.wilted && nextCal.season !== cal.season && !CROPS[f.crop.type].seasons.includes(nextCal.season)) {
      f.crop.wilted = true;
      f.crop.ripe = false;
      wilted++;
    }
    f.watered = tomorrow === 'rain' || tomorrow === 'storm';
  }
  if (wilted) report.push({ key: 'rpt_wilted', p: { n: wilted } });

  // 5) Advance day, weather, luck, stamina
  s.weather.today = tomorrow;
  s.weather.tomorrow = rollWeather(s, calendar(s.time.day + 2).season);
  s.luck.today = s.luck.tomorrow;
  s.luck.tomorrow = rollLuck(s);
  s.luck.known = false;
  s.luck.siamsiNum = 0;
  s.luck.siamsiBumped = false;
  s.luck.forecastKnown = false;
  s.luck.weatherForecastKnown = false;

  // Amulet keeps luck >= -1
  if (s.p34.equip.amulet) {
    if (s.luck.today < -1) s.luck.today = -1;
    if (s.luck.tomorrow < -1) s.luck.tomorrow = -1;
  }

  const maxSt = maxStamina(s);
  if (opts.passedOut) {
    const fine = Math.min(BALANCE.PASSOUT_FINE_MAX, Math.floor(Math.max(0, s.player.money) * BALANCE.PASSOUT_FINE_RATE));
    s.player.money = Math.max(0, s.player.money - fine);
    s.player.stamina = Math.min(maxSt, BALANCE.PASSOUT_STAMINA);
    report.push({ key: 'rpt_passout', p: { money: fine } });
  } else {
    s.player.stamina = maxSt;
  }
  s.time.day = nextDay;
  s.time.min = BALANCE.DAY_START_MIN;

  // 6) NPCs, carried chicken, blacksmith
  for (const n of Object.values(s.npc)) {
    n.talkedToday = false;
    n.giftedToday = false;
  }
  s.player.carrying = null;
  s.player.carryingPet = null;
  if (s.smith && s.time.day >= s.smith.ready) {
    s.tools[s.smith.tool]++;
    s.stats.upgrades++;
    report.push({ key: 'rpt_tool_ready', p: { tool: s.smith.tool, lv: s.tools[s.smith.tool] } });
    s.smith = null;
  }

  // 6.5) TV deliveries + rice_cooker & radio run BEFORE spirits eat from granary (R6-A07-02 fix!)
  const keepOrders = [];
  for (const o of s.p42.orders) {
    if (s.time.day >= o.day) {
      s.p42.owned[o.id] = true;
      report.push({ key: 'rpt_delivered', p: { item: `tv_${o.id}` } });
    } else {
      keepOrders.push(o);
    }
  }
  s.p42.orders = keepOrders;
  s.p45.courierToday = report.some(x => x.key === 'rpt_delivered');

  if (hasTvItem(s, 'rice_cooker')) {
    s.granary = Math.min(BALANCE.GRANARY_MAX, s.granary + BALANCE.RICE_COOKER_DAILY);
  }
  if (hasTvItem(s, 'radio')) {
    for (const sp of s.spirits) sp.happy = clamp(sp.happy + 5, 0, 100);
  }

  // 7) Resolve overnight quarrel BEFORE departure check (R9-P3-12), then spirits eat from granary & recharge
  const quarrelResolvedToday = resolveOvernightQuarrel(s, report);
  const leaving = [];
  for (const sp of s.spirits) {
    if (s.granary > 0) {
      s.granary--;
      sp.happy = clamp(sp.happy + 10, 0, 100);
    } else {
      sp.happy = clamp(sp.happy - 25, 0, 100);
      report.push({ key: 'rpt_spirit_hungry', p: { type: sp.type } });
    }
    if (updateSpiritStage(sp)) report.push({ key: 'rpt_spirit_grow', p: { type: sp.type, stage: sp.stage } });
    if (sp.happy <= 0) leaving.push(sp);
    sp.en = BALANCE.SPIRIT_ENERGY.MAX;
  }
  if (leaving.length) {
    const leaveSet = new Set(leaving);
    const leaveIds = new Set(leaving.map(x => x.id));
    s.spirits = s.spirits.filter(x => !leaveSet.has(x));
    for (const id of leaveIds) {
      delete s.p42.jobs[String(id)];
      if (s.p42.quarrel && (s.p42.quarrel.a === id || s.p42.quarrel.b === id)) {
        s.p42.quarrel = null;
      }
    }
    syncSpiritOrder(s);
    for (const sp of leaving) report.push({ key: 'rpt_spirit_left', p: { type: sp.type } });
  }
  spawnWild(s, BALANCE.WILD_SPOTS);

  // 8) Wedding & spouse daily help
  if (s.wedding && s.time.day >= s.wedding.day) {
    s.spouse = s.wedding.npc;
    s.wedding = null;
    s.npc[s.spouse].aff = 1000;
    report.push({ key: 'rpt_wedding', p: { npc: s.spouse } });
  } else if (s.spouse) {
    // R14-A05-04: filter eligible chores first before rolling so spouse never silently skips
    const aliveLen = aliveChickens(s).length;
    const barnNeed = barnReady(s) && aliveAnimals(s).length > s.ranch.trough && s.ranch.hay > 0;
    const canFeed = (aliveLen > 0 && s.coop.trough < aliveLen && totalFeed(s) > 0) || barnNeed;
    const canWater =
      tomorrow !== 'rain' &&
      tomorrow !== 'storm' &&
      Object.values(s.fields).some(f => f.crop && !f.crop.ripe && !f.crop.wilted && !f.watered);
    const canCook = s.recipes.length > 0;
    const chores: Array<'feed' | 'water' | 'cook'> = [];
    if (canFeed) chores.push('feed');
    if (canWater) chores.push('water');
    if (canCook) chores.push('cook');
    if (chores.length) {
      const choice = pick(s, chores);
      if (choice === 'feed') {
        const fedCoop = spiritTroughFull(s);
        const fedBarn = barnReady(s) ? fillBarnTrough(s) > 0 : false;
        if (fedCoop || fedBarn) report.push({ key: 'rpt_spouse_feed', p: { npc: s.spouse } });
      } else if (choice === 'water') {
        let n = 0;
        for (const f of Object.values(s.fields)) {
          if (f.crop && !f.crop.ripe && !f.crop.wilted && !f.watered && n < 8) {
            f.watered = true;
            n++;
          }
        }
        if (n) report.push({ key: 'rpt_spouse_water', p: { npc: s.spouse, n } });
      } else if (choice === 'cook') {
        const rid = pick(s, s.recipes);
        grantItem(s, `dish_${rid}`, 1, { allowOverflow: true });
        report.push({ key: 'rpt_spouse_dish', p: { npc: s.spouse, dish: rid } });
      }
    }
  }

  // 9) Charms durability & crafting queue -> bag / chest (R9B-P2-17)
  for (const slot of ['neck', 'lucky'] as const) {
    const e = s.p34.equip[slot];
    if (e && e.days > 0) {
      e.days--;
      if (e.days <= 0) {
        s.p34.equip[slot] = null;
        report.push({ key: 'rpt_charm_broke', p: { item: slot === 'neck' ? 'charm_neck' : 'charm_lucky' } });
      }
    }
  }
  const keepCraft = [];
  for (const q of s.p34.craftQ) {
    q.daysLeft--;
    if (q.daysLeft <= 0) {
      if (hasOwn(CRAFT, q.id)) grantItem(s, q.id, CRAFT[q.id].out, { allowOverflow: true });
      report.push({ key: 'rpt_craft_done', p: { item: q.id } });
    } else {
      keepCraft.push(q);
    }
  }
  s.p34.craftQ = keepCraft;

  // 10) Ranch end day (uses pre-rollover luck + chill aging + gradeBonus!)
  endDayRanch(s, report, cal, today, { L: preLuck, mult: preSickMult });

  // 11) Sprinkler (12 nearest dry crops to sprinklerPos: R9B-P2-15), pets, quarrels, dig spots
  if (hasTvItem(s, 'sprinkler')) {
    const [sx, sy] = s.p42.sprinklerPos ?? [12.5, 16.5];
    const candidates = Object.entries(s.fields)
      .filter(([, f]) => f.crop && !f.crop.ripe && !f.crop.wilted && !f.watered)
      .map(([k, f]) => {
        const [tx, ty] = k.split(',').map(Number);
        const dx = tx + 0.5 - sx;
        const dy = ty + 0.5 - sy;
        return { k, f, distSq: dx * dx + dy * dy };
      })
      .sort((a, b) => a.distSq - b.distSq || a.k.localeCompare(b.k));
    let n = 0;
    for (const item of candidates) {
      if (n >= 12) break;
      item.f.watered = true;
      n++;
    }
    if (n) report.push({ key: 'rpt_sprinkler', p: { n } });
  }

  petsEndDay(s, report, prevDay);
  if (!quarrelResolvedToday) maybeQuarrel(s, report);
  s.p42.dig.day = -1;

  // 12) Forage, orchard (paused in winter), arena/race resets, quests
  s.arena.foughtToday = 0;
  s.p3.race.today = 0;
  s.p3.race.day = s.time.day;
  spawnForage(s);
  advanceOrchard(s, cal.season);
  genQuests(s);
  report.push({ key: 'rpt_quests_new', p: { n: s.p3.quests.length } });

  // 13) Tree stumps regrow + carpenter done notifications + coop level sync
  for (const [k, d] of Object.entries(s.p43.stumps)) {
    if (s.time.day - d >= BALANCE.P43.STUMP_DAYS) delete s.p43.stumps[k];
  }
  for (const id of carpDoneToday) report.push({ key: 'rpt_carp_done', p: { item: `carp_${id}` } });
  syncCoopLevel(s);

  // 13b) Phase 5 (v6.0.0): Mae Ploy's Homestay (prestige_estate) villager morning gift every 3 days
  if (s.p50?.prestige?.prestige_estate && s.time.day % 3 === 0 && s.flags.homestayGiftDay !== s.time.day) {
    const giftPool = ['forage_honey', 'forage_mango', 'forage_bamboo', 'crop_jasmine_rice'] as const;
    const giftKey = pick(s, giftPool);
    grantItem(s, giftKey, 1, { allowOverflow: true });
    s.flags.homestayGiftDay = s.time.day;
    report.push({ key: 'rpt_homestay_gift', p: { item: giftKey } });
  }

  // 14) Enforce bag overflow -> chest
  const moved = enforceBag(s);
  if (moved.length) report.push({ key: 'rpt_bag_overflow', p: { n: moved.length } });

  // 15) Year-end evaluation, season, festival, story
  if (nextCal.year > cal.year && !s.story.yearEval[`y${cal.year}`]) {
    const score = farmScore(s);
    const rank = farmRank(score);
    s.story.yearEval[`y${cal.year}`] = { score, rank };
    report.push({ key: 'rpt_year_end', p: { year: cal.year, score, rank } });
  }
  if (nextCal.season !== cal.season) report.push({ key: 'rpt_season', p: { season: nextCal.season } });
  const festToday = todayFestival(s);
  if (festToday) report.push({ key: 'rpt_festival_today', p: { fest: festToday.key } });
  const festTomorrow = tomorrowFestival(s);
  if (festTomorrow) report.push({ key: 'rpt_festival_tomorrow', p: { fest: festTomorrow.key } });
  for (const id of checkStory(s)) report.push({ key: 'story_done', p: { id } });

  // Carryover #3, R10-15, R3-P2-05, R4-P2-15 fix: reserve all critical milestone/alert rows before slicing summary rows
  const PRIORITY_KEYS = new Set([
    'rpt_year_end',
    'rpt_season',
    'rpt_festival_today',
    'rpt_festival_tomorrow',
    'story_done',
    'rpt_wedding',
    'rpt_carp_done',
    'rpt_died_neglect',
    'rpt_died_age',
    'rpt_died',
    'rpt_animal_born',
    'rpt_animal_died',
    'rpt_animal_sick',
    'rpt_sick',
    'rpt_wilted',
    'rpt_machine_done',
    'rpt_hatch_blocked',
    'rpt_spirit_hungry',
    'rpt_spirit_left',
    'rpt_quarrel',
    'rpt_bag_overflow',
    'rpt_feed_low',
    'rpt_barn_hay_low',
    'rpt_tool_ready',
    'rpt_delivered',
    'rpt_passout',
    'rpt_born',
    'rpt_hatch',
    'rpt_hatch_golden',
    'rpt_homestay_gift',
  ]);
  const nonShip = report.filter(x => x.key !== 'rpt_ship_item');
  const priorityRows = nonShip.filter(x => PRIORITY_KEYS.has(x.key));
  const regularRows = nonShip.filter(x => !PRIORITY_KEYS.has(x.key)).slice(0, Math.max(0, 24 - priorityRows.length));
  const summaryRows = [...regularRows, ...priorityRows];
  const shipRows = report.filter(x => x.key === 'rpt_ship_item');
  s.p45.lastReport = [...summaryRows, ...shipRows].map(x => ({ key: x.key, p: { ...x.p } }));
  return report;
}

/**
 * Phase 5 (v6.0.0) Micro-Delight: high-heart pets (happy >= 50) bring a small
 * daily keepsake (shell, mushroom, herb, or bamboo) when greeted in the evening!
 */
export function claimHighHeartPetGift(s: GameState, kind: 'cat' | 'dog'): { ok: boolean; item?: string } {
  const pet = s.p3?.pets?.[kind];
  if (!pet || s.flags.petGiftDay === s.time.day) return { ok: false };
  const happy = s.p42?.pets?.[kind]?.happy ?? 0;
  if (happy < 50) return { ok: false };
  const pool =
    kind === 'cat'
      ? (['shell_clam', 'shell_cockle', 'forage_hed_fang', 'forage_bamboo'] as const)
      : (['forage_bamboo', 'forage_hed_khon', 'shell_scallop', 'forage_honey'] as const);
  const item = pick(s, pool);
  const g = grantItem(s, item, 1, { allowOverflow: true });
  if (!g.ok) return { ok: false };
  s.flags.petGiftDay = s.time.day;
  return { ok: true, item };
}
