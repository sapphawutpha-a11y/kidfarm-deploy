/* Adaptive FPS & Window Focus/Blur Manager (Phase 5.2).
 * - Mobile/touch caps active FPS at 30 (universal divisor of 60/90/120 Hz) to cut heat & battery.
 * - Desktop runs up to 60 FPS active / 30 FPS idle.
 * - Hidden tabs sleep Phaser's TimeStep (0 FPS) and wake with resetDelta() to avoid dt spikes.
 * - Exposes setMaxFpsOverride() for AdaptiveQualityController and isFishingActive() for FishingScene. */
import type Phaser from 'phaser';

const POWER_KEY = 'mae-ploy-chicken-v2:power';
const RATE: Record<number, number> = {
  60: 1000 / 62,
  30: 1000 / 31.8,
  24: 1000 / 25,
  20: 1000 / 21.2,
  15: 1000 / 16,
};

export interface PowerHost {
  getGame: () => Phaser.Game | null;
  isBusy: () => boolean;
  isTitleVisible: () => boolean;
  isBlockingUI: () => boolean;
  isFishingActive?: () => boolean;
}

export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(pointer: coarse)').matches) return true;
  } catch {
    // ignore
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

interface LoopLike {
  fpsLimit: number;
  _limitRate: number;
  sleeping?: boolean;
  sleep?: () => void;
  wake?: () => void;
  resetDelta?: () => void;
}

export const IDLE_TIMEOUT_MS = 15_000;

export class PowerManager {
  public mode: 'auto' | 'off' = 'auto';
  public focused = true;
  public hidden = false;
  public readonly isMobile: boolean;
  private lastInput: number;
  private current = -1;
  private sleeping = false;
  private maxFpsOverride: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private host: PowerHost | null = null;

  constructor(opts?: { isMobile?: boolean; nowMs?: number }) {
    this.isMobile = opts?.isMobile ?? detectMobileDevice();
    this.lastInput = opts?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
    try {
      const v = localStorage.getItem(POWER_KEY);
      if (v === 'off' || v === 'auto') this.mode = v;
    } catch {
      // ignore
    }
    if (typeof document !== 'undefined') {
      this.hidden = document.hidden;
      document.addEventListener('visibilitychange', this.onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.onBlur);
      window.addEventListener('focus', this.onFocus);
      for (const ev of ['pointerdown', 'touchstart', 'keydown', 'wheel']) {
        document.addEventListener(ev, this.onInput, { capture: true, passive: true });
      }
    }
  }

  private onVisibility = (): void => {
    this.hidden = document.hidden;
    if (!this.hidden) this.lastInput = performance.now();
    this.tick();
  };

  private onBlur = (): void => {
    this.focused = false;
    this.tick();
  };

  private onFocus = (): void => {
    this.focused = true;
    this.lastInput = performance.now();
    this.tick();
  };

  private onInput = (): void => {
    this.lastInput = performance.now();
    if (this.mode !== 'off' && !this.hidden) {
      this.setFps(this.applyCap(60));
    }
  };

  attach(host: PowerHost): void {
    this.host = host;
    this.lastInput = typeof performance !== 'undefined' ? performance.now() : 0;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 500);
    this.tick();
  }

  /** Bug #23 fix: pause clock when tab is hidden, or when window loses focus and pauseOnBlur is true. */
  isPausedByFocus(pauseOnBlur: boolean): boolean {
    return this.hidden || (pauseOnBlur && !this.focused);
  }

  setMode(m: 'auto' | 'off'): void {
    this.mode = m;
    try {
      localStorage.setItem(POWER_KEY, m);
    } catch {
      // ignore
    }
    this.tick();
  }

  /** Adaptive Quality override (e.g. Low/Saver caps FPS to 30). */
  setMaxFpsOverride(cap: number | null): void {
    this.maxFpsOverride = cap && cap > 0 ? cap : null;
    this.tick();
  }

  getMaxFpsOverride(): number | null {
    return this.maxFpsOverride;
  }

  getCurrentFps(): number {
    return this.hidden || this.sleeping ? 0 : this.current;
  }

  isLoopSleeping(): boolean {
    return this.sleeping;
  }

  recentInput(nowMs?: number): boolean {
    const now = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
    return now - this.lastInput < IDLE_TIMEOUT_MS;
  }

  /** Test/activity helper to register user input explicitly. */
  markInput(nowMs?: number): void {
    this.lastInput = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
  }

  private applyCap(target: number): number {
    if (this.maxFpsOverride !== null) return Math.min(target, this.maxFpsOverride);
    return target;
  }

  /** Pure target FPS decision exposed for unit testing.
   * v6.2.0 (R6B-P3-22): Native 60 FPS active; gentle 30 FPS battery saver after 15s of zero input
   * (never throttles FishingScene or active movement/busy state; snaps back to 60 FPS on first input). */
  decide(nowMs?: number): number {
    if (this.hidden) return 0;
    const fishing = !!this.host?.isFishingActive?.();
    if (fishing) return this.applyCap(60);
    if (this.mode === 'off') return this.applyCap(60);
    if (this.host?.isTitleVisible()) return this.applyCap(30);
    if (this.host?.isBlockingUI()) return this.applyCap(30);
    if (!this.host?.isBusy() && !this.recentInput(nowMs)) return this.applyCap(30);
    return this.applyCap(60);
  }

  private setFps(n: number): void {
    const g = this.host?.getGame();
    if (!g?.loop) return;
    const loop = g.loop as unknown as LoopLike;

    if (n <= 0) {
      if (!this.sleeping) {
        this.sleeping = true;
        this.current = 0;
        loop.sleep?.();
      }
      return;
    }

    if (this.sleeping) {
      this.sleeping = false;
      loop.resetDelta?.();
      loop.wake?.();
    }

    if (this.current === n) return;
    this.current = n;
    // v5.2.10 iOS Safari fix: when targeting 60 FPS, disable Phaser's _limitRate timer gate (0)
    // so rAF rides native 60/120Hz vsync cleanly without 2-frame-skip judder!
    if (n >= 60) {
      loop.fpsLimit = 0;
      loop._limitRate = 0;
    } else {
      loop.fpsLimit = n === 30 ? 31 : n;
      loop._limitRate = RATE[n] ?? (1000 / (n + 1.5));
    }
  }

  tick(): void {
    this.setFps(this.decide());
  }

  destroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
      for (const ev of ['pointerdown', 'touchstart', 'keydown', 'wheel']) {
        document.removeEventListener(ev, this.onInput, { capture: true });
      }
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.onBlur);
      window.removeEventListener('focus', this.onFocus);
    }
  }
}
