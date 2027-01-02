/* v6.13.0 regression tests — Phase 1 (R9A + R9B):
 * Save Integrity, Cloud Sync, State Sanitization & Core Simulation Fixes (27 items). */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addAnimal,
  addChicken,
  addEgg,
  BALANCE,
  brushAnimal,
  buildingStatus,
  Cloud,
  collectMachine,
  consumeFeed,
  cook,
  DeepSeaFishingSim,
  deserialize,
  eat,
  endDay,
  endDayRanch,
  enterContest,
  enterFestival,
  chickenFestival,
  fishParams,
  gradeFor,
  harvest,
  listAutoBackups,
  machineFor,
  migrateState,
  millCornDetail,
  newGame,
  outputOf,
  petAnimal,
  previewCook,
  pushAutoBackup,
  resolveOvernightQuarrel,
  rockDrop,
  serialize,
  veinDrop,
  SAVE_PREFIX,
  SAVE_VERSION,
  type DayReportEntry,
} from '../../src/core';
import { EN } from '../../src/i18n/en';
import { TH } from '../../src/i18n/th';
import { APP_VERSION } from '../../src/ui/uiManager';

const APP_ROOT = path.resolve(__dirname, '../..');

function makeMemStorage(failPredicate?: (key: string, val: string) => boolean): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, val: string) {
      if (failPredicate?.(key, val)) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, val);
    },
  };
}

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...flattenKeys(v as Record<string, unknown>, key));
    } else {
      out.push(key);
    }
  }
  return out;
}

describe('v6.13.0 — Phase 1: Save Integrity, Cloud Sync & Core Sim Fixes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Cloud.user = null;
    Cloud.rev = 0;
    Cloud.pausedByTab = false;
    Cloud.pausedByConflict = false;
    Cloud.pausedByAuth = false;
    Cloud.pending = null;
    Cloud.busy = false;
    Cloud.failed = false;
    Cloud.retryCount = 0;
    if (Cloud.retryTimer) {
      clearTimeout(Cloud.retryTimer);
      Cloud.retryTimer = null;
    }
    Cloud.activeController = null;
    Cloud.onSyncError = null;
    Cloud.onConflict = null;
    Cloud.onPushSuccess = null;
  });

  it('R9-P1-01 / R9-P3-13 / R9B-P2-18: Cloud.queue() returns boolean, guards setRev(), and pauses on 401', async () => {
    vi.stubGlobal('localStorage', makeMemStorage());
    Cloud.user = 'nice';
    Cloud.setRev(5);
    expect(Cloud.rev).toBe(5);
    Cloud.setRev(NaN);
    Cloud.setRev(-3);
    Cloud.setRev(Infinity);
    expect(Cloud.rev).toBe(5);
    Cloud.setRev(7.9);
    expect(Cloud.rev).toBe(7);

    Cloud.pausedByConflict = true;
    expect(Cloud.queue('{"a":1}')).toBe(false);
    Cloud.pausedByConflict = false;
    Cloud.pausedByTab = true;
    expect(Cloud.queue('{"a":2}')).toBe(false);
    Cloud.pausedByTab = false;
    Cloud.pausedByAuth = true;
    expect(Cloud.queue('{"a":3}')).toBe(false);
    Cloud.pausedByAuth = false;

    const errors: string[] = [];
    Cloud.onSyncError = err => errors.push(err);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        status: 401,
        json: async () => ({ error: 'unauth' }),
      }))
    );
    expect(Cloud.queue('{"a":4}')).toBe(true);
    await new Promise(r => setTimeout(r, 20));
    expect(Cloud.pausedByAuth).toBe(true);
    expect(Cloud.pending).toBeNull();
    expect(errors).toEqual(['auth_expired']);
    expect(Cloud.queue('{"a":5}')).toBe(false);
  });

  it('R9-P2-08: Cloud.auth() and resetPassword() abort active sync pipeline before switching accounts', async () => {
    vi.stubGlobal('localStorage', makeMemStorage());
    Cloud.user = 'alice';
    Cloud.pending = '{"stale":"alice_save"}';
    const ctrl = new AbortController();
    Cloud.activeController = ctrl;
    Cloud.pausedByAuth = true;
    Cloud.pausedByConflict = true;
    Cloud.failed = true;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { username?: string };
        return {
          status: 200,
          json: async () => ({ user: { username: body.username ?? 'bob' } }),
        };
      })
    );

    const authRes = await Cloud.auth('login', 'bob', 'secret');
    expect(authRes.ok).toBe(true);
    expect(ctrl.signal.aborted).toBe(true);
    expect(Cloud.user).toBe('bob');
    expect(Cloud.pending).toBeNull();
    expect(Cloud.pausedByAuth).toBe(false);
    expect(Cloud.pausedByConflict).toBe(false);
    expect(Cloud.failed).toBe(false);

    Cloud.pending = '{"stale":"bob_save"}';
    const ctrl2 = new AbortController();
    Cloud.activeController = ctrl2;
    const resetRes = await Cloud.resetPassword('carol', 'code', 'newpw');
    expect(resetRes.ok).toBe(true);
    expect(ctrl2.signal.aborted).toBe(true);
    expect(Cloud.user).toBe('carol');
    expect(Cloud.pending).toBeNull();
  });

  it('R9B-P1-02 / R9B-P1-03 / R9-P1-01: GameController source guards pausedByTab, syncs lastCloudRev, and warns when Cloud.queue() returns false', () => {
    const ctl = fs.readFileSync(path.join(APP_ROOT, 'src/game/controller/GameController.ts'), 'utf8');
    expect(ctl).toContain('this.lastCloudRev = Cloud.rev;');
    expect((ctl.match(/if \(Cloud\.pausedByTab\)/g) ?? []).length).toBeGreaterThanOrEqual(6);
    expect(ctl).toContain('const queued = Cloud.queue(json);');
    expect(ctl).toContain("t('save_mgr.cloud_paused_fallback')");
    expect(ctl).not.toContain("t('save_mgr.cloud_sync_fail')");
  });

  it('R9B-P2-19: deserialize() rejects non-integer and string saveVersion values', () => {
    const base = serialize(newGame({ name: 'Nice', gender: 'm', lang: 'th' }));
    const parsed = JSON.parse(base) as Record<string, unknown>;
    expect(SAVE_VERSION).toBe(3);

    for (const badVer of ['3', '2.5', 2.5, 'abc', null, NaN]) {
      expect(() => deserialize(JSON.stringify({ ...parsed, saveVersion: badVer }))).toThrow('unsupported_version');
    }
    expect(() => deserialize(JSON.stringify({ ...parsed, saveVersion: 1 }))).toThrow('phase1_save');
    expect(() => deserialize(JSON.stringify({ ...parsed, saveVersion: 4 }))).toThrow('newer_version');
  });

  it('R9B-P3 (quota): pushAutoBackup() replaces sole backup in-place when new key fails but overwrite fits', () => {
    const s1 = serialize(newGame({ name: 'First', gender: 'f', lang: 'th' }));
    const s2 = serialize(newGame({ name: 'Second', gender: 'f', lang: 'th' }));
    let firstId = '';
    const ls = makeMemStorage((k) => {
      // Allow creating first backup and overwriting its key, reject allocating any second backup key
      if (!firstId) return false;
      return k.includes('autobak_') && k !== `${SAVE_PREFIX}autobak_${firstId}`;
    });
    vi.stubGlobal('localStorage', ls);
    const meta1 = pushAutoBackup(s1, 'local', 'new_game');
    expect(meta1).not.toBeNull();
    firstId = meta1!.id;

    const meta2 = pushAutoBackup(s2, 'local', 'import');
    expect(meta2).not.toBeNull();
    expect(meta2!.id).toBe(firstId);
    expect(meta2!.summary.name).toBe('Second');
    expect(listAutoBackups().length).toBe(1);
    expect(listAutoBackups()[0].summary.name).toBe('Second');
  });

  it('R9B-P2-14 / R9B-P2-20 / R9B-P2-21 / R9B-P3: migrateState() sanitizes fields, race, ranch queues/stats, crafted, jobClock, quarrel, returnedDecos, furnPos/furnDir', () => {
    const raw = newGame({ name: 'Nice', gender: 'm', lang: 'th' });
    raw.spirits = [
      { id: 1, type: 'hom', stage: 0, xp: 0, happy: 80, en: 50 },
      { id: 2, type: 'niao', stage: 0, xp: 0, happy: 80, en: 50 },
    ];
    raw.fields = {
      '3,13': { watered: 1 as unknown as boolean, crop: { type: 'fake_crop' as never, age: 99, ripe: true, harvests: -5 } },
      '4,13': { watered: true, crop: { type: 'corn', age: 999, ripe: true, wilted: true, harvests: -3 } },
    };
    raw.p3.race = { today: -2, day: NaN, wins: Infinity, races: -9, best: { t1: 1, bad: -1, inf: Infinity } };
    raw.p3.stats = { questsDone: -5, decoPlaced: NaN };
    raw.p34.crafted = -12;
    raw.ranch.press = [
      { key: 'milk_A', days: 1.8 },
      { key: 'wool_S', days: 1 },
      { key: 'milk_Z', days: 1 },
      { key: 'milk_B', days: -1 },
      { key: 'milk_C', days: NaN },
    ];
    raw.ranch.wheel = [{ key: 'wool_S', days: 0 }, { key: 'milk_A', days: 0 }];
    raw.ranch.stats = { milk: -1, wool: NaN, born: Infinity, died: -9 };
    raw.p42.jobClock = -15;
    raw.p42.quarrel = { a: 1, b: 999, day: 1, fed: {} };
    raw.p45.returnedDecos = -7;
    (raw.p42 as unknown as Record<string, unknown>).furnPos = {
      '0': { bed: [1, 2] },
      '01': { bed: [1, 2] },
      '-1': { bed: [1, 2] },
      '1': { bed: [2, 3], bad: [NaN, 1], str: 'oops' },
    };
    (raw.p42 as unknown as Record<string, unknown>).furnDir = {
      '1': { bed: 'left', bad: 'diagonal' },
      '0': { bed: 'front' },
    };

    const s = migrateState(raw);
    expect(s.fields['3,13'].watered).toBe(true);
    expect(s.fields['3,13'].crop).toBeNull();
    expect(s.fields['4,13'].crop?.age).toBeLessThanOrEqual(20);
    expect(s.fields['4,13'].crop?.ripe).toBe(false);
    expect(s.fields['4,13'].crop?.harvests).toBe(0);

    expect(s.p3.race.today).toBe(0);
    expect(s.p3.race.wins).toBe(0);
    expect(s.p3.race.races).toBe(0);
    expect(s.p3.race.best).toEqual({ t1: 1 });
    expect(s.p3.stats).toEqual({ questsDone: 0, decoPlaced: 0 });
    expect(s.p34.crafted).toBe(0);

    expect(s.ranch.press).toEqual([{ key: 'milk_A', days: 1 }]);
    expect(s.ranch.wheel).toEqual([{ key: 'wool_S', days: 0 }]);
    expect(s.ranch.stats).toEqual({ milk: 0, wool: 0, born: 0, died: 0 });
    expect(s.p42.jobClock).toBe(0);
    expect(s.p42.quarrel).toBeNull();
    expect(s.p45.returnedDecos).toBe(0);
    expect(s.p42.furnPos).toEqual({ 1: { bed: [2, 3] } });
    expect(s.p42.furnDir).toEqual({ 1: { bed: 'left' } });
  });

  it('R9B-P1-01 & R9B-P2-14: splits petAnimal/brushAnimal affection, adds brush grade bonus, and hardens machine helpers', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.ranch.built = true;
    s.ranch.tools.brush = true;
    const cow = addAnimal(s, 'cow', { aff: 500, health: 100 });
    const aff0 = cow.aff;
    expect(petAnimal(s, cow).ok).toBe(true);
    expect(cow.aff).toBe(aff0 + BALANCE.RANCH.AFF.PET);
    expect(brushAnimal(s, cow).ok).toBe(true);
    expect(cow.aff).toBe(aff0 + BALANCE.RANCH.AFF.PET + BALANCE.RANCH.AFF.BRUSH);

    // Brushing can bump grade by +1 when rand() < 0.15
    s.rng = 0; // produces small roll
    const cowMid = addAnimal(s, 'cow', { aff: 200, health: 90 });
    cowMid.brushedToday = true;
    let upgraded = 0;
    for (let i = 0; i < 60; i++) {
      if (gradeFor(s, cowMid, 0) !== 'B') upgraded++;
    }
    expect(upgraded).toBeGreaterThan(0);

    expect(machineFor('milk_A')).toBe('press');
    expect(machineFor('milk_X')).toBeNull();
    expect(machineFor('wool_S')).toBe('wheel');
    expect(machineFor('wool_')).toBeNull();
    expect(outputOf('milk_BAD')).toBe('cheese_C');

    s.ranch.press = [{ key: 'milk_X', days: 0 }, { key: 'milk_A', days: NaN }];
    expect(collectMachine(s, 'press').collected).toEqual([]);
    expect(s.ranch.press).toEqual([]);

    s.ranch.wheel = [{ key: 'milk_A', days: 1 }];
    endDayRanch(s, [], { year: 1, season: 0, date: 1 }, 'sunny', { L: 0, mult: 1 });
    expect(s.ranch.wheel).toEqual([]);
  });

  it('R9-P2-11 / R9-P2-12: guards consumeFeed/addEgg and locks all 4 contests on entry/loss', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.coop.feedSilo = 10;
    expect(consumeFeed(s, NaN)).toBe(0);
    expect(consumeFeed(s, -5)).toBe(0);
    expect(s.coop.feedSilo).toBe(10);

    addEgg(s, { breed: 'native', grade: 'A', fertile: false }, NaN);
    addEgg(s, { breed: 'native', grade: 'A', fertile: false }, 1.5);
    addEgg(s, { breed: 'invalid' as never, grade: 'A', fertile: false }, 1);
    expect(Object.keys(s.eggs).length).toBe(0);

    // Livestock contest
    const cowDate = BALANCE.P42.CONTEST.cow;
    s.time.day = cowDate.season * BALANCE.DAYS_PER_SEASON + cowDate.date;
    const cow = addAnimal(s, 'cow', { stage: 'adult', aff: 0, health: 40 });
    expect(enterContest(s, cow).result).toBe('lose');
    expect(enterContest(s, cow)).toEqual({ ok: false, reason: 'already' });

    // Egg festival
    s.time.day = BALANCE.FESTIVAL_SEASON * BALANCE.DAYS_PER_SEASON + BALANCE.FESTIVAL_DAY;
    s.eggs['native|B|0'] = 1;
    expect(enterFestival(s, 'native|B|0').win).toBe(false);
    expect(enterFestival(s, 'native|B|0')).toEqual({ ok: false, reason: 'already' });

    // Chicken festival
    s.time.day = BALANCE.CHICKEN_FEST_SEASON * BALANCE.DAYS_PER_SEASON + BALANCE.CHICKEN_FEST_DAY;
    const ch = addChicken(s, { breed: 'native', stage: 'adult', aff: 0 });
    s.player.carrying = ch.id;
    expect(chickenFestival(s).win).toBe(false);
    expect(chickenFestival(s)).toEqual({ ok: false, reason: 'already' });
  });

  it('R9B-P2-12: buildingStatus() reports festival closed state during fair-weather festival hours', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.time.day = BALANCE.FESTIVAL_SEASON * BALANCE.DAYS_PER_SEASON + BALANCE.FESTIVAL_DAY;
    s.time.min = 10 * 60;
    s.weather.today = 'sunny';
    expect(buildingStatus(s, 'shop').state).toBe('festival');
    expect(buildingStatus(s, 'shop').open).toBe(false);
    expect(buildingStatus(s, 'smithy').state).toBe('festival');

    s.weather.today = 'rain';
    expect(buildingStatus(s, 'shop').open).toBe(true);
    expect(buildingStatus(s, 'shop').state).toBe('open');
  });

  it('R9B-P2-13 / R9B-P3 scarecrow: millCornDetail blocks overflow into starred feed, harvest skips overflow scarecrow bonus', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.coop.feedSilo = BALANCE.FEED_SILO_MAX;
    s.inv.crop_corn = 2;
    s.p34.starred.feed = true;
    expect(millCornDetail(s, 1)).toEqual({ ok: false, reason: 'siloFull' });
    expect(s.inv.crop_corn).toBe(2);

    // Scarecrow bonus should NOT overflow full bag+chest
    s.p42.owned.scarecrow = true;
    s.p34.bagLv = 0;
    s.p43.chestBase = 1;
    s.p34.chest = { stone: 1 };
    s.inv = { crop_corn: 1 };
    for (let i = 0; i < BALANCE.P34.BAG_LEVELS[0]; i++) s.inv[`log_${i}`] = 1;
    s.fields['3,13'] = { watered: true, crop: { type: 'corn', age: 10, ripe: true, harvests: 0 } };
    s.rng = 0;
    const h = harvest(s, 3, 13);
    expect(h.ok).toBe(true);
    expect(h.bonus).toBe(false);
    const farmSrc = fs.readFileSync(path.join(APP_ROOT, 'src/core/sim/farm.ts'), 'utf8');
    const scarecrowBlock = farmSrc.match(/if \(hasTvItem\(s, 'scarecrow'\)[\s\S]*?\n {2}\}/)?.[0] ?? '';
    expect(scarecrowBlock).toContain('const bRes = grantItem(s, key, 1);');
    expect(scarecrowBlock).not.toContain('allowOverflow');
  });

  it('R9B-P2-15 / R9B-P2-17 / R9-P3-12: sprinkler waters 12 nearest crops, craftQ uses grantItem, quarrel resolves before spirit departure', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.p42.owned.sprinkler = true;
    s.p42.sprinklerPos = [3.5, 13.5];
    s.weather.tomorrow = 'sunny';
    for (let x = 3; x <= 17; x++) {
      s.fields[`${x},13`] = { watered: false, crop: { type: 'corn', age: 1, ripe: false, harvests: 0 } };
    }
    s.p34.craftQ = [{ id: 'bait', daysLeft: 1 }];
    // Spirit with happy = 5, granary = 1 -> +10 granary, -10 quarrel = 5 if quarrel runs first?
    // Set happy = 1, granary = 0 -> without quarrel: -25 => leaves. Set happy = 20, granary = 1 -> +10 -10 = 20.
    // Set happy = 0 after quarrel + granary: happy = 0, granary = 1 -> quarrel (-10 -> 0), then granary (+10 -> 10) vs happy = 10, granary = 1 -> wait:
    // Quarrel resolves BEFORE step 7 loop: happy = 10, granary = 0 -> quarrel (-10 -> 0), granary (-25 -> 0 -> leaves).
    // Even better: test resolveOvernightQuarrel runs in endDay with happy = 8, granary = 1 -> -10 => 0, then +10 => 10 (clamped), whereas after departure leaves wouldn't matter!
    const spA = { id: 1, type: 'hom' as const, stage: 0 as const, xp: 0, happy: 5, en: 100 };
    const spB = { id: 2, type: 'niao' as const, stage: 0 as const, xp: 0, happy: 80, en: 100 };
    s.spirits = [spA, spB];
    s.granary = 0;
    s.p42.quarrel = { a: 1, b: 2, day: 1, fed: {} };

    const report = endDay(s);
    // Nearest 12 tiles (x = 3..14) watered; farthest 3 (x = 15..17) stay dry!
    for (let x = 3; x <= 14; x++) expect(s.fields[`${x},13`].watered).toBe(true);
    for (let x = 15; x <= 17; x++) expect(s.fields[`${x},13`].watered).toBe(false);
    // craftQ item delivered to bag (not forced straight into chest)
    expect(s.inv.bait).toBeGreaterThan(0);
    // Quarrel resolved BEFORE step 7
    expect(report.some(r => r.key === 'rpt_quarrel_over')).toBe(true);
    expect(s.spirits.find(x => x.id === 1)).toBeUndefined();
    expect(s.spirits.find(x => x.id === 2)?.happy).toBe(45); // 80 - 10 (quarrel) - 25 (no granary)

    // Direct check for resolveOvernightQuarrel helper
    const qState = newGame();
    qState.spirits = [
      { id: 1, type: 'hom', stage: 0, xp: 0, happy: 50, en: 100 },
      { id: 2, type: 'niao', stage: 0, xp: 0, happy: 50, en: 100 },
    ];
    qState.p42.quarrel = { a: 1, b: 2, day: 1, fed: { 2: true } };
    const qRep: DayReportEntry[] = [];
    expect(resolveOvernightQuarrel(qState, qRep)).toBe(true);
    expect(qState.spirits[0].happy).toBe(40);
    expect(qState.spirits[1].happy).toBe(50);
  });

  it('R9-P2-05 / R9-P3-11 / R9B-P2-16 / R9B-P3: fishing luckOf, bait_gold T2 weight, FishingScene bait_gold arg, and mining veinDrop claim order', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.luck.today = 0;
    s.flags.foodBuff = { kind: 'luck', day: s.time.day };
    const withoutBuff = fishParams({ ...s, flags: { passedOut: false } }, 'nil');
    const withBuff = fishParams(s, 'nil');
    expect(withBuff.zone).toBeGreaterThan(withoutBuff.zone);

    // Mining rockDrop reads luckOf (smoke check runs cleanly with foodBuff)
    expect(rockDrop(s, 'copper', true).n).toBeGreaterThanOrEqual(1);

    // veinDrop does NOT lock vein on partial bonus failure (bag + chest full after base drop)
    const vs = newGame({ name: 'Nice', gender: 'm' });
    vs.p34.bagLv = 0;
    vs.p43.chestBase = 1;
    vs.p34.chest = { stone: 1 };
    vs.inv = {};
    for (let i = 0; i < BALANCE.P34.BAG_LEVELS[0]; i++) vs.inv[`log_${i}`] = 1;
    const vr = veinDrop(vs, 'copper', 2, 5, 6, false);
    expect(vr.full).toBe(true);
    expect(vs.mine.claimedVeins?.[2]).toBeUndefined();
    const mineSrc = fs.readFileSync(path.join(APP_ROOT, 'src/core/sim/mining.ts'), 'utf8');
    const veinBlock = mineSrc.match(/export function veinDrop[\s\S]*?\n\}/)?.[0] ?? '';
    expect(veinBlock.indexOf('if (g.ok)')).toBeGreaterThan(-1);
    expect(veinBlock.indexOf('markVeinClaimed')).toBeGreaterThan(veinBlock.indexOf('if (g.ok)'));

    // bait_gold T2 multiplier > bait T2 multiplier in fishing.ts
    const fishSrc = fs.readFileSync(path.join(APP_ROOT, 'src/core/sim/fishing.ts'), 'utf8');
    expect(fishSrc).toContain("else if (this.baitKind === 'bait_gold' && tier >= 2) w *= tier === 3 ? 2.6 : 2.0;");
    const sceneSrc = fs.readFileSync(path.join(APP_ROOT, 'src/game/world/FishingScene.ts'), 'utf8');
    expect(sceneSrc).toContain("const bonus = treasureLoot(s, 'bait_gold');");

    // DeepSeaFishingSim accepts bait_gold cleanly
    const sim = new DeepSeaFishingSim({ island: 'coral_bay', baitKind: 'bait_gold', seed: 42 });
    expect(sim.baitKind).toBe('bait_gold');
  });

  it('R9B-P3: eat() reports replacedBuff and previewCook() matches cook() eggA+egg priority', () => {
    const s = newGame({ name: 'Nice', gender: 'm' });
    s.player.stamina = 20;
    s.inv.dish_watermelon_shake = 1;
    s.inv.dish_tom_kha_gai = 1;
    const r1 = eat(s, 'dish_watermelon_shake');
    expect(r1.ok).toBe(true);
    expect(r1.buff).toBe('speed');
    expect(r1.replacedBuff).toBeUndefined();
    const r2 = eat(s, 'dish_tom_kha_gai');
    expect(r2.ok).toBe(true);
    expect(r2.buff).toBe('luck');
    expect(r2.replacedBuff).toBe('speed');

    // previewCook egg priority parity check (khai_tom & khao_pan)
    s.eggs = { 'rir|A|0': 1, 'native|C|0': 1 };
    const pv1 = previewCook(s, 'khai_tom');
    const ck1 = cook(s, 'khai_tom');
    expect(ck1.ok).toBe(true);
    expect(pv1.tier).toBe(ck1.tier);
    expect(pv1.cost).toBe(ck1.consumedCost);

    s.recipes.push('khao_pan');
    s.inv.rice = 2;
    s.eggs = { 'rir|A|0': 1, 'native|C|0': 1 };
    const pv2 = previewCook(s, 'khao_pan');
    const ck2 = cook(s, 'khao_pan');
    expect(ck2.ok).toBe(true);
    expect(pv2.tier).toBe(ck2.tier);
    expect(pv2.cost).toBe(ck2.consumedCost);
  });

  it('R9B-P3 UI & i18n: openQuests prestige aff, openKitchen/openCraft where toast, TH/EN parity, zero em-dash/middot in new keys, v6.13.0', () => {
    const infoSrc = fs.readFileSync(path.join(APP_ROOT, 'src/ui/infoPanels.ts'), 'utf8');
    expect(infoSrc).toContain('Math.round(q.aff * festMult)');
    const shopSrc = fs.readFileSync(path.join(APP_ROOT, 'src/ui/shopPanels.ts'), 'utf8');
    expect(shopSrc).toContain("t('sys.sent_to_chest')");

    const thKeys = flattenKeys(TH as unknown as Record<string, unknown>).sort();
    const enKeys = flattenKeys(EN as unknown as Record<string, unknown>).sort();
    expect(thKeys).toEqual(enKeys);

    const newKeys = [
      TH.npc_festival_closed_hint,
      TH.mill_silo_full,
      TH.save_mgr.cloud_paused_fallback,
      TH.sys.sent_to_chest,
      TH.contest_retry_hint,
      TH.food_buff_replaced,
      EN.npc_festival_closed_hint,
      EN.mill_silo_full,
      EN.save_mgr.cloud_paused_fallback,
      EN.sys.sent_to_chest,
      EN.contest_retry_hint,
      EN.food_buff_replaced,
    ];
    for (const str of newKeys) {
      expect(str).not.toMatch(/[—·]/);
    }

    expect(APP_VERSION).toBe('v6.13.0');
    const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe('6.13.0');
  });
});
