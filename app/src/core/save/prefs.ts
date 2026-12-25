/* Device-local player preferences stored OUTSIDE the save ('mae-ploy-chicken-v2:prefs'). */
import type { GameState } from '../types/state';

export interface PrefsData {
  music: boolean;
  sfx: boolean;
  toasts: boolean;
  pauseOnBlur: boolean;
  quality?: 'auto' | 'high' | 'medium' | 'low' | 'saver';
}

const PREFS_KEY = 'mae-ploy-chicken-v2:prefs';
const DEFAULTS: PrefsData = {
  music: true,
  sfx: true,
  toasts: true,
  pauseOnBlur: true,
  quality: 'auto',
};

let cache: PrefsData | null = null;

function load(): PrefsData {
  if (cache) return cache;
  let parsed: Partial<PrefsData> = {};
  try {
    const raw = globalThis.localStorage?.getItem(PREFS_KEY);
    if (raw) parsed = JSON.parse(raw) as Partial<PrefsData>;
  } catch {
    parsed = {};
  }
  cache = { ...DEFAULTS, ...(parsed ?? {}) };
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
