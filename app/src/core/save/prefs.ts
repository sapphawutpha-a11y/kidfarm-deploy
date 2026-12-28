/* Device-local player preferences stored OUTSIDE the save ('mae-ploy-chicken-v2:prefs'). */
import type { GameState } from '../types/state';

export interface PrefsData {
  music: boolean;
  sfx: boolean;
  toasts: boolean;
  pauseOnBlur: boolean;
  quality?: 'auto' | 'high' | 'medium' | 'low' | 'saver';
  activeSaveMode?: 'local' | 'cloud';
}

const PREFS_KEY = 'mae-ploy-chicken-v2:prefs';
const DEFAULTS: PrefsData = {
  music: true,
  sfx: true,
  toasts: true,
  pauseOnBlur: true,
  quality: 'auto',
  activeSaveMode: 'local',
};

let cache: PrefsData | null = null;

function load(): PrefsData {
  if (cache) return cache;
  let parsed: Partial<PrefsData> = {};
  try {
    const raw = globalThis.localStorage?.getItem(PREFS_KEY);
    if (raw) {
      const obj = JSON.parse(raw, (k, v) =>
        k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v
      ) as unknown;
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const rec = obj as Record<string, unknown>;
        if (typeof rec.music === 'boolean') parsed.music = rec.music;
        if (typeof rec.sfx === 'boolean') parsed.sfx = rec.sfx;
        if (typeof rec.toasts === 'boolean') parsed.toasts = rec.toasts;
        if (typeof rec.pauseOnBlur === 'boolean') parsed.pauseOnBlur = rec.pauseOnBlur;
        if (rec.quality === 'auto' || rec.quality === 'high' || rec.quality === 'medium' || rec.quality === 'low' || rec.quality === 'saver') {
          parsed.quality = rec.quality;
        }
        if (rec.activeSaveMode === 'local' || rec.activeSaveMode === 'cloud') {
          parsed.activeSaveMode = rec.activeSaveMode;
        }
      }
    }
  } catch {
    parsed = {};
  }
  cache = { ...DEFAULTS, ...parsed };
  return cache;
}

function persist(): void {
  try {
    globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify(cache));
  } catch {
    /* ignore quota errors */
  }
}

function exists(): boolean {
  try {
    return globalThis.localStorage?.getItem(PREFS_KEY) != null;
  } catch {
    return false;
  }
}

export const Prefs = {
  get<K extends keyof PrefsData>(key: K): PrefsData[K] {
    return load()[key];
  },
  set<K extends keyof PrefsData>(key: K, value: PrefsData[K]): void {
    load()[key] = value;
    persist();
  },
  all(): PrefsData {
    return { ...load() };
  },
  applyTo(s: GameState | null): void {
    if (!s) return;
    const p = load();
    if (!exists() && s.settings) {
      for (const k of ['music', 'sfx', 'toasts', 'pauseOnBlur'] as const) {
        if (s.settings[k] != null) p[k] = s.settings[k] !== false;
      }
      persist();
    }
    s.settings = {
      ...s.settings,
      music: p.music,
      sfx: p.sfx,
      toasts: p.toasts,
      pauseOnBlur: p.pauseOnBlur,
    };
  },
};
