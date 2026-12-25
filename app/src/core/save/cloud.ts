/* Optional account & cloud save client talking to Cloudflare Pages Functions (/api/*).
 * Preserves localStorage backup rules and optimistic concurrency (rev). */
import { SAVE_PREFIX } from './save';

interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}

function lsGet(k: string): string | null {
  try {
    return globalThis.localStorage?.getItem(SAVE_PREFIX + k) ?? null;
  } catch {
    return null;
  }
}

function lsSet(k: string, v: string): boolean {
  try {
    globalThis.localStorage?.setItem(SAVE_PREFIX + k, v);
    return true;
  } catch (e) {
    if (Cloud.onStorageError) Cloud.onStorageError(e);
    return false;
  }
}

function lsDel(k: string): void {
  try {
    globalThis.localStorage?.removeItem(SAVE_PREFIX + k);
  } catch {
    /* ignore */
  }
}

async function api(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  signal?: AbortSignal
): Promise<ApiResponse> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      return { status: 0, body: { error: 'aborted' } };
    }
    return { status: 0, body: { error: 'network' } };
  }
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = { error: 'server' };
  }
  return { status: res.status, body: data };
}

export const Cloud = {
  available: false,
  user: null as string | null,
  rev: 0,
  lastSync: null as Date | null,
  busy: false,
  failed: false,
  pending: null as string | null,
  activeController: null as AbortController | null,
  retryTimer: null as ReturnType<typeof setTimeout> | null,
  retryCount: 0,
  onConflict: null as (() => void) | null,
  onSyncError: null as ((err: string) => void) | null,
  onStorageError: null as ((err: unknown) => void) | null,

  async init(): Promise<boolean> {
    if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return false;
    const h = await api('GET', 'health');
    this.available = h.status === 200 && h.body.ok === true;
    if (!this.available) return false;
    const me = await api('GET', 'me');
    if (me.status === 200 && me.body.user && typeof me.body.user === 'object') {
      const username = String((me.body.user as Record<string, unknown>).username ?? '');
      if (username) {
        this.user = username;
        this.rev = Number(lsGet(`cloudRev:${username}`) ?? 0) || 0;
      }
    }
    return true;
  },

  setRev(r: number): void {
    this.rev = r;
    if (this.user) lsSet(`cloudRev:${this.user}`, String(r));
  },

  async auth(
    kind: 'login' | 'register',
    username: string,
    password: string,
    turnstileToken?: string
  ): Promise<{ ok: boolean; recoveryCode?: string | null; error?: string }> {
    const payload = turnstileToken ? { username, password, turnstileToken } : { username, password };
    const r = await api('POST', kind, payload);
    if ((r.status === 200 || r.status === 201) && r.body.user && typeof r.body.user === 'object') {
      const u = String((r.body.user as Record<string, unknown>).username ?? '');
      this.user = u;
      this.rev = Number(lsGet(`cloudRev:${u}`) ?? 0) || 0;
      return { ok: true, recoveryCode: (r.body.recoveryCode as string | null) ?? null };
    }
    return { ok: false, error: String(r.body.error ?? 'server') };
  },

  async resetPassword(
    username: string,
    recoveryCode: string,
    newPassword: string
  ): Promise<{ ok: boolean; recoveryCode?: string | null; error?: string }> {
    const r = await api('POST', 'reset-password', { username, recoveryCode, newPassword });
    if (r.status === 200 && r.body.user && typeof r.body.user === 'object') {
      const u = String((r.body.user as Record<string, unknown>).username ?? '');
      this.user = u;
      this.rev = Number(lsGet(`cloudRev:${u}`) ?? 0) || 0;
      return { ok: true, recoveryCode: (r.body.recoveryCode as string | null) ?? null };
    }
    return { ok: false, error: String(r.body.error ?? 'server') };
  },

  async regenRecoveryCode(): Promise<{ ok: boolean; recoveryCode?: string; error?: string }> {
    const r = await api('POST', 'recovery-code', {});
    if (r.status === 200) return { ok: true, recoveryCode: String(r.body.recoveryCode ?? '') };
    return { ok: false, error: String(r.body.error ?? 'server') };
  },

  async logout(): Promise<void> {
    if (this.activeController) {
      this.activeController.abort();
      this.activeController = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.retryCount = 0;
    this.pending = null;
    this.busy = false;
    this.failed = false;
    this.user = null;
    this.rev = 0;
    this.lastSync = null;
    await api('POST', 'logout', {});
  },

  async pull(): Promise<{ ok: boolean; rev?: number; data?: string | null; updatedAt?: string; error?: string }> {
    const r = await api('GET', 'save');
    if (r.status !== 200) return { ok: false, error: String(r.body.error ?? 'server') };
    return {
      ok: true,
      rev: Number(r.body.rev ?? 0),
      data: (r.body.data as string | null) ?? null,
      updatedAt: r.body.updatedAt ? String(r.body.updatedAt) : undefined,
    };
  },

  async push(
    json: string,
    baseRev?: number,
    signal?: AbortSignal
  ): Promise<{ ok: boolean; conflict?: boolean; aborted?: boolean; rev?: number; error?: string }> {
    const r = await api('PUT', 'save', { baseRev: baseRev ?? this.rev, data: json }, signal);
    if (r.status === 200) {
      this.setRev(Number(r.body.rev ?? 0));
      this.lastSync = new Date();
      return { ok: true };
    }
    if (r.body.error === 'aborted') return { ok: false, aborted: true, error: 'aborted' };
    if (r.status === 409) return { ok: false, conflict: true, rev: Number(r.body.rev ?? 0) };
    return { ok: false, error: String(r.body.error ?? 'server') };
  },

  queue(json: string): void {
    if (!this.user) return;
    this.pending = json;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.retryCount = 0;
    if (this.busy) return;
    void this._drain();
  },

  async _drain(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    while (this.pending && this.user) {
      const j = this.pending;
      this.pending = null;
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this.activeController = ctrl;
      const r = await this.push(j, undefined, ctrl?.signal);
      if (this.activeController === ctrl) this.activeController = null;
      if (r.aborted || !this.user) {
        break;
      }
      if (r.conflict) {
        this.pending = null;
        this.retryCount = 0;
        if (this.onConflict) this.onConflict();
        break;
      }
      if (!r.ok) {
        // Preserve failed snapshot for next retry unless superseded by a newer queued snapshot
        if (this.pending === null) this.pending = j;
        this.failed = true;
        if (this.retryCount < 4) {
          this.retryCount++;
          const delay = 2000 * Math.pow(2, this.retryCount - 1);
          if (this.retryTimer) clearTimeout(this.retryTimer);
          this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            void this._drain();
          }, delay);
        } else {
          this.onSyncError?.(r.error ?? 'sync_failed');
        }
        break;
      }
      this.failed = false;
      this.retryCount = 0;
    }
    this.busy = false;
  },

  backupLocal(json: string, tag = 'auto'): void {
    lsSet(`backup_${tag}_${Date.now()}`, json);
    this.pruneBackups();
  },

  pruneBackups(): void {
    try {
      const allKeys = Object.keys(globalThis.localStorage);
      const keys = allKeys
        .filter(k => k.startsWith(`${SAVE_PREFIX}backup_`))
        .sort();
      while (keys.length > 5) {
        const k = keys.shift();
        if (k) globalThis.localStorage.removeItem(k);
      }
      const corruptKeys = allKeys
        .filter(k => k.startsWith(SAVE_PREFIX) && k.includes('_corrupt_'))
        .sort();
      while (corruptKeys.length > 2) {
        const k = corruptKeys.shift();
        if (k) globalThis.localStorage.removeItem(k);
      }
    } catch {
      /* ignore */
    }
  },

  clearRev(): void {
    if (this.user) lsDel(`cloudRev:${this.user}`);
  },
};
