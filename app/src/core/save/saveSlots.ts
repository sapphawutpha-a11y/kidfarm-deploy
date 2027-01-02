/* Independent Local / Cloud Save Slots & 3-Slot Auto-Backup Ring Buffer (Phase 5.2.10).
 * Pure core module (Zero DOM / Zero Phaser).
 *
 * Design invariants:
 * - Local save lives strictly at `${SAVE_PREFIX}slot1`.
 * - Cloud save local cache lives strictly at `${SAVE_PREFIX}cloud_cache:<username>`.
 * - Playing one side NEVER writes to or overwrites the other side.
 * - Any destructive action (new game, cross-copy, import, restore, cloud overwrite)
 *   snapshots the existing target into a 3-entry ring buffer (`backup_history` + `autobak_<id>`).
 */
import type { GameState, SaveEnvelope } from '../types/state';
import { calendar } from '../sim/calendar';
import { peekSaveVersion, SAVE_PREFIX } from './save';

export type SaveMode = 'local' | 'cloud';

export type BackupReason =
  | 'new_game'
  | 'copy_to_cloud'
  | 'copy_to_local'
  | 'import'
  | 'cloud_sync'
  | 'restore'
  | 'pre_v3_migration';

export interface SaveSummary {
  year: number;
  season: number;
  date: number;
  day: number;
  money: number;
  name: string;
  savedAt: string | null;
}

export interface AutoBackupMeta {
  id: string;
  createdAt: string;
  source: SaveMode;
  reason: BackupReason;
  summary: SaveSummary;
}

export const LOCAL_SLOT = 'slot1';
export const BACKUP_HISTORY_KEY = 'backup_history';
export const AUTO_BACKUP_PREFIX = 'autobak_';
export const MAX_AUTO_BACKUPS = 3;

export function cloudCacheSlot(user: string): string {
  return `cloud_cache:${user}`;
}

function safeGet(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(SAVE_PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): boolean {
  try {
    globalThis.localStorage?.setItem(SAVE_PREFIX + key, value);
    return true;
  } catch {
    return false;
  }
}

function safeDel(key: string): void {
  try {
    globalThis.localStorage?.removeItem(SAVE_PREFIX + key);
  } catch {
    /* ignore */
  }
}

export function summarizeState(state: GameState, savedAt?: string | null): SaveSummary {
  const day = Number(state.time?.day ?? 1) || 1;
  const cal = calendar(day);
  return {
    year: cal.year,
    season: cal.season,
    date: cal.date,
    day,
    money: Number(state.player?.money ?? 0) || 0,
    name: String(state.player?.name ?? ''),
    savedAt: savedAt ?? null,
  };
}

/** Lightweight metadata parser: reads SaveEnvelope without running full state migration. */
export function summarizeJson(json: string | null | undefined): SaveSummary | null {
  if (!json) return null;
  try {
    const obj = JSON.parse(json, (k, v) =>
      k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v
    ) as Partial<SaveEnvelope> | null;
    if (!obj || obj.app !== 'mae-ploy-chicken' || !obj.state || typeof obj.state !== 'object') {
      return null;
    }
    const st = obj.state as Partial<GameState>;
    const day = Number(st.time?.day ?? 1) || 1;
    const cal = calendar(day);
    return {
      year: cal.year,
      season: cal.season,
      date: cal.date,
      day,
      money: Number(st.player?.money ?? 0) || 0,
      name: String(st.player?.name ?? ''),
      savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : null,
    };
  } catch {
    return null;
  }
}

export function loadLocalRaw(): string | null {
  return safeGet(LOCAL_SLOT);
}

/** R6B-P2-14 fix: never throw unhandled QuotaExceededError; return boolean so callers can toast cleanly. */
export function saveLocalRaw(json: string): boolean {
  return safeSet(LOCAL_SLOT, json);
}

export function loadCloudCacheRaw(user: string): string | null {
  if (!user) return null;
  return safeGet(cloudCacheSlot(user));
}

/** R6B-P2-14 fix: never throw unhandled QuotaExceededError; return boolean so callers keep syncing to cloud. */
export function saveCloudCacheRaw(user: string, json: string): boolean {
  if (!user) return false;
  return safeSet(cloudCacheSlot(user), json);
}

export function removeCloudCache(user: string): void {
  if (!user) return;
  safeDel(cloudCacheSlot(user));
}

let backupSeq = 0;

function readIndexRaw(): AutoBackupMeta[] {
  const raw = safeGet(BACKUP_HISTORY_KEY);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw, (k, v) =>
      k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v
    ) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: AutoBackupMeta[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Partial<AutoBackupMeta>;
      if (typeof r.id !== 'string' || !r.id || !r.summary || typeof r.summary !== 'object') continue;
      const source: SaveMode = r.source === 'cloud' ? 'cloud' : 'local';
      const reason: BackupReason =
        r.reason === 'new_game' ||
        r.reason === 'copy_to_cloud' ||
        r.reason === 'copy_to_local' ||
        r.reason === 'import' ||
        r.reason === 'cloud_sync' ||
        r.reason === 'restore' ||
        r.reason === 'pre_v3_migration'
          ? r.reason
          : 'new_game';
      out.push({
        id: r.id,
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
        source,
        reason,
        summary: {
          year: Number(r.summary.year ?? 1) || 1,
          season: Number(r.summary.season ?? 0) || 0,
          date: Number(r.summary.date ?? 1) || 1,
          day: Number(r.summary.day ?? 1) || 1,
          money: Number(r.summary.money ?? 0) || 0,
          name: String(r.summary.name ?? ''),
          savedAt: typeof r.summary.savedAt === 'string' ? r.summary.savedAt : null,
        },
      });
    }
    return out;
  } catch {
    return [];
  }
}

function writeIndex(list: AutoBackupMeta[]): void {
  safeSet(BACKUP_HISTORY_KEY, JSON.stringify(list));
}

/**
 * Snapshot a valid serialized save into the 3-slot Auto-Backup ring buffer.
 * Returns the created metadata entry, or null if json is empty/invalid or storage failed.
 * R6B-P2-15 fix: preserves at least 1 valid recent backup under quota pressure and always
 * persists the updated backup_history index so no stale IDs remain if eviction occurred.
 */
export function pushAutoBackup(
  json: string | null | undefined,
  source: SaveMode,
  reason: BackupReason
): AutoBackupMeta | null {
  if (!json) return null;
  const summary = summarizeJson(json);
  if (!summary) return null;

  const list = readIndexRaw();
  const id = `${Date.now()}_${++backupSeq}`;
  const entry: AutoBackupMeta = {
    id,
    createdAt: new Date().toISOString(),
    source,
    reason,
    summary,
  };

  // Write payload first; if storage quota is tight, evict oldest backups while keeping at least 1 valid backup safe.
  let stored = safeSet(AUTO_BACKUP_PREFIX + id, json);
  let evictedAny = false;
  while (!stored && list.length > 1) {
    const evicted = list.pop();
    if (evicted) {
      safeDel(AUTO_BACKUP_PREFIX + evicted.id);
      evictedAny = true;
    }
    stored = safeSet(AUTO_BACKUP_PREFIX + id, json);
  }
  if (!stored && list.length === 1) {
    // Atomic in-place overwrite: if QuotaExceededError fires, the existing valid backup stays intact.
    if (safeSet(AUTO_BACKUP_PREFIX + list[0].id, json)) {
      list[0] = {
        id: list[0].id,
        createdAt: entry.createdAt,
        source,
        reason,
        summary,
      };
      writeIndex(list);
      return list[0];
    }
  }
  if (!stored) {
    if (evictedAny) writeIndex(list);
    return null;
  }

  list.unshift(entry);
  while (list.length > MAX_AUTO_BACKUPS) {
    const old = list.pop();
    if (old) safeDel(AUTO_BACKUP_PREFIX + old.id);
  }
  writeIndex(list);
  return entry;
}

/**
 * Automatically snapshots a legacy saveVersion === 2 payload into backup_history
 * before upgrading it to saveVersion === 3 (deduplicated against identical recent snapshots).
 */
export function backupBeforeV3Migration(
  json: string | null | undefined,
  source: SaveMode
): AutoBackupMeta | null {
  if (!json || peekSaveVersion(json) !== 2) return null;
  const sum = summarizeJson(json);
  if (!sum) return null;
  const existing = listAutoBackups();
  const dup = existing.find(
    b =>
      b.reason === 'pre_v3_migration' &&
      b.source === source &&
      b.summary.day === sum.day &&
      b.summary.money === sum.money &&
      b.summary.name === sum.name
  );
  if (dup) return dup;
  return pushAutoBackup(json, source, 'pre_v3_migration');
}

/** List available Auto-Backups (newest first, max 3). Self-heals missing payload keys. */
export function listAutoBackups(): AutoBackupMeta[] {
  const list = readIndexRaw();
  const valid: AutoBackupMeta[] = [];
  let pruned = false;
  for (const entry of list) {
    if (safeGet(AUTO_BACKUP_PREFIX + entry.id)) {
      valid.push(entry);
    } else {
      pruned = true;
    }
  }
  if (pruned) writeIndex(valid);
  return valid;
}

/** Load raw JSON payload for a specific Auto-Backup entry on demand. */
export function readAutoBackupRaw(id: string): string | null {
  if (!id) return null;
  return safeGet(AUTO_BACKUP_PREFIX + id);
}

export function clearAutoBackups(): void {
  const list = readIndexRaw();
  for (const entry of list) {
    safeDel(AUTO_BACKUP_PREFIX + entry.id);
  }
  safeDel(BACKUP_HISTORY_KEY);
}
