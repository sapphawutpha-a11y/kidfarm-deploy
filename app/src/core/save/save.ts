/* Save layer (v3 with full backward compatibility for Phase 4.36/5.x v2 saves; prefix 'mae-ploy-chicken-v2:'). */
import type { GameState, SaveEnvelope } from '../types/state';
import { calendar } from '../sim/calendar';
import { spawnForage } from '../sim/farm';
import { migrateState } from '../sim/state';

export const SAVE_PREFIX = 'mae-ploy-chicken-v2:';
export const SAVE_VERSION = 3;

/** Lightweight version check without running full deserialization or state migration. */
export function peekSaveVersion(json: string | null | undefined): number | null {
  if (!json) return null;
  try {
    const obj = JSON.parse(json, (k, v) =>
      k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v
    ) as Partial<SaveEnvelope> | null;
    if (!obj || obj.app !== 'mae-ploy-chicken' || typeof obj.saveVersion !== 'number') return null;
    return Number.isFinite(obj.saveVersion) ? obj.saveVersion : null;
  } catch {
    return null;
  }
}

export interface StorageAdapter {
  load(slot: string): Promise<string | null>;
  save(slot: string, json: string): Promise<void>;
  remove(slot: string): Promise<void>;
}

export const LocalAdapter: StorageAdapter = {
  async load(slot: string) {
    try {
      return globalThis.localStorage.getItem(SAVE_PREFIX + slot);
    } catch {
      return null;
    }
  },
  async save(slot: string, json: string) {
    globalThis.localStorage.setItem(SAVE_PREFIX + slot, json);
  },
  async remove(slot: string) {
    try {
      globalThis.localStorage.removeItem(SAVE_PREFIX + slot);
    } catch {
      /* ignore */
    }
  },
};

export function serialize(state: GameState): string {
  const env: SaveEnvelope = {
    app: 'mae-ploy-chicken',
    saveVersion: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    state,
  };
  return JSON.stringify(env);
}

const REQUIRED_KEYS = [
  'player', 'time', 'weather', 'inv', 'eggs', 'chickens', 'coop', 'fields',
  'stats', 'story', 'npc', 'spirits', 'tools', 'luck', 'mine', 'recipes',
] as const;

export function deserialize(json: string): GameState {
  let obj: Partial<SaveEnvelope> | null = null;
  try {
    obj = JSON.parse(json, (k, v) =>
      k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v
    ) as Partial<SaveEnvelope>;
  } catch {
    throw new Error('bad_json');
  }
  if (
    !obj ||
    obj.app !== 'mae-ploy-chicken' ||
    !obj.state ||
    typeof obj.state !== 'object' ||
    Array.isArray(obj.state)
  ) {
    throw new Error('not_a_save');
  }
  if (typeof obj.saveVersion !== 'number' || !Number.isInteger(obj.saveVersion)) {
    throw new Error('unsupported_version');
  }
  if (obj.saveVersion > SAVE_VERSION) {
    throw new Error('newer_version');
  }
  if (obj.saveVersion < 2) {
    throw new Error('phase1_save');
  }

  const raw = obj.state as unknown as Record<string, unknown>;
  for (const k of REQUIRED_KEYS) {
    if (!(k in raw)) throw new Error(`missing_${k}`);
  }
  if (!Array.isArray(raw.chickens)) throw new Error('bad_chickens');

  const migrated = migrateState(obj.state);
  if (!migrated.forage.length) spawnForage(migrated);
  return migrated;
}

export interface SaveManager {
  adapter: StorageAdapter;
  save(state: GameState, slot?: string): Promise<void>;
  load(slot?: string): Promise<GameState | null>;
  backupCorrupt(slot?: string): Promise<string | null>;
  remove(slot?: string): Promise<void>;
  exportFile(state: GameState): void;
  importFile(file: File): Promise<GameState>;
}

export function createSaveManager(adapter: StorageAdapter = LocalAdapter): SaveManager {
  return {
    adapter,
    async save(state: GameState, slot = 'slot1') {
      await adapter.save(slot, serialize(state));
    },
    async load(slot = 'slot1') {
      const j = await adapter.load(slot);
      return j ? deserialize(j) : null;
    },
    async backupCorrupt(slot = 'slot1') {
      try {
        const raw = await adapter.load(slot);
        if (!raw) return null;
        const backupSlot = `${slot}_corrupt_${Date.now()}`;
        await adapter.save(backupSlot, raw);
        try {
          const corruptKs = Object.keys(globalThis.localStorage)
            .filter(k => k.startsWith(SAVE_PREFIX) && k.includes('_corrupt_'))
            .sort();
          while (corruptKs.length > 2) {
            const oldest = corruptKs.shift();
            if (oldest) globalThis.localStorage.removeItem(oldest);
          }
        } catch {
          /* ignore */
        }
        return backupSlot;
      } catch {
        return null;
      }
    },
    async remove(slot = 'slot1') {
      await adapter.remove(slot);
    },
    exportFile(state: GameState) {
      const blob = new Blob([serialize(state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const cal = calendar(state.time.day);
      link.href = url;
      link.download = `mae-ploy-save_Y${cal.year}_S${cal.season + 1}_D${cal.date}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    importFile(file: File) {
      if (file.size > 2 * 1024 * 1024) return Promise.reject(new Error('too_large'));
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => {
          try {
            resolve(deserialize(String(r.result)));
          } catch (e) {
            reject(e);
          }
        };
        r.onerror = () => reject(new Error('read_failed'));
        r.readAsText(file);
      });
    },
  };
}
