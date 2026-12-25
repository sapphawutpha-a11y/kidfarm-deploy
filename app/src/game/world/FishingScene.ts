/* First-Person Action-RPG Deep-Sea Fishing Scene (Phase 5.2.2 — Fishing Strike Spec).
 * - First-person view looking out across a sparkling 2.5D ocean toward AI watercolor islands.
 * - Procedural Quadratic Bezier fishing rod at bottom-right bending by tension & tracking (fishX, fishY) live.
 * - Live taut fishing line from flexing rod tip to fish/splash; 2.5D distance scaling; airborne parabola jump
 *   yOffset = -4 * jumpHeight * t * (1 - t) with pitch rotation & 2-stage splash particles (takeoff + landing).
 * - Fishing Strike UI layout:
 *     Top-Left: compact player stamina + spirit energy + collapsible DBG panel (HP/Tension/Distance/Behavior/timeScale)
 *     Top-Center: Fish HP bar (name/tier) + Horizontal Tension Gauge (<15% low, 25-75% safe, >80% danger)
 *     Top-Right: compact game clock + Island Switch + Exit
 *     Center (on fish): floating status ring + directional arrows (◀ / ▶ / ▼) during thrash/jump/stun
 *     Bottom-Left: 3 framed spirit/angler skill slots with 0-100% charge bars underneath (keys 1/2/3)
 *     Bottom-Right: giant glowing Hold-and-Drag circular Reel Button (hold = reel, drag without lifting = Swipe Counter) */
import Phaser from 'phaser';
import {
  BALANCE,
  CAST_GREAT_MAX,
  CAST_GREAT_MIN,
  CAST_PERFECT_MAX,
  CAST_PERFECT_MIN,
  DEEP_SEA_ISLANDS,
  DeepSeaFishingSim,
  GAME_CONFIG,
  ISLAND_IDS,
  SWIPE_DIR_ANGLE_DEG,
  catchFish,
  classifySwipeVector,
  consumeBait,
  invCount,
  isIslandUnlocked,
  isStarred,
  islandProgress,
  itemSellValue,
  project25D,
  unlockedIslands,
  type ActiveSkillId,
  type DeepSeaSnapshot,
  type FishBehavior,
  type FishId,
  type FishingCompanion,
  type GameState,
  type IslandId,
  type SwipeDir,
} from '../../core';
import { getAssetBaseUrl, itemIconSrc, staticIconUrl } from '../../assets';
import { itemName, t } from '../../i18n';

export interface FishingQualityOpts {
  waterLayers: number;
  particleScale: number;
  sunbeams?: boolean;
}

export interface FishingSceneInitData {
  island: IslandId;
  hasBoat: boolean;
  companionSpirits?: readonly FishingCompanion[];
  getState: () => GameState | null;
  getQuality: () => FishingQualityOpts;
  isBlocked?: () => boolean;
  onHudSync?: () => void;
  onUpdate: (dtSec: number) => void;
  onExit: () => void;
  onSfx: (name: string) => void;
  onToast: (msg: string, kind?: '' | 'good' | 'bad', icon?: string) => void;
}

/** Toggle to `true` (or press F9 at runtime) to reveal the compact telemetry Debug HUD. */
export const SHOW_DEBUG = false;

interface SplashRing {
  sp: Phaser.GameObjects.Image;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface WaterDroplet {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface OceanPalette {
  near: number;
  mid: number;
  horizon: number;
  glint: number;
}

const OCEAN_PALETTE: Readonly<Record<IslandId, OceanPalette>> = {
  coral_bay: { horizon: 0x3ec0d8, mid: 0x1e84a8, near: 0x104a6e, glint: 0xd8ffff },
  deep_trench: { horizon: 0x387db8, mid: 0x1a5388, near: 0x0b294d, glint: 0xcbe8ff },
  emerald_abyss: { horizon: 0x2fb39a, mid: 0x15766c, near: 0x093c42, glint: 0xc8ffeb },
};

interface RodPalette {
  handle: number;
  cork: number;
  blank: number;
  tip: number;
  highlight: number;
  eyelet: number;
}

/** Procedural rod color palette scaled by s.tools.rod upgrade level (0=Bamboo, 1=Copper, 2=Silver, 3+=Gold). */
const ROD_PALETTES: readonly RodPalette[] = [
  // Lv 0: Natural Bamboo / Wood
  { handle: 0x543924, cork: 0xc2935a, blank: 0x996d3c, tip: 0xd9b86c, highlight: 0xf7e8c1, eyelet: 0x362418 },
  // Lv 1: Brushed Copper Rod
  { handle: 0x482a1e, cork: 0xa45b38, blank: 0xc76f40, tip: 0xe69f68, highlight: 0xf8dcc0, eyelet: 0x3b2218 },
  // Lv 2: Satin Silver Rod
  { handle: 0x2a3648, cork: 0x627792, blank: 0x9db6cf, tip: 0xd9e8f5, highlight: 0xf7fbff, eyelet: 0x263344 },
  // Lv 3+: Warm Brushed Gold Rod (natural anodized gold, zero neon yellow-green)
  { handle: 0x274738, cork: 0x9e792c, blank: 0xd9a432, tip: 0xedd174, highlight: 0xfbf0c2, eyelet: 0x382a16 },
];

const SVG_REEL =
  '<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true" fill="none" stroke="rgba(255,255,255,0.94)" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="12" y="18" width="13" height="13" rx="3"/><circle cx="29" cy="24.5" r="6.5"/><circle cx="29" cy="24.5" r="2" fill="rgba(255,255,255,0.94)"/><path d="M18.5 18v-4.5h10.5v4"/><path d="M35.5 24.5h5.5M39.5 21v7"/><path d="M12 22H8.5v5H12"/></svg>';

const TENSION_RING_R = 47;
const TENSION_RING_CIRC = 2 * Math.PI * TENSION_RING_R;

function lerpColor(a: number, b: number, u: number): number {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  return (Math.round(ar + (br - ar) * u) << 16) | (Math.round(ag + (bg - ag) * u) << 8) | Math.round(ab + (bb - ab) * u);
}

export class FishingScene extends Phaser.Scene {
  private initData!: FishingSceneInitData;
  private sim: DeepSeaFishingSim | null = null;
  private ready = false;
  private quality: FishingQualityOpts = { waterLayers: 6, particleScale: 1, sunbeams: true };

  private bgGfx: Phaser.GameObjects.Graphics | null = null;
  private waterFxGfx: Phaser.GameObjects.Graphics | null = null;
  private rodGfx: Phaser.GameObjects.Graphics | null = null;
  private slashGfx: Phaser.GameObjects.Graphics | null = null;
  private horizonImg: Phaser.GameObjects.Image | null = null;
  private fishImg: Phaser.GameObjects.Image | null = null;
  private bobberImg: Phaser.GameObjects.Image | null = null;
  private caughtFishImg: Phaser.GameObjects.Image | null = null;
  private nightTint: Phaser.GameObjects.Rectangle | null = null;

  private splashRings: SplashRing[] = [];
  private droplets: WaterDroplet[] = [];
  private slashPts: Array<{ x: number; y: number; life: number; maxLife: number; col: number }> = [];
  private screenSwipeActive = false;
  private screenSwipeOriginX = 0;
  private screenSwipeOriginY = 0;
  private lastSwipeMode = '';

  private hudEl: HTMLDivElement | null = null;
  private topActionsEl: HTMLDivElement | null = null;
  private debugOpen = SHOW_DEBUG;
  private portraitDismissed = false;
  private catchBannerTimer: ReturnType<typeof setTimeout> | null = null;

  // Hold-and-Drag pointer state on bottom-right reel button
  private reelPointerId: number | null = null;
  private dragOriginX = 0;
  private dragOriginY = 0;
  private dragKnobX = 0;
  private dragKnobY = 0;
  private dragFlashTimer = 0;

  // Tracking & throttles
  private wavePhase = 0;
  private lastViewW = 0;
  private lastViewH = 0;
  private lastHudMetaMs = 0;
  private lastEventSeqSeen = 0;
  private lastTakeoffSeq = 0;
  private lastLandingSeq = 0;
  private lastWarnAt = 0;
  private lastTickAt = 0;
  private lastShakeAt = 0;
  private wakeSpawnAcc = 0;
  private spaceHeld = false;

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private winResizeHandler: (() => void) | null = null;

  constructor() {
    super({ key: 'FishingScene', active: false });
  }

  init(data: FishingSceneInitData): void {
    this.initData = data;
    this.quality = data.getQuality();
    this.ready = false;
    this.portraitDismissed = false;
    this.debugOpen = SHOW_DEBUG;
    this.lastEventSeqSeen = 0;
    this.lastTakeoffSeq = 0;
    this.lastLandingSeq = 0;
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    this.cameras.main.setBackgroundColor('#4aaee0');
    if (this.textures.exists('fishing_25d')) {
      this.setupScene();
      return;
    }

    const base = `${getAssetBaseUrl()}assets/atlases/`;
    this.load.atlas('fishing_25d', `${base}fishing_25d_atlas.webp`, `${base}fishing_25d_atlas.json`);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (this.scene?.isActive('FishingScene')) this.setupScene();
    });
    this.load.start();
  }

  /** Exposed strictly for ?qa=1 live visual verification. */
  qaDebugControl(
    action: 'fight' | 'thrash' | 'jump' | 'skills' | 'companions0' | 'companions1' | 'companions3',
    fishId?: FishId,
    slashDir?: SwipeDir
  ): void {
    if (!this.sim) return;
    if (action === 'fight') {
      this.sim.beginFight(fishId ?? 'sailfish');
    } else if (action === 'thrash') {
      if (this.sim.state !== 'FIGHT') this.sim.beginFight(fishId ?? 'sailfish');
      this.sim.forceBehavior('THRASH_SIDE', 1);
    } else if (action === 'jump') {
      if (this.sim.state !== 'FIGHT') this.sim.beginFight(fishId ?? 'golden_marlin');
      this.sim.fishX = Math.max(-0.2, Math.min(0.2, this.sim.fishX));
      this.sim.forceBehavior('JUMPING', 1, slashDir ?? 'down_right');
      this.sim.jumpProgress = 0.45;
    } else if (action === 'skills') {
      for (let i = 0; i < this.sim.activeSkillCount; i++) this.sim.skillCharges[i] = 100;
    } else if (action === 'companions0') {
      this.sim.setCompanionSpirits([]);
    } else if (action === 'companions1') {
      this.sim.setCompanionSpirits([{ id: 1, type: 'berry', stage: 1 }]);
      this.sim.skillCharges[0] = 100;
    } else if (action === 'companions3') {
      this.sim.setCompanionSpirits([
        { id: 1, type: 'berry', stage: 0 },
        { id: 2, type: 'berry', stage: 1 },
        { id: 3, type: 'berry', stage: 2 },
      ]);
      this.sim.skillCharges = [100, 100, 100];
    }
    this.refreshHudMeta();
  }

  private pushSlashPoint(x: number, y: number, col = 0xa8f8ff): void {
    const last = this.slashPts[this.slashPts.length - 1];
    if (last && Math.hypot(x - last.x, y - last.y) < 3) return;
    this.slashPts.push({ x, y, life: 0.22, maxLife: 0.22, col });
    if (this.slashPts.length > 26) this.slashPts.shift();
  }

  private setupScene(): void {
    const s = this.initData.getState();
    const ownedSpirits = s ? Array.from(new Set(s.spirits.map(sp => sp.type))) : [];
    this.sim = new DeepSeaFishingSim({
      island: this.initData.island,
      rodLevel: s?.tools.rod ?? 0,
      ownedSpirits,
      companionSpirits: this.initData.companionSpirits ?? [],
      seed: (Date.now() ^ Math.floor(Math.random() * 1e6)) >>> 0,
    });

    this.bgGfx = this.add.graphics().setDepth(0);
    const isl = DEEP_SEA_ISLANDS[this.initData.island];
    this.horizonImg = this.add.image(0, 0, 'fishing_25d', isl.horizonFrame).setOrigin(0.5, 1).setDepth(5);
    this.waterFxGfx = this.add.graphics().setDepth(12);

    this.splashRings = [];
    for (let i = 0; i < 6; i++) {
      const sp = this.add.image(0, 0, 'fishing_25d', 'splash_ring').setDepth(16).setVisible(false);
      this.splashRings.push({ sp, life: 0, maxLife: 0.72, baseScale: 1 });
    }

    this.droplets = [];
    for (let i = 0; i < 64; i++) {
      this.droplets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 3, life: 0, maxLife: 0.6 });
    }

    this.bobberImg = this.add.image(0, 0, 'fishing_25d', 'bobber').setDepth(20).setVisible(false);
    this.fishImg = this.add.image(0, 0, 'fishing_25d', 'fish_snapper_red').setDepth(24).setVisible(false);
    this.rodGfx = this.add.graphics().setDepth(40);
    this.nightTint = this.add.rectangle(0, 0, 100, 100, 0x16123b, 0).setOrigin(0).setDepth(44);
    this.slashGfx = this.add.graphics().setDepth(46);
    this.caughtFishImg = this.add.image(0, 0, 'fishing_25d', 'fish_snapper_red').setDepth(50).setVisible(false);

    // Full-screen 8-way slash directly on canvas (ONLY triggers during airborne JUMPING so water stays clean!)
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.initData.isBlocked?.() || !this.sim || this.sim.state !== 'FIGHT' || this.sim.fishBehavior !== 'JUMPING') return;
      this.screenSwipeActive = true;
      this.screenSwipeOriginX = ptr.x;
      this.screenSwipeOriginY = ptr.y;
      this.pushSlashPoint(ptr.x, ptr.y, 0xffffff);
    });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (!this.screenSwipeActive || !ptr.isDown || !this.sim || this.sim.state !== 'FIGHT' || this.sim.fishBehavior !== 'JUMPING') return;
      this.pushSlashPoint(ptr.x, ptr.y, 0xffffff);
      const dx = ptr.x - this.screenSwipeOriginX;
      const dy = ptr.y - this.screenSwipeOriginY;
      if (Math.hypot(dx, dy) >= 24) {
        const dir = classifySwipeVector(dx, dy, this.sim.jumpSlashDir, 38);
        this.handleSwipe(dir);
        this.screenSwipeActive = false;
      }
    });
    this.input.on('pointerup', () => {
      this.screenSwipeActive = false;
    });

    this.resizeHandler = () => this.layout();
    this.winResizeHandler = () => this.syncViewportSize();
    this.scale.on('resize', this.resizeHandler);
    window.addEventListener('resize', this.winResizeHandler);

    this.mountHud();
    this.syncViewportSize();
    this.bindKeys();
    this.ready = true;
    this.refreshHudMeta();
  }

  setQuality(opts: FishingQualityOpts): void {
    this.quality = opts;
  }

  private syncViewportSize(): void {
    const iw = Math.max(1, window.innerWidth || this.scale.width);
    const ih = Math.max(1, window.innerHeight || this.scale.height);
    if (this.scale.width !== iw || this.scale.height !== ih) {
      this.scale.resize(iw, ih);
    }
    this.cameras.main.setViewport(0, 0, iw, ih);
    this.cameras.main.setSize(iw, ih);
    this.lastViewW = iw;
    this.lastViewH = ih;
    this.layout();
  }

  private drawBackdrop(): void {
    if (!this.bgGfx) return;
    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    const island = this.sim?.island ?? this.initData.island;
    const isl = DEEP_SEA_ISLANDS[island];
    const pal = OCEAN_PALETTE[island];
    const skyTop = Phaser.Display.Color.HexStringToColor(isl.skyTop).color;
    const skyBot = Phaser.Display.Color.HexStringToColor(isl.skyBot).color;

    const g = this.bgGfx;
    g.clear();

    // Smooth 24-strip sky gradient (0 .. horizonY — zero banding steps!)
    const skySteps = 24;
    const skyH = (horizonY + 2) / skySteps;
    for (let i = 0; i < skySteps; i++) {
      g.fillStyle(lerpColor(skyTop, skyBot, i / (skySteps - 1)), 1);
      g.fillRect(0, Math.floor(i * skyH), width, Math.ceil(skyH) + 1);
    }

    // Soft organic watercolor cloud wisps (varied asymmetrical silhouettes, subtle low opacity)
    const clouds: Array<[number, number, number, number, number]> = [
      [0.14, 0.24, 118, 22, 0.22],
      [0.19, 0.20, 74, 18, 0.18],
      [0.44, 0.18, 102, 16, 0.17],
      [0.77, 0.26, 134, 24, 0.21],
      [0.83, 0.21, 78, 17, 0.16],
    ];
    for (const [fx, fy, cw, ch, ca] of clouds) {
      g.fillStyle(0xfffdf8, ca);
      g.fillEllipse(width * fx, horizonY * fy, cw, ch);
    }

    // Smooth 32-strip natural 2.5D Ocean depth gradient filling 100% down to height (no harsh bands!)
    const oceanSteps = 32;
    const oceanH = height - horizonY;
    const oStepH = oceanH / oceanSteps;
    for (let i = 0; i < oceanSteps; i++) {
      const tVal = i / (oceanSteps - 1);
      const ease = Math.pow(tVal, 0.86);
      const col = ease < 0.46 ? lerpColor(pal.horizon, pal.mid, ease / 0.46) : lerpColor(pal.mid, pal.near, (ease - 0.46) / 0.54);
      g.fillStyle(col, 1);
      g.fillRect(0, Math.floor(horizonY + i * oStepH), width, Math.ceil(oStepH) + 1);
    }

    // Gentle sunlit atmospheric horizon mist (seamless horizontal blend — zero hard oval shapes!)
    g.fillStyle(0xf6f9f4, 0.14);
    g.fillRect(0, horizonY - 2, width, 4);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    const land = width >= height;
    this.drawBackdrop();
    this.nightTint?.setSize(width, height);

    if (this.horizonImg) {
      this.horizonImg.setPosition(width * 0.5, horizonY + 3);
      const maxH = Math.max(58, horizonY * 0.78);
      const fitW = (width * (land ? 0.96 : 1.1)) / 512;
      const fitH = maxH / Math.max(1, this.horizonImg.height || 160);
      this.horizonImg.setScale(Math.max(0.45, Math.min(fitW, fitH * 1.18)));
    }
    this.refreshHudMeta();
  }

  private spawnSplashBurst(x: number, y: number, heavy: boolean): void {
    // 1. Expanding white splash ring sprite
    const ringCount = heavy ? 2 : 1;
    for (let k = 0; k < ringCount; k++) {
      const slot = this.splashRings.find(r => r.life <= 0) ?? this.splashRings[0];
      if (slot) {
        slot.maxLife = heavy ? 0.8 + k * 0.18 : 0.62;
        slot.life = slot.maxLife;
        slot.baseScale = heavy ? 0.95 + k * 0.45 : 0.7;
        slot.sp.setPosition(x, y).setScale(0.35 * slot.baseScale).setAlpha(0.95).setVisible(true);
      }
    }

    // 2. Water spray droplets fan
    if (this.quality.particleScale <= 0 && !heavy) return;
    const want = Math.max(6, Math.round((heavy ? 22 : 14) * Math.max(0.4, this.quality.particleScale)));
    let spawned = 0;
    for (const d of this.droplets) {
      if (d.active) continue;
      const ang = -Math.PI * (0.14 + Math.random() * 0.72);
      const spd = (heavy ? 120 : 95) + Math.random() * (heavy ? 185 : 140);
      d.active = true;
      d.x = x + (Math.random() - 0.5) * (heavy ? 34 : 20);
      d.y = y + (Math.random() - 0.5) * 8;
      d.vx = Math.cos(ang) * spd;
      d.vy = Math.sin(ang) * spd - (heavy ? 40 : 25);
      d.r = (heavy ? 3.0 : 2.2) + Math.random() * 3.2;
      d.maxLife = 0.42 + Math.random() * 0.36;
      d.life = d.maxLife;
      spawned++;
      if (spawned >= want) break;
    }
  }

  private switchIsland(next: IslandId): void {
    if (!this.sim || !this.initData.hasBoat) return;
    const s = this.initData.getState();
    if (!s || !isIslandUnlocked(s, next)) return;
    this.sim.setIsland(next);
    const isl = DEEP_SEA_ISLANDS[next];
    this.horizonImg?.setTexture('fishing_25d', isl.horizonFrame);
    this.drawBackdrop();
    this.initData.onSfx('boat_horn');
    this.refreshHudMeta();
  }

  private startCastOrReel(): void {
    if (!this.sim) return;
    const s = this.initData.getState();
    if (!s) return;
    if (this.sim.state === 'WIN' || this.sim.state === 'LOSE' || (this.sim.state === 'CAST' && this.sim.castSubPhase === 'IDLE')) {
      if (s.player.stamina < BALANCE.DEEP_SEA.CAST_STAMINA) {
        this.initData.onSfx('error');
        this.initData.onToast(t('tired'), 'bad');
        return;
      }
      this.caughtFishImg?.setVisible(false);
      this.sim.startAim();
    } else if (this.sim.state === 'FIGHT') {
      this.sim.setReeling(true);
    }
    this.refreshHudMeta();
  }

  private releaseCastOrReel(): void {
    if (!this.sim) return;
    const s = this.initData.getState();
    if (this.sim.state === 'CAST' && this.sim.castSubPhase === 'AIM') {
      if (s) s.player.stamina = Math.max(0, s.player.stamina - BALANCE.DEEP_SEA.CAST_STAMINA);
      this.sim.releaseCast();
      this.initData.onSfx('cast');
      this.initData.onHudSync?.();
      if (this.sim.castGrade === 'perfect') this.initData.onToast(t('deep_sea.perfect_cast'), 'good');
      else if (this.sim.castGrade === 'great') this.initData.onToast(t('deep_sea.great_cast'), 'good');
    } else {
      this.sim.setReeling(false);
    }
    this.refreshHudMeta();
  }

  private handleSwipe(dir: SwipeDir): void {
    if (!this.sim || this.sim.state !== 'FIGHT') return;
    const ok = this.sim.swipeCounter(dir);
    if (ok) {
      this.dragFlashTimer = 0.28;
      this.initData.onSfx('win');
      if (this.sim.lastEvent === 'jump_counter_ok') {
        this.initData.onToast(t('deep_sea.jump_counter_ok'), 'good');
      } else {
        this.initData.onToast(t('deep_sea.counter_ok'), 'good');
      }
    }
  }

  private handleSkill(slot: ActiveSkillId): void {
    if (!this.sim) return;
    if (this.sim.triggerSkill(slot)) {
      this.initData.onSfx('spirit_skill');
      this.initData.onToast(t(`deep_sea.skill_${slot}_toast`), 'good');
      this.refreshHudMeta();
    }
  }

  private handleWin(fishId: FishId): void {
    const s = this.initData.getState();
    if (!s) return;
    const prevIslandIdx = ISLAND_IDS.indexOf(this.sim?.island ?? this.initData.island);
    const wasComplete = prevIslandIdx >= 0 ? islandProgress(s, ISLAND_IDS[prevIslandIdx]).complete : false;

    const bait: 'bait_gold' | 'bait' | null =
      invCount(s, 'bait_gold') > 0 && !isStarred(s, 'bait_gold')
        ? 'bait_gold'
        : invCount(s, 'bait') > 0 && !isStarred(s, 'bait')
          ? 'bait'
          : null;
    if (bait) consumeBait(s, bait);
    catchFish(s, fishId);

    const fKey = `fish_${fishId}`;
    const val = itemSellValue(fKey);
    const ic = itemIconSrc(fKey);
    this.initData.onSfx('win');
    this.initData.onToast(`${t('deep_sea.caught_title')} ${itemName(fKey)} (+${val.toLocaleString()} THB)`, 'good', ic);

    if (this.caughtFishImg && this.textures.get('fishing_25d')?.has(fKey)) {
      this.caughtFishImg
        .setTexture('fishing_25d', fKey)
        .setPosition(this.scale.width * 0.5, this.scale.height * 0.48)
        .setScale(1.55)
        .setVisible(true);
      if (this.catchBannerTimer) clearTimeout(this.catchBannerTimer);
      this.catchBannerTimer = setTimeout(() => {
        this.caughtFishImg?.setVisible(false);
      }, 2400);
    }

    if (prevIslandIdx >= 0 && prevIslandIdx < ISLAND_IDS.length - 1 && !wasComplete) {
      const nowComplete = islandProgress(s, ISLAND_IDS[prevIslandIdx]).complete;
      if (nowComplete) {
        const nextId = ISLAND_IDS[prevIslandIdx + 1];
        this.initData.onToast(t('deep_sea.island_unlocked', { name: t(`deep_sea.island_${nextId}`) }), 'good');
      }
    }
    this.initData.onHudSync?.();
    this.refreshHudMeta();
  }

  private bindKeys(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'F9') {
        e.preventDefault();
        this.debugOpen = !this.debugOpen;
        this.refreshHudMeta();
        return;
      }
      if (this.initData.isBlocked?.()) return;
      if (e.code === 'Space') {
        e.preventDefault();
        // Fresh Space tap during JUMPING acts as jump QTE counter!
        if (this.sim?.state === 'FIGHT' && this.sim.fishBehavior === 'JUMPING' && !this.spaceHeld) {
          this.handleSwipe('down');
          return;
        }
        this.spaceHeld = true;
        this.startCastOrReel();
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault();
        this.handleSwipe('up');
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        e.preventDefault();
        this.handleSwipe('left');
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        e.preventDefault();
        this.handleSwipe('right');
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault();
        this.handleSwipe('down');
      } else if (e.code === 'Digit1') {
        this.handleSkill(1);
      } else if (e.code === 'Digit2') {
        this.handleSkill(2);
      } else if (e.code === 'Digit3') {
        this.handleSkill(3);
      } else if (e.code === 'Escape') {
        this.initData.onExit();
      }
    };
    this.keyUpHandler = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        this.spaceHeld = false;
        this.releaseCastOrReel();
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  private mountHud(): void {
    this.hudEl?.remove();
    this.topActionsEl?.remove();
    const uiRoot = document.getElementById('ui') ?? document.body;

    // Mount compact Return / Switch Island actions cleanly inside main #hud .hud-right (right below Money + Bell!)
    const hudRight = document.querySelector<HTMLElement>('#hud .hud-right');
    const actRow = document.createElement('div');
    actRow.id = 'fTopRightActions';
    actRow.className = 'hud-fish-row';
    actRow.style.cssText = 'pointer-events:auto;';
    actRow.innerHTML = `
      <button type="button" class="btn small sky" id="fSwitchBtn" style="display:none;padding:2px 9px;min-height:24px;font-size:11px;"></button>
      <button type="button" class="btn small danger" id="fExitBtn" style="padding:2px 10px;min-height:24px;font-size:11.5px;"></button>
    `;
    if (hudRight) {
      hudRight.appendChild(actRow);
    } else {
      actRow.style.cssText =
        'position:fixed;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));z-index:32;display:flex;gap:6px;pointer-events:auto;';
      uiRoot.appendChild(actRow);
    }
    this.topActionsEl = actRow;

    const el = document.createElement('div');
    el.id = 'fishingHud';
    el.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:25;font-family:Mitr,sans-serif;box-sizing:border-box;user-select:none;-webkit-user-select:none;';

    // Only real fishing-capable Riceberry ('berry') companions render at bottom-left (0..3 iOS 26 Liquid Glass circles, 0 blur!)
    const berryIcon = staticIconUrl('sp_berry_walk_0') || staticIconUrl('sp_berry_0') || '';
    const skSlotsHtml = ([1, 2, 3] as const)
      .map(slot => {
        return `
          <div id="fSkillSlot${slot}" style="display:none;flex-direction:column;align-items:center;gap:5px;">
            <button type="button" id="fSkill${slot}" data-slot="${slot}" aria-label="skill-${slot}" style="position:relative;width:50px;height:50px;padding:3px;border-radius:50%;border:1.5px solid rgba(255,255,255,0.72);background:linear-gradient(155deg,rgba(255,255,255,0.34) 0%,rgba(255,255,255,0.09) 48%,rgba(190,228,255,0.18) 100%);box-shadow:inset 0 1.5px 1px rgba(255,255,255,0.78),inset 0 -1.5px 2px rgba(10,30,52,0.22),0 3px 10px rgba(8,22,38,0.22);cursor:pointer;display:flex;align-items:center;justify-content:center;touch-action:none;transition:transform 0.1s,opacity 0.15s,border-color 0.15s,background 0.15s;">
              ${berryIcon ? `<img src="${berryIcon}" alt="" style="width:36px;height:36px;object-fit:contain;pointer-events:none;">` : ''}
            </button>
            <div style="width:42px;height:4px;border-radius:999px;background:rgba(12,24,38,0.28);border:1px solid rgba(255,255,255,0.26);overflow:hidden;">
              <div id="fSkillBar${slot}" style="height:100%;width:0%;background:linear-gradient(180deg,#8ac8ff,#4b92e0);border-radius:999px;"></div>
            </div>
          </div>`;
      })
      .join('');

    const pLeft = (CAST_PERFECT_MIN * 100).toFixed(1);
    const pWidth = ((CAST_PERFECT_MAX - CAST_PERFECT_MIN) * 100).toFixed(1);
    const gLeft = (CAST_GREAT_MIN * 100).toFixed(1);
    const gWidth = ((CAST_GREAT_MAX - CAST_GREAT_MIN) * 100).toFixed(1);

    el.innerHTML = `
      <!-- Debug Telemetry Overlay (hidden by default; toggle with F9 or SHOW_DEBUG = true) -->
      <div id="fDbgPanel" style="display:none;position:fixed;top:calc(max(8px,env(safe-area-inset-top)) + 74px);left:max(8px,env(safe-area-inset-left));background:rgba(8,14,26,0.82);color:#b8f4ff;border:1px solid rgba(126,226,255,0.45);border-radius:8px;padding:4px 7px;font-family:ui-monospace,Consolas,monospace;font-size:10px;line-height:1.35;white-space:pre;pointer-events:none;"></div>

      <!-- Portrait rotate suggestion pill (only on tall screens while idle) -->
      <div id="fRotatePill" style="display:none;position:fixed;top:calc(max(8px,env(safe-area-inset-top)) + 78px);left:50%;transform:translateX(-50%);align-items:center;gap:6px;background:rgba(255,244,204,0.92);color:#3a2214;padding:3px 10px;border-radius:999px;border:2px solid #3a2214;font-size:11px;font-weight:600;pointer-events:auto;">
        <span id="fRotateTxt"></span>
        <button type="button" class="btn small" id="fRotateDismiss" style="padding:1px 7px;min-height:20px;font-size:10.5px;"></button>
      </div>

      <!-- Calm Liquid Sapphire Blue Bottom-Center Fish HP Bar (soft glass sheen, eye-friendly!) -->
      <div id="fFishHpFloat" style="display:none;position:fixed;bottom:max(18px,calc(env(safe-area-inset-bottom) + 10px));left:50%;transform:translateX(-50%);width:min(176px,42vw);height:6.5px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,0.18),rgba(10,26,44,0.34));border:1px solid rgba(255,255,255,0.34);box-shadow:inset 0 1px 0 rgba(255,255,255,0.32),0 1px 6px rgba(8,22,38,0.22);overflow:hidden;pointer-events:none;">
        <div id="fHpFill" style="height:100%;width:100%;background:linear-gradient(180deg,#7ab9f5 0%,#4688d6 56%,#3470bc 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.55);border-radius:999px;transition:width 0.08s linear;"></div>
      </div>

      <!-- Compact iOS 26 Liquid Glass 3-Chevron Airborne Jump-Only 8-Way Slash Arrow (ZERO blur, clear sky ONLY!) -->
      <div id="fSwipeGuide" style="position:fixed;left:0;top:0;display:none;align-items:center;justify-content:center;pointer-events:none;will-change:transform;"></div>

      <!-- Subtle Liquid Glass Cast Radar (ONLY visible while holding reel button to aim cast) -->
      <div id="fCastRadar" style="display:none;position:fixed;bottom:max(26px,calc(env(safe-area-inset-bottom) + 18px));left:50%;transform:translateX(-50%);width:min(176px,44vw);height:7px;border-radius:999px;background:rgba(12,24,38,0.34);border:1px solid rgba(255,255,255,0.52);overflow:hidden;pointer-events:none;">
        <div style="position:absolute;left:${gLeft}%;width:${gWidth}%;top:0;bottom:0;background:rgba(120,207,168,0.55);"></div>
        <div style="position:absolute;left:${pLeft}%;width:${pWidth}%;top:0;bottom:0;background:rgba(232,190,104,0.88);"></div>
        <div id="fCastNeedle" style="position:absolute;left:0%;top:0;bottom:0;width:3px;margin-left:-1.5px;background:#ffffff;border-radius:2px;"></div>
      </div>

      <!-- Bottom-Left: 0..3 Real Berry Spirit Skill Slots (iOS 26 Liquid Glass circles, 0 blur!) -->
      <div id="fSkillsWrap" style="position:fixed;left:max(14px,env(safe-area-inset-left));bottom:max(12px,env(safe-area-inset-bottom));display:none;align-items:flex-end;gap:10px;pointer-events:auto;">
        ${skSlotsHtml}
      </div>

      <!-- Bottom-Right: iOS 26 Liquid Glass Reel Button + Thin Matte Circular Tension Ring -->
      <div id="fReelWrap" style="position:fixed;right:max(18px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));width:104px;height:104px;display:flex;align-items:center;justify-content:center;pointer-events:none;">
        <svg id="fTensionSvg" viewBox="0 0 104 104" width="104" height="104" aria-hidden="true" style="position:absolute;inset:0;opacity:0;transition:opacity 0.16s;pointer-events:none;overflow:visible;">
          <circle cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3.2"/>
          <circle id="fTensionArc" cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="#78cfa8" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="${TENSION_RING_CIRC.toFixed(2)}" stroke-dashoffset="${TENSION_RING_CIRC.toFixed(2)}" transform="rotate(-90 52 52)"/>
          <line id="fGuardTick" x1="12.8" y1="64.8" x2="4.2" y2="67.5" stroke="#a2dce8" stroke-width="2.5" stroke-linecap="round" style="display:none;"/>
        </svg>
        <button type="button" id="fReelBtn" aria-label="reel" style="position:relative;width:82px;height:82px;border-radius:50%;border:1.5px solid rgba(255,255,255,0.78);background:linear-gradient(155deg,rgba(255,255,255,0.34) 0%,rgba(255,255,255,0.10) 48%,rgba(190,228,255,0.20) 100%);box-shadow:inset 0 1.5px 1px rgba(255,255,255,0.82),inset 0 -1.5px 2px rgba(10,30,52,0.22),0 4px 14px rgba(8,24,42,0.24);display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:none;padding:0;pointer-events:auto;transition:background 0.12s,border-color 0.12s;">
          ${SVG_REEL}
          <span id="fDragKnob" style="position:absolute;right:1px;bottom:6px;width:12px;height:12px;border-radius:50%;background:linear-gradient(180deg,#ffffff,#d8ecfa);box-shadow:inset 0 1px 0 #ffffff,0 1px 4px rgba(8,22,38,0.32);pointer-events:none;transition:transform 0.06s;"></span>
        </button>
      </div>
    `;
    uiRoot.appendChild(el);
    this.hudEl = el;

    // Bind giant Hold-and-Drag Reel Button (Unified Touch & Mouse Pointer Events, zero page scroll)
    const reelBtn = el.querySelector<HTMLButtonElement>('#fReelBtn');
    if (reelBtn) {
      reelBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        try { reelBtn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        this.reelPointerId = e.pointerId;
        this.dragOriginX = e.clientX;
        this.dragOriginY = e.clientY;
        this.dragKnobX = 0;
        this.dragKnobY = 0;
        this.startCastOrReel();
      });
      reelBtn.addEventListener('pointermove', e => {
        if (this.reelPointerId !== e.pointerId || !this.sim) return;
        e.preventDefault();
        const dx = e.clientX - this.dragOriginX;
        const dy = e.clientY - this.dragOriginY;
        this.dragKnobX = Math.max(-22, Math.min(22, dx * 0.45));
        this.dragKnobY = Math.max(-22, Math.min(22, dy * 0.45));

        if (this.sim.state === 'FIGHT' && this.sim.fishBehavior === 'JUMPING' && Math.hypot(dx, dy) >= 12) {
          this.pushSlashPoint(e.clientX, e.clientY, 0xffffff);
        }
        if (this.sim.state === 'FIGHT' && this.sim.fishBehavior === 'JUMPING' && Math.hypot(dx, dy) >= 24) {
          const dir = classifySwipeVector(dx, dy, this.sim.jumpSlashDir, 38);
          this.handleSwipe(dir);
          // Reset drag origin so player can keep holding to reel smoothly without lifting thumb!
          this.dragOriginX = e.clientX;
          this.dragOriginY = e.clientY;
        }
      });
      const onEnd = (e: PointerEvent) => {
        if (this.reelPointerId !== null && e.pointerId !== this.reelPointerId) return;
        this.reelPointerId = null;
        this.dragKnobX = 0;
        this.dragKnobY = 0;
        this.releaseCastOrReel();
      };
      reelBtn.addEventListener('pointerup', onEnd);
      reelBtn.addEventListener('pointercancel', onEnd);
    }

    // Bind 3 Active Skill Slots
    for (const slot of [1, 2, 3] as const) {
      el.querySelector(`#fSkill${slot}`)?.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.handleSkill(slot);
      });
    }

    el.querySelector('#fRotateDismiss')?.addEventListener('click', () => {
      this.portraitDismissed = true;
      this.refreshHudMeta();
    });
    actRow.querySelector('#fSwitchBtn')?.addEventListener('click', () => {
      const s = this.initData.getState();
      if (!s || !this.sim) return;
      const list = unlockedIslands(s);
      if (list.length <= 1) return;
      const curIdx = list.indexOf(this.sim.island);
      this.switchIsland(list[(curIdx + 1) % list.length]);
    });
    actRow.querySelector('#fExitBtn')?.addEventListener('click', () => this.initData.onExit());
  }

  private updateLiveHud(snap: DeepSeaSnapshot, fishScreenX: number, fishScreenY: number): void {
    const el = this.hudEl;
    if (!el) return;

    // 1. Subtle Translucent Cast Radar (ONLY while holding reel to aim)
    const castRadar = el.querySelector<HTMLDivElement>('#fCastRadar');
    if (castRadar) {
      const aiming = snap.state === 'CAST' && snap.castSubPhase === 'AIM';
      castRadar.style.display = aiming ? 'block' : 'none';
      if (aiming) {
        const needle = castRadar.querySelector<HTMLElement>('#fCastNeedle');
        if (needle) needle.style.left = `${(snap.castPower * 100).toFixed(1)}%`;
      }
    }

    // 2. Minimal Borderless Bottom-Center Fish HP Bar (no stars, sky & island 100% open!)
    const hpFloat = el.querySelector<HTMLDivElement>('#fFishHpFloat');
    if (hpFloat) {
      const fighting = snap.state === 'FIGHT' && !!snap.fishId;
      hpFloat.style.display = fighting ? 'block' : 'none';
      if (fighting) {
        const hpFill = hpFloat.querySelector<HTMLElement>('#fHpFill');
        if (hpFill) hpFill.style.width = `${snap.fishHpPct.toFixed(1)}%`;
      }
    }

    // 3. Apple Minimal Airborne Jump-Only 8-Way Slash Arrow (NEVER overlaps ocean surface during THRASH_SIDE!)
    const guide = el.querySelector<HTMLDivElement>('#fSwipeGuide');
    if (guide) {
      const showGuide = snap.state === 'FIGHT' && (snap.fishBehavior === 'JUMPING' || snap.fishBehavior === 'JUMP_TELEGRAPH');
      if (showGuide) {
        const mode = snap.fishBehavior === 'JUMPING' ? `jump_${snap.jumpSlashDir}` : 'warn';
        if (this.lastSwipeMode !== mode) {
          this.lastSwipeMode = mode;
          if (snap.fishBehavior === 'JUMPING') {
            const deg = SWIPE_DIR_ANGLE_DEG[snap.jumpSlashDir];
            // Compact 3-chevron iOS 26 Liquid Glass row (>>>) — outer static <g> locks spacing so CSS animation never collapses!
            const mkChev = (tx: number, cls: string) => `
              <g transform="translate(${tx}, 0)">
                <g class="${cls}">
                  <path d="M4 6 L15 16 L4 26" fill="none" stroke="rgba(12,32,52,0.38)" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M4 6 L15 16 L4 26" fill="none" stroke="url(#fLgFill)" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M4 6 L15 16 L4 26" fill="none" stroke="url(#fLgRim)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M4.6 5.8 L13.8 14.3" fill="none" stroke="rgba(255,255,255,0.95)" stroke-width="1.1" stroke-linecap="round"/>
                </g>
              </g>`;
            const svgLg = `<svg viewBox="0 0 92 32" width="96" height="34" aria-hidden="true" style="overflow:visible;">
                <defs>
                  <linearGradient id="fLgFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#ffffff" stop-opacity="0.76"/>
                    <stop offset="48%" stop-color="#dff2ff" stop-opacity="0.34"/>
                    <stop offset="100%" stop-color="#ffffff" stop-opacity="0.58"/>
                  </linearGradient>
                  <linearGradient id="fLgRim" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98"/>
                    <stop offset="55%" stop-color="#e4f4ff" stop-opacity="0.76"/>
                    <stop offset="100%" stop-color="#ffffff" stop-opacity="0.94"/>
                  </linearGradient>
                </defs>
                ${mkChev(10, 'f-lg-chev-1')}
                ${mkChev(34, 'f-lg-chev-2')}
                ${mkChev(58, 'f-lg-chev-3')}
              </svg>`;
            guide.innerHTML = `
              <div style="position:relative;width:96px;height:34px;display:flex;align-items:center;justify-content:center;transform:rotate(${deg}deg);">
                ${svgLg}
              </div>`;
          } else {
            guide.innerHTML =
              '<div class="f-timing-ring" style="width:42px;height:42px;border-radius:50%;border:1.5px solid rgba(255,255,255,0.72);"></div>';
          }
        }
        const halfW = snap.fishBehavior === 'JUMPING' ? 48 : 21;
        const halfH = snap.fishBehavior === 'JUMPING' ? 17 : 21;
        const horizonY = Math.round(this.scale.height * 0.34);
        // Keep 3-chevron arrow strictly inside unobstructed sky safe-zone (never overlapping top-left stamina or top-right clock/exit!)
        const minCx = Math.min(this.scale.width * 0.36, 138);
        const maxCx = Math.max(this.scale.width * 0.64, this.scale.width - 210);
        const cx = Math.max(minCx, Math.min(maxCx, fishScreenX));
        const targetY = snap.fishBehavior === 'JUMPING' ? Math.min(horizonY - 28, fishScreenY - 12) : fishScreenY;
        const cy = Math.max(60, Math.min(this.scale.height - 64, targetY));
        guide.style.display = 'flex';
        guide.style.transform = `translate3d(${Math.round(cx - halfW)}px, ${Math.round(cy - halfH)}px, 0)`;
      } else {
        guide.style.display = 'none';
      }
    }

    // 4. Real Fishing-Capable Berry Spirit Skill Slots (0..3 Apple Minimal Matte Glass, ZERO neon glow!)
    const skillsWrap = el.querySelector<HTMLDivElement>('#fSkillsWrap');
    if (skillsWrap) {
      skillsWrap.style.display = snap.activeSkillCount > 0 ? 'flex' : 'none';
    }
    for (let i = 0; i < 3; i++) {
      const slot = i + 1;
      const unlocked = i < snap.activeSkillCount;
      const slotWrap = el.querySelector<HTMLElement>(`#fSkillSlot${slot}`);
      if (slotWrap) slotWrap.style.display = unlocked ? 'flex' : 'none';
      if (!unlocked) continue;
      const pct = Math.round(snap.skillCharges[i]);
      const bar = el.querySelector<HTMLElement>(`#fSkillBar${slot}`);
      const btn = el.querySelector<HTMLButtonElement>(`#fSkill${slot}`);
      if (bar) bar.style.width = `${pct}%`;
      if (btn) {
        const ready = snap.state === 'FIGHT' && pct >= 100;
        btn.style.opacity = ready ? '1' : '0.8';
        btn.style.transform = ready ? 'scale(1.04)' : 'scale(1)';
        btn.style.borderColor = ready ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.66)';
        btn.style.background = ready
          ? 'linear-gradient(155deg,rgba(255,255,255,0.44) 0%,rgba(255,255,255,0.16) 50%,rgba(190,232,255,0.28) 100%)'
          : 'linear-gradient(155deg,rgba(255,255,255,0.28) 0%,rgba(255,255,255,0.08) 50%,rgba(190,228,255,0.14) 100%)';
      }
    }

    // 5. Apple Minimal Matte Glass Reel Button + Thin Matte Circular Tension Ring (ZERO neon drop-shadow!)
    const reelWrap = el.querySelector<HTMLDivElement>('#fReelWrap');
    const tenSvg = el.querySelector<SVGSVGElement>('#fTensionSvg');
    const tenArc = el.querySelector<SVGCircleElement>('#fTensionArc');
    const guardTick = el.querySelector<SVGLineElement>('#fGuardTick');
    const knob = el.querySelector<HTMLElement>('#fDragKnob');
    const reelBtn = el.querySelector<HTMLButtonElement>('#fReelBtn');

    if (knob) {
      knob.style.transform = `translate3d(${Math.round(this.dragKnobX)}px, ${Math.round(this.dragKnobY)}px, 0)`;
    }

    const fighting = snap.state === 'FIGHT';
    const danger = fighting && snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN;
    const guarded = fighting && snap.lineGuardTimer > 0;

    if (reelWrap) reelWrap.classList.toggle('f-reel-danger', danger);
    if (tenSvg) tenSvg.style.opacity = fighting ? '1' : '0';
    if (tenArc && fighting) {
      const clamped = Math.max(0, Math.min(100, snap.tension));
      tenArc.style.strokeDashoffset = (TENSION_RING_CIRC * (1 - clamped / 100)).toFixed(2);
      const ringCol = guarded
        ? '#a2dce8'
        : danger
          ? '#d9534f'
          : snap.tension < GAME_CONFIG.FIGHT.LOW_TENSION_WARN
            ? '#9ec5de'
            : snap.tension > 64
              ? '#e2b666'
              : '#78cfa8';
      tenArc.style.stroke = ringCol;
    }
    if (guardTick) guardTick.style.display = guarded ? 'block' : 'none';

    if (reelBtn) {
      reelBtn.style.background = danger
        ? 'linear-gradient(155deg,rgba(242,132,126,0.34) 0%,rgba(217,83,79,0.18) 52%,rgba(255,190,186,0.22) 100%)'
        : guarded
          ? 'linear-gradient(155deg,rgba(204,244,255,0.38) 0%,rgba(162,220,232,0.18) 52%,rgba(220,248,255,0.24) 100%)'
          : snap.reeling
            ? 'linear-gradient(155deg,rgba(255,255,255,0.44) 0%,rgba(255,255,255,0.16) 50%,rgba(196,232,255,0.26) 100%)'
            : 'linear-gradient(155deg,rgba(255,255,255,0.34) 0%,rgba(255,255,255,0.10) 48%,rgba(190,228,255,0.20) 100%)';
      reelBtn.style.borderColor = danger
        ? 'rgba(236, 128, 122, 0.94)'
        : guarded
          ? 'rgba(186, 236, 246, 0.92)'
          : 'rgba(255, 255, 255, 0.8)';
    }

    // 6. Debug Panel (hidden by default; toggle with F9 or SHOW_DEBUG = true)
    const dbg = el.querySelector<HTMLDivElement>('#fDbgPanel');
    if (dbg) {
      dbg.style.display = this.debugOpen ? 'block' : 'none';
      if (this.debugOpen) {
        dbg.textContent =
          `HP: ${snap.fishHp.toFixed(0)}/${snap.fishMaxHp} (${snap.fishHpPct.toFixed(0)}%)\n` +
          `Tension: ${snap.tension.toFixed(1)}% [${snap.tensionZone}]\n` +
          `Distance: ${snap.distance.toFixed(1)}m / ${snap.maxDistance}m\n` +
          `Behavior: ${snap.fishBehavior} (Jumps ${snap.jumpsDone}/${snap.maxJumps})\n` +
          `timeScale: ${snap.timeScale.toFixed(2)}x · Berry: ${snap.activeSkillCount}`;
      }
    }
  }

  private refreshHudMeta(): void {
    const el = this.hudEl;
    const actRow = this.topActionsEl;
    const s = this.initData.getState();
    if (!el || !this.sim || !s) return;
    const snap = this.sim.snapshot();
    const land = this.scale.width >= this.scale.height;

    const rotPill = el.querySelector<HTMLElement>('#fRotatePill');
    const rotTxt = el.querySelector<HTMLElement>('#fRotateTxt');
    const rotBtn = el.querySelector<HTMLButtonElement>('#fRotateDismiss');
    if (rotPill && rotTxt && rotBtn) {
      rotPill.style.display = !land && !this.portraitDismissed && snap.state === 'CAST' && snap.castSubPhase === 'IDLE' ? 'flex' : 'none';
      rotTxt.textContent = t('deep_sea.rotate_hint');
      rotBtn.textContent = t('deep_sea.rotate_skip');
    }

    const exitBtn = actRow?.querySelector<HTMLButtonElement>('#fExitBtn');
    if (exitBtn) exitBtn.textContent = t('deep_sea.btn_back');

    const switchBtn = actRow?.querySelector<HTMLButtonElement>('#fSwitchBtn');
    if (switchBtn) {
      const list = unlockedIslands(s);
      switchBtn.style.display = this.initData.hasBoat && list.length > 1 ? 'inline-flex' : 'none';
      switchBtn.textContent = t('deep_sea.btn_switch_island');
    }
  }

  private drawOceanFxAndRod(
    snap: DeepSeaSnapshot,
    fishScreenX: number,
    fishScreenY: number,
    waterSurfaceY: number,
    perspScale: number
  ): void {
    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    const pal = OCEAN_PALETTE[snap.island];

    // 1. Sparkling 2.5D Ocean Waves, Fish Wake & Splash Droplets
    if (this.waterFxGfx) {
      const wg = this.waterFxGfx;
      wg.clear();

      // Natural organic scattered sea-ripple glints (irregular tapered shimmer ovals — zero robotic ruler lines!)
      const rippleCount = Math.max(18, Math.round(34 * Math.max(0.5, this.quality.waterLayers / 6)));
      for (let i = 0; i < rippleCount; i++) {
        // Golden-ratio quasi-random depth & horizontal scatter so ripples NEVER form repetitive grid rows
        const zNorm = ((i * 0.6180339887) % 1);
        const z = 1.2 + zNorm * 5.6;
        const p = project25D(z, horizonY + 8, height - 12);
        const drift = (6 + (1 - zNorm) * 14) * (i % 2 === 0 ? 1 : -1);
        const baseX = ((i * 239.3 + this.wavePhase * drift) % (width + 90) + (width + 90)) % (width + 90) - 45;
        const rx = (10 + (1 - zNorm) * 28) * (0.75 + ((i * 19) % 7) * 0.08);
        const ry = Math.max(0.8, (1 - zNorm) * 2.1);
        const yOff = Math.sin(this.wavePhase * 1.1 + i * 1.7) * (0.8 + (1 - zNorm) * 1.4);
        const shimmer = 0.55 + 0.45 * Math.sin(this.wavePhase * 1.6 + i * 2.3);
        const nearSun = 1 - Math.min(1, Math.abs(baseX / Math.max(1, width) - 0.52) * 2.1);
        wg.fillStyle(pal.glint, (0.09 + (1 - zNorm) * 0.11 + nearSun * 0.08) * shimmer);
        wg.fillEllipse(baseX, p.y + yOff, rx, ry);
      }

      // Painterly seafoam wake & wispy spray plumes around fighting fish (zero extra textures/VRAM!)
      if (snap.state === 'FIGHT') {
        const activeThrash = snap.fishBehavior === 'THRASH_SIDE' ? 1.25 : 1.0;
        const wakeRx = (40 + Math.sin(this.wavePhase * 7.5) * 6) * (0.68 + perspScale * 0.72) * activeThrash;
        const wakeRy = wakeRx * 0.27;
        // Soft painterly seafoam core & outer mist
        wg.fillStyle(0xf8fdfd, snap.fishBehavior === 'JUMPING' ? 0.16 : 0.34);
        wg.fillEllipse(fishScreenX, waterSurfaceY, wakeRx * 1.15, wakeRy * 1.22);
        wg.fillStyle(0xd8f4f4, snap.fishBehavior === 'JUMPING' ? 0.12 : 0.24);
        wg.fillEllipse(fishScreenX, waterSurfaceY + 2, wakeRx * 1.65, wakeRy * 1.42);
        // Subtle twin white expanding water ripples
        wg.lineStyle(2.2, 0xffffff, snap.fishBehavior === 'JUMPING' ? 0.38 : 0.72);
        wg.strokeEllipse(fishScreenX, waterSurfaceY, wakeRx * 1.95, wakeRy * 1.95);
        wg.lineStyle(1.2, 0xe2f8f8, 0.42);
        wg.strokeEllipse(fishScreenX, waterSurfaceY, wakeRx * 2.75, wakeRy * 2.75);
        // Varied organic white crest plumes along surface while thrashing/fighting
        if (snap.fishBehavior !== 'JUMPING') {
          for (let k = -2; k <= 2; k++) {
            const ph = this.wavePhase * 8.5 + k * 1.9;
            const lift = Math.abs(Math.sin(ph));
            const px = fishScreenX + k * wakeRx * 0.30 + Math.sin(ph * 0.8) * 3.5;
            const py = waterSurfaceY - lift * (8 + activeThrash * 7);
            const rw = (3.0 + (2 - Math.abs(k)) * 1.1) * (0.72 + perspScale * 0.42);
            wg.fillStyle(0xfafefe, 0.58 + lift * 0.24);
            wg.fillEllipse(px, py, rw * 1.35, rw * 0.85);
          }
        }
      }

      // Draw organic tapered water spray droplets (subtle soft outer mist + crisp white droplet streaks)
      for (const d of this.droplets) {
        if (!d.active) continue;
        const alpha = Math.max(0, Math.min(0.88, d.life / d.maxLife));
        const sp = Math.hypot(d.vx, d.vy);
        if (sp > 55) {
          const nx = d.vx / sp;
          const ny = d.vy / sp;
          const tail = Math.min(8, sp * 0.032);
          wg.lineStyle(Math.max(1.2, d.r * 0.72), 0xf4fbfc, alpha * 0.65);
          wg.lineBetween(d.x - nx * tail, d.y - ny * tail, d.x, d.y);
        }
        wg.fillStyle(0xffffff, alpha);
        wg.fillEllipse(d.x, d.y, d.r * 1.15, d.r * 0.85);
      }
    }

    // 2. Procedural First-Person Fishing Rod (Quadratic Bezier Curve) + Live Fishing Line (Colored by Rod Lv!)
    if (this.rodGfx) {
      const rg = this.rodGfx;
      rg.clear();

      const rodPal = ROD_PALETTES[Math.max(0, Math.min(ROD_PALETTES.length - 1, snap.rodLevel))];

      // Anchor rod handle at bottom-right directly behind the translucent circular reel button (like the reference GIF!)
      const p0x = Math.min(width - 54, Math.max(width * 0.78, width - 78));
      const p0y = height + 24;

      // Natural resting straight rod geometry (bend === 0 when idle / CAST / WAIT / tension === 0!)
      const restTipX = p0x - Math.min(132, width * 0.145);
      const restTipY = Math.max(horizonY * 0.74, height * 0.25);
      const straightMidX = (p0x + restTipX) * 0.5;
      const straightMidY = (p0y + restTipY) * 0.5;

      const tenNorm = snap.state === 'FIGHT' ? Math.max(0, Math.min(1, snap.tension / 100)) : 0;
      // Dramatic sweeping GIF-style arch as soon as fish is hooked (stays 0° straight when idle!)
      const flex = snap.state === 'FIGHT' ? Math.min(1, 0.36 + Math.pow(tenNorm, 0.72) * 0.74) : 0;
      const shakeX = tenNorm > 0.8 ? Math.sin(this.wavePhase * 46) * 3.8 : 0;

      let p1x = straightMidX;
      let p1y = straightMidY;
      let p2x = restTipX;
      let p2y = restTipY;

      if (flex > 0.001) {
        // Tip sweeps dramatically across toward (fishX, fishY) with lively whip-tip droop!
        const targetPullX = restTipX + (fishScreenX - restTipX) * (0.42 + flex * 0.42) + shakeX;
        const targetPullY =
          restTipY +
          (fishScreenY - restTipY) * (0.18 + flex * 0.42) +
          flex * 76 +
          (snap.fishBehavior === 'JUMPING' ? -38 : 0);
        p2x = restTipX + (targetPullX - restTipX) * Math.min(1, 0.52 + flex * 0.48);
        p2y = Math.max(horizonY * 0.42, Math.min(height * 0.74, restTipY + (targetPullY - restTipY) * Math.min(1, 0.52 + flex * 0.48)));

        // High arched Bezier shoulder creates the signature Fishing Strike curved fishing rod silhouette!
        p1x = straightMidX + flex * 56;
        p1y = straightMidY - flex * 96;
      }

      // Helper evaluating Quadratic Bezier at u in [0..1]
      const bez = (u: number): [number, number] => {
        const omt = 1 - u;
        return [
          omt * omt * p0x + 2 * omt * u * p1x + u * u * p2x,
          omt * omt * p0y + 2 * omt * u * p1y + u * u * p2y,
        ];
      };

      // Draw tapered procedural rod across 20 smooth segments using Lv-based RodPalette!
      const segs = 20;
      let [prevX, prevY] = bez(0);
      for (let i = 1; i <= segs; i++) {
        const u = i / segs;
        const [nx, ny] = bez(u);
        const thick = Math.max(2.2, 13.5 * (1 - u * 0.82));
        const col = u < 0.2 ? rodPal.handle : u < 0.32 ? rodPal.cork : u > 0.8 ? rodPal.tip : rodPal.blank;
        rg.lineStyle(thick, col, 1);
        rg.lineBetween(prevX, prevY, nx, ny);
        // Glossy specular highlight ridge along upper rod
        rg.lineStyle(Math.max(1, thick * 0.26), rodPal.highlight, 0.72);
        rg.lineBetween(prevX - 1, prevY - 1, nx - 1, ny - 1);
        prevX = nx;
        prevY = ny;
      }

      // Draw 5 sleek integrated metallic rod guide brackets hugging the Bezier spine (no floating wireframe circles!)
      for (const u of [0.38, 0.54, 0.69, 0.83, 0.96]) {
        const [gx, gy] = bez(u);
        const [gx2, gy2] = bez(Math.min(1, u + 0.02));
        const tx = gx2 - gx;
        const ty = gy2 - gy;
        const tl = Math.hypot(tx, ty) || 1;
        // Outward normal pointing slightly up-right off the rod spine
        const nx = ty / tl;
        const ny = -tx / tl;
        const gr = 3.2 * (1 - u * 0.48);
        rg.fillStyle(rodPal.eyelet, 0.9);
        rg.fillCircle(gx, gy, Math.max(1.2, gr * 0.65));
        rg.lineStyle(1.3, rodPal.eyelet, 0.92);
        rg.strokeCircle(gx + nx * (gr + 0.8), gy + ny * (gr + 0.8), gr);
      }

      // Natural translucent silver-ivory monofilament fishing line (shifts calmly to muted coral-red at danger tension!)
      if (snap.state === 'FIGHT' || (snap.state === 'CAST' && (snap.castSubPhase === 'FLYING' || snap.castSubPhase === 'WAITING_BITE'))) {
        const lineCol =
          snap.lineGuardTimer > 0
            ? 0xa6dce8
            : snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN
              ? 0xd9534f
              : 0xf4f7f5;
        const lx = fishScreenX;
        const ly = snap.state === 'FIGHT' ? fishScreenY : waterSurfaceY;
        const slack = snap.state === 'FIGHT' ? (snap.reeling ? 3.5 : Math.max(9, (100 - snap.tension) * 0.36)) : 14;
        const midX = (p2x + lx) * 0.5;
        const midY = (p2y + ly) * 0.5 + slack;

        rg.lineStyle(snap.state === 'FIGHT' ? 1.55 : 1.2, lineCol, snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN ? 0.9 : 0.74);
        rg.beginPath();
        rg.moveTo(p2x, p2y);
        const lSegs = 10;
        for (let i = 1; i <= lSegs; i++) {
          const u = i / lSegs;
          const omt = 1 - u;
          rg.lineTo(omt * omt * p2x + 2 * omt * u * midX + u * u * lx, omt * omt * p2y + 2 * omt * u * midY + u * u * ly);
        }
        rg.strokePath();
      }
    }
  }

  override update(_time: number, deltaMs: number): void {
    if (!this.ready || !this.sim) return;
    const iw = Math.max(1, window.innerWidth || this.scale.width);
    const ih = Math.max(1, window.innerHeight || this.scale.height);
    if (iw !== this.lastViewW || ih !== this.lastViewH || this.scale.width !== iw || this.scale.height !== ih) {
      this.syncViewportSize();
    }

    const dtSec = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    const blocked = !!this.initData.isBlocked?.();
    this.initData.onUpdate(dtSec);
    if (!blocked) this.sim.step(dtSec);
    const snap = this.sim.snapshot();

    // Scale wave & splash visuals cleanly with slow-mo timeScale (0.55 during JUMPING!)
    const visDt = blocked ? 0 : dtSec * snap.timeScale;
    this.wavePhase += visDt * 1.9;
    if (this.dragFlashTimer > 0) this.dragFlashTimer = Math.max(0, this.dragFlashTimer - dtSec);

    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    const land = width >= height;

    // 2.5D Fish Projection from distance (sky & island open above with zero bulky top-center box!)
    const distNorm = Math.max(
      0,
      Math.min(1, (snap.distance - GAME_CONFIG.FIGHT.MIN_DISTANCE) / Math.max(1, snap.maxDistance - GAME_CONFIG.FIGHT.MIN_DISTANCE))
    );
    const proj = project25D(1.35 + distNorm * 4.8, horizonY + 34, height * 0.82);
    const waterSurfaceY = proj.y;
    const perspScale = proj.scale;
    const fishScreenX = width * (0.5 + snap.fishX * 0.36);
    const jumpScaleMult = 0.72 + (1 - distNorm) * 0.58;
    const minJumpY = Math.max(82, horizonY * 0.62);
    const maxVisualJump = Math.max(68, waterSurfaceY - minJumpY);
    const visualJumpOffset =
      (snap.jumpYOffset / GAME_CONFIG.BEHAVIOR.JUMP_HEIGHT_PX) *
      Math.min(maxVisualJump, GAME_CONFIG.BEHAVIOR.JUMP_HEIGHT_PX * jumpScaleMult);
    const fishScreenY = waterSurfaceY + visualJumpOffset;

    // 2-Stage Splash Triggers (Takeoff + Landing!)
    if (snap.splashTakeoffSeq !== this.lastTakeoffSeq) {
      this.lastTakeoffSeq = snap.splashTakeoffSeq;
      this.spawnSplashBurst(fishScreenX, waterSurfaceY, false);
    }
    if (snap.splashLandingSeq !== this.lastLandingSeq) {
      this.lastLandingSeq = snap.splashLandingSeq;
      this.spawnSplashBurst(fishScreenX, waterSurfaceY, true);
    }

    // Continuous lively white ocean spray while fighting/thrashing on water surface (zero-alloc pool, scales with particleScale)
    if (snap.state === 'FIGHT' && snap.fishBehavior !== 'JUMPING') {
      const rate = (snap.fishBehavior === 'THRASH_SIDE' ? 32 : 16) * Math.max(0.25, this.quality.particleScale);
      this.wakeSpawnAcc += visDt * rate;
      let guard = 0;
      while (this.wakeSpawnAcc >= 1 && guard < 4) {
        this.wakeSpawnAcc -= 1;
        guard++;
        const d = this.droplets.find(p => !p.active);
        if (d && this.quality.particleScale > 0) {
          d.active = true;
          d.x = fishScreenX + (Math.random() - 0.5) * 34;
          d.y = waterSurfaceY + (Math.random() - 0.5) * 4;
          d.vx = (Math.random() - 0.5) * (snap.fishBehavior === 'THRASH_SIDE' ? 145 : 95);
          d.vy = -72 - Math.random() * (snap.fishBehavior === 'THRASH_SIDE' ? 105 : 68);
          d.r = 2.0 + Math.random() * 2.8;
          d.maxLife = 0.36 + Math.random() * 0.26;
          d.life = d.maxLife;
        }
      }
    }

    // Emit one-shot SFX & Toast events
    if (snap.lastEvent && snap.lastEventSeq !== this.lastEventSeqSeen) {
      this.lastEventSeqSeen = snap.lastEventSeq;
      if (snap.lastEvent === 'cast_splash') {
        this.initData.onSfx('splash');
      } else if (snap.lastEvent === 'fight_start') {
        this.initData.onSfx('bite');
      } else if (snap.lastEvent === 'jump_takeoff') {
        this.initData.onSfx('fish_jump');
      } else if (snap.lastEvent === 'jump_fail') {
        this.initData.onSfx('error');
        this.initData.onToast(t('deep_sea.jump_fail_toast'), 'bad');
      } else if (snap.lastEvent === 'jump_wrong_swipe') {
        this.initData.onSfx('error');
        this.initData.onToast(t('deep_sea.jump_wrong_toast'), 'bad');
      } else if (snap.lastEvent === 'win' && snap.fishId) {
        this.handleWin(snap.fishId);
      } else if (snap.lastEvent === 'line_snap') {
        this.initData.onSfx('error');
        this.initData.onToast(t('deep_sea.line_snap_toast'), 'bad');
      } else if (snap.lastEvent === 'fish_escaped') {
        this.initData.onSfx('error');
        this.initData.onToast(t('deep_sea.escape_far'), 'bad');
      }
      this.refreshHudMeta();
    }

    // Screen Shake trigger on jump fail
    const nowMs = performance.now();
    if (snap.screenShake > 0.35 && nowMs - this.lastShakeAt > 380) {
      this.lastShakeAt = nowMs;
      this.cameras.main.shake(220, 0.012);
    }

    // Tension warning & reel audio ticks
    if (snap.state === 'FIGHT' && snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN && nowMs - this.lastWarnAt > 680) {
      this.lastWarnAt = nowMs;
      this.initData.onSfx('tension_warn');
    }
    if (snap.state === 'FIGHT' && snap.reeling && nowMs - this.lastTickAt > 175) {
      this.lastTickAt = nowMs;
      this.initData.onSfx('reel_tick');
    }

    // Update splash ring sprites
    for (const r of this.splashRings) {
      if (r.life <= 0) continue;
      r.life -= visDt;
      if (r.life <= 0) {
        r.sp.setVisible(false);
      } else {
        const p = 1 - r.life / r.maxLife;
        r.sp.setScale((0.4 + p * 1.45) * r.baseScale).setAlpha((1 - p) * 0.9);
      }
    }

    // Update water spray droplets with gravity
    for (const d of this.droplets) {
      if (!d.active) continue;
      d.life -= visDt;
      if (d.life <= 0) {
        d.active = false;
      } else {
        d.x += d.vx * visDt;
        d.y += d.vy * visDt;
        d.vy += 420 * visDt;
      }
    }

    // Update bobber (CAST waiting)
    if (this.bobberImg) {
      const showBob = snap.state === 'CAST' && (snap.castSubPhase === 'FLYING' || snap.castSubPhase === 'WAITING_BITE');
      this.bobberImg.setVisible(showBob);
      if (showBob) {
        this.bobberImg
          .setPosition(fishScreenX, waterSurfaceY + Math.sin(this.wavePhase * 4) * 3)
          .setScale(0.7 + perspScale * 0.7);
      }
    }

    // Update 2.5D Fish Sprite (distance scaling + airborne parabola + pitch rotation!)
    if (this.fishImg) {
      const showFish = snap.state === 'FIGHT' && !!snap.fishId;
      this.fishImg.setVisible(showFish);
      if (showFish && snap.fishId) {
        const fKey = `fish_${snap.fishId}`;
        if (this.fishImg.frame?.name !== fKey && this.textures.get('fishing_25d')?.has(fKey)) {
          this.fishImg.setTexture('fishing_25d', fKey);
        }
        // Sleeker, ~40% smaller 2.5D fish scaling (0.42x..0.90x on landscape, 0.36x..0.77x on portrait)
        const fScale = (0.42 + (1 - distNorm) * 0.48) * (land ? 1.0 : 0.86);
        const wiggle =
          snap.fishBehavior === 'THRASH_SIDE'
            ? Math.sin(nowMs * 0.032) * 0.24
            : snap.fishBehavior === 'STUNNED'
              ? Math.sin(nowMs * 0.012) * 0.14
              : 0;
        const rot = snap.fishBehavior === 'JUMPING' ? snap.jumpPitch : wiggle;
        this.fishImg
          .setPosition(fishScreenX, fishScreenY)
          .setScale(fScale)
          .setFlipX(snap.fishFacing < 0)
          .setRotation(rot)
          .setAlpha(snap.fishBehavior === 'JUMPING' ? 1.0 : 0.95);
        if (snap.fishBehavior === 'STUNNED') this.fishImg.setTint(0xfff4a8);
        else this.fishImg.clearTint();
      }
    }

    // Night/dusk ambient tint
    const s = this.initData.getState();
    if (this.nightTint && s) {
      const min = ((s.time.min % 1440) + 1440) % 1440;
      const alpha = min >= 19 * 60 ? Math.min(0.45, (min - 19 * 60) / 180) : min < 6 * 60 ? 0.35 : 0;
      this.nightTint.setAlpha(alpha);
    }

    this.drawOceanFxAndRod(snap, fishScreenX, fishScreenY, waterSurfaceY, perspScale);

    // Draw sleek minimal pure-white swipe blade trace (zero neon bloom)
    if (this.slashGfx) {
      const sg = this.slashGfx;
      sg.clear();
      for (let i = this.slashPts.length - 1; i >= 0; i--) {
        this.slashPts[i].life -= dtSec;
        if (this.slashPts[i].life <= 0) this.slashPts.splice(i, 1);
      }
      if (this.slashPts.length >= 2) {
        const n = this.slashPts.length;
        for (let i = 1; i < n; i++) {
          const a = this.slashPts[i - 1];
          const b = this.slashPts[i];
          const frac = (i / (n - 1)) * Math.max(0, b.life / b.maxLife);
          sg.lineStyle(Math.max(1, 3.2 * frac), 0xffffff, 0.88 * frac);
          sg.lineBetween(a.x, a.y, b.x, b.y);
        }
      }
    }

    this.updateLiveHud(snap, fishScreenX, fishScreenY);

    if (nowMs - this.lastHudMetaMs >= 250) {
      this.lastHudMetaMs = nowMs;
      this.refreshHudMeta();
    }
  }

  private cleanup(): void {
    this.ready = false;
    if (this.catchBannerTimer) { clearTimeout(this.catchBannerTimer); this.catchBannerTimer = null; }
    if (this.keyDownHandler) { window.removeEventListener('keydown', this.keyDownHandler); this.keyDownHandler = null; }
    if (this.keyUpHandler) { window.removeEventListener('keyup', this.keyUpHandler); this.keyUpHandler = null; }
    if (this.resizeHandler) { this.scale.off('resize', this.resizeHandler); this.resizeHandler = null; }
    if (this.winResizeHandler) { window.removeEventListener('resize', this.winResizeHandler); this.winResizeHandler = null; }
    this.hudEl?.remove();
    this.hudEl = null;
    this.topActionsEl?.remove();
    this.topActionsEl = null;
    this.sim = null;
    this.bgGfx = null;
    this.waterFxGfx = null;
    this.rodGfx = null;
    this.slashGfx = null;
    this.slashPts = [];
    this.screenSwipeActive = false;
    this.lastSwipeMode = '';
    this.horizonImg = null;
    this.fishImg = null;
    this.bobberImg = null;
    this.caughtFishImg = null;
    this.nightTint = null;
    this.splashRings = [];
    this.droplets = [];
    this.reelPointerId = null;
    this.lastViewW = 0;
    this.lastViewH = 0;
    if (this.textures.exists('fishing_25d')) {
      this.textures.remove('fishing_25d');
    }
  }
}

export type { FishBehavior };
