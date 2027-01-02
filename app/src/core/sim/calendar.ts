/* Calendar, weekdays, weather, luck, festivals, and building open status. */
import { BALANCE } from '../config/balance';
import { WEATHER_PROBS } from '../data/crops';
import { NPCS, ROOM_NPC } from '../data/npcs';
import type { AllNpcId, SeasonIndex, ShopRoom, WeatherType } from '../types/data';
import type { CalendarDate, GameState } from '../types/state';
import { rand } from './rng';
import { hasOwn } from './validators';

/** Day 1 of a save is Sunday. Returns 0 = Mon .. 6 = Sun. */
export function weekdayOf(day: number): number {
  return ((Math.floor(day || 1) + 5) % 7 + 7) % 7;
}

export function calendar(day: number): CalendarDate {
  const D = BALANCE.DAYS_PER_SEASON;
  const idx = Math.max(0, day - 1);
  return {
    year: Math.floor(idx / (D * 4)) + 1,
    season: (Math.floor(idx / D) % 4) as SeasonIndex,
    date: (idx % D) + 1,
  };
}

export function rollWeather(s: GameState, season: SeasonIndex): WeatherType {
  const p = WEATHER_PROBS[season];
  let r = rand(s);
  const order: readonly WeatherType[] = ['sunny', 'rain', 'storm', 'snow'];
  for (const k of order) {
    r -= p[k];
    if (r < 0) return k;
  }
  return 'sunny';
}

export function isBadWeather(w: WeatherType): boolean {
  return w === 'rain' || w === 'storm' || w === 'snow';
}

/** Daily luck -2..+2 (weights 10/20/40/20/10). */
export function rollLuck(s: GameState): number {
  const r = rand(s);
  return r < 0.1 ? -2 : r < 0.3 ? -1 : r < 0.7 ? 0 : r < 0.9 ? 1 : 2;
}

export function luckOf(s: GameState): number {
  const base = s.luck ? s.luck.today : 0;
  return activeFoodBuff(s) === 'luck' ? Math.min(3, base + 1) : base;
}

export function sickLuckMult(s: GameState): number {
  const L = luckOf(s);
  let m = Math.max(0.2, 1 - BALANCE.P34.LUCK_SICK_STEP * L);
  const equip = s.p34?.equip;
  if (equip?.neck && equip.neck.days > 0) m *= BALANCE.P34.NECK_SICK_MULT;
  if (equip?.amulet) m *= BALANCE.P34.AMULET_SICK_MULT;
  return m;
}

export function sickPctChange(s: GameState): number {
  return Math.round((sickLuckMult(s) - 1) * 100);
}

export function isFestivalDay(s: GameState): boolean {
  const c = calendar(s.time.day);
  return c.season === BALANCE.FESTIVAL_SEASON && c.date === BALANCE.FESTIVAL_DAY;
}

export function isChickenFestDay(s: GameState): boolean {
  const c = calendar(s.time.day);
  return c.season === BALANCE.CHICKEN_FEST_SEASON && c.date === BALANCE.CHICKEN_FEST_DAY;
}

export interface FestivalInfo {
  key: string;
  season: SeasonIndex;
  date: number;
  year: number;
}

export function festivals(year: number): FestivalInfo[] {
  const C = BALANCE.P42.CONTEST;
  return [
    { key: 'fest_cow', season: C.cow.season, date: C.cow.date, year },
    { key: 'fest_chicken', season: 1, date: 14, year },
    { key: 'fest_sheep', season: C.sheep.season, date: C.sheep.date, year },
    { key: 'fest_egg', season: 2, date: 20, year },
  ];
}

export interface NextFestivalInfo extends FestivalInfo {
  day: number;
  daysUntil: number;
}

export function festivalDayOf(year: number, season: SeasonIndex, date: number): number {
  const D = BALANCE.DAYS_PER_SEASON;
  return (year - 1) * D * 4 + season * D + date;
}

export function todayFestival(s: GameState): FestivalInfo | null {
  const c = calendar(s.time.day);
  return festivals(c.year).find(f => f.season === c.season && f.date === c.date) ?? null;
}

export type ContestCategory = 'egg' | 'chicken' | 'cow' | 'sheep';

/** Returns the active village contest category if today is one of the 4 official festival days. */
export function todayContestCategory(s: GameState): ContestCategory | null {
  const f = todayFestival(s);
  if (!f) return null;
  if (f.key === 'fest_egg') return 'egg';
  if (f.key === 'fest_chicken') return 'chicken';
  if (f.key === 'fest_cow') return 'cow';
  if (f.key === 'fest_sheep') return 'sheep';
  return null;
}

export function tomorrowFestival(s: GameState): FestivalInfo | null {
  const c = calendar(s.time.day + 1);
  return festivals(c.year).find(f => f.season === c.season && f.date === c.date) ?? null;
}

/** Returns the nearest upcoming festival on or after `day` (daysUntil === 0 means today). */
export function nextFestival(day: number): NextFestivalInfo {
  const curDay = Math.max(1, Math.floor(day || 1));
  const c = calendar(curDay);
  const candidates: NextFestivalInfo[] = [...festivals(c.year), ...festivals(c.year + 1)]
    .map(f => {
      const fDay = festivalDayOf(f.year, f.season, f.date);
      return { ...f, day: fDay, daysUntil: fDay - curDay };
    })
    .filter(f => f.daysUntil >= 0)
    .sort((a, b) => a.daysUntil - b.daysUntil);
  return candidates[0];
}

export interface BuildingStatus {
  open: boolean;
  state: 'open' | 'closed' | 'holiday' | 'sleeping' | 'festival';
  npcId: AllNpcId | null;
  openH?: number;
  closeH?: number;
  holiday?: number;
}

export function buildingStatus(s: GameState, room: string): BuildingStatus {
  if (!hasOwn(ROOM_NPC, room)) return { open: true, state: 'open', npcId: null };
  const npcId = ROOM_NPC[room as ShopRoom];
  const min = ((s.time.min % 1440) + 1440) % 1440;
  const isSleepTime = min >= BALANCE.NPC_SLEEP || min < BALANCE.DAY_START_MIN;
  const festivalActive =
    !isSleepTime &&
    s.weather.today !== 'rain' &&
    s.weather.today !== 'storm' &&
    min >= 8 * 60 &&
    min < 19 * 60 &&
    todayFestival(s) !== null;

  if (npcId === 'pha') {
    if (isSleepTime) return { open: false, state: 'sleeping', npcId, openH: 8, closeH: 18, holiday: -1 };
    if (festivalActive) return { open: false, state: 'festival', npcId, openH: 8, closeH: 18, holiday: -1 };
    if (min >= BALANCE.SHOP_OPEN && min < BALANCE.SHOP_CLOSE) return { open: true, state: 'open', npcId, openH: 8, closeH: 18, holiday: -1 };
    return { open: false, state: 'closed', npcId, openH: 8, closeH: 18, holiday: -1 };
  }

  const def = NPCS[npcId];
  const openH = npcId === 'carpenter' || npcId === 'rancher' ? BALANCE.P43.WORK_START : 9;
  const closeH = npcId === 'carpenter' || npcId === 'rancher' ? BALANCE.P43.WORK_END : 17;
  const wd = weekdayOf(s.time.day);

  if (isSleepTime) return { open: false, state: 'sleeping', npcId, openH, closeH, holiday: def.holiday };
  if (festivalActive) return { open: false, state: 'festival', npcId, openH, closeH, holiday: def.holiday };
  if (def.holiday >= 0 && wd === def.holiday) return { open: false, state: 'holiday', npcId, openH, closeH, holiday: def.holiday };
  if (min >= openH * 60 && min < closeH * 60) return { open: true, state: 'open', npcId, openH, closeH, holiday: def.holiday };
  return { open: false, state: 'closed', npcId, openH, closeH, holiday: def.holiday };
}

export function maxStamina(s: GameState): number {
  const bonus =
    (s.p43?.done?.house ? BALANCE.P43.STAMINA_HOUSE : 0) +
    (s.p43?.done?.bed ? BALANCE.P43.STAMINA_BED : 0);
  return BALANCE.BASE_MAX_STAMINA + bonus;
}

export function useStamina(s: GameState, tool: string): boolean {
  const base = BALANCE.STAMINA_COST[tool] ?? 0;
  const lvl = (s.tools as Record<string, number>)[tool] ?? 0;
  const cost = base > 0 ? Math.max(1, base - lvl) : 0;
  if (s.player.stamina < cost) return false;
  s.player.stamina -= cost;
  return true;
}

/** Returns today's active dish buff ('speed' | 'luck'), or null if none/expired. */
export function activeFoodBuff(s: GameState): 'speed' | 'luck' | null {
  const fb = s.flags?.foodBuff;
  if (!fb || fb.day !== s.time.day) return null;
  return fb.kind === 'speed' || fb.kind === 'luck' ? fb.kind : null;
}

/** Combined foot movement multiplier from speed dishes (+12%) & restored village bridge/paths (+12%). */
export function playerWalkSpeedMult(s: GameState, room: string): number {
  let mult = 1;
  if (activeFoodBuff(s) === 'speed') mult += 0.12;
  if (room === 'out' && s.p50?.prestige?.prestige_monument) mult += 0.12;
  return mult;
}

/** Bicycle speed multiplier (base 2.20x = 158.4 px/s) that also stacks with active food 'speed' buff (+12%). */
export function playerBikeSpeedMult(s: GameState): number {
  return BALANCE.BIKE_SPEED_MULT * (activeFoodBuff(s) === 'speed' ? 1.12 : 1);
}

/**
 * Phase 5 (v6.0.0) Weekly Village Social Gatherings (post-shop-hours, fair weather):
 *  - Friday 18:00-20:30: Evening supper circle outside Maprang's Kitchen
 *  - Sunday 18:00-20:30: Grand Rain Tree Plaza & Riverside Market evening mingle
 */
export function getVillageGathering(s: GameState): 'friday_supper' | 'sunday_plaza' | null {
  if (s.weather.today === 'rain' || s.weather.today === 'storm') return null;
  const h = (((s.time.min % 1440) + 1440) % 1440) / 60;
  if (h < 18 || h >= 20.5) return null;
  const wd = weekdayOf(s.time.day);
  if (wd === 4) return 'friday_supper';
  if (wd === 6) return 'sunday_plaza';
  return null;
}
