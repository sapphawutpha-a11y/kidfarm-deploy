/* Thai Cozy Procedural WebAudio Engine (Phase 5.3.0).
 * - 100% Pure Synth & Filtered-Noise Foley WebAudio (~0 MB decoded PCM asset RAM).
 * - Warm master low-pass filtering, per-cue pitch jitter (decoupled from sim RNG), combo pitch climbing.
 * - Surface-aware footsteps (grass, stone, wood, bridge, sand).
 * - Thai-inspired procedural BGM (soft Khlui melody, soft-mallet Ranat Ek / Khim accents, harmony, silence gaps).
 * - Subtle time-of-day rural ambient soundscape + smooth Audio Ducking during dialogue.
 * - Hardened for iOS Safari: 'interrupted' recovery, visibilitychange suspend/resume, audioSession playback. */

export type FootstepSurface = 'grass' | 'stone' | 'wood' | 'bridge' | 'sand';

interface TrackDef {
  bpm: number;
  mel: number[];
  harmony: number[];
  bass: number[];
  ching?: boolean;
  /** Number of 8th-note steps of quiet breathing room inserted after 2 loops. */
  restSteps: number;
}

const TRACKS: Record<'day' | 'night' | 'mine' | 'shop', TrackDef> = {
  day: {
    bpm: 108,
    mel: [72, 0, 76, 79, 81, 79, 76, 0, 74, 0, 76, 74, 72, 0, 69, 0, 72, 0, 76, 79, 84, 81, 79, 0, 77, 76, 74, 72, 74, 0, 0, 0],
    harmony: [64, 0, 0, 0, 69, 0, 0, 0, 65, 0, 0, 0, 64, 0, 0, 0, 64, 0, 0, 0, 72, 0, 0, 0, 69, 0, 0, 0, 67, 0, 0, 0],
    bass: [48, 0, 55, 0, 53, 0, 55, 0, 50, 0, 57, 0, 53, 0, 55, 0],
    ching: true,
    restSteps: 12,
  },
  night: {
    bpm: 78,
    mel: [69, 0, 72, 0, 76, 0, 74, 72, 71, 0, 67, 0, 69, 0, 0, 0, 72, 0, 74, 0, 76, 0, 79, 76, 74, 0, 72, 0, 71, 0, 0, 0],
    harmony: [60, 0, 0, 0, 64, 0, 0, 0, 62, 0, 0, 0, 60, 0, 0, 0, 64, 0, 0, 0, 67, 0, 0, 0, 65, 0, 0, 0, 62, 0, 0, 0],
    bass: [45, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0, 40, 0, 0, 0],
    ching: false,
    restSteps: 16,
  },
  mine: {
    bpm: 88,
    mel: [64, 0, 0, 67, 0, 0, 69, 0, 67, 0, 64, 0, 62, 0, 0, 0, 60, 0, 0, 62, 0, 0, 64, 0, 67, 0, 64, 0, 0, 0, 0, 0],
    harmony: [55, 0, 0, 0, 0, 0, 60, 0, 0, 0, 57, 0, 0, 0, 0, 0, 52, 0, 0, 0, 0, 0, 55, 0, 0, 0, 52, 0, 0, 0, 0, 0],
    bass: [40, 0, 0, 0, 43, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0],
    ching: false,
    restSteps: 14,
  },
  shop: {
    bpm: 120,
    mel: [76, 79, 81, 0, 79, 76, 74, 0, 76, 79, 84, 0, 83, 81, 79, 0, 77, 81, 84, 0, 81, 77, 76, 0, 74, 76, 79, 0, 72, 0, 0, 0],
    harmony: [67, 0, 0, 0, 64, 0, 0, 0, 67, 0, 0, 0, 71, 0, 0, 0, 69, 0, 0, 0, 65, 0, 0, 0, 67, 0, 0, 0, 64, 0, 0, 0],
    bass: [53, 0, 60, 0, 52, 0, 60, 0, 50, 0, 57, 0, 55, 0, 59, 0],
    ching: true,
    restSteps: 8,
  },
};

export type BgmTrack = keyof typeof TRACKS;

export const MAX_ACTIVE_VOICES = 12;
export const SFX_LOWPASS_HZ = 2800;
export const MUSIC_LOWPASS_HZ = 3400;
export const MUSIC_VOL_NORMAL = 0.18;
export const MUSIC_VOL_DUCKED = 0.065;

const midiToHz = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

/** Pure pitch-jitter multiplier (default ±5.5%), decoupled from deterministic simulation RNG. */
export function pitchJitter(spread = 0.055, rng: () => number = Math.random): number {
  return 1 + (rng() * 2 - 1) * spread;
}

const SILENT_WAV_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

interface SeaNodes {
  src: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  gain: GainNode;
}

export interface SfxOptions {
  /** Semitone combo climb for consecutive pickups/harvests (clamped 0..8). */
  combo?: number;
  /** Disable random pitch jitter for fixed-pitch melodic cues. */
  jitter?: boolean;
}

export interface AmbientContext {
  room: string;
  hour: number;
  weather: string;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private mediaEl: HTMLAudioElement | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxFilter: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private seaNodes: SeaNodes | null = null;
  private seaWantOn = false;
  private musicOn = true;
  private sfxOn = true;
  private ducked = false;
  private primed = false;
  private pausedByHide = false;
  private activeVoices = 0;
  private bgmTrack: BgmTrack | null = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private ambientTimer: ReturnType<typeof setInterval> | null = null;
  private ambientCtx: AmbientContext = { room: 'house', hour: 8, weather: 'sun' };
  private nextNoteTime = 0;
  private stepIdx = 0;
  private lastStep = 0;
  private boundCleanup: Array<() => void> = [];

  constructor() {
    if (typeof document !== 'undefined') {
      const evs = ['touchstart', 'touchend', 'pointerup', 'click', 'keydown'] as const;
      const onGesture = () => {
        const st = this.ctx?.state as string | undefined;
        if (st === 'running' && this.primed && (!this.mediaEl || !this.mediaEl.paused)) return;
        this.unlock();
      };
      const onVis = () => {
        if (document.hidden) this.pause(true);
        else {
          const st = this.ctx?.state as string | undefined;
          if (st && st !== 'running') this.primed = false;
          this.pause(false);
        }
      };
      const onPageHide = () => {
        this.unmountSeaNodes();
        this.pause(true);
      };
      for (const ev of evs) {
        document.addEventListener(ev, onGesture, { capture: true, passive: true });
        this.boundCleanup.push(() => document.removeEventListener(ev, onGesture, { capture: true }));
      }
      document.addEventListener('visibilitychange', onVis);
      this.boundCleanup.push(() => document.removeEventListener('visibilitychange', onVis));
      if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', onPageHide);
        this.boundCleanup.push(() => window.removeEventListener('pagehide', onPageHide));
      }
    }
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    if (typeof window === 'undefined') return false;
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const AC = w.AudioContext ?? w.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.ctx.onstatechange = () => {
      const st = this.ctx?.state as string | undefined;
      if (st === 'interrupted' || st === 'suspended') {
        this.primed = false;
      } else if (st === 'running' && this.seaWantOn && !this.seaNodes && this.sfxOn) {
        this.mountSeaNodes();
      }
    };
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.72;
    this.master.connect(this.ctx.destination);

    // Warm low-pass filter on music bus
    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = MUSIC_LOWPASS_HZ;
    this.musicFilter.Q.value = 0.5;
    this.musicFilter.connect(this.master);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.targetMusicGain();
    this.musicGain.connect(this.musicFilter);

    // Warm low-pass filter on SFX bus to smooth harsh digital edges
    this.sfxFilter = this.ctx.createBiquadFilter();
    this.sfxFilter.type = 'lowpass';
    this.sfxFilter.frequency.value = SFX_LOWPASS_HZ;
    this.sfxFilter.Q.value = 0.7;
    this.sfxFilter.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxOn ? 0.52 : 0;
    this.sfxGain.connect(this.sfxFilter);
    return true;
  }

  private targetMusicGain(): number {
    if (!this.musicOn) return 0;
    return this.ducked ? MUSIC_VOL_DUCKED : MUSIC_VOL_NORMAL;
  }

  /** Lazily create one shared 1.5s pink-tinted noise buffer (~96 KB @ 16 kHz) for all Foley SFX. */
  private getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuf) return this.noiseBuf;
    try {
      const sr = 16000;
      const len = Math.floor(sr * 1.5);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + w * 0.14;
        b1 = 0.85 * b1 + w * 0.22;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + w * 0.35) * 0.7));
      }
      this.noiseBuf = buf;
      return buf;
    } catch {
      return null;
    }
  }

  unlock(): void {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav?.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // ignore unsupported browsers
    }
    if (!this.mediaEl && typeof Audio !== 'undefined') {
      try {
        const el = new Audio(SILENT_WAV_URI);
        el.loop = true;
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        try {
          el.volume = 0.001;
        } catch {
          // iOS Safari treats HTMLMediaElement.volume as read-only
        }
        this.mediaEl = el;
      } catch {
        // ignore
      }
    }
    if (this.mediaEl && this.mediaEl.paused && (this.musicOn || this.sfxOn)) {
      this.mediaEl.play().catch(() => null);
    }

    if (!this.ensure() || !this.ctx) return;
    const st = this.ctx.state as string;
    if (st === 'interrupted') {
      this.primed = false;
    }
    if (st !== 'running') {
      this.ctx.resume().catch(() => null);
    }
    if (!this.primed) {
      try {
        const b = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = b;
        src.connect(this.ctx.destination);
        src.onended = () => {
          try { src.disconnect(); } catch { /* ignore */ }
        };
        src.start(0);
        this.primed = true;
      } catch {
        // ignore
      }
    }
    if (this.seaWantOn && !this.seaNodes && this.sfxOn) {
      this.mountSeaNodes();
    }
  }

  state(): string {
    return this.ctx ? this.ctx.state : 'none';
  }

  getActiveVoiceCount(): number {
    return this.activeVoices;
  }

  isSeaAmbianceActive(): boolean {
    return this.seaWantOn;
  }

  isDucked(): boolean {
    return this.ducked;
  }

  /** Smoothly lower BGM during dialogue/important moments and restore afterward. */
  setDucking(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    try {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(this.targetMusicGain(), now + 0.18);
    } catch {
      this.musicGain.gain.value = this.targetMusicGain();
    }
  }

  /** Update rural ambient context (room/hour/weather) for subtle time-of-day soundscapes. */
  setAmbientContext(ctx: AmbientContext): void {
    this.ambientCtx = ctx;
    if (!this.ambientTimer && typeof setInterval !== 'undefined') {
      this.ambientTimer = setInterval(() => this.tickAmbient(), 4200);
    }
  }

  private tickAmbient(): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running' || this.pausedByHide) return;
    if (this.seaWantOn || this.ambientCtx.room !== 'out') return;
    if (this.activeVoices >= MAX_ACTIVE_VOICES - 2) return;
    const t = this.ctx.currentTime;
    const { hour, weather } = this.ambientCtx;

    // Gentle rainfall whisper when raining outdoors
    if (weather === 'rain' || weather === 'storm') {
      this.noiseBurst(t, 0.9, 'bandpass', 1400, 1100, 0.035, 0.7);
      return;
    }
    // Morning birds (06:00–11:59)
    if (hour >= 6 && hour < 12) {
      if (Math.random() < 0.55) {
        const base = 1850 * pitchJitter(0.12);
        this.tone(base, t, 0.075, 'sine', this.sfxGain, 0.035, base * 1.24, 0.012);
        this.tone(base * 1.18, t + 0.095, 0.09, 'sine', this.sfxGain, 0.03, base * 0.96, 0.012);
      }
      return;
    }
    // Afternoon soft rural breeze / distant cicada shimmer (12:00–17:59)
    if (hour >= 12 && hour < 18) {
      if (Math.random() < 0.45) {
        this.noiseBurst(t, 0.65, 'bandpass', 900, 620, 0.022, 1.4);
      }
      return;
    }
    // Evening / night crickets (18:00+)
    if (hour >= 18 && Math.random() < 0.6) {
      const f = 2650 * pitchJitter(0.05);
      this.tone(f, t, 0.04, 'sine', this.sfxGain, 0.022, f * 1.03, 0.008);
      this.tone(f, t + 0.07, 0.04, 'sine', this.sfxGain, 0.02, f * 0.98, 0.008);
    }
  }

  private tone(
    freq: number,
    t: number,
    dur: number,
    type: OscillatorType,
    gainNode: GainNode | null,
    vol: number,
    slideTo?: number,
    attack = 0.01
  ): void {
    if (!this.ctx || !gainNode || this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    this.activeVoices++;
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const atk = Math.min(attack, dur * 0.45);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(gainNode);
    o.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        o.disconnect();
        g.disconnect();
      } catch {
        // ignore already-disconnected nodes
      }
    };
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Filtered-noise burst for organic Foley (soil, splash, wood, footsteps, rain) with 0 extra PCM assets. */
  private noiseBurst(
    t: number,
    dur: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    vol: number,
    q = 1.2
  ): void {
    if (!this.ctx || !this.sfxGain || this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const buf = this.getNoiseBuffer();
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    }
    filter.Q.value = q;
    const g = this.ctx.createGain();
    const atk = Math.min(0.01, dur * 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    this.activeVoices++;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        src.disconnect();
        filter.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
    const maxOffset = Math.max(0, buf.duration - dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(t, offset, dur + 0.02);
  }

  sfx(name: string, opts?: SfxOptions): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const g = this.sfxGain;
    const comboMult = opts?.combo ? Math.pow(2, Math.min(8, Math.max(0, opts.combo)) / 12) : 1;
    const jit = opts?.jitter === false ? 1 : pitchJitter(0.055);
    const p = jit * comboMult;

    switch (name) {
      case 'action':
        this.tone(midiToHz(72) * p, t, 0.065, 'triangle', g, 0.22, midiToHz(74) * p, 0.008);
        break;
      case 'till':
        // Earthy soil scoop: low-pass noise + warm low thump
        this.noiseBurst(t, 0.09, 'lowpass', 580 * jit, 170 * jit, 0.24, 0.9);
        this.tone(132 * jit, t, 0.08, 'sine', g, 0.22, 68 * jit, 0.006);
        break;
      case 'water':
        // Gentle watering sprinkle: filtered bandpass noise + soft water drop
        this.noiseBurst(t, 0.14, 'bandpass', 2100 * jit, 1250 * jit, 0.14, 1.4);
        this.tone(midiToHz(82) * jit, t + 0.02, 0.1, 'sine', g, 0.14, midiToHz(75) * jit, 0.01);
        break;
      case 'egg':
        // Warm wooden-bell / khim pop
        this.tone(midiToHz(79) * p, t, 0.08, 'triangle', g, 0.2, undefined, 0.006);
        this.tone(midiToHz(86) * p, t + 0.065, 0.12, 'sine', g, 0.18, undefined, 0.008);
        break;
      case 'cluck':
        // Soft cheerful chirp (triangle + sine, no harsh square)
        this.tone(midiToHz(76) * jit, t, 0.055, 'triangle', g, 0.18, midiToHz(82) * jit, 0.008);
        this.tone(midiToHz(78) * jit, t + 0.075, 0.065, 'sine', g, 0.16, midiToHz(84) * jit, 0.008);
        break;
      case 'coin':
        // Bright warm chiming pair (sine + soft triangle overtone)
        this.tone(midiToHz(84) * p, t, 0.07, 'sine', g, 0.2, undefined, 0.005);
        this.tone(midiToHz(91) * p, t + 0.055, 0.18, 'triangle', g, 0.18, undefined, 0.006);
        break;
      case 'error':
        this.tone(170 * jit, t, 0.13, 'triangle', g, 0.18, 120 * jit, 0.008);
        break;
      case 'door':
        // Wooden door latch + soft slide
        this.noiseBurst(t, 0.06, 'bandpass', 780 * jit, 420 * jit, 0.14, 1.6);
        this.tone(midiToHz(58) * jit, t, 0.1, 'triangle', g, 0.22, midiToHz(64) * jit, 0.01);
        break;
      case 'hatch':
        [72, 76, 79, 84].forEach((n, i) => {
          this.tone(midiToHz(n), t + i * 0.095, 0.18, 'triangle', g, 0.2, undefined, 0.008);
          this.tone(midiToHz(n + 12), t + i * 0.095, 0.12, 'sine', g, 0.07, undefined, 0.008);
        });
        break;
      case 'sleep':
        [79, 76, 72, 67].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.19, 0.34, 'sine', g, 0.22, undefined, 0.025));
        break;
      case 'whistle':
        this.tone(midiToHz(86) * jit, t, 0.11, 'sine', g, 0.2, midiToHz(92) * jit, 0.015);
        this.tone(midiToHz(92) * jit, t + 0.11, 0.17, 'sine', g, 0.18, midiToHz(89) * jit, 0.015);
        break;
      case 'throw':
        this.noiseBurst(t, 0.09, 'bandpass', 950 * jit, 1600 * jit, 0.12, 1.3);
        this.tone(midiToHz(74) * jit, t, 0.13, 'triangle', g, 0.18, midiToHz(84) * jit, 0.01);
        break;
      case 'splash':
        // Realistic water splash: filtered noise burst sweeping downward + water plop
        this.noiseBurst(t, 0.24, 'bandpass', 1750 * jit, 420 * jit, 0.26, 0.9);
        this.tone(540 * jit, t + 0.02, 0.12, 'sine', g, 0.15, 240 * jit, 0.008);
        break;
      case 'pick':
      case 'chop':
        // Crisp wood/rock impact: filtered noise + resonant knock
        this.noiseBurst(t, 0.065, 'bandpass', 1200 * jit, 480 * jit, 0.24, 1.5);
        this.tone(240 * jit, t, 0.06, 'triangle', g, 0.22, 125 * jit, 0.005);
        break;
      case 'bomb':
        // R6B-P3-03: Warm synthesized mine blast (sub-bass thump + filtered rumble + pebble crackle, 0 MB PCM RAM)
        this.tone(118 * jit, t, 0.34, 'sine', g, 0.34, 34 * jit, 0.008);
        this.tone(76 * jit, t + 0.015, 0.28, 'triangle', g, 0.22, 28 * jit, 0.01);
        this.noiseBurst(t, 0.36, 'lowpass', 960 * jit, 180 * jit, 0.32, 0.85);
        this.noiseBurst(t + 0.06, 0.18, 'bandpass', 1700 * jit, 620 * jit, 0.14, 1.3);
        break;
      case 'cook':
        this.noiseBurst(t, 0.16, 'bandpass', 2400 * jit, 1800 * jit, 0.08, 1.1);
        [67, 71, 74, 79].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.075, 0.14, 'triangle', g, 0.2, undefined, 0.008));
        break;
      case 'win':
        [72, 76, 79, 84, 79, 84].forEach((n, i) => {
          this.tone(midiToHz(n), t + i * 0.11, 0.22, 'triangle', g, 0.22, undefined, 0.01);
          this.tone(midiToHz(n + 12), t + i * 0.11, 0.14, 'sine', g, 0.08, undefined, 0.01);
        });
        break;
      case 'cast':
        this.noiseBurst(t, 0.16, 'bandpass', 700 * jit, 1900 * jit, 0.14, 1.4);
        this.tone(midiToHz(64) * jit, t, 0.2, 'triangle', g, 0.16, midiToHz(84) * jit, 0.012);
        break;
      case 'bite':
        this.noiseBurst(t, 0.1, 'bandpass', 1500 * jit, 600 * jit, 0.2, 1.1);
        this.tone(midiToHz(84) * jit, t, 0.065, 'triangle', g, 0.24, midiToHz(92) * jit, 0.005);
        this.tone(midiToHz(91) * jit, t + 0.07, 0.11, 'sine', g, 0.2, undefined, 0.006);
        break;
      case 'reel_tick':
        this.noiseBurst(t, 0.022, 'bandpass', 2200 * jit, 1600 * jit, 0.08, 2.2);
        this.tone(480 * jit, t, 0.025, 'triangle', g, 0.09, 320 * jit, 0.004);
        break;
      case 'fish_jump':
        this.noiseBurst(t, 0.24, 'bandpass', 1600 * jit, 520 * jit, 0.22, 0.9);
        this.tone(240 * jit, t, 0.16, 'sine', g, 0.18, 580 * jit, 0.01);
        break;
      case 'tension_warn':
        this.tone(660 * jit, t, 0.08, 'triangle', g, 0.13, 730 * jit, 0.006);
        break;
      case 'spirit_skill':
        [72, 76, 79, 88].forEach((n, i) => {
          this.tone(midiToHz(n), t + i * 0.055, 0.2, 'sine', g, 0.18, undefined, 0.01);
          this.tone(midiToHz(n + 12), t + i * 0.055, 0.12, 'triangle', g, 0.06, undefined, 0.01);
        });
        break;
      case 'boat_horn':
        this.tone(130.8, t, 0.55, 'triangle', g, 0.2, 126, 0.04);
        this.tone(196.0, t, 0.55, 'sine', g, 0.15, 192, 0.04);
        break;
      default:
        this.tone(midiToHz(81) * p, t, 0.05, 'triangle', g, 0.14, undefined, 0.006);
        break;
    }
  }

  /** Lightweight procedural ocean waves (2s mono @ 16 kHz = ~128 KB RAM, released on stop). */
  private mountSeaNodes(): void {
    if (!this.ctx || !this.sfxGain || this.seaNodes) return;
    try {
      const sr = 16000;
      const len = sr * 2;
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.95 * b2 + w * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.06) * 0.45));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.9;

      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.16;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const gain = this.ctx.createGain();
      gain.gain.value = 0.18;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      src.start();
      lfo.start();
      this.seaNodes = { src, filter, lfo, lfoGain, gain };
    } catch {
      this.seaNodes = null;
    }
  }

  private unmountSeaNodes(): void {
    if (!this.seaNodes) return;
    const { src, filter, lfo, lfoGain, gain } = this.seaNodes;
    this.seaNodes = null;
    try { src.stop(); } catch { /* ignore */ }
    try { lfo.stop(); } catch { /* ignore */ }
    try {
      src.disconnect();
      filter.disconnect();
      lfo.disconnect();
      lfoGain.disconnect();
      gain.disconnect();
    } catch {
      // ignore
    }
  }

  startSeaAmbiance(): void {
    this.seaWantOn = true;
    if (this.sfxOn && this.ctx?.state === 'running') this.mountSeaNodes();
  }

  stopSeaAmbiance(): void {
    this.seaWantOn = false;
    this.unmountSeaNodes();
  }

  /** Thai Cozy procedural BGM scheduler: Khlui melody + soft-mallet Ranat Ek accents + harmony + breathing silence gaps. */
  private schedule(): void {
    if (!this.ctx || !this.bgmTrack || !this.musicOn || this.ctx.state !== 'running') {
      if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.1;
      return;
    }
    const tr = TRACKS[this.bgmTrack];
    const dt = 60 / tr.bpm / 2;
    const phraseLen = tr.mel.length * 2;
    const cycleLen = phraseLen + tr.restSteps;
    if (this.nextNoteTime < this.ctx.currentTime - 0.5) this.nextNoteTime = this.ctx.currentTime + 0.05;

    while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
      const posInCycle = this.stepIdx % cycleLen;
      if (posInCycle < phraseLen) {
        const idx = posInCycle % tr.mel.length;
        const m = tr.mel[idx];
        const accent = idx % 4 === 0 ? 1.05 : idx % 2 === 0 ? 0.92 : 0.82;
        if (m) {
          // Soft Khlui flute fundamental + gentle airy overtone
          this.tone(midiToHz(m), this.nextNoteTime, dt * 1.15, 'sine', this.musicGain, 0.16 * accent, undefined, 0.028);
          if (idx % 2 === 0) {
            // Soft-mallet Ranat Ek / wooden marimba accent
            this.tone(midiToHz(m), this.nextNoteTime, dt * 0.55, 'triangle', this.musicGain, 0.075 * accent, undefined, 0.006);
          }
        }
        const h = tr.harmony[idx];
        if (h) {
          this.tone(midiToHz(h), this.nextNoteTime, dt * 2.2, 'sine', this.musicGain, 0.075, undefined, 0.04);
        }
        if (idx % 2 === 0) {
          const b = tr.bass[(idx / 2) % tr.bass.length];
          if (b) this.tone(midiToHz(b), this.nextNoteTime, dt * 1.9, 'triangle', this.musicGain, 0.19, undefined, 0.02);
        }
        if (tr.ching && idx % 4 === 2) {
          // Ultra-soft Thai ching shimmer on off-beat
          this.tone(2480, this.nextNoteTime, 0.06, 'sine', this.musicGain, 0.018, 2450, 0.004);
        }
      }
      this.nextNoteTime += dt;
      this.stepIdx++;
    }
  }

  music(track: BgmTrack): void {
    if (track === this.bgmTrack && (!this.musicOn || this.bgmTimer)) return;
    this.bgmTrack = track;
    this.stepIdx = 0;
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.1;
    if (this.musicOn && !this.bgmTimer) {
      this.bgmTimer = setInterval(() => this.schedule(), 100);
    }
  }

  /** Stop BGM cleanly when returning to title screen or muting. */
  stopMusic(): void {
    this.bgmTrack = null;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.mediaEl && !this.musicOn && !this.sfxOn) {
      try { this.mediaEl.pause(); } catch { /* ignore */ }
    }
  }

  private syncMediaEl(): void {
    if (!this.mediaEl) return;
    try {
      if (!this.musicOn && !this.sfxOn) {
        this.mediaEl.pause();
      } else if (!document.hidden && this.mediaEl.paused && this.ctx?.state === 'running') {
        this.mediaEl.play().catch(() => null);
      }
    } catch {
      // ignore
    }
  }

  pause(hidden: boolean): void {
    if (this.mediaEl) {
      try {
        if (hidden) this.mediaEl.pause();
        else if (this.musicOn || this.sfxOn) this.mediaEl.play().catch(() => null);
      } catch {
        // ignore
      }
    }
    if (!this.ctx) return;
    try {
      if (hidden) {
        this.unmountSeaNodes();
        if (this.ctx.state === 'running') {
          void this.ctx.suspend();
          this.pausedByHide = true;
        }
      } else if (this.pausedByHide) {
        this.pausedByHide = false;
        const st = this.ctx.state as string;
        if (st === 'interrupted') this.primed = false;
        this.ctx.resume().catch(() => null);
      }
    } catch {
      // ignore
    }
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.musicGain) this.musicGain.gain.value = this.targetMusicGain();
    if (!on && this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    } else if (on && this.bgmTrack && !this.bgmTimer) {
      if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.1;
      this.bgmTimer = setInterval(() => this.schedule(), 100);
    }
    this.syncMediaEl();
  }

  setSfx(on: boolean): void {
    this.sfxOn = on;
    if (this.sfxGain) this.sfxGain.gain.value = on ? 0.52 : 0;
    if (!on) this.unmountSeaNodes();
    else if (this.seaWantOn && this.ctx?.state === 'running') this.mountSeaNodes();
    this.syncMediaEl();
  }

  /** Surface-aware footsteps with natural filtered-noise Foley & pitch jitter. */
  footstep(run: boolean, surface: FootstepSurface = 'grass'): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (t - this.lastStep < (run ? 0.15 : 0.2)) return;
    this.lastStep = t;
    const jit = pitchJitter(0.06);
    const vol = run ? 0.08 : 0.055;
    switch (surface) {
      case 'stone':
        this.noiseBurst(t, 0.035, 'bandpass', 2100 * jit, 1100 * jit, vol * 1.1, 1.8);
        this.tone(240 * jit, t, 0.03, 'triangle', this.sfxGain, vol * 0.65, 130 * jit, 0.004);
        break;
      case 'wood':
      case 'bridge':
        this.noiseBurst(t, 0.045, 'bandpass', 820 * jit, 420 * jit, vol * 0.9, 1.4);
        this.tone((run ? 185 : 155) * jit, t, 0.048, 'triangle', this.sfxGain, vol * 0.9, 88 * jit, 0.005);
        break;
      case 'sand':
        this.noiseBurst(t, 0.065, 'bandpass', 2500 * jit, 1500 * jit, vol * 0.85, 1.1);
        break;
      case 'grass':
      default:
        this.noiseBurst(t, 0.05, 'bandpass', 1450 * jit, 720 * jit, vol * 0.8, 1.2);
        this.tone((run ? 135 : 112) * jit, t, 0.04, 'sine', this.sfxGain, vol * 0.55, 68 * jit, 0.006);
        break;
    }
  }

  destroy(): void {
    for (const off of this.boundCleanup.splice(0)) off();
    this.unmountSeaNodes();
    this.seaWantOn = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ambientTimer) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.mediaEl) {
      try { this.mediaEl.pause(); } catch { /* ignore */ }
      this.mediaEl = null;
    }
    this.noiseBuf = null;
    this.ctx?.close().catch(() => null);
    this.ctx = null;
  }
}
