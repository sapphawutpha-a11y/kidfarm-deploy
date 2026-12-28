/* Overlay Scene: sunlit beams, golden-hour dusk tint, night tint, weather particles (Phase 5.2).
 * - Uses pre-baked frames from fx_ui_atlas (zero Canvas 2D runtime allocation!).
 * - Respects AdaptiveQualityController particleScale and sunbeams flags. */
import Phaser from 'phaser';
import { addImg } from '../../assets';

interface Drop {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  ph: number;
}

export interface OverlayQualityOpts {
  particleScale: number;
  sunbeams: boolean;
}

export class OverlayScene extends Phaser.Scene {
  private sunbeams!: Phaser.GameObjects.Image;
  private sunsetGrad!: Phaser.GameObjects.Image;
  private night!: Phaser.GameObjects.Rectangle;
  private warm!: Phaser.GameObjects.Rectangle;
  private vignette!: Phaser.GameObjects.Image;
  private drops: Drop[] = [];
  private ambients: Drop[] = [];
  private mode: 'rain' | 'storm' | 'snow' | null = null;
  private ambientSeason = -1;
  private ambientNight = false;
  private beamPhase = 0;
  private qualityOpts: OverlayQualityOpts = { particleScale: 1, sunbeams: true };
  private lastLightKey = '';

  constructor() {
    super({ key: 'Overlay', active: false });
  }

  create(): void {
    this.sunbeams = addImg(this, 0, 0, 'kf_sunbeams').setOrigin(0).setAlpha(0).setVisible(false);
    this.sunsetGrad = addImg(this, 0, 0, 'kf_sunset').setOrigin(0).setAlpha(0).setVisible(false);
    this.night = this.add.rectangle(0, 0, 10, 10, 0x1a1040, 1).setOrigin(0).setAlpha(0).setVisible(false);
    this.warm = this.add.rectangle(0, 0, 10, 10, 0xff9b42, 1).setOrigin(0).setAlpha(0).setVisible(false);
    this.vignette = addImg(this, 0, 0, 'kirby_vignette').setOrigin(0).setAlpha(0.18).setVisible(true);
    const onResize = () => this.layout();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
    });
    this.layout();
  }

  setQuality(opts: OverlayQualityOpts): void {
    const changed = opts.particleScale !== this.qualityOpts.particleScale;
    this.qualityOpts = opts;
    this.lastLightKey = '';
    if (!opts.sunbeams) this.sunbeams?.setAlpha(0).setVisible(false);
    if (changed) {
      const prevMode = this.mode;
      this.mode = null;
      this.setWeather(prevMode);
      const prevSeason = this.ambientSeason;
      const prevNight = this.ambientNight;
      this.ambientSeason = -1;
      this.syncAmbients(prevSeason >= 0, prevSeason, prevNight);
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.sunbeams.setDisplaySize(width, height);
    this.sunsetGrad.setDisplaySize(width, height);
    this.night.setSize(width, height);
    this.warm.setSize(width, height);
    this.vignette?.setDisplaySize(width, height);
  }

  setLighting(minOfDay: number, outdoor: boolean, weather: string, season = 0, isMine = false): void {
    const qMin = Math.floor((((minOfDay % 1440) + 1440) % 1440) / 2);
    const key = `${qMin}|${outdoor ? 1 : 0}|${weather}|${season}|${isMine ? 1 : 0}|${this.qualityOpts.sunbeams ? 1 : 0}`;
    if (key === this.lastLightKey) return;
    this.lastLightKey = key;

    const h = (((minOfDay % 1440) + 1440) % 1440) / 60;
    const isNightHour = h >= 19 || h < 6;
    if (!outdoor) {
      this.sunbeams.setAlpha(0).setVisible(false);
      this.sunsetGrad.setAlpha(0).setVisible(false);
      const indoorDim = isMine ? 0 : isNightHour ? 0.46 : weather === 'storm' ? 0.16 : weather === 'rain' ? 0.08 : 0;
      this.night.setAlpha(indoorDim).setVisible(indoorDim > 0.005);
      const wAlpha = isMine ? 0.04 : isNightHour ? 0.13 : 0.05;
      this.warm.setAlpha(wAlpha).setVisible(wAlpha > 0.005);
      const vAlpha = isMine ? 0.06 : isNightHour ? 0.38 : 0.14;
      this.vignette?.setAlpha(vAlpha).setVisible(vAlpha > 0.005);
      this.setWeather(null);
      this.syncAmbients(false, -1, false);
      return;
    }
    const isOvercast = weather === 'rain' || weather === 'storm' || weather === 'snow';
    const dawn = h >= 5 && h < 8 ? Math.sin(((h - 5) / 3) * Math.PI) : 0;
    const dusk = h >= 16.5 && h < 19.5 ? Math.sin(((h - 16.5) / 3) * Math.PI) : 0;
    const sunAlpha = this.qualityOpts.sunbeams && !isOvercast && h >= 7 && h < 16 ? 0.34 : 0;
    this.sunbeams.setAlpha(sunAlpha).setVisible(sunAlpha > 0.005);
    const duskAlpha = !isOvercast ? dusk * 0.36 : 0;
    this.sunsetGrad.setAlpha(duskAlpha).setVisible(duskAlpha > 0.005);
    const baseNight = h >= 17.5 ? Math.min(0.46, (h - 17.5) * 0.16) : h < 5.5 ? 0.34 : h < 6.5 ? (6.5 - h) * 0.34 : 0;
    const weatherDark = weather === 'storm' ? 0.22 : weather === 'rain' ? 0.12 : weather === 'snow' ? 0.08 : 0;
    const nAlpha = Math.min(0.5, baseNight + weatherDark);
    this.night.setAlpha(nAlpha).setVisible(nAlpha > 0.005);
    const wAlpha = !isOvercast ? dusk * 0.08 + dawn * 0.07 : 0;
    this.warm.setAlpha(wAlpha).setVisible(wAlpha > 0.005);
    const vAlpha = 0.16 + baseNight * 0.2;
    this.vignette?.setAlpha(vAlpha).setVisible(vAlpha > 0.005);
    if (weather === 'storm') this.setWeather('storm');
    else if (weather === 'rain') this.setWeather('rain');
    else if (weather === 'snow') this.setWeather('snow');
    else this.setWeather(null);
    this.syncAmbients(!isOvercast, season, h >= 19 || h < 5.5);
  }

  private syncAmbients(show: boolean, season: number, isNight: boolean): void {
    const keySeason = show ? season : -1;
    if (keySeason === this.ambientSeason && isNight === this.ambientNight) return;
    this.ambientSeason = keySeason;
    this.ambientNight = isNight;
    for (const a of this.ambients) a.sprite.destroy();
    this.ambients = [];
    if (!show || this.qualityOpts.particleScale <= 0) return;
    const { width, height } = this.scale;
    const tex = isNight ? 'amb_firefly' : season === 0 ? 'amb_petal0' : season === 2 ? 'amb_leaf' : 'amb_mote';
    const baseCount = isNight ? 14 : season === 0 || season === 2 ? 12 : 10;
    const count = Math.max(0, Math.round(baseCount * this.qualityOpts.particleScale));
    for (let i = 0; i < count; i++) {
      const sprite = addImg(this, Math.random() * width, Math.random() * height, tex).setAlpha(0.75);
      const vx = isNight ? 10 + Math.random() * 14 : 18 + Math.random() * 20;
      const vy = isNight ? -6 + Math.random() * 12 : 16 + Math.random() * 18;
      this.ambients.push({ sprite, vx, vy, ph: Math.random() * 6.28 });
    }
  }

  private setWeather(mode: 'rain' | 'storm' | 'snow' | null): void {
    if (mode === this.mode) return;
    this.mode = mode;
    for (const d of this.drops) d.sprite.destroy();
    this.drops = [];
    if (!mode || this.qualityOpts.particleScale <= 0) return;
    const baseCount = mode === 'storm' ? 110 : mode === 'rain' ? 75 : 55;
    const count = Math.max(8, Math.round(baseCount * Math.max(0.2, this.qualityOpts.particleScale)));
    const { width, height } = this.scale;
    const tex = mode === 'snow' ? 'kf_snow' : 'kf_rain';
    for (let i = 0; i < count; i++) {
      const sprite = addImg(this, Math.random() * width, Math.random() * height, tex).setAlpha(mode === 'snow' ? 0.85 : 0.45);
      const vx = mode === 'snow' ? 0 : mode === 'storm' ? -150 : -55;
      const vy = mode === 'snow' ? 42 + Math.random() * 36 : 420 + Math.random() * 180;
      if (mode !== 'snow') sprite.setRotation(Math.atan2(vy, vx) - Math.PI / 2);
      this.drops.push({ sprite, vx, vy, ph: Math.random() * 6.28 });
    }
  }

  override update(_time: number, dms: number): void {
    const dt = Math.min(dms / 1000, 0.05);
    const { width, height } = this.scale;
    this.beamPhase += dt * 0.45;
    if (this.sunbeams.visible) this.sunbeams.x = Math.sin(this.beamPhase) * 10;
    for (const d of this.drops) {
      d.ph += dt;
      d.sprite.x += (d.vx + (this.mode === 'snow' ? Math.sin(d.ph * 2) * 18 : 0)) * dt;
      d.sprite.y += d.vy * dt;
      if (d.sprite.y > height + 10) { d.sprite.y = -10; d.sprite.x = Math.random() * (width + 80); }
      if (d.sprite.x < -10) d.sprite.x = width + 10;
    }
    for (const a of this.ambients) {
      a.ph += dt * 1.8;
      a.sprite.x += (a.vx + Math.sin(a.ph) * 14) * dt;
      a.sprite.y += (a.vy + (this.ambientNight ? Math.cos(a.ph * 1.3) * 10 : 0)) * dt;
      if (this.ambientNight) a.sprite.setAlpha(0.35 + Math.abs(Math.sin(a.ph)) * 0.6);
      if (a.sprite.y > height + 12) { a.sprite.y = -12; a.sprite.x = Math.random() * width; }
      if (a.sprite.x > width + 12) a.sprite.x = -12;
      if (a.sprite.x < -12) a.sprite.x = width + 12;
    }
  }
}
