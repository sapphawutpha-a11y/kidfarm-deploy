import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BALANCE, endDay, festivalDayOf, newGame, nextFestival, tomorrowFestival } from '../../src/core';

describe('v5.2.7 Regressions — Festival Sign/Alerts & Grounded Props', () => {
  it('nextFestival() finds upcoming festival, same-day (0), tomorrow (1), and wraps across year end', () => {
    const cowDay = festivalDayOf(1, BALANCE.P42.CONTEST.cow.season, BALANCE.P42.CONTEST.cow.date);
    const nf1 = nextFestival(1);
    expect(nf1.key).toBe('fest_cow');
    expect(nf1.day).toBe(cowDay);
    expect(nf1.daysUntil).toBe(cowDay - 1);

    const nfPrev = nextFestival(cowDay - 1);
    expect(nfPrev.key).toBe('fest_cow');
    expect(nfPrev.daysUntil).toBe(1);

    const nfSame = nextFestival(cowDay);
    expect(nfSame.key).toBe('fest_cow');
    expect(nfSame.daysUntil).toBe(0);

    // After Autumn 20 (Egg festival, last festival of Year 1), wraps to Year 2 Spring Cow contest
    const eggDay = festivalDayOf(1, 2, 20);
    const nfWrap = nextFestival(eggDay + 1);
    expect(nfWrap.key).toBe('fest_cow');
    expect(nfWrap.year).toBe(2);
    expect(nfWrap.daysUntil).toBeGreaterThan(0);
  });

  it('endDay() emits rpt_festival_tomorrow 1 day before and rpt_festival_today on festival day', () => {
    const s = newGame();
    const cowDay = festivalDayOf(1, BALANCE.P42.CONTEST.cow.season, BALANCE.P42.CONTEST.cow.date);
    // Sleep on cowDay - 2 -> wakes up on cowDay - 1 (tomorrow is Cow contest)
    s.time.day = cowDay - 2;
    const rptPrev = endDay(s);
    expect(tomorrowFestival(s)?.key).toBe('fest_cow');
    expect(rptPrev.some(e => e.key === 'rpt_festival_tomorrow' && e.p?.fest === 'fest_cow')).toBe(true);
    expect(rptPrev.some(e => e.key === 'rpt_festival_today')).toBe(false);

    // Sleep on cowDay - 1 -> wakes up on cowDay (today is Cow contest)
    const rptDay = endDay(s);
    expect(rptDay.some(e => e.key === 'rpt_festival_today' && e.p?.fest === 'fest_cow')).toBe(true);
    expect(rptDay.some(e => e.key === 'rpt_festival_tomorrow')).toBe(false);
  });

  it('world_props_atlas flowerPot & p_flower_pot have zero floating bottom gap', () => {
    const jsonPath = path.resolve(__dirname, '../../public/assets/atlases/world_props_atlas.json');
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as {
      frames: Record<string, { spriteSourceSize: { y: number; h: number }; sourceSize: { h: number } }>;
    };
    for (const k of ['flowerPot', 'p_flower_pot']) {
      const f = data.frames[k];
      expect(f).toBeDefined();
      expect(f.sourceSize.h - (f.spriteSourceSize.y + f.spriteSourceSize.h)).toBe(0);
    }
  });
});
