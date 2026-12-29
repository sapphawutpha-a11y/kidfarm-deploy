/* Developer console commands with bilingual TH/EN help (Low #11 fix). */
import { tList } from '../../i18n';
import { BALANCE } from '../config/balance';
import { BREEDS, LIVESTOCK } from '../data/animals';
import { CROPS } from '../data/crops';
import { DECOS, EXTRA_ITEMS, MATERIALS, SPIRITS } from '../data/world';
import type { BreedId, LivestockKind, SpiritType } from '../types/data';
import type { GameState } from '../types/state';
import { maxStamina } from './calendar';
import { addChicken, coopFull } from './coop';
import { endDay } from './dayCycle';
import { invAdd, itemSellValue, parseEggKey } from './inventory';
import { addAnimal, barnFull } from './ranch';
import { syncSpiritOrder } from './spirits';
import { clamp, hasOwn } from './validators';

export function getDevHelp(): string[] {
  return tList('p50.dev_help');
}

function knownItem(a: string): boolean {
  return (
    itemSellValue(a) > 0 ||
    hasOwn(BALANCE.ITEMS, a) ||
    hasOwn(BALANCE.SHOP2, a) ||
    hasOwn(MATERIALS, a) ||
    (a.startsWith('seed_') && hasOwn(CROPS, a.slice(5))) ||
    ['grass_seed', 'breed_kit', 'golden_egg', 'ladder', 'food_pet', 'food_cat', 'food_dog'].includes(a) ||
    hasOwn(DECOS, a) ||
    EXTRA_ITEMS.has(a)
  );
}

export interface DevRunResult {
  ok: boolean;
  msg: string;
  changed?: boolean;
  newDay?: boolean;
}

export function devRun(s: GameState, line: string): DevRunResult {
  const p = s.p41;
  const parts = String(line || '').trim().split(/\s+/).filter(Boolean);
  const cmd = (parts[0] ?? '').toLowerCase();
  const a = parts[1];
  const b = parts[2];
  const num = (v: string | undefined, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.trunc(n) : d;
  };
  const done = (msg: string, extra?: { newDay?: boolean }): DevRunResult => {
    p.dev = true;
    p.devLog.push({ day: s.time.day, cmd: line });
    if (p.devLog.length > 50) p.devLog.shift();
    return { ok: true, msg, changed: true, ...extra };
  };
  const fail = (msg: string): DevRunResult => ({ ok: false, msg });

  switch (cmd) {
    case '':
    case 'help':
      return { ok: true, msg: getDevHelp().join('\n') };
    case 'money': {
      const n = num(a, NaN);
      if (!Number.isFinite(n)) return fail('money <n>');
      s.player.money = clamp(s.player.money + n, 0, 9_999_999);
      return done(`money = ${s.player.money}`);
    }
    case 'item': {
      if (!a) return fail('item <key> [n]');
      const n = clamp(num(b, 1), 1, 9999);
      if (a.startsWith('egg:')) {
        if (!parseEggKey(a.slice(4))) return fail('bad egg key');
      } else if (!knownItem(a)) {
        return fail(`unknown item: ${a}`);
      }
      invAdd(s, a, n);
      return done(`+${n} ${a}`);
    }
    case 'animal': {
      if (!a || !hasOwn(LIVESTOCK, a)) return fail('animal cow|sheep [n]');
      if (!s.ranch.built) {
        s.ranch.built = true;
        s.ranch.buildDay = s.time.day;
      }
      const n = clamp(num(b, 1), 1, 8);
      let k = 0;
      for (let i = 0; i < n && !barnFull(s); i++) {
        addAnimal(s, a as LivestockKind);
        k++;
      }
      return done(`+${k} ${a}`);
    }
    case 'chicken': {
      if (!a || !hasOwn(BREEDS, a)) return fail('chicken <breed> [n]');
      const n = clamp(num(b, 1), 1, 16);
      let k = 0;
      for (let i = 0; i < n && !coopFull(s); i++) {
        addChicken(s, { breed: a as BreedId, sex: 'hen', stage: 'adult', ageDays: 20 });
        k++;
      }
      return done(`+${k} ${a}`);
    }
    case 'spirit': {
      if (a === 'tired') {
        for (const sp of s.spirits) sp.en = 0;
        return done('spirits tired');
      }
      if (a === 'rest') {
        for (const sp of s.spirits) sp.en = BALANCE.SPIRIT_ENERGY.MAX;
        return done('spirits rested');
      }
      if (!a || !hasOwn(SPIRITS, a)) return fail('spirit hom|niao|berry [n]');
      const n = clamp(num(b, 1), 1, 6);
      let k = 0;
      for (let i = 0; i < n && s.spirits.length < BALANCE.MAX_SPIRITS; i++) {
        s.spirits.push({
          id: s.nextSpiritId++,
          type: a as SpiritType,
          stage: 0,
          xp: 0,
          happy: 100,
          en: BALANCE.SPIRIT_ENERGY.MAX,
        });
        k++;
      }
      syncSpiritOrder(s);
      return done(`+${k} ${a}`);
    }
    case 'energy': {
      const m = maxStamina(s);
      s.player.stamina = clamp(num(a, m), 0, m);
      return done(`stamina = ${s.player.stamina}`);
    }
    case 'day': {
      const raw = Number(String(a ?? '').replace('+', ''));
      if (!Number.isFinite(raw) || raw < 1) return fail('day +<n>');
      const n = clamp(Math.floor(raw), 1, 3650);
      for (let i = 0; i < n; i++) endDay(s);
      return done(`+${n} days -> day ${s.time.day}`, { newDay: true });
    }
    case 'time': {
      const h = num(a, NaN);
      if (!(h >= 6 && h <= 25)) return fail('time 6..25');
      s.time.min = h * 60;
      return done(`time ${h}:00`);
    }
    case 'luck': {
      const L = num(a, NaN);
      if (!(L >= -2 && L <= 2)) return fail('luck -2..2');
      s.luck.today = L;
      s.luck.known = true;
      return done(`luck ${L}`);
    }
    case 'barn': {
      if (!s.ranch.built) {
        s.ranch.built = true;
        s.ranch.buildDay = s.time.day;
        s.ranch.hay = Math.max(s.ranch.hay, 10);
        for (const rid of ['cha_yen', 'khanom_khai', 'khai_cheese', 'khaopad_cheese']) {
          if (!s.recipes.includes(rid)) s.recipes.push(rid);
        }
      }
      s.ranch.buildDay = s.time.day;
      return done('barn ready');
    }
    case 'pet': {
      s.p3.pets.cat = true;
      s.p3.pets.dog = true;
      return done('cat + dog');
    }
    case 'floor': {
      const n = clamp(num(a, 0), 0, BALANCE.MINE_MAX_FLOOR);
      s.mine.deepest = Math.max(s.mine.deepest, n);
      return done(`deepest ${s.mine.deepest}`);
    }
    default:
      return fail('unknown command (help)');
  }
}
