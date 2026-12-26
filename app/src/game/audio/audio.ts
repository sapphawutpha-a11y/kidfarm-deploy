/* Synthesized WebAudio SFX, BGM & Ocean Ambiance Manager (Phase 5.2).
 * - 100% Pure Synth WebAudio (0 MB decoded BGM PCM RAM).
 * - Hardened for iOS Safari: handles 'interrupted' state, visibilitychange suspend/resume, audioSession playback.
 * - Polyphony cap (MAX_ACTIVE_VOICES = 12) + full stop/disconnect cleanup in onended.
 * - Tiny procedural sea wave ambiance (2s mono @ 16kHz = ~128 KB) only allocated while at sea. */

const TRACKS: Record<'day' | 'night' | 'mine' | 'shop', { bpm: number; mel: number[]; bass: number[] }> = {
  day: {
    bpm: 112,
    mel: [72, 0, 76, 79, 81, 79, 76, 0, 74, 0, 76, 74, 72, 0, 69, 0, 72, 0, 76, 79, 84, 81, 79, 0, 77, 76, 74, 72, 74, 0, 0, 0],
    bass: [48, 0, 55, 0, 53, 0, 55, 0, 50, 0, 57, 0, 53, 0, 55, 0],
  },
  night: {
    bpm: 80,
    mel: [69, 0, 72, 0, 76, 0, 74, 72, 71, 0, 67, 0, 69, 0, 0, 0, 72, 0, 74, 0, 76, 0, 79, 76, 74, 0, 72, 0, 71, 0, 0, 0],
    bass: [45, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0, 40, 0, 0, 0],
  },
  mine: {
    bpm: 90,
    mel: [64, 0, 0, 67, 0, 0, 69, 0, 67, 0, 64, 0, 62, 0, 0, 0, 60, 0, 0, 62, 0, 0, 64, 0, 67, 0, 64, 0, 0, 0, 0, 0],
    bass: [40, 0, 0, 0, 43, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0],
  },
  shop: {
    bpm: 126,
    mel: [76, 79, 81, 0, 79, 76, 74, 0, 76, 79, 84, 0, 83, 81, 79, 0, 77, 81, 84, 0, 81, 77, 76, 0, 74, 76, 79, 0, 72, 0, 0, 0],
    bass: [53, 0, 60, 0, 52, 0, 60, 0, 50, 0, 57, 0, 55, 0, 59, 0],
  },
};

export type BgmTrack = keyof typeof TRACKS;

export const MAX_ACTIVE_VOICES = 12;

const midiToHz = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

const SILENT_WAV_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

interface SeaNodes {
  src: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  gain: GainNode;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private mediaEl: HTMLAudioElement | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private seaNodes: SeaNodes | null = null;
  private seaWantOn = false;
  private musicOn = true;
  private sfxOn = true;
  private primed = false;
  private pausedByHide = false;
  private activeVoices = 0;
  private bgmTrack: BgmTrack | null = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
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
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicOn ? 0.18 : 0;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxOn ? 0.5 : 0;
    this.sfxGain.connect(this.master);
    return true;
  }

  unlock(): void {
    // Route iOS/mobile hardware volume buttons to Media Volume instead of Ringer/Phone Call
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

  private tone(freq: number, t: number, dur: number, type: OscillatorType, gainNode: GainNode | null, vol: number, slideTo?: number): void {
    if (!this.ctx || !gainNode || this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    this.activeVoices++;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.01);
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

  sfx(name: string): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const g = this.sfxGain;
    switch (name) {
      case 'action': this.tone(midiToHz(72), t, 0.07, 'triangle', g, 0.3); break;
      case 'till': this.tone(160, t, 0.08, 'sawtooth', g, 0.2, 80); break;
      case 'water': this.tone(midiToHz(88), t, 0.12, 'sine', g, 0.2, midiToHz(76)); break;
      case 'egg':
        this.tone(midiToHz(84), t, 0.08, 'square', g, 0.2);
        this.tone(midiToHz(91), t + 0.08, 0.12, 'square', g, 0.2);
        break;
      case 'cluck':
        this.tone(midiToHz(79), t, 0.05, 'square', g, 0.2, midiToHz(86));
        this.tone(midiToHz(81), t + 0.08, 0.06, 'square', g, 0.2, midiToHz(88));
        break;
      case 'coin':
        this.tone(midiToHz(88), t, 0.06, 'square', g, 0.2);
        this.tone(midiToHz(95), t + 0.06, 0.18, 'square', g, 0.2);
        break;
      case 'error': this.tone(110, t, 0.15, 'sawtooth', g, 0.15); break;
      case 'door': this.tone(midiToHz(60), t, 0.1, 'triangle', g, 0.3, midiToHz(67)); break;
      case 'hatch': [72, 76, 79, 84].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.1, 0.18, 'square', g, 0.2)); break;
      case 'sleep': [79, 76, 72, 67].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.18, 0.3, 'triangle', g, 0.25)); break;
      case 'whistle':
        this.tone(midiToHz(91), t, 0.12, 'sine', g, 0.25, midiToHz(96));
        this.tone(midiToHz(96), t + 0.12, 0.18, 'sine', g, 0.25, midiToHz(93));
        break;
      case 'throw': this.tone(midiToHz(76), t, 0.15, 'triangle', g, 0.25, midiToHz(88)); break;
      case 'splash':
        this.tone(300, t, 0.18, 'sawtooth', g, 0.1, 80);
        this.tone(midiToHz(84), t + 0.05, 0.1, 'sine', g, 0.15, midiToHz(72));
        break;
      case 'pick':
        this.tone(220, t, 0.05, 'square', g, 0.2, 140);
        this.tone(midiToHz(88), t + 0.02, 0.04, 'square', g, 0.12);
        break;
      case 'cook': [67, 71, 74, 79].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.07, 0.12, 'triangle', g, 0.22)); break;
      case 'win': [72, 76, 79, 84, 79, 84].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.12, 0.2, 'square', g, 0.22)); break;
      // Deep-sea fishing 2.5D synthesized SFX (0 MB PCM RAM)
      case 'cast':
        this.tone(midiToHz(64), t, 0.22, 'triangle', g, 0.2, midiToHz(88));
        break;
      case 'bite':
        this.tone(midiToHz(88), t, 0.06, 'square', g, 0.26, midiToHz(96));
        this.tone(midiToHz(95), t + 0.07, 0.1, 'square', g, 0.22);
        break;
      case 'reel_tick':
        this.tone(520, t, 0.028, 'triangle', g, 0.11, 340);
        break;
      case 'fish_jump':
        this.tone(220, t, 0.16, 'sine', g, 0.2, 620);
        this.tone(360, t + 0.14, 0.2, 'sawtooth', g, 0.08, 95);
        break;
      case 'tension_warn':
        this.tone(740, t, 0.08, 'sawtooth', g, 0.12, 820);
        break;
      case 'spirit_skill':
        [72, 76, 79, 88].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.055, 0.2, 'triangle', g, 0.22));
        break;
      case 'boat_horn':
        this.tone(130.8, t, 0.55, 'sawtooth', g, 0.16, 126);
        this.tone(196.0, t, 0.55, 'triangle', g, 0.14, 192);
        break;
      default: this.tone(midiToHz(84), t, 0.05, 'square', g, 0.15); break;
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

  private schedule(): void {
    if (!this.ctx || !this.bgmTrack || !this.musicOn || this.ctx.state !== 'running') {
      if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.1;
      return;
    }
    const tr = TRACKS[this.bgmTrack];
    const dt = 60 / tr.bpm / 2;
    if (this.nextNoteTime < this.ctx.currentTime - 0.5) this.nextNoteTime = this.ctx.currentTime + 0.05;
    while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
      const m = tr.mel[this.stepIdx % tr.mel.length];
      if (m) this.tone(midiToHz(m), this.nextNoteTime, dt * 0.9, 'square', this.musicGain, 0.12);
      if (this.stepIdx % 2 === 0) {
        const b = tr.bass[(this.stepIdx / 2) % tr.bass.length];
        if (b) this.tone(midiToHz(b), this.nextNoteTime, dt * 1.8, 'triangle', this.musicGain, 0.25);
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
    if (this.musicGain) this.musicGain.gain.value = on ? 0.18 : 0;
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
    if (this.sfxGain) this.sfxGain.gain.value = on ? 0.5 : 0;
    if (!on) this.unmountSeaNodes();
    else if (this.seaWantOn && this.ctx?.state === 'running') this.mountSeaNodes();
    this.syncMediaEl();
  }

  footstep(run: boolean): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (t - this.lastStep < 0.18) return;
    this.lastStep = t;
    this.tone(run ? 150 : 120, t, 0.05, 'triangle', this.sfxGain, run ? 0.07 : 0.05, 70);
  }

  destroy(): void {
    for (const off of this.boundCleanup.splice(0)) off();
    this.unmountSeaNodes();
    this.seaWantOn = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.mediaEl) {
      try { this.mediaEl.pause(); } catch { /* ignore */ }
      this.mediaEl = null;
    }
    this.ctx?.close().catch(() => null);
    this.ctx = null;
  }
}
