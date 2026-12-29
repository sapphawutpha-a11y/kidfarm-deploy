import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  backupBeforeV3Migration,
  clearAutoBackups,
  deserialize,
  listAutoBackups,
  newGame,
  peekSaveVersion,
  readAutoBackupRaw,
  SAVE_VERSION,
  serialize,
} from '../../src/core';
import { buildWorldMap, findPath, isSolid, isWater } from '../../src/game/world/map';
import { DISTINCT_INTERIOR_ROOMS, ROOM_PROFILES } from '../../src/game/world/roomProfiles';
import { THAI_PROP_KEYS, THAI_TREE_KEYS } from '../../src/game/world/thaiNature';
import { EN } from '../../src/i18n/en';
import { TH } from '../../src/i18n/th';
import { APP_VERSION } from '../../src/ui';

const ROOT = path.resolve(process.cwd());

function installMemoryStorage(): void {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    },
  });
}

describe('v5.6.0 Phase 4 Regressions — Organic Thai Map, 9 Distinct Interiors & Save v2->v3 Migration', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearAutoBackups();
  });

  it('1. APP_VERSION is v5.6.x, SAVE_VERSION is 3, and Phase 3 ground pixel audit stays clean', () => {
    expect(APP_VERSION).toMatch(/^v(5\.6|6\.\d+)\.\d+$/);
    expect(SAVE_VERSION).toBe(3);

    const gcSrc = fs.readFileSync(path.join(ROOT, 'src/game/world/groundCompositor.ts'), 'utf-8');
    expect(gcSrc).toContain('imageSmoothingEnabled = false');
    expect(gcSrc).toContain('setFilter(1');

    const stylesDir = path.join(ROOT, 'src/styles');
    for (const f of fs.readdirSync(stylesDir)) {
      if (!f.endsWith('.css')) continue;
      const css = fs.readFileSync(path.join(stylesDir, f), 'utf-8');
      expect(css, `${f} must not use iOS-expensive backdrop-filter`).not.toContain('backdrop-filter');
    }
  });

  it('2. Organic Thai village removes ALL sakura trees, places all 5 Thai trees + 7 storytelling props, and bends river with sandbar islet', () => {
    const map = buildWorldMap();
    const decorKeys = new Set(map.decor.map(d => d.key));

    expect(decorKeys.has('treeSakura')).toBe(false);
    for (const k of THAI_TREE_KEYS) {
      expect(decorKeys.has(k), `missing Thai tree ${k}`).toBe(true);
    }
    for (const k of THAI_PROP_KEYS) {
      expect(decorKeys.has(k), `missing Thai storytelling prop ${k}`).toBe(true);
    }

    // River meanders west at y=17 (tile 52 is water) and forms a walkable sandbar islet at (55, 25)
    expect(isWater(map, 52, 17)).toBe(true);
    expect(map.ground[25][55]).toBe('sand');
    expect(isWater(map, 55, 25)).toBe(false);

    // Tiled 1.11 JSON metadata artifact is valid and lists landmarks + distinct interiors
    const tiledPath = path.join(ROOT, 'public/assets/maps/village_meta.json');
    expect(fs.existsSync(tiledPath)).toBe(true);
    const tiled = JSON.parse(fs.readFileSync(tiledPath, 'utf-8')) as {
      type: string;
      layers: Array<{ name: string; objects?: unknown[] }>;
    };
    expect(tiled.type).toBe('map');
    expect(tiled.layers.some(l => l.name === 'thai_landmarks' && (l.objects?.length ?? 0) >= 5)).toBe(true);
    expect(tiled.layers.some(l => l.name === 'distinct_interiors' && (l.objects?.length ?? 0) === 9)).toBe(true);
  });

  it('3. Outdoor BFS reaches EVERY door, shrine, pier, orchard, and both interactive bamboo benches', () => {
    const map = buildWorldMap();
    const start = map.spots.plaza;

    // Every outdoor door's doorstep (ty + 1) must be reachable from plaza
    for (const [key, door] of Object.entries(map.doors)) {
      const [tx, ty] = key.split(',').map(Number);
      if (ty >= 40) continue; // skip indoor exit doors
      const stepTile: [number, number] = [tx, ty + 1];
      const pathToDoor = findPath(map, start, stepTile);
      expect(pathToDoor?.length ?? 0, `unreachable outdoor door ${door.room} at (${tx},${ty})`).toBeGreaterThan(0);
    }

    // Key outdoor landmarks: pier approach, orchard entrance, shrines, and both bamboo benches
    const benchKeys = Object.entries(map.interact)
      .filter(([, obj]) => obj.type === 'bambooBench')
      .map(([k]) => k.split(',').map(Number) as [number, number]);
    expect(benchKeys.length).toBeGreaterThanOrEqual(2);

    const targets: Array<[string, [number, number]]> = [
      ['pier_approach', [55, 35]],
      ['orchard_entry', [17, 20]],
      ['phosop_shrine', [66, 25]],
      ['siamsi_shrine', [45, 19]],
      ...benchKeys.map(([bx, by], i): [string, [number, number]] => [`bambooBench_${i}`, [bx, by + 1]]),
    ];

    for (const [label, [tx, ty]] of targets) {
      expect(isSolid(map, tx, ty), `${label} approach tile (${tx},${ty}) is solid`).toBe(false);
      const p = findPath(map, start, [tx, ty]);
      expect(p?.length ?? 0, `unreachable ${label} at (${tx},${ty})`).toBeGreaterThan(0);
    }
  });

  it('4. All 9 distinct interiors have unique profiles, reachable shopInspect points, and unblocked NPC work/home BFS aisles', () => {
    const map = buildWorldMap();
    expect(DISTINCT_INTERIOR_ROOMS.length).toBe(9);

    const shopWorkHome: Array<[string, string, string]> = [
      ['shop', 'pha_work', 'pha_home'],
      ['clinic', 'vet_work', 'vet_home'],
      ['smithy', 'smith_work', 'smith_home'],
      ['restaurant', 'cook_work', 'cook_home'],
      ['tent', 'teller_work', 'teller_home'],
      ['hut', 'fisher_work', 'fisher_home'],
      ['carpenter', 'carp_work', 'carp_home'],
      ['rancher', 'rancher_work', 'rancher_home'],
    ];

    for (const [room, workSpot, homeSpot] of shopWorkHome) {
      const rm = map.rooms[room];
      const work = map.spots[workSpot];
      const home = map.spots[homeSpot];
      expect(rm, `missing room ${room}`).toBeTruthy();
      expect(work, `missing spot ${workSpot}`).toBeTruthy();
      expect(home, `missing spot ${homeSpot}`).toBeTruthy();
      // Shopkeepers have distinct work & rest tiles
      expect(work[0] !== home[0] || work[1] !== home[1], `${room} work & home must differ`).toBe(true);

      const exitTile: [number, number] = [rm.x0 + 5, rm.y0 + 8];
      expect(findPath(map, work, exitTile)?.length ?? 0, `${room} NPC trapped at work`).toBeGreaterThan(0);
      expect(findPath(map, home, exitTile)?.length ?? 0, `${room} NPC trapped at home`).toBeGreaterThan(0);
    }

    // Every single one of the 9 profiled rooms has at least one shopInspect tile directly adjacent to player-walkable floor
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
    for (const room of DISTINCT_INTERIOR_ROOMS) {
      const prof = ROOM_PROFILES[room];
      const entries = Object.entries(map.interact).filter(([, obj]) => obj.type === 'shopInspect' && obj.room === room);
      expect(entries.length, `missing shopInspect for ${room}`).toBeGreaterThanOrEqual(1);
      const hasWalkableAdj = entries.some(([ek]) => {
        const [ix, iy] = ek.split(',').map(Number);
        return dirs.some(([dx, dy]) => !isSolid(map, ix + dx, iy + dy) && !map.npcOnly[iy + dy]?.[ix + dx]);
      });
      expect(hasWalkableAdj, `shopInspect for ${room} has no player-walkable adjacent tile`).toBe(true);
      expect(prof.moodAlpha).toBeGreaterThan(0);
    }
  });

  it('5. Phase 4 TH & EN strings have strict parity and zero em-dashes, middots, or emojis', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const inspectTh = TH.inspect.room;
    const inspectEn = EN.inspect.room;
    expect(Object.keys(inspectTh).sort()).toEqual(DISTINCT_INTERIOR_ROOMS.slice().sort());
    expect(Object.keys(inspectEn).sort()).toEqual(DISTINCT_INTERIOR_ROOMS.slice().sort());

    const checkStrings = [
      TH.act.bench_title,
      TH.act.bench_rest,
      TH.act.bench_rested,
      TH.act.bench_fresh,
      TH.save_mgr.reason_pre_v3_migration,
      EN.act.bench_title,
      EN.act.bench_rest,
      EN.act.bench_rested,
      EN.act.bench_fresh,
      EN.save_mgr.reason_pre_v3_migration,
      ...Object.values(inspectTh),
      ...Object.values(inspectEn),
    ];

    for (const str of checkStrings) {
      expect(str.trim().length).toBeGreaterThan(0);
      expect(str).not.toContain('—');
      expect(str).not.toContain('·');
      expect(emojiRe.test(str)).toBe(false);
    }
  });

  it('6. Safe Save Migration v2 -> v3 auto-backs up v2 payload, rescues river-parked bike, and preserves 100% of farm data', () => {
    const base = newGame({ seed: 4242, name: 'Nice', gender: 'm', lang: 'th' });
    base.time.day = 18;
    base.player.money = 9876;
    base.inv.crop_pumpkin = 7;
    base.fields['5,15'] = { watered: true, crop: { type: 'pumpkin', age: 4, ripe: false, harvests: 0 } };
    base.p42.owned.bicycle = true;
    // Simulate legacy v2 save with bicycle parked on tile (52, 17) which is now curved river!
    base.p420.bikeAt = [52 * 16 + 8, 17 * 16 + 14];
    base.p42.furnPos = { 1: { tv: [6, 44] } };

    const v2Json = JSON.stringify({
      app: 'mae-ploy-chicken',
      saveVersion: 2,
      savedAt: '2026-12-20T08:00:00.000Z',
      state: base,
    });

    expect(peekSaveVersion(v2Json)).toBe(2);

    // Pre-migration auto-backup captures untouched v2 JSON once (deduplicated on repeat)
    const bak1 = backupBeforeV3Migration(v2Json, 'local');
    const bak2 = backupBeforeV3Migration(v2Json, 'local');
    expect(bak1).not.toBeNull();
    expect(bak1?.reason).toBe('pre_v3_migration');
    expect(bak1?.source).toBe('local');
    expect(bak2?.id).toBe(bak1?.id);
    expect(listAutoBackups().length).toBe(1);
    expect(peekSaveVersion(readAutoBackupRaw(bak1!.id))).toBe(2);

    // Deserializing v2 succeeds, rescues bike out of curved river, and preserves 100% of state
    const migrated = deserialize(v2Json);
    expect(migrated.player.name).toBe('Nice');
    expect(migrated.player.money).toBe(9876);
    expect(migrated.time.day).toBe(18);
    expect(migrated.inv.crop_pumpkin).toBe(7);
    expect(migrated.fields['5,15']?.crop?.type).toBe('pumpkin');
    expect(migrated.p42.furnPos?.[1]?.tv).toEqual([6, 44]);
    expect(migrated.p420.bikeAt).toEqual([104, 110]);

    // Re-serializing produces saveVersion 3 and does NOT trigger another pre_v3_migration backup
    const v3Json = serialize(migrated);
    expect(peekSaveVersion(v3Json)).toBe(3);
    expect(backupBeforeV3Migration(v3Json, 'local')).toBeNull();

    // Version guards still enforce phase1_save (<2) and newer_version (>3)
    expect(() => deserialize(v2Json.replace('"saveVersion":2', '"saveVersion":1'))).toThrow('phase1_save');
    expect(() => deserialize(v2Json.replace('"saveVersion":2', '"saveVersion":4'))).toThrow('newer_version');
  });
});
