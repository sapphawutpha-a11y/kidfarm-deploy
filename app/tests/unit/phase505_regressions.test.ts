import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  blessAll,
  calendar,
  craftRing,
  endDay,
  enterFestival,
  invAdd,
  newGame,
  previewCook,
  deserialize,
  serialize,
  talkNpc,
} from '../../src/core';
import { eggLabel, setLang, t } from '../../src/i18n';

describe('Phase 5.06 regressions (R11 + R12)', () => {
  it('R10-04: rollWeather uses day+2 season so Spring 1 never snows and Winter 1 never rains', () => {
    for (let seed = 1; seed <= 120; seed++) {
      // 28 days/season: Day 111 = Winter 27 -> endDay advances to Day 112 (Winter 28), rolling weather.tomorrow for Day 113 (Spring 1)
      const s = newGame({ name: 'Ploy', gender: 'f' });
      s.rng = seed * 997;
      s.time.day = 111;
      s.weather.today = 'sunny';
      s.weather.tomorrow = 'sunny';
      endDay(s);
      expect(calendar(s.time.day).season).toBe(3);
      expect(calendar(s.time.day + 1).season).toBe(0);
      expect(s.weather.tomorrow).not.toBe('snow');

      // Day 83 = Fall 27 -> endDay advances to Day 84 (Fall 28), rolling weather.tomorrow for Day 85 (Winter 1)
      const s2 = newGame({ name: 'Ploy', gender: 'f' });
      s2.rng = seed * 1301;
      s2.time.day = 83;
      s2.weather.today = 'sunny';
      s2.weather.tomorrow = 'sunny';
      endDay(s2);
      expect(calendar(s2.time.day + 1).season).toBe(3);
      expect(s2.weather.tomorrow).not.toBe('rain');
      expect(s2.weather.tomorrow).not.toBe('storm');
    }
  });

  it('R9-RING: craftRing blocks duplicate ring when ring is stored in chest', () => {
    const s = newGame({ name: 'Ploy', gender: 'f' });
    s.player.money = 50000;
    invAdd(s, 'ore_gold', 20);
    s.p34.chest.ring = 1;
    const r = craftRing(s);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('already');
  });

  it('R10-05: mixed S+A khai_jiao has no loss trap and khanom_khai milk_S earns >= milk_A tier', () => {
    const s = newGame({ name: 'Ploy', gender: 'f' });
    s.recipes.push('khai_jiao', 'khanom_khai');
    s.eggs['silkie|S|0'] = 1;
    s.eggs['silkie|A|0'] = 1;
    const pKj = previewCook(s, 'khai_jiao');
    expect(pKj.profit).toBeGreaterThanOrEqual(0);
    expect(pKj.lossWarning).toBe(false);

    const sA = newGame({ name: 'Ploy', gender: 'f' });
    sA.recipes.push('khanom_khai');
    sA.eggs['native|A|0'] = 1;
    sA.inv.milk_A = 1;
    const pA = previewCook(sA, 'khanom_khai');

    const sS = newGame({ name: 'Ploy', gender: 'f' });
    sS.recipes.push('khanom_khai');
    sS.eggs['native|S|0'] = 1;
    sS.inv.milk_S = 1;
    const pS = previewCook(sS, 'khanom_khai');
    expect(pS.expectedSell).toBeGreaterThanOrEqual(pA.expectedSell);
  });

  it('R11-FEST: prestige_festival +10% applies to heart events, blessAll, and egg festival prize', () => {
    const s = newGame({ name: 'Ploy', gender: 'f' });
    s.p50.prestige.prestige_festival = true;

    // Heart event (30 * 1.1 = 33)
    s.npc.vet.aff = 200;
    s.npc.vet.talkedToday = true;
    const tr = talkNpc(s, 'vet');
    expect(tr.eventBonus).toBe(33);

    // blessAll (free: 10 * 1.1 = 11)
    s.spirits.push({ id: 1, type: 'hom', stage: 0, xp: 0, happy: 80, en: 20 });
    const affBefore = s.npc.phosop.aff;
    blessAll(s);
    expect(s.npc.phosop.aff - affBefore).toBe(11);

    // Egg festival prize (3000 * 1.1 = 3300)
    s.time.day = 2 * 28 + BALANCE.FESTIVAL_DAY; // Fall 20 (28 days/season)
    s.eggs['native|S|0'] = 1;
    const mBefore = s.player.money;
    const fr = enterFestival(s, 'native|S|0');
    expect(fr.win).toBe(true);
    expect(s.player.money - mBefore).toBe(Math.round(BALANCE.FESTIVAL_PRIZE * 1.1));
  });

  it('R11-SHIP: unprefixed crop key in ship is normalized and zero-value items are skipped', () => {
    const s = newGame({ name: 'Ploy', gender: 'f' });
    s.ship.morning_glory = 2;
    s.ship.nonexistent_junk = 3;
    const mBefore = s.player.money;
    const rep = endDay(s);
    expect(s.player.money).toBeGreaterThan(mBefore);
    const shipRows = rep.filter(e => e.key === 'rpt_ship_item');
    expect(shipRows.every(e => Number(e.p?.money ?? 0) > 0)).toBe(true);
  });

  it('R10-20: sanitizeState strips quests with NaN or non-positive qty', () => {
    const s = newGame({ name: 'Ploy', gender: 'f' });
    const env = JSON.parse(serialize(s));
    env.state.p3.quests = [
      { id: 1, npc: 'vet', cat: 'egg', qty: null, reward: 100, done: false },
      { id: 2, npc: 'vet', cat: 'egg', qty: -5, reward: 100, done: false },
      { id: 3, npc: 'vet', cat: 'egg', qty: 2, reward: 100, done: false },
    ];
    const clean = deserialize(JSON.stringify(env))!;
    expect(clean.p3.quests.length).toBe(1);
    expect(clean.p3.quests[0].id).toBe(3);
  });

  it('R11-EGG & R11-BLD: eggLabel includes breed and grade, and building names match NPCs', () => {
    setLang('th');
    const lblTh = eggLabel('silkie|S|0');
    expect(lblTh).toContain('S');
    expect(lblTh).not.toBe('ไข่');
    expect(t('bld.clinic')).toContain(t('npc.vet'));
    expect(t('bld.smithy')).toContain(t('npc.smith'));
    expect(t('bld.carpenter')).toContain(t('npc.carpenter'));
    expect(t('bld.rancher')).toContain(t('npc.rancher'));

    setLang('en');
    const lblEn = eggLabel('silkie|S|0');
    expect(lblEn).toContain('S');
    expect(lblEn).not.toBe('Egg');
    expect(t('bld.clinic')).toContain(t('npc.vet'));
    setLang('th');
  });
});
