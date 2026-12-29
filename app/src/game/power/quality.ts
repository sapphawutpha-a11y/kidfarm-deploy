/* Browser-Native Adaptive Quality 4-Tier Controller + Thermal Ratchet (Phase 5.2).
 * - Sliding window of 45 frames (avg & P90 delta_ms) + Main-Thread JS work-time monitor.
 * - Warmup 3.0s ignore after boot/scene transition.
 * - Asymmetric hysteresis: downgrade when avg > 39.2ms or P90 > 55ms (at 30 FPS target),
 *   upgrade only when avg < 34.5ms and P90 < 38ms.
 * - Asymmetric cooldown: downgrade every 3s, upgrade after 10s.
 * - Thermal ratchet: maxUpgradesPerSession = 2 to stop warming devices from oscillating upward.
 * - Never resizes WebGL canvas dynamically on tier changes (iOS Safari Jetsam safety!). */

export type QualityTier = 0 | 1 | 2 | 3;
export type QualityPref = 'auto' | 'high' | 'medium' | 'low' | 'saver';

export interface QualityProfile {
  tier: QualityTier;
  name: 'saver' | 'low' | 'medium' | 'high';
  maxDprMobile: number;
  maxDprDesktop: number;
  worldFpsCap: number | null;
  fishingFpsCap: number | null;
  waterLayers: number;
  particleScale: number;
  sunbeams: boolean;
}

export const QUALITY_PROFILES: Readonly<Record<QualityTier, QualityProfile>> = {
  3: {
    tier: 3,
    name: 'high',
    maxDprMobile: 1.5,
    maxDprDesktop: 2.0,
    worldFpsCap: null,
    fishingFpsCap: null,
    waterLayers: 6,
    particleScale: 1.0,
    sunbeams: true,
  },
  2: {
    tier: 2,
    name: 'medium',
    maxDprMobile: 1.25,
    maxDprDesktop: 1.5,
    worldFpsCap: null,
    fishingFpsCap: null,
    waterLayers: 5,
    particleScale: 0.6,
    sunbeams: true,
  },
  1: {
    tier: 1,
    name: 'low',
    maxDprMobile: 1.0,
    maxDprDesktop: 1.25,
    worldFpsCap: 30,
    fishingFpsCap: 30,
    waterLayers: 4,
    particleScale: 0.35,
    sunbeams: false,
  },
  0: {
    tier: 0,
    name: 'saver',
    maxDprMobile: 1.0,
    maxDprDesktop: 1.0,
    worldFpsCap: 30,
    fishingFpsCap: 30,
    waterLayers: 3,
    particleScale: 0.0,
    sunbeams: false,
  },
};

export interface QualitySampleResult {
  changed: boolean;
  tier: QualityTier;
  profile: QualityProfile;
}

const WINDOW_SIZE = 45;
const WARMUP_MS = 3000;
const DOWNGRADE_COOLDOWN_MS = 3000;
const UPGRADE_COOLDOWN_MS = 10000;
const MAX_UPGRADES_PER_SESSION = 2;

export function prefToTier(pref: QualityPref): QualityTier {
  switch (pref) {
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
    case 'saver': return 0;
    default: return 3;
  }
}

export class AdaptiveQualityController {
  public pref: QualityPref = 'auto';
  private tier: QualityTier;
  private readonly initialDprCap: number;
  private samples: number[] = [];
  private bootAtMs = 0;
  private lastChangeAtMs = -Infinity;
  private upgradesThisSession = 0;
  private mainThreadWarn = false;
  private listeners = new Set<(p: QualityProfile) => void>();

  constructor(opts?: { isMobile?: boolean; pref?: QualityPref; initialTier?: QualityTier; nowMs?: number }) {
    const isMobile = opts?.isMobile ?? false;
    this.pref = opts?.pref ?? 'auto';
    // v5.2.10: start both desktop & mobile at Tier 3 (native 60 FPS); degrade gracefully only on real sustained lag
    this.tier = opts?.initialTier ?? (this.pref === 'auto' ? 3 : prefToTier(this.pref));
    const initProfile = QUALITY_PROFILES[this.tier];
    this.initialDprCap = isMobile ? initProfile.maxDprMobile : initProfile.maxDprDesktop;
    this.bootAtMs = opts?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
  }

  /** Initial DPR cap chosen ONCE at boot/scene init — never resize WebGL canvas mid-session on iOS. */
  getInitialDprCap(): number {
    return this.initialDprCap;
  }

  getTier(): QualityTier {
    return this.tier;
  }

  getProfile(): QualityProfile {
    return QUALITY_PROFILES[this.tier];
  }

  isMainThreadStressed(): boolean {
    return this.mainThreadWarn;
  }

  getUpgradesThisSession(): number {
    return this.upgradesThisSession;
  }

  setPref(pref: QualityPref, nowMs?: number): QualityProfile {
    this.pref = pref;
    const prev = this.tier;
    if (pref !== 'auto') {
      this.tier = prefToTier(pref);
    }
    this.samples = [];
    this.lastChangeAtMs = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
    if (this.tier !== prev) this.emit();
    return this.getProfile();
  }

  resetWarmup(nowMs?: number): void {
    this.samples = [];
    this.bootAtMs = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
  }

  onChange(fn: (p: QualityProfile) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const p = this.getProfile();
    for (const fn of this.listeners) fn(p);
  }

  recordFrame(deltaMs: number, mainThreadMs = 0, targetFps = 60, nowMs?: number): QualitySampleResult {
    const now = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
    this.mainThreadWarn = mainThreadMs > 18;

    if (this.pref !== 'auto' || now - this.bootAtMs < WARMUP_MS) {
      return { changed: false, tier: this.tier, profile: this.getProfile() };
    }
    // Never treat intentional 15-20 FPS idle/title power-saving frames as lag.
    if (!Number.isFinite(targetFps) || targetFps < 28) {
      return { changed: false, tier: this.tier, profile: this.getProfile() };
    }
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) {
      return { changed: false, tier: this.tier, profile: this.getProfile() };
    }

    this.samples.push(deltaMs);
    if (this.samples.length > WINDOW_SIZE) this.samples.shift();
    if (this.samples.length < WINDOW_SIZE) {
      return { changed: false, tier: this.tier, profile: this.getProfile() };
    }

    let sum = 0;
    for (let i = 0; i < this.samples.length; i++) sum += this.samples[i];
    const avg = sum / this.samples.length;
    const sorted = this.samples.slice().sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)];

    // Dynamic frame-budget thresholds (tolerant against transient GC/modal bumps).
    // R6B-P3-22 fix: when upgrading from a 30 FPS-capped tier (Tier 1) back to an uncapped 60 FPS tier (Tier 2),
    // require real headroom below 33.3ms (~30 FPS steady state) so 30 FPS devices never ping-pong 30<->60!
    const budgetMs = 1000 / Math.max(28, targetFps);
    const downAvg = budgetMs * 1.4;
    const downP90 = budgetMs * 1.85;
    const nextTier = Math.min(3, this.tier + 1) as QualityTier;
    const crossingTo60 = this.getProfile().worldFpsCap === 30 && QUALITY_PROFILES[nextTier].worldFpsCap === null;
    const upAvg = crossingTo60 ? budgetMs * 0.96 : budgetMs * 1.1;
    const upP90 = crossingTo60 ? budgetMs * 1.02 : budgetMs * 1.25;

    if ((avg > downAvg || p90 > downP90) && this.tier > 0 && now - this.lastChangeAtMs >= DOWNGRADE_COOLDOWN_MS) {
      this.tier = (this.tier - 1) as QualityTier;
      this.lastChangeAtMs = now;
      this.samples = [];
      this.emit();
      return { changed: true, tier: this.tier, profile: this.getProfile() };
    }

    if (
      avg < upAvg &&
      p90 < upP90 &&
      !this.mainThreadWarn &&
      (!crossingTo60 || mainThreadMs <= 10) &&
      this.tier < 3 &&
      this.upgradesThisSession < MAX_UPGRADES_PER_SESSION &&
      now - this.lastChangeAtMs >= UPGRADE_COOLDOWN_MS
    ) {
      this.tier = nextTier;
      this.upgradesThisSession++;
      this.lastChangeAtMs = now;
      this.samples = [];
      this.emit();
      return { changed: true, tier: this.tier, profile: this.getProfile() };
    }

    return { changed: false, tier: this.tier, profile: this.getProfile() };
  }
}
