import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Cloud,
  CLOUD_SESSION_HINT_KEY,
  deserialize,
  listAutoBackups,
  migrateState,
  newGame,
  pushAutoBackup,
  SAVE_PREFIX,
  saveCloudCacheRaw,
  saveLocalRaw,
  serialize,
} from '../../src/core';
import { cleanupIncubatorDialTextures, INCUBATOR_DIAL_TEX_PREFIX } from '../../src/game/world/incubatorDial';
import { IDLE_TIMEOUT_MS, PowerManager } from '../../src/game/power/power';
import { AdaptiveQualityController } from '../../src/game/power/quality';

function createMemoryStorage(failPredicate?: (k: string, v: string) => boolean) {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      if (failPredicate?.(k, v)) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
  } as unknown as Storage & { map: Map<string, string> };
}

describe('Phase 2 (v6.2.0) — Save/Cloud Hardening, Memory Leaks, FPS Hysteresis & Phase 1 Audit', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Cloud.user = null;
    Cloud.available = false;
    Cloud.pausedByConflict = false;
    Cloud.pausedByTab = false;
    Cloud.pending = null;
    Cloud.busy = false;
    Cloud.onConflict = null;
  });

  it('R6B-P1-01: breaks 409 conflict loop via pausedByConflict and stops auto-requeue until resolved', async () => {
    const fetchMock = vi.fn(async () => ({
      status: 409,
      json: async () => ({ error: 'conflict', rev: 9 }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', createMemoryStorage());

    Cloud.user = 'ploy';
    Cloud.rev = 2;
    Cloud.pausedByConflict = false;
    Cloud.pausedByTab = false;
    let conflicts = 0;
    Cloud.onConflict = () => {
      conflicts++;
      // Even if a listener calls queue() accidentally, pausedByConflict must block re-enqueue!
      Cloud.queue('{"should":"not_loop"}');
    };

    Cloud.queue('{"v":1}');
    await new Promise(r => setTimeout(r, 30));

    expect(conflicts).toBe(1);
    expect(Cloud.pausedByConflict).toBe(true);
    expect(Cloud.pending).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Subsequent routine autosaves stay paused until conflict is explicitly resolved
    Cloud.queue('{"v":2}');
    await new Promise(r => setTimeout(r, 20));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('R1-P2-10: skips GET /api/me on clean guest boot without session hint, and probes when hint is set', async () => {
    const ls = createMemoryStorage();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('location', { protocol: 'https:' });

    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(url);
        if (url.endsWith('/api/health')) return { status: 200, json: async () => ({ ok: true }) };
        if (url.endsWith('/api/me')) return { status: 401, json: async () => ({ error: 'unauth' }) };
        return { status: 404, json: async () => ({}) };
      })
    );

    // Clean boot (no cloud_session_hint): should NOT call /api/me (zero 401 noise!)
    await Cloud.init();
    expect(calls).toEqual(['/api/health']);

    // Returning signed-in user (hint === '1'): probes /api/me and clears stale hint on 401
    ls.setItem(SAVE_PREFIX + CLOUD_SESSION_HINT_KEY, '1');
    calls.length = 0;
    await Cloud.init();
    expect(calls).toEqual(['/api/health', '/api/me']);
    expect(ls.getItem(SAVE_PREFIX + CLOUD_SESSION_HINT_KEY)).toBeNull();
  });

  it('R6B-P2-14 & R6B-P2-15: saveLocalRaw/saveCloudCacheRaw return false on quota full and backup eviction retains >=1 valid backup', () => {
    const validSave1 = serialize(newGame({ name: 'Ploy1', gender: 'f', lang: 'th' }));
    const validSave2 = serialize(newGame({ name: 'Ploy2', gender: 'f', lang: 'th' }));
    const validSave3 = serialize(newGame({ name: 'Ploy3', gender: 'f', lang: 'th' }));

    let blockNewBackups = false;
    const ls = createMemoryStorage(k => {
      if (blockNewBackups && k.includes('autobak_')) return true;
      if (blockNewBackups && (k.endsWith('slot1') || k.includes('cloud_cache:'))) return true;
      return false;
    });
    vi.stubGlobal('localStorage', ls);

    expect(pushAutoBackup(validSave1, 'local', 'new_game')).not.toBeNull();
    expect(pushAutoBackup(validSave2, 'local', 'import')).not.toBeNull();
    expect(listAutoBackups().length).toBe(2);

    // Simulate storage full: saving local/cloud cache returns false without throwing
    blockNewBackups = true;
    expect(saveLocalRaw(validSave3)).toBe(false);
    expect(saveCloudCacheRaw('ploy', validSave3)).toBe(false);

    // Eviction must keep at least 1 valid backup AND persist updated backup_history index
    expect(pushAutoBackup(validSave3, 'local', 'restore')).toBeNull();
    const remaining = listAutoBackups();
    expect(remaining.length).toBe(1);
    expect(remaining[0].summary.name).toBe('Ploy2');
  });

  it('R6B-P1-02, R6B-P1-03, R6B-P2-16, R6B-P2-17, R6B-P2-18 & R6B-P3-20: hardens deserialize & migrateState against malformed saves', () => {
    // R6B-P2-17: non-object or Array state must throw 'not_a_save' (not TypeError)
    expect(() => deserialize(JSON.stringify({ app: 'mae-ploy-chicken', saveVersion: 3, state: 'hello' }))).toThrow('not_a_save');
    expect(() => deserialize(JSON.stringify({ app: 'mae-ploy-chicken', saveVersion: 3, state: 123 }))).toThrow('not_a_save');
    expect(() => deserialize(JSON.stringify({ app: 'mae-ploy-chicken', saveVersion: 3, state: [] }))).toThrow('not_a_save');

    const s = newGame({ name: 'Nice', gender: 'm', lang: 'th' }) as unknown as Record<string, unknown>;
    // R6B-P1-02: non-string p3.deco.id in blocked village tile
    (s.p45 as Record<string, unknown>).villageMigrated = false;
    (s.p3 as Record<string, unknown>).deco = [{ id: 12345, x: 40, y: 11 }, ['nested_arr']];
    // R6B-P1-03: non-array arena.trophies + NaN numbers
    s.arena = { wins: NaN, streak: -5, bestTier: 999, foughtToday: NaN, trophies: 'corrupt' };
    // R6B-P2-16: primitive furnPos[1] & legacy p420.furnPos
    (s.p42 as Record<string, unknown>).furnPos = { 1: 'corrupt_string' };
    (s.p42 as Record<string, unknown>).furnDir = { 1: 42 };
    (s.p420 as Record<string, unknown>).furnPos = { bed: { x: 2, y: 2, dir: 'front' } };
    // R6B-P2-18 & R6B-P3-20: NaN IDs, unclamped chestBase/incubatorSlots, non-string p420.slot, array elements
    s.nextChickenId = NaN;
    s.nextWildId = 0;
    s.nextSpiritId = -3;
    (s.coop as Record<string, unknown>).incubatorSlots = 999;
    (s.p43 as Record<string, unknown>).chestBase = 9999;
    (s.p420 as Record<string, unknown>).slot = 777;
    s.wild = [null, 'bad', [], { id: 12, type: 'berry', x: 5, y: 5, need: 1, got: 0, fav: 'rice' }];
    s.recipes = [null, 42, 'boiled_egg'];
    s.chickens = [[], ...(s.chickens as unknown[])];
    (s.ranch as Record<string, unknown>).animals = [[], { id: 7, kind: 'cow', name: 'Moo', health: 100, aff: 0, ageDays: 1, pregnant: 0 }];

    const clean = migrateState(s as unknown as ReturnType<typeof newGame>);
    expect(Array.isArray(clean.arena.trophies)).toBe(true);
    expect(clean.arena.wins).toBe(0);
    expect(clean.arena.bestTier).toBe(10);
    expect(clean.p42.furnPos?.[1]?.bed).toEqual([2, 2]);
    expect(clean.p42.furnDir?.[1]?.bed).toBe('front');
    expect(clean.nextWildId).toBeGreaterThanOrEqual(13);
    expect(clean.nextChickenId).toBeGreaterThanOrEqual(2);
    expect(clean.nextSpiritId).toBeGreaterThanOrEqual(1);
    expect(clean.coop.incubatorSlots).toBe(8);
    expect(clean.p43.chestBase).toBe(50);
    expect(typeof clean.p420.slot).toBe('string');
    expect(clean.recipes).toEqual(['boiled_egg']);
    expect(clean.wild.length).toBe(1);
    expect(clean.chickens.every(c => !Array.isArray(c))).toBe(true);
    expect(clean.ranch.animals.length).toBe(1);
    expect(clean.ranch.nextId).toBeGreaterThanOrEqual(8);
  });

  it('R6B-P3-21: cleanupIncubatorDialTextures removes stale dial textures while preserving keepKey', () => {
    const keys = new Set([
      'world_entities',
      `${INCUBATOR_DIAL_TEX_PREFIX}1_n_3d`,
      `${INCUBATOR_DIAL_TEX_PREFIX}1_n_2d`,
      `${INCUBATOR_DIAL_TEX_PREFIX}2_ng_1d`,
    ]);
    const fakeScene = {
      textures: {
        getTextureKeys: () => Array.from(keys),
        exists: (k: string) => keys.has(k),
        remove: (k: string) => keys.delete(k),
      },
    } as unknown as import('phaser').Scene;

    const removed1 = cleanupIncubatorDialTextures(fakeScene, `${INCUBATOR_DIAL_TEX_PREFIX}2_ng_1d`);
    expect(removed1).toBe(2);
    expect(keys.has(`${INCUBATOR_DIAL_TEX_PREFIX}2_ng_1d`)).toBe(true);
    expect(keys.has('world_entities')).toBe(true);

    const removedAll = cleanupIncubatorDialTextures(fakeScene);
    expect(removedAll).toBe(1);
    expect(keys.has('world_entities')).toBe(true);
    expect(keys.size).toBe(1);
  });

  it('R6B-P3-22: prevents 30<->60 FPS ping-pong on 30 FPS devices and applies gentle 15s idle battery saver', () => {
    const q = new AdaptiveQualityController({ isMobile: true, pref: 'auto', initialTier: 2, nowMs: 0 });
    // Device running at ~30 FPS (33.3ms/frame) downgrades from Tier 2 (60 target) to Tier 1 (30 cap)
    for (let i = 0; i < 45; i++) q.recordFrame(33.3, 12, 60, 5000);
    expect(q.getTier()).toBe(1);
    expect(q.getProfile().worldFpsCap).toBe(30);

    // Steady ~30 FPS (33.3ms/frame) at Tier 1 MUST NOT bounce back up to Tier 2 (60 FPS)!
    for (let i = 0; i < 45; i++) q.recordFrame(33.3, 12, 30, 20000);
    expect(q.getTier()).toBe(1);

    // Gentle 15s idle battery saver in PowerManager
    expect(IDLE_TIMEOUT_MS).toBe(15_000);
    const pm = new PowerManager({ isMobile: true, nowMs: 0 });
    pm.attach({
      getGame: () => null,
      isBusy: () => false,
      isTitleVisible: () => false,
      isBlockingUI: () => false,
      isFishingActive: () => false,
    });
    pm.markInput(10_000);
    expect(pm.decide(20_000)).toBe(60); // 10s idle -> still 60 FPS
    expect(pm.decide(26_000)).toBe(30); // 16s idle (> 15s) -> drops gently to 30 FPS
    pm.markInput(26_500);
    expect(pm.decide(26_600)).toBe(60); // instant snap back to 60 FPS on input!
    pm.destroy();
  });

  it('R6B-P2-03 & Phase 1 Audit: WorldScene kills dirtFxObjs tweens, Cloud drops dead backupLocal, and FishingScene caches HUD refs', () => {
    const worldSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/world/WorldScene.ts'), 'utf-8');
    expect(worldSrc).toContain('this.tweens.killTweensOf(fx)');

    const fishSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/world/FishingScene.ts'), 'utf-8');
    expect(fishSrc).toContain('this.hudRefs = {');
    expect(fishSrc).toContain('this.hudRefs = null;');
    expect(fishSrc).toContain('if (e.detail === 0)');

    expect('backupLocal' in Cloud).toBe(false);
    expect('pruneBackups' in Cloud).toBe(false);
  });
});
