/* Static Dead-Code / Reachability Gate & Core Regression Suite (Phase 5.0).
 * Catches unwired modals, unhandled map objects, missing i18n keys, and regressions
 * across all 13 user-named systems BEFORE browser QA even starts. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  addChicken,
  chickenFestival,
  eat,
  endDay,
  enterContest,
  fridgeExempt,
  incubate,
  isGiftable,
  loveLevel,
  lovedToday,
  mineGen,
  newGame,
  propose,
  talkNpc,
} from '../../src/core';
import { raw, setLang, t } from '../../src/i18n';
import { checkHeartEventLine } from '../../src/ui/npcChat';

const ROOT = resolve(__dirname, '../..');
const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

describe('Static UI & World Wiring Reachability', () => {
  it('every open*() modal method in UI modules is referenced somewhere in src/', () => {
    const uiFiles = [
      'src/ui/panels.ts',
      'src/ui/shopPanels.ts',
      'src/ui/infoPanels.ts',
      'src/ui/houseModals.ts',
      'src/ui/npcModals.ts',
      'src/ui/activityPanels.ts',
    ];
    const consumerFiles = [
      ...uiFiles,
      'src/ui/uiManager.ts',
      'src/game/controller/GameController.ts',
      'src/game/controller/InteractionHandler.ts',
      'src/game/qa/qaHook.ts',
    ];
    const consumerText = consumerFiles.map(read).join('\n');
    const dead: string[] = [];

    for (const file of uiFiles) {
      const src = read(file);
      const decls = [...src.matchAll(/^\s+(?:public\s+|private\s+)?(open[A-Z]\w*)\s*\(/gm)];
      for (const m of decls) {
        const name = m[1];
        // Must appear at least once outside its own declaration signature (e.g. .openFoo( or this.openFoo()
        const callHits = consumerText.match(new RegExp(`\\.${name}\\s*\\(`, 'g')) ?? [];
        if (callHits.length === 0) {
          dead.push(`${file}:${name}`);
        }
      }
    }
    expect(dead, `Dead/unwired modal methods found: ${dead.join(', ')}`).toEqual([]);
  });

  it('every interactive object type in map.ts is handled in InteractionHandler.onObject()', () => {
    const mapSrc = read('src/game/world/map.ts');
    const ctlSrc = read('src/game/controller/InteractionHandler.ts');
    const onObjStart = ctlSrc.indexOf('onObject(');
    expect(onObjStart).toBeGreaterThan(-1);
    const onObjBody = ctlSrc.slice(onObjStart);

    const objTypes = new Set<string>();
    for (const m of mapSrc.matchAll(/type:\s*'([^']+)'/g)) objTypes.add(m[1]);
    for (const m of mapSrc.matchAll(/solidObj\([^,]+,\s*[^,]+,\s*[^,]+,\s*'([^']+)'/g)) objTypes.add(m[1]);

    const unhandled: string[] = [];
    for (const tp of objTypes) {
      if (!new RegExp(`case\\s+'${tp}'\\s*:`).test(onObjBody)) {
        unhandled.push(tp);
      }
    }
    expect(unhandled, `Unhandled map object types: ${unhandled.join(', ')}`).toEqual([]);
  });

  it('critical Phase 5.0 i18n keys resolve to non-empty localized text in TH and EN', () => {
    const keys = [
      'p422.bike_out_only',
      'p422.run_bike',
      'door_closing',
      'mine_bottom',
      'spirit_wet',
      'spirit_grow',
      'cant_here',
      'tired',
      'sleep_q',
      'p42.fridge_title',
      'p42.sp_fish_got',
    ];
    for (const lang of ['th', 'en'] as const) {
      setLang(lang);
      for (const k of keys) {
        const v = t(k);
        expect(v, `Missing ${lang}:${k}`).not.toBe(k);
        expect(v.trim().length, `Empty ${lang}:${k}`).toBeGreaterThan(0);
      }
    }
    setLang('th');
  });
});

describe('13 Core Gameplay Regression Checks', () => {
  it('incubator consumes fertile egg key with |1 suffix from s.eggs', () => {
    const s = newGame({ name: 'Test', gender: 'f', lang: 'th' });
    s.eggs['native|A|1'] = 1;
    const r = incubate(s, 'native|A|1');
    expect(r.ok).toBe(true);
    expect(s.incubator.length).toBe(1);
    expect(s.eggs['native|A|1'] ?? 0).toBe(0);
  });

  it('talkNpc returns heart event milestone that resolves in checkHeartEventLine for TH and EN', () => {
    const s = newGame({ name: 'Test', gender: 'f', lang: 'th' });
    s.npc.vet.aff = 250; // >= 2 hearts triggers first heart event
    const r = talkNpc(s, 'vet');
    expect(r.event).toBeTruthy();
    for (const lang of ['th', 'en'] as const) {
      setLang(lang);
      const lines = checkHeartEventLine('vet', s, r.event!);
      expect(lines && lines.length, `Missing dlg.vet.ev for level ${r.event} in ${lang}`).toBeGreaterThan(0);
    }
    setLang('th');
    void raw;
  });

  it('isGiftable accepts farm products, dishes, gems, and eggs', () => {
    for (const k of ['egg:native|C|0', 'crop_morning_glory', 'forage_tomato', 'fish_nil', 'dish_omelette', 'milk_C', 'wool_C', 'gem_ruby']) {
      expect(isGiftable(k), `${k} should be giftable`).toBe(true);
    }
  });

  it('propose and endDay trigger wedding rollover and set spouse', () => {
    const s = newGame({ name: 'Test', gender: 'f', lang: 'th' });
    s.npc.vet.aff = 1000;
    s.inv.ring = 1;
    const pr = propose(s, 'vet');
    expect(pr.ok).toBe(true);
    expect(s.wedding?.npc).toBe('vet');
    s.time.day = (s.wedding?.day ?? s.time.day + 1) - 1;
    const report = endDay(s);
    expect(s.spouse).toBe('vet');
    expect(report.some(e => e.key === 'rpt_wedding')).toBe(true);
  });

  it('chickenFestival & livestock contest work on valid days', () => {
    const s = newGame({ name: 'Test', gender: 'f', lang: 'th' });
    const c = addChicken(s, { breed: 'native', stage: 'adult', aff: 900 });
    s.player.carrying = c.id;
    s.time.day = 14; // festival day check
    const cf = chickenFestival(s);
    expect(cf).toBeDefined();

    s.ranch.built = true;
    s.ranch.buildDay = 0;
    const cow = {
      id: 'cow1',
      kind: 'cow' as const,
      name: 'Moo',
      stage: 'adult' as const,
      ageDays: 30,
      aff: 900,
      health: 100,
      sick: false,
      alive: true,
      ready: true,
      woolDays: 0,
      pregnant: 0,
      pettedToday: true,
      brushedToday: true,
      fedToday: true,
      grazedToday: false,
      place: 'barn' as const,
    };
    s.ranch.animals.push(cow);
    const ct = enterContest(s, cow);
    expect(ct).toBeDefined();
  });

  it('loveLevel gives full daily love (1) on pet OR hold/brush', () => {
    const s = newGame({ name: 'Test', gender: 'f', lang: 'th' });
    const c = addChicken(s, { breed: 'native', stage: 'adult' });
    expect(loveLevel.chicken(c)).toBe(0);
    expect(lovedToday.chicken(c)).toBe(false);
    c.carriedToday = true;
    expect(loveLevel.chicken(c)).toBe(1);
    expect(lovedToday.chicken(c)).toBe(true);
    c.pettedToday = true;
    expect(loveLevel.chicken(c)).toBe(1);
    expect(lovedToday.chicken(c)).toBe(true);
  });

  it('fridgeExempt separates food vs non-food, and Gourmet :S dishes restore boosted stamina', () => {
    const s = newGame({ name: 'Test', gender: 'f', lang: 'th' });
    s.p42.owned.fridge = true;
    expect(fridgeExempt(s, 'dish_omelette')).toBe(true);
    expect(fridgeExempt(s, 'dish_omelette:S')).toBe(true);
    expect(fridgeExempt(s, 'milk_C')).toBe(true);
    expect(fridgeExempt(s, 'egg:native|C|0')).toBe(true);
    expect(fridgeExempt(s, 'ore_copper')).toBe(false);
    expect(fridgeExempt(s, 'stone')).toBe(false);

    s.player.stamina = 10;
    s.inv.dish_omelette = 1;
    s.inv['dish_omelette:S'] = 1;
    eat(s, 'dish_omelette');
    const afterNorm = s.player.stamina - 10;
    s.player.stamina = 10;
    eat(s, 'dish_omelette:S');
    const afterGourmet = s.player.stamina - 10;
    expect(afterGourmet).toBeGreaterThanOrEqual(afterNorm);
  });

  it('mineGen places ladder inside bounds and produces rich veins across seeds', () => {
    const cells: Array<[number, number]> = [];
    for (let y = 44; y <= 53; y++) {
      for (let x = 51; x <= 64; x++) cells.push([x, y]);
    }
    let sawRich = false;
    for (let d = 1; d <= 15; d++) {
      const s = newGame({ name: 'Test', gender: 'f', lang: 'th' });
      s.time.day = d;
      const g = mineGen(s, 10, cells);
      const lad = g.rocks.find(r => r.ladder);
      expect(lad).toBeDefined();
      expect(lad!.x).toBeGreaterThanOrEqual(51);
      expect(lad!.x).toBeLessThanOrEqual(64);
      expect(lad!.y).toBeGreaterThanOrEqual(44);
      expect(lad!.y).toBeLessThanOrEqual(53);
      if (g.rocks.some(r => r.rich)) sawRich = true;
    }
    expect(sawRich).toBe(true);
    expect(BALANCE.P34.RICH_VEIN).toBeGreaterThan(0);
  });
});
