import { describe, expect, it } from 'vitest';
import { invAdd, newGame, orderJob, weekdayOf, type AllNpcId } from '../../src/core';
import { buildWorldMap, roomAt } from '../../src/game/world/map';
import { computeNpcTarget } from '../../src/game/world/npcSystem';

describe('NPC weather & Wednesday courier schedule', () => {
  const map = buildWorldMap();

  function dayForWeekday(targetWd: number): number {
    for (let d = 1; d <= 14; d++) {
      if (weekdayOf(d) === targetWd) return d;
    }
    throw new Error(`No day found for weekday ${targetWd}`);
  }

  it('courier visits village gate ONLY on Wednesdays (08:00-17:00) in fair weather', () => {
    const wed = dayForWeekday(2);
    const mon = dayForWeekday(0);
    const thu = dayForWeekday(3);

    const s = newGame({ name: 'Ploy', gender: 'f' });
    s.weather.today = 'sunny';
    s.p45.courierToday = false;
    s.time.min = 10 * 60;

    // Wednesday 10:00 sunny -> visible at village gate
    s.time.day = wed;
    const tWed = computeNpcTarget('courier', s, map);
    expect(tWed.hidden).toBe(false);
    expect(tWed.phase).toBe('leisure');
    expect(tWed.spot).toEqual(map.spots.courier_home);

    // Non-Wednesdays -> hidden
    for (const d of [mon, thu]) {
      s.time.day = d;
      const tOther = computeNpcTarget('courier', s, map);
      expect(tOther.hidden).toBe(true);
    }

    // Wednesday outside 08:00-17:00 -> hidden
    s.time.day = wed;
    s.time.min = 17 * 60 + 5;
    expect(computeNpcTarget('courier', s, map).hidden).toBe(true);
  });

  it('courier delivers to farm door 09:00-10:00 on sunny delivery days regardless of weekday', () => {
    const s = newGame({ name: 'Ploy', gender: 'f' });
    s.weather.today = 'sunny';
    s.time.day = dayForWeekday(0); // Monday
    s.p45.courierToday = true;
    s.time.min = 9 * 60 + 15;

    const tg = computeNpcTarget('courier', s, map);
    expect(tg.hidden).toBe(false);
    expect(tg.phase).toBe('work');
    expect(tg.spot).toEqual(map.spots.courier_work);
  });

  it('no human villagers (including courier and on-site carpenter) stand outdoors during rain or storm', () => {
    const wed = dayForWeekday(2);
    const mon = dayForWeekday(0);

    for (const weather of ['rain', 'storm'] as const) {
      const s = newGame({ name: 'Ploy', gender: 'f' });
      s.weather.today = weather;
      s.time.day = wed;
      s.p45.courierToday = true;

      // Courier sheltered at both delivery hour (09:30) and Wednesday leisure hour (11:00)
      for (const min of [9 * 60 + 30, 11 * 60]) {
        s.time.min = min;
        expect(computeNpcTarget('courier', s, map).hidden).toBe(true);
      }

      // Carpenter with active construction job stays indoors on rainy workday (Monday 10:00)
      s.time.day = mon;
      s.time.min = 10 * 60;
      s.player.money = 100000;
      invAdd(s, 'log', 100);
      expect(orderJob(s, 'coop1').ok).toBe(true);
      const carpRain = computeNpcTarget('carpenter', s, map);
      expect(carpRain.onSite).toBeFalsy();
      expect(roomAt(map, carpRain.spot[0], carpRain.spot[1])).not.toBe('out');

      // All mortal villagers stay indoors or hidden during rain/storm (midday & evening)
      const mortals: AllNpcId[] = ['pha', 'vet', 'fisher', 'smith', 'cook', 'teller', 'rancher', 'carpenter', 'courier'];
      for (const min of [10 * 60, 19 * 60]) {
        s.time.min = min;
        for (const id of mortals) {
          const tg = computeNpcTarget(id, s, map);
          if (!tg.hidden) {
            expect(roomAt(map, tg.spot[0], tg.spot[1])).not.toBe('out');
          }
        }
      }
    }
  });
});
