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

const CLOUD_TIMEOUT_MS = 12000;
export const CLOUD_SESSION_HINT_KEY = 'cloud_session_hint';

async function api(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  signal?: AbortSignal
): Promise<ApiResponse> {
  // R2-P1-06 fix: enforce a 12s timeout so stalled mobile/captive-portal connections never lock Cloud.busy forever!
  const timeoutCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  const onParentAbort = () => timeoutCtrl?.abort();
  if (signal && timeoutCtrl) {
    if (signal.aborted) timeoutCtrl.abort();
    else signal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = timeoutCtrl
    ? setTimeout(() => {
        timedOut = true;
        timeoutCtrl.abort();
      }, CLOUD_TIMEOUT_MS)
    : null;

  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: timeoutCtrl?.signal ?? signal,
    });
  } catch (e) {
    if (timer) clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onParentAbort);
    if (timedOut) return { status: 0, body: { error: 'timeout' } };
    if (e instanceof DOMException && e.name === 'AbortError') {
      return { status: 0, body: { error: 'aborted' } };
    }
    return { status: 0, body: { error: 'network' } };
  }
  if (timer) clearTimeout(timer);
  if (signal) signal.removeEventListener('abort', onParentAbort);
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
  epoch: 0,
  lastSync: null as Date | null,
  busy: false,
  failed: false,
  pausedByTab: false,
  pausedByConflict: false,
  pausedByAuth: false,
  pending: null as string | null,
  activeController: null as AbortController | null,
  retryTimer: null as ReturnType<typeof setTimeout> | null,
  retryCount: 0,
  listenersBound: false,
  onConflict: null as (() => void) | null,
  onSyncError: null as ((err: string) => void) | null,
  onPushSuccess: null as ((json: string, user: string) => void) | null,
  onStorageError: null as ((err: unknown) => void) | null,
  onExternalChange: null as (() => void) | null,

  _clearSyncPipeline(): void {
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
    this.pausedByConflict = false;
    this.pausedByAuth = false;
  },

  bindWindowListeners(): void {
    if (this.listenersBound || typeof globalThis.addEventListener !== 'function') return;
    this.listenersBound = true;
    // R2-P1-08 fix: resume draining pending cloud saves automatically when connectivity returns
    globalThis.addEventListener('online', () => {
      if (this.user && this.pending && !this.busy && !this.pausedByTab && !this.pausedByConflict && !this.pausedByAuth) {
        this.retryCount = 0;
        void this._drain();
      }
    });
    // R2-P1-05 / Phase 5.2.10: detect cross-tab cloud mutations without letting Local (slot1) interfere with Cloud!
    globalThis.addEventListener('storage', (ev: StorageEvent) => {
      if (!ev.key || !ev.key.startsWith(SAVE_PREFIX)) return;
      const suffix = ev.key.slice(SAVE_PREFIX.length);
      if (suffix.startsWith('cloud_cache:') || suffix.startsWith('cloudRev:')) {
        this.pausedByTab = true;
        this.pending = null;
        if (this.retryTimer) {
          clearTimeout(this.retryTimer);
          this.retryTimer = null;
        }
        this.onExternalChange?.();
      }
    });
  },

  clearConflictPause(): void {
    this.pausedByConflict = false;
  },

  async init(forceProbeMe = false): Promise<boolean> {
    this.bindWindowListeners();
    if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return false;
    const h = await api('GET', 'health');
    this.available = h.status === 200 && h.body.ok === true;
    if (!this.available) return false;
    // R1-P2-10 fix: skip unauthenticated GET /api/me on clean boot unless session hint is present
    // (keeps server HTTP 401 security intact while preventing red 401 console errors for guests).
    if (!forceProbeMe && lsGet(CLOUD_SESSION_HINT_KEY) !== '1') {
      return true;
    }
    const me = await api('GET', 'me');
    if (me.status === 200 && me.body.user && typeof me.body.user === 'object') {
      const username = String((me.body.user as Record<string, unknown>).username ?? '');
      if (username) {
        this.user = username;
        this.pausedByAuth = false;
        this.rev = Number(lsGet(`cloudRev:${username}`) ?? 0) || 0;
        lsSet(CLOUD_SESSION_HINT_KEY, '1');
      }
    } else if (me.status === 401 || me.status === 403) {
      lsDel(CLOUD_SESSION_HINT_KEY);
    }
    return true;
  },

  setRev(r: number): void {
    if (typeof r !== 'number' || !Number.isFinite(r) || r < 0) return;
    const clean = Math.floor(r);
    this.rev = clean;
    if (this.user) lsSet(`cloudRev:${this.user}`, String(clean));
  },

  async auth(
    kind: 'login' | 'register',
    username: string,
    password: string,
    turnstileToken?: string
  ): Promise<{ ok: boolean; recoveryCode?: string | null; error?: string }> {
    this._clearSyncPipeline();
    const payload = turnstileToken ? { username, password, turnstileToken } : { username, password };
    const r = await api('POST', kind, payload);
    if ((r.status === 200 || r.status === 201) && r.body.user && typeof r.body.user === 'object') {
      const u = String((r.body.user as Record<string, unknown>).username ?? '');
      this.epoch++;
      this.pausedByTab = false;
      this.pausedByConflict = false;
      this.pausedByAuth = false;
      this.user = u;
      this.rev = Number(lsGet(`cloudRev:${u}`) ?? 0) || 0;
      lsSet(CLOUD_SESSION_HINT_KEY, '1');
      return { ok: true, recoveryCode: (r.body.recoveryCode as string | null) ?? null };
    }
    return { ok: false, error: String(r.body.error ?? 'server') };
  },

  async resetPassword(
    username: string,
    recoveryCode: string,
    newPassword: string
  ): Promise<{ ok: boolean; recoveryCode?: string | null; error?: string }> {
    this._clearSyncPipeline();
    const r = await api('POST', 'reset-password', { username, recoveryCode, newPassword });
    if (r.status === 200 && r.body.user && typeof r.body.user === 'object') {
      const u = String((r.body.user as Record<string, unknown>).username ?? '');
      this.epoch++;
      this.pausedByTab = false;
      this.pausedByConflict = false;
      this.pausedByAuth = false;
      this.user = u;
      this.rev = Number(lsGet(`cloudRev:${u}`) ?? 0) || 0;
      lsSet(CLOUD_SESSION_HINT_KEY, '1');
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
    this.epoch++;
    this.pausedByTab = false;
    this._clearSyncPipeline();
    this.user = null;
    this.rev = 0;
    this.lastSync = null;
    lsDel(CLOUD_SESSION_HINT_KEY);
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
  ): Promise<{ ok: boolean; status?: number; conflict?: boolean; aborted?: boolean; rev?: number; error?: string }> {
    const startEpoch = this.epoch;
    const expectedUser = this.user;
    const r = await api('PUT', 'save', { baseRev: baseRev ?? this.rev, data: json }, signal);
    if (this.epoch !== startEpoch || this.user !== expectedUser) {
      return { ok: false, aborted: true, error: 'aborted' };
    }
    if (r.status === 200) {
      this.pausedByConflict = false;
      this.setRev(Number(r.body.rev ?? 0));
      this.lastSync = new Date();
      if (expectedUser) this.onPushSuccess?.(json, expectedUser);
      return { ok: true, status: 200 };
    }
    if (r.body.error === 'aborted') return { ok: false, aborted: true, error: 'aborted' };
    if (r.status === 409) return { ok: false, status: 409, conflict: true, rev: Number(r.body.rev ?? 0) };
    return { ok: false, status: r.status, error: String(r.body.error ?? 'server') };
  },

  queue(json: string): boolean {
    // R6B-P1-01 / R9-P1-01 / R9B-P2-18 fix: never enqueue auto-sync while paused by conflict, cross-tab edit, or expired auth.
    if (!this.user || this.pausedByTab || this.pausedByConflict || this.pausedByAuth) return false;
    this.pending = json;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.busy) return true;
    void this._drain();
    return true;
  },

  async _drain(): Promise<void> {
    if (this.busy || this.pausedByTab || this.pausedByConflict || this.pausedByAuth) return;
    this.busy = true;
    while (this.pending && this.user && !this.pausedByTab && !this.pausedByConflict && !this.pausedByAuth) {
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
        // R6B-P1-01 fix: pause auto-sync until user resolves the conflict in Save Manager
        this.pausedByConflict = true;
        this.pending = null;
        this.retryCount = 0;
        if (this.onConflict) this.onConflict();
        break;
      }
      if (!r.ok) {
        const st = r.status ?? 0;
        // R2-P1-08 fix: NEVER retry permanent 4xx errors (400/401/403/413); only retry network/timeout/408/429/5xx!
        const nonTransient4xx = st >= 400 && st < 500 && st !== 408 && st !== 429;
        this.failed = true;
        if (nonTransient4xx) {
          this.pending = null;
          this.retryCount = 0;
          if (st === 401) {
            this.pausedByAuth = true;
            lsDel(CLOUD_SESSION_HINT_KEY);
          }
          this.onSyncError?.(st === 401 ? 'auth_expired' : (r.error ?? `http_${st}`));
          break;
        }
        // Preserve failed snapshot for next retry unless superseded by a newer queued snapshot
        if (this.pending === null) this.pending = j;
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

  clearRev(): void {
    if (this.user) lsDel(`cloudRev:${this.user}`);
  },
};
