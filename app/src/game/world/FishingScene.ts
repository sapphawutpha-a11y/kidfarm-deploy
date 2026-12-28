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
  FISH,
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
  treasureLoot,
  unlockedIslands,
  type ActiveSkillId,
  type CastGrade,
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

// Two-layer Apple Minimal Rotary Reel Mechanism: stationary glass dial + visibly spinning crank arm & knob!
const SVG_REEL_DIAL =
  '<svg id="fReelDial" viewBox="0 0 64 64" width="60" height="60" aria-hidden="true" style="position:absolute;pointer-events:none;" fill="none">' +
  '<circle cx="32" cy="32" r="24" stroke="rgba(255,255,255,0.34)" stroke-width="1.4" stroke-dasharray="2.5 5.5"/>' +
  '<circle cx="32" cy="32" r="14.5" stroke="rgba(255,255,255,0.52)" stroke-width="1.35"/>' +
  '<circle cx="32" cy="32" r="4.2" fill="rgba(255,255,255,0.92)" stroke="rgba(12,30,48,0.36)" stroke-width="1"/>' +
  '</svg>';

const SVG_REEL_CRANK =
  '<svg id="fReelCrank" viewBox="0 0 64 64" width="60" height="60" aria-hidden="true" style="position:absolute;pointer-events:none;will-change:transform;" fill="none">' +
  '<line x1="32" y1="32" x2="50" y2="32" stroke="rgba(12,30,48,0.42)" stroke-width="6.2" stroke-linecap="round"/>' +
  '<line x1="32" y1="32" x2="50" y2="32" stroke="rgba(255,255,255,0.96)" stroke-width="3.6" stroke-linecap="round"/>' +
  '<circle cx="51" cy="32" r="6.2" fill="rgba(12,30,48,0.36)"/>' +
  '<circle cx="51" cy="32" r="4.8" fill="#ffffff" stroke="rgba(200,234,255,0.95)" stroke-width="1.2"/>' +
  '</svg>';

const SVG_CAST_ARC =
  '<svg id="fCastIcon" viewBox="0 0 56 56" width="46" height="46" aria-hidden="true" style="position:absolute;pointer-events:none;transition:opacity 0.14s;" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M16 40 Q22 18 42 15" stroke="rgba(12,30,48,0.38)" stroke-width="4.4"/>' +
  '<path d="M16 40 Q22 18 42 15" stroke="#ffffff" stroke-width="2.2"/>' +
  '<path d="M35 11 L43 15 L37 22" stroke="rgba(12,30,48,0.38)" stroke-width="4.2"/>' +
  '<path d="M35 11 L43 15 L37 22" stroke="#ffffff" stroke-width="2.1"/>' +
  '<circle cx="15" cy="41" r="2.6" fill="#ffffff"/>' +
  '</svg>';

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
  private catchCardOpen = false;
  private catchCardData: {
    fishId: FishId;
    isNew: boolean;
    where: 'bag' | 'chest' | 'overflow';
    price: number;
    owned: number;
    island: IslandId;
    islandDone: number;
    islandTotal: number;
    castGrade: CastGrade;
    unlockedIsland: IslandId | null;
  } | null = null;

  // Hold-and-Drag pointer state on bottom-right reel button + separate multi-touch swipe pointer
  private reelPointerId: number | null = null;
  private swipePointerId: number | null = null;
  private dragOriginX = 0;
  private dragOriginY = 0;
  private dragKnobX = 0;
  private dragKnobY = 0;
  private dragFlashTimer = 0;
  private reelSpinDeg = -35;
  private reelSpinVel = 0;
  private reelLineSpan = 0.55; // Smoothed 0..1 visual span for right-edge vertical dynamic reel gauge!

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
  private blurHandler: (() => void) | null = null;
  private visHandler: (() => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private winResizeHandler: (() => void) | null = null;
  private loadCompleteHandler: (() => void) | null = null;
  private loadErrorHandler: (() => void) | null = null;

  constructor() {
    super({ key: 'FishingScene', active: false });
  }

  init(data: FishingSceneInitData): void {
    this.initData = data;
    this.quality = data.getQuality();
    this.ready = false;
    this.portraitDismissed = false;
    this.debugOpen = SHOW_DEBUG;
    this.catchCardOpen = false;
    this.catchCardData = null;
    this.lastEventSeqSeen = 0;
    this.lastTakeoffSeq = 0;
    this.lastLandingSeq = 0;
    this.reelSpinDeg = -35;
    this.reelSpinVel = 0;
  }

  private mountTopActionsEarly(): void {
    this.topActionsEl?.remove();
    const uiRoot = document.getElementById('ui') ?? document.body;
    const hudRight = document.querySelector<HTMLElement>('#hud .hud-right');
    const actRow = document.createElement('div');
    actRow.id = 'fTopRightActions';
    actRow.className = 'hud-fish-row';
    actRow.style.cssText = 'pointer-events:auto;';
    actRow.innerHTML = `
      <button type="button" class="btn small sky" id="fSwitchBtn" style="display:none;padding:4px 10px;min-height:30px;font-size:11.5px;white-space:nowrap;"></button>
      <button type="button" class="btn small danger" id="fExitBtn" style="padding:4px 12px;min-height:30px;font-size:12px;white-space:nowrap;"></button>
    `;
    const exitBtn = actRow.querySelector<HTMLButtonElement>('#fExitBtn');
    if (exitBtn) {
      exitBtn.textContent = t('deep_sea.btn_back');
      exitBtn.addEventListener('click', () => this.initData.onExit());
    }
    actRow.querySelector('#fSwitchBtn')?.addEventListener('click', () => {
      const s = this.initData.getState();
      if (!s || !this.sim) return;
      const list = unlockedIslands(s);
      if (list.length <= 1) return;
      const curIdx = list.indexOf(this.sim.island);
      this.switchIsland(list[(curIdx + 1) % list.length]);
    });
    if (hudRight) {
      hudRight.appendChild(actRow);
    } else {
      actRow.style.cssText =
        'position:fixed;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));z-index:32;display:flex;gap:6px;pointer-events:auto;';
      uiRoot.appendChild(actRow);
    }
    this.topActionsEl = actRow;
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    this.cameras.main.setBackgroundColor('#4aaee0');
    // R1-P1-01 fix: mount Exit button & Escape handler BEFORE atlas download so load failures never soft-lock!
    this.mountTopActionsEarly();
    this.bindKeys();

    if (this.textures.exists('fishing_25d')) {
      this.setupScene();
      return;
    }

    const base = `${getAssetBaseUrl()}assets/atlases/`;
    this.loadCompleteHandler = () => {
      if (this.scene?.isActive('FishingScene')) {
        this.setupScene();
      } else if (this.textures.exists('fishing_25d')) {
        // R1-P1-02 fix: if player exited mid-load, immediately free the late-arriving atlas from VRAM!
        this.textures.remove('fishing_25d');
      }
    };
    this.loadErrorHandler = () => {
      if (!this.scene?.isActive('FishingScene')) return;
      const errMsg = t('deep_sea.load_error');
      this.initData.onToast(errMsg !== 'deep_sea.load_error' ? errMsg : t('deep_sea.btn_back'), 'bad');
      this.initData.onExit();
    };
    this.load.atlas('fishing_25d', `${base}fishing_25d_atlas.webp`, `${base}fishing_25d_atlas.json`);
    this.load.once(Phaser.Loader.Events.COMPLETE, this.loadCompleteHandler);
    this.load.once(Phaser.Loader.Events.FILE_LOAD_ERROR, this.loadErrorHandler);
    this.load.start();
  }

  /** Exposed strictly for ?qa=1 live visual verification. */
  qaDebugControl(
    action: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3',
    fishId?: FishId,
    slashDir?: SwipeDir
  ): void {
    if (!this.sim) return;
    if (action !== 'catch_card' && action !== 'skills' && !action.startsWith('companions')) {
      this.dismissCatchCard(false);
    }
    if (action === 'cast_aim') {
      this.sim.resetToCast();
      this.sim.startAim();
      this.sim.castPower = 0.78;
    } else if (action === 'cast_fly') {
      this.sim.resetToCast();
      this.sim.startAim();
      this.sim.castPower = 0.8;
      this.sim.releaseCast();
      this.sim.step(GAME_CONFIG.CAST.FLY_DURATION * 0.45);
    } else if (action === 'catch_card') {
      const islandBoss: Readonly<Record<IslandId, FishId>> = {
        coral_bay: 'grouper_giant',
        deep_trench: 'sailfish',
        emerald_abyss: 'golden_marlin',
      };
      const targetFish = fishId ?? islandBoss[this.sim.island];
      this.sim.castGrade = 'perfect';
      this.sim.state = 'WIN';
      this.sim.fishId = targetFish;
      this.handleWin(targetFish);
    } else if (action === 'fight') {
      this.sim.beginFight(fishId ?? 'sailfish');
    } else if (action === 'thrash') {
      if (this.sim.state !== 'FIGHT') this.sim.beginFight(fishId ?? 'sailfish');
      this.sim.forceBehavior('THRASH_SIDE', 1);
      this.sim.tension = 50;
    } else if (action === 'jump') {
      if (this.sim.state !== 'FIGHT') this.sim.beginFight(fishId ?? 'golden_marlin');
      this.sim.fishX = Math.max(-0.2, Math.min(0.2, this.sim.fishX));
      this.sim.forceBehavior('JUMPING', 1, slashDir ?? 'down_right');
      this.sim.jumpProgress = 0.35;
      this.sim.tension = 72;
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

  private resolveActiveBait(s: GameState | null): 'none' | 'bait' | 'bait_gold' {
    if (!s) return 'none';
    if (invCount(s, 'bait_gold') > 0 && !isStarred(s, 'bait_gold')) return 'bait_gold';
    if (invCount(s, 'bait') > 0 && !isStarred(s, 'bait')) return 'bait';
    return 'none';
  }

  private setupScene(): void {
    const s = this.initData.getState();
    const ownedSpirits = s ? Array.from(new Set(s.spirits.map(sp => sp.type))) : [];
    this.sim = new DeepSeaFishingSim({
      island: this.initData.island,
      rodLevel: s?.tools.rod ?? 0,
      ownedSpirits,
      companionSpirits: this.initData.companionSpirits ?? [],
      baitKind: this.resolveActiveBait(s),
      seed: (Date.now() ^ Math.floor(Math.random() * 1e6)) >>> 0,
    });

    this.bgGfx = this.add.graphics().setDepth(0);
    const isl = DEEP_SEA_ISLANDS[this.sim.island];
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

    // Full-screen 8-way slash directly on canvas (ONLY triggers during airborne JUMPING, ignoring reelPointerId!)
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.initData.isBlocked?.() || !this.sim || this.sim.state !== 'FIGHT' || this.sim.fishBehavior !== 'JUMPING') return;
      const pid = (ptr.event as PointerEvent | undefined)?.pointerId ?? ptr.id;
      if (this.reelPointerId !== null && pid === this.reelPointerId) return;
      this.swipePointerId = pid;
      this.screenSwipeActive = true;
      this.screenSwipeOriginX = ptr.x;
      this.screenSwipeOriginY = ptr.y;
      this.pushSlashPoint(ptr.x, ptr.y, 0xffffff);
    });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (!this.screenSwipeActive || !ptr.isDown || !this.sim || this.sim.state !== 'FIGHT' || this.sim.fishBehavior !== 'JUMPING') return;
      const pid = (ptr.event as PointerEvent | undefined)?.pointerId ?? ptr.id;
      if (this.swipePointerId !== null && pid !== this.swipePointerId) return;
      this.pushSlashPoint(ptr.x, ptr.y, 0xffffff);
      const dx = ptr.x - this.screenSwipeOriginX;
      const dy = ptr.y - this.screenSwipeOriginY;
      if (Math.hypot(dx, dy) >= 24) {
        const dir = classifySwipeVector(dx, dy, this.sim.jumpSlashDir, 38);
        this.handleSwipe(dir);
        this.screenSwipeActive = false;
        this.swipePointerId = null;
      }
    });
    const clearSwipe = (ptr: Phaser.Input.Pointer) => {
      const pid = (ptr.event as PointerEvent | undefined)?.pointerId ?? ptr.id;
      if (this.swipePointerId === null || pid === this.swipePointerId) {
        this.screenSwipeActive = false;
        this.swipePointerId = null;
      }
    };
    this.input.on('pointerup', clearSwipe);
    this.input.on('pointercancel', clearSwipe);

    this.resizeHandler = () => this.layout();
    this.winResizeHandler = () => this.syncViewportSize();
    this.scale.on('resize', this.resizeHandler);
    window.addEventListener('resize', this.winResizeHandler);

    this.mountHud();
    this.syncViewportSize();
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

  private lastAtmosphereKey = '';

  private atmosphereKey(): string {
    const s = this.initData.getState();
    const min = s ? ((s.time.min % 1440) + 1440) % 1440 : 660;
    const h = min / 60;
    const tod = h >= 19.2 || h < 5.5 ? 'night' : h >= 16.5 ? 'dusk' : h < 7.5 ? 'dawn' : 'day';
    const wx = s?.weather?.today ?? 'sun';
    return `${this.sim?.island ?? this.initData.island}:${tod}:${wx}`;
  }

  private drawBackdrop(): void {
    if (!this.bgGfx) return;
    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    const island = this.sim?.island ?? 'coral_bay';
    const isl = DEEP_SEA_ISLANDS[island] ?? DEEP_SEA_ISLANDS.coral_bay;
    const pal = OCEAN_PALETTE[island] ?? OCEAN_PALETTE.coral_bay;
    const s = this.initData.getState();
    const min = s ? ((s.time.min % 1440) + 1440) % 1440 : 660;
    const h = min / 60;
    const wx = s?.weather?.today ?? 'sun';
    const isOvercast = wx === 'rain' || wx === 'storm';
    const isDusk = h >= 16.5 && h < 19.2;
    const isDawn = h >= 5.5 && h < 7.5;
    const isNight = h >= 19.2 || h < 5.5;
    this.lastAtmosphereKey = this.atmosphereKey();

    let skyTop = Phaser.Display.Color.HexStringToColor(isl.skyTop).color;
    let skyBot = Phaser.Display.Color.HexStringToColor(isl.skyBot).color;
    let oHoriz = pal.horizon;
    let oMid = pal.mid;
    let oNear = pal.near;
    if (isNight) {
      skyTop = lerpColor(skyTop, 0x0d1838, 0.72);
      skyBot = lerpColor(skyBot, 0x1e2c54, 0.68);
      oHoriz = lerpColor(oHoriz, 0x142648, 0.62);
      oMid = lerpColor(oMid, 0x0e1d3b, 0.65);
      oNear = lerpColor(oNear, 0x09142b, 0.68);
    } else if (isDusk) {
      skyTop = lerpColor(skyTop, 0x5d4c86, 0.42);
      skyBot = lerpColor(skyBot, 0xf29f6d, 0.56);
      oHoriz = lerpColor(oHoriz, 0xd48b6a, 0.36);
      oMid = lerpColor(oMid, 0x3b5878, 0.32);
    } else if (isDawn) {
      skyTop = lerpColor(skyTop, 0x86a8d8, 0.32);
      skyBot = lerpColor(skyBot, 0xf7cfa8, 0.38);
      oHoriz = lerpColor(oHoriz, 0xb8cfd6, 0.25);
    }
    if (isOvercast) {
      const ov = wx === 'storm' ? 0.52 : 0.34;
      skyTop = lerpColor(skyTop, 0x4c5d72, ov);
      skyBot = lerpColor(skyBot, 0x7b8c9e, ov);
      oHoriz = lerpColor(oHoriz, 0x526b80, ov * 0.85);
      oMid = lerpColor(oMid, 0x385268, ov * 0.85);
      oNear = lerpColor(oNear, 0x263c52, ov * 0.85);
    }

    const g = this.bgGfx;
    g.clear();

    // Smooth 24-strip sky gradient (0 .. horizonY — zero banding steps!)
    const skySteps = 24;
    const skyH = (horizonY + 2) / skySteps;
    for (let i = 0; i < skySteps; i++) {
      g.fillStyle(lerpColor(skyTop, skyBot, i / (skySteps - 1)), 1);
      g.fillRect(0, Math.floor(i * skyH), width, Math.ceil(skyH) + 1);
    }

    // Soft organic watercolor cloud wisps (varied asymmetrical silhouettes, tinted by time/weather)
    const cloudCol = isNight ? 0x5e7098 : isOvercast ? 0xc2ced8 : isDusk ? 0xffdfc4 : 0xfffdf8;
    const cloudAlphaScale = isOvercast ? 1.35 : isNight ? 0.65 : 1.0;
    const clouds: Array<[number, number, number, number, number]> = [
      [0.14, 0.24, 118, 22, 0.22],
      [0.19, 0.20, 74, 18, 0.18],
      [0.44, 0.18, 102, 16, 0.17],
      [0.77, 0.26, 134, 24, 0.21],
      [0.83, 0.21, 78, 17, 0.16],
    ];
    for (const [fx, fy, cw, ch, ca] of clouds) {
      g.fillStyle(cloudCol, Math.min(0.42, ca * cloudAlphaScale));
      g.fillEllipse(width * fx, horizonY * fy, cw, ch);
    }

    // Smooth 32-strip natural 2.5D Ocean depth gradient filling 100% down to height (no harsh bands!)
    const oceanSteps = 32;
    const oceanH = height - horizonY;
    const oStepH = oceanH / oceanSteps;
    for (let i = 0; i < oceanSteps; i++) {
      const tVal = i / (oceanSteps - 1);
      const ease = Math.pow(tVal, 0.86);
      const col = ease < 0.46 ? lerpColor(oHoriz, oMid, ease / 0.46) : lerpColor(oMid, oNear, (ease - 0.46) / 0.54);
      g.fillStyle(col, 1);
      g.fillRect(0, Math.floor(horizonY + i * oStepH), width, Math.ceil(oStepH) + 1);
    }

    // Gentle sunlit atmospheric horizon mist (seamless horizontal blend — zero hard oval shapes!)
    g.fillStyle(isDusk ? 0xffcba0 : isNight ? 0x6280aa : 0xf6f9f4, isNight ? 0.1 : 0.14);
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
      // R4-P2-01 fix: strictly cap island display height below y=8 so tall cliffs (deep_trench/emerald_abyss) never clip at y=0!
      const frameW = Math.max(1, this.horizonImg.frame?.cutWidth || this.horizonImg.width || 512);
      const frameH = Math.max(1, this.horizonImg.frame?.cutHeight || this.horizonImg.height || 160);
      const maxH = Math.max(52, horizonY - 8);
      const fitW = (width * (land ? 0.96 : 1.08)) / frameW;
      const fitH = maxH / frameH;
      this.horizonImg.setScale(Math.max(0.35, Math.min(fitW, fitH)));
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
    this.dismissCatchCard(false);
    this.sim.setIsland(next);
    const isl = DEEP_SEA_ISLANDS[this.sim.island];
    this.horizonImg?.setTexture('fishing_25d', isl.horizonFrame);
    // R4-P2-01 fix: recompute horizonImg scale & backdrop for newly selected island!
    this.layout();
    this.initData.onSfx('boat_horn');
    this.refreshHudMeta();
  }

  private dismissCatchCard(resetSim = true): void {
    if (!this.catchCardOpen && !this.catchCardData) return;
    this.catchCardOpen = false;
    this.catchCardData = null;
    const wrap = this.hudEl?.querySelector<HTMLDivElement>('#fCatchWrap');
    if (wrap) wrap.style.display = 'none';
    if (resetSim && this.sim?.state === 'WIN') {
      this.sim.resetToCast();
      this.refreshHudMeta();
    }
  }

  private renderCatchCard(): void {
    const el = this.hudEl;
    const data = this.catchCardData;
    if (!el || !data || !this.catchCardOpen) return;
    const wrap = el.querySelector<HTMLDivElement>('#fCatchWrap');
    if (!wrap) return;

    const fKey = `fish_${data.fishId}`;
    const def = FISH[data.fishId];
    const tier = def?.tier ?? 1;
    const tierColors: Readonly<Record<1 | 2 | 3, { bg: string; border: string; text: string }>> = {
      1: { bg: 'rgba(158, 197, 222, 0.22)', border: 'rgba(196, 228, 248, 0.58)', text: '#d8f0ff' },
      2: { bg: 'rgba(104, 198, 232, 0.26)', border: 'rgba(148, 228, 255, 0.72)', text: '#aef0ff' },
      3: { bg: 'rgba(242, 194, 88, 0.28)', border: 'rgba(255, 224, 138, 0.85)', text: '#ffe89e' },
    };
    const tc = tierColors[tier];

    const titleEl = el.querySelector<HTMLElement>('#fCatchTitle');
    if (titleEl) titleEl.textContent = t('deep_sea.caught_title');

    const newBadge = el.querySelector<HTMLElement>('#fCatchNewBadge');
    if (newBadge) {
      newBadge.style.display = data.isNew ? 'inline-flex' : 'none';
      newBadge.textContent = t('deep_sea.new_badge');
    }

    const castBadge = el.querySelector<HTMLElement>('#fCatchCastBadge');
    if (castBadge) {
      if (data.castGrade === 'perfect' || data.castGrade === 'great') {
        castBadge.style.display = 'inline-flex';
        castBadge.textContent = t(data.castGrade === 'perfect' ? 'deep_sea.cast_perfect_badge' : 'deep_sea.cast_great_badge');
        castBadge.style.background = data.castGrade === 'perfect' ? 'rgba(242, 194, 88, 0.26)' : 'rgba(120, 207, 168, 0.24)';
        castBadge.style.borderColor = data.castGrade === 'perfect' ? 'rgba(255, 224, 138, 0.78)' : 'rgba(154, 232, 196, 0.72)';
        castBadge.style.color = data.castGrade === 'perfect' ? '#ffebaa' : '#c6f8e0';
      } else {
        castBadge.style.display = 'none';
      }
    }

    const tierEl = el.querySelector<HTMLElement>('#fCatchTier');
    if (tierEl) {
      tierEl.textContent = t(`deep_sea.tier_${tier}`);
      tierEl.style.background = tc.bg;
      tierEl.style.borderColor = tc.border;
      tierEl.style.color = tc.text;
    }

    const nameEl = el.querySelector<HTMLElement>('#fCatchName');
    if (nameEl) nameEl.textContent = itemName(fKey);

    const priceEl = el.querySelector<HTMLElement>('#fCatchPrice');
    if (priceEl) priceEl.textContent = t('deep_sea.sell_price', { price: data.price.toLocaleString() });

    const ownedEl = el.querySelector<HTMLElement>('#fCatchOwned');
    if (ownedEl) ownedEl.textContent = t('deep_sea.owned_count', { n: data.owned });

    const islLbl = el.querySelector<HTMLElement>('#fCatchIslandLbl');
    if (islLbl) islLbl.textContent = t('deep_sea.island_lbl');
    const islVal = el.querySelector<HTMLElement>('#fCatchIslandVal');
    if (islVal) islVal.textContent = t(`deep_sea.island_${data.island}`);
    const islProg = el.querySelector<HTMLElement>('#fCatchIslandProg');
    if (islProg) islProg.textContent = t('deep_sea.progress', { c: data.islandDone, t: data.islandTotal });

    const storeLbl = el.querySelector<HTMLElement>('#fCatchStoreLbl');
    if (storeLbl) storeLbl.textContent = t('deep_sea.stored_lbl');
    const storeVal = el.querySelector<HTMLElement>('#fCatchStoreVal');
    if (storeVal) {
      const storeKey =
        data.where === 'chest'
          ? 'deep_sea.stored_chest'
          : data.where === 'overflow'
            ? 'deep_sea.stored_overflow'
            : 'deep_sea.stored_bag';
      storeVal.textContent = t(storeKey);
    }

    const unlockBar = el.querySelector<HTMLElement>('#fCatchUnlockBar');
    if (unlockBar) {
      if (data.unlockedIsland) {
        unlockBar.style.display = 'block';
        unlockBar.textContent = t('deep_sea.island_unlocked', { name: t(`deep_sea.island_${data.unlockedIsland}`) });
      } else {
        unlockBar.style.display = 'none';
      }
    }

    const contBtn = el.querySelector<HTMLButtonElement>('#fCatchContinueBtn');
    if (contBtn) contBtn.textContent = t('deep_sea.btn_continue');
    const hintEl = el.querySelector<HTMLElement>('#fCatchHint');
    if (hintEl) hintEl.textContent = t('deep_sea.catch_tap_hint');

    // Render crisp fish artwork from already-loaded fishing_25d atlas (+0 B extra VRAM!) with icon fallback
    const cvs = el.querySelector<HTMLCanvasElement>('#fCatchArt');
    const fallbackImg = el.querySelector<HTMLImageElement>('#fCatchArtImg');
    let drewCanvas = false;
    if (cvs) {
      const ctx = cvs.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, cvs.width, cvs.height);
        const tex = this.textures.get('fishing_25d');
        const frame = tex?.has(fKey) ? tex.get(fKey) : null;
        const srcImg = frame?.source?.image as CanvasImageSource | undefined;
        if (frame && srcImg) {
          const pad = 6;
          const sc = Math.min(
            (cvs.width - pad * 2) / Math.max(1, frame.cutWidth),
            (cvs.height - pad * 2) / Math.max(1, frame.cutHeight)
          );
          const dw = frame.cutWidth * sc;
          const dh = frame.cutHeight * sc;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(
            srcImg,
            frame.cutX,
            frame.cutY,
            frame.cutWidth,
            frame.cutHeight,
            (cvs.width - dw) * 0.5,
            (cvs.height - dh) * 0.5,
            dw,
            dh
          );
          drewCanvas = true;
        }
      }
      cvs.style.display = drewCanvas ? 'block' : 'none';
    }
    if (fallbackImg) {
      if (!drewCanvas) {
        fallbackImg.src = itemIconSrc(fKey);
        fallbackImg.style.display = 'block';
      } else {
        fallbackImg.style.display = 'none';
      }
    }

    wrap.style.display = 'flex';
  }

  private startCastOrReel(): void {
    if (!this.sim) return;
    const s = this.initData.getState();
    if (!s) return;
    if (this.catchCardOpen) {
      this.dismissCatchCard(false);
    }
    if (this.sim.state === 'WIN' || this.sim.state === 'LOSE' || (this.sim.state === 'CAST' && this.sim.castSubPhase === 'IDLE')) {
      if (s.player.stamina < BALANCE.DEEP_SEA.CAST_STAMINA) {
        this.initData.onSfx('error');
        this.initData.onToast(t('tired'), 'bad');
        return;
      }
      this.caughtFishImg?.setVisible(false);
      // R4-P1-02 fix: sync active unstarred bait before each cast so rollFightFish() & resistance bonuses apply!
      this.sim.setBaitKind(this.resolveActiveBait(s));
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
      this.sim.setBaitKind(this.resolveActiveBait(s));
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
      // R4-P3-22 fix: always show jump counter feedback even when the counter hit finishes the fish (lastEvent === 'win')
      this.initData.onToast(t('deep_sea.jump_counter_ok'), 'good');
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
    const curIsland = this.sim?.island ?? this.initData.island;
    const prevIslandIdx = ISLAND_IDS.indexOf(curIsland);
    const wasComplete = prevIslandIdx >= 0 ? islandProgress(s, ISLAND_IDS[prevIslandIdx]).complete : false;

    const fKey = `fish_${fishId}`;
    const isNew = !s.collection.discovered[fKey];

    const bait = this.resolveActiveBait(s);
    if (bait !== 'none') {
      consumeBait(s, bait);
      const baitMsg = t('deep_sea.bait_used', { name: itemName(bait) });
      if (baitMsg !== 'deep_sea.bait_used') {
        this.initData.onToast(baitMsg, 'good', itemIconSrc(bait) || undefined);
      }
      // R4-P1-02: Golden Bait grants a real treasure bonus roll on deep-sea catch!
      if (bait === 'bait_gold') {
        const bonus = treasureLoot(s);
        const bonusTxt = bonus.money
          ? `+${bonus.money.toLocaleString()} ${t('thb') !== 'thb' ? t('thb') : 'THB'}`
          : bonus.key
            ? `${itemName(bonus.key)}${(bonus.n ?? 1) > 1 ? ` ×${bonus.n}` : ''}`
            : '';
        if (bonusTxt) {
          this.initData.onToast(
            `✨ ${bonusTxt}`,
            'good',
            bonus.money ? itemIconSrc('coin') || undefined : bonus.key ? itemIconSrc(bonus.key) || undefined : undefined
          );
        }
      }
    }
    this.sim?.setBaitKind(this.resolveActiveBait(s));
    const catchRes = catchFish(s, fishId);

    const val = itemSellValue(fKey);
    const owned = invCount(s, fKey) + (s.p34?.chest?.[fKey] ?? 0);
    const prog = islandProgress(s, curIsland);
    this.initData.onSfx('win');

    if (this.catchBannerTimer) {
      clearTimeout(this.catchBannerTimer);
      this.catchBannerTimer = null;
    }
    this.caughtFishImg?.setVisible(false);

    let unlockedIsland: IslandId | null = null;
    if (prevIslandIdx >= 0 && prevIslandIdx < ISLAND_IDS.length - 1 && !wasComplete && prog.complete) {
      unlockedIsland = ISLAND_IDS[prevIslandIdx + 1];
      this.initData.onToast(t('deep_sea.island_unlocked', { name: t(`deep_sea.island_${unlockedIsland}`) }), 'good');
    }

    this.catchCardOpen = true;
    this.catchCardData = {
      fishId,
      isNew,
      where: catchRes.where ?? 'bag',
      price: val,
      owned,
      island: curIsland,
      islandDone: prog.caught,
      islandTotal: prog.total,
      castGrade: this.sim?.castGrade ?? 'good',
      unlockedIsland,
    };
    this.renderCatchCard();
    this.initData.onHudSync?.();
    this.refreshHudMeta();
  }

  private resetHeldInputs(): void {
    const hadHeld = this.spaceHeld || this.reelPointerId !== null;
    this.spaceHeld = false;
    this.reelPointerId = null;
    this.swipePointerId = null;
    this.screenSwipeActive = false;
    this.dragKnobX = 0;
    this.dragKnobY = 0;
    if (hadHeld && this.sim) {
      if (this.sim.state === 'CAST' && this.sim.castSubPhase === 'AIM') {
        this.sim.resetToCast();
      } else {
        this.sim.setReeling(false);
      }
    }
  }

  private bindKeys(): void {
    if (this.keyDownHandler) return;
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (import.meta.env.DEV && e.code === 'F9') {
        e.preventDefault();
        this.debugOpen = !this.debugOpen;
        this.refreshHudMeta();
        return;
      }
      if (e.code === 'Escape') {
        if (this.catchCardOpen) {
          this.dismissCatchCard(true);
          return;
        }
        this.initData.onExit();
        return;
      }
      if (this.initData.isBlocked?.() || !this.sim) return;
      if (e.code === 'Space') {
        e.preventDefault();
        // R1-P1-03 fix: during JUMPING, only trigger 'down' if jumpSlashDir IS 'down' (never 87.5% wrong-swipe penalty!)
        if (this.sim.state === 'FIGHT' && this.sim.fishBehavior === 'JUMPING' && !this.spaceHeld) {
          if (this.sim.jumpSlashDir === 'down') this.handleSwipe('down');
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
      }
    };
    this.keyUpHandler = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        this.spaceHeld = false;
        this.releaseCastOrReel();
      }
    };
    // R2-P1-09 fix: clear latched inputs on window blur or tab hide so Space/Reel never stay stuck!
    this.blurHandler = () => this.resetHeldInputs();
    this.visHandler = () => {
      if (document.hidden) this.resetHeldInputs();
    };
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);
    document.addEventListener('visibilitychange', this.visHandler);
  }

  private mountHud(): void {
    this.hudEl?.remove();
    if (!this.topActionsEl) this.mountTopActionsEarly();
    const uiRoot = document.getElementById('ui') ?? document.body;

    const el = document.createElement('div');
    el.id = 'fishingHud';
    el.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:25;font-family:'Chakra Petch',Mitr,sans-serif;box-sizing:border-box;user-select:none;-webkit-user-select:none;";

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

    const pBottom = (CAST_PERFECT_MIN * 100).toFixed(1);
    const pHeight = ((CAST_PERFECT_MAX - CAST_PERFECT_MIN) * 100).toFixed(1);
    const gBottom = (CAST_GREAT_MIN * 100).toFixed(1);
    const gHeight = ((CAST_GREAT_MAX - CAST_GREAT_MIN) * 100).toFixed(1);
    const rightGaugePos =
      'position:fixed;right:max(20px,calc(env(safe-area-inset-right) + 12px));bottom:calc(max(8px,env(safe-area-inset-bottom)) + 116px);height:clamp(120px,calc(100vh - 244px),320px);pointer-events:none;';

    el.innerHTML = `
      <!-- Debug Telemetry Overlay (hidden by default; toggle with F9 or SHOW_DEBUG = true) -->
      <div id="fDbgPanel" style="display:none;position:fixed;top:calc(max(8px,env(safe-area-inset-top)) + 74px);left:max(8px,env(safe-area-inset-left));background:rgba(8,14,26,0.82);color:#b8f4ff;border:1px solid rgba(126,226,255,0.45);border-radius:8px;padding:4px 7px;font-family:ui-monospace,Consolas,monospace;font-size:10px;line-height:1.35;white-space:pre;pointer-events:none;"></div>

      <!-- Portrait rotate suggestion pill (only on tall screens while idle, nowrap & clear of HUD/toasts) -->
      <div id="fRotatePill" style="display:none;position:fixed;top:calc(max(8px,env(safe-area-inset-top)) + 104px);left:50%;transform:translateX(-50%);align-items:center;gap:6px;background:rgba(255,244,204,0.94);color:#3a2214;padding:4px 10px;border-radius:999px;border:2px solid #3a2214;font-size:11px;font-weight:600;max-width:calc(100vw - 24px);pointer-events:auto;z-index:26;">
        <span id="fRotateTxt" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></span>
        <button type="button" class="btn small" id="fRotateDismiss" style="padding:2px 8px;min-height:24px;font-size:10.5px;white-space:nowrap;flex:0 0 auto;"></button>
      </div>

      <!-- Right-Edge Tall Vertical Dynamic Reel Gauge (Liquid Glass track; contracts IN to vertical center while reeling, color synced to reel tension ring!) -->
      <div id="fReelLine" style="display:none;${rightGaugePos}width:11px;border-radius:999px;background:linear-gradient(90deg,rgba(10,24,42,0.42) 0%,rgba(16,36,58,0.28) 62%,rgba(255,255,255,0.14) 100%);border:1px solid rgba(255,255,255,0.52);box-shadow:inset 1px 0 1px rgba(255,255,255,0.34),0 2px 10px rgba(8,22,38,0.30);align-items:center;justify-content:center;padding:3px 0;box-sizing:border-box;transition:border-color 0.16s;">
        <div style="position:absolute;left:2px;right:2px;top:50%;height:1px;background:rgba(255,255,255,0.30);pointer-events:none;"></div>
        <div id="fReelFill" style="width:5.5px;height:55%;border-radius:999px;background:#78cfa8;box-shadow:inset 1.5px 0 1px rgba(255,255,255,0.52),0 0 6px rgba(120,207,168,0.48);transition:background-color 0.14s,box-shadow 0.14s;will-change:height;"></div>
      </div>

      <!-- Right-Edge Tall Vertical Liquid Glass Cast Radar (shares slot; bottom=0% -> top=100%, ONLY visible while aiming cast!) -->
      <div id="fCastRadar" style="display:none;${rightGaugePos}width:13px;border-radius:999px;background:linear-gradient(90deg,rgba(10,24,42,0.46) 0%,rgba(16,36,58,0.32) 64%,rgba(255,255,255,0.14) 100%);border:1px solid rgba(255,255,255,0.58);box-shadow:inset 1px 0 1px rgba(255,255,255,0.38),0 2px 10px rgba(8,22,38,0.34);overflow:hidden;">
        <div style="position:absolute;left:0;right:0;bottom:${gBottom}%;height:${gHeight}%;background:rgba(120,207,168,0.58);"></div>
        <div style="position:absolute;left:0;right:0;bottom:${pBottom}%;height:${pHeight}%;background:linear-gradient(180deg,rgba(252,222,130,0.95),rgba(232,184,84,0.92));box-shadow:inset 0 1px 0 rgba(255,255,255,0.68);"></div>
        <div id="fCastFill" style="position:absolute;left:0;right:0;bottom:0;height:0%;background:rgba(255,255,255,0.18);pointer-events:none;"></div>
        <div id="fCastNeedle" style="position:absolute;left:-1px;right:-1px;bottom:0%;height:3.5px;margin-bottom:-1.75px;background:#ffffff;border-radius:999px;box-shadow:0 0 4px rgba(8,22,38,0.72);"></div>
      </div>

      <!-- Compact iOS 26 Liquid Glass 3-Chevron Airborne Jump-Only 8-Way Slash Arrow (ZERO blur, clear sky ONLY!) -->
      <div id="fSwipeGuide" style="position:fixed;left:0;top:0;display:none;align-items:center;justify-content:center;pointer-events:none;will-change:transform;"></div>

      <!-- Detailed iOS 26 Liquid Glass Catch Card (ZERO backdrop-filter blur; tap card, Continue button, Reel, or Space to cast again!) -->
      <div id="fCatchWrap" style="display:none;position:fixed;inset:0;z-index:28;align-items:center;justify-content:center;padding:12px 16px;background:rgba(6,18,32,0.34);pointer-events:auto;">
        <div id="fCatchCard" style="width:min(368px,calc(100vw - 32px));max-height:calc(100vh - 28px);overflow:hidden;border-radius:20px;border:1.5px solid rgba(255,255,255,0.62);background:linear-gradient(155deg,rgba(20,52,84,0.90) 0%,rgba(11,32,56,0.92) 55%,rgba(18,54,84,0.90) 100%);box-shadow:inset 0 1.5px 1px rgba(255,255,255,0.56),inset 0 -2px 5px rgba(4,12,24,0.46),0 14px 36px rgba(4,12,24,0.48);padding:12px 14px 11px;color:#f4fbff;display:flex;flex-direction:column;gap:9px;cursor:pointer;box-sizing:border-box;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
              <span id="fCatchTitle" style="font-size:11.5px;font-weight:700;letter-spacing:0.3px;color:#bfeaff;text-transform:uppercase;"></span>
              <span id="fCatchNewBadge" style="display:none;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;background:linear-gradient(180deg,#ffe07d,#f0b13a);color:#3a2006;box-shadow:0 1px 4px rgba(0,0,0,0.28);"></span>
              <span id="fCatchCastBadge" style="display:none;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;border:1px solid rgba(255,224,138,0.75);"></span>
            </div>
            <span id="fCatchTier" style="padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid rgba(255,255,255,0.5);"></span>
          </div>

          <div style="display:flex;align-items:center;gap:12px;">
            <div style="position:relative;flex:0 0 132px;height:78px;border-radius:14px;border:1px solid rgba(255,255,255,0.34);background:radial-gradient(ellipse at 50% 45%,rgba(168,230,255,0.28) 0%,rgba(16,46,74,0.44) 72%,rgba(8,24,42,0.56) 100%);box-shadow:inset 0 1px 1px rgba(255,255,255,0.40);display:flex;align-items:center;justify-content:center;overflow:hidden;">
              <canvas id="fCatchArt" width="132" height="78" style="width:132px;height:78px;display:block;"></canvas>
              <img id="fCatchArtImg" alt="" style="display:none;max-width:86%;max-height:86%;object-fit:contain;">
            </div>
            <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
              <div id="fCatchName" style="font-size:17px;font-weight:700;line-height:1.2;color:#ffffff;text-shadow:0 1px 3px rgba(4,12,24,0.55);word-break:break-word;"></div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span id="fCatchPrice" style="display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:700;background:rgba(246,198,86,0.22);border:1px solid rgba(255,222,126,0.68);color:#ffe799;"></span>
              </div>
              <div id="fCatchOwned" style="font-size:11.5px;color:rgba(216,240,255,0.84);"></div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div style="border-radius:12px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);padding:6px 9px;display:flex;flex-direction:column;gap:2px;">
              <span id="fCatchIslandLbl" style="font-size:10px;color:rgba(194,228,248,0.78);"></span>
              <span id="fCatchIslandVal" style="font-size:12px;font-weight:600;color:#ffffff;line-height:1.2;"></span>
              <span id="fCatchIslandProg" style="font-size:10.5px;color:#9ee8cb;font-weight:600;"></span>
            </div>
            <div style="border-radius:12px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);padding:6px 9px;display:flex;flex-direction:column;gap:2px;justify-content:center;">
              <span id="fCatchStoreLbl" style="font-size:10px;color:rgba(194,228,248,0.78);"></span>
              <span id="fCatchStoreVal" style="font-size:12.5px;font-weight:600;color:#ffffff;line-height:1.25;"></span>
            </div>
          </div>

          <div id="fCatchUnlockBar" style="display:none;border-radius:10px;border:1px solid rgba(255,224,132,0.72);background:rgba(246,198,86,0.22);color:#ffecaa;font-size:11.5px;font-weight:700;text-align:center;padding:4px 8px;"></div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:1px;">
            <span id="fCatchHint" style="font-size:10.5px;color:rgba(204,234,252,0.76);"></span>
            <button type="button" id="fCatchContinueBtn" style="flex:0 0 auto;padding:5px 16px;border-radius:999px;border:1.5px solid rgba(255,255,255,0.82);background:linear-gradient(155deg,rgba(255,255,255,0.36) 0%,rgba(148,220,255,0.24) 100%);box-shadow:inset 0 1px 1px rgba(255,255,255,0.76),0 2px 8px rgba(4,12,24,0.30);color:#ffffff;font-family:'Chakra Petch',Mitr,sans-serif;font-size:12.5px;font-weight:700;cursor:pointer;"></button>
          </div>
        </div>
      </div>

      <!-- Bottom-Left: 0..3 Real Berry Spirit Skill Slots (iOS 26 Liquid Glass circles, 0 blur!) -->
      <div id="fSkillsWrap" style="position:fixed;left:max(14px,env(safe-area-inset-left));bottom:max(12px,env(safe-area-inset-bottom));display:none;align-items:flex-end;gap:10px;pointer-events:auto;">
        ${skSlotsHtml}
      </div>

      <!-- Bottom-Right: High-Contrast iOS 26 Liquid Glass Spinning Rotary Reel Button + Tension Ring (z-index 32 so pressing Reel dismisses catch card & casts immediately!) -->
      <div id="fReelWrap" style="position:fixed;z-index:32;right:max(18px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));width:104px;height:104px;display:flex;align-items:center;justify-content:center;pointer-events:none;">
        <svg id="fTensionSvg" viewBox="0 0 104 104" width="104" height="104" aria-hidden="true" style="position:absolute;inset:0;opacity:0;transition:opacity 0.16s;pointer-events:none;overflow:visible;">
          <circle cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="rgba(10,24,42,0.36)" stroke-width="5.2"/>
          <circle cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3.4"/>
          <circle id="fTensionArc" cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="#78cfa8" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="${TENSION_RING_CIRC.toFixed(2)}" stroke-dashoffset="${TENSION_RING_CIRC.toFixed(2)}" transform="rotate(-90 52 52)"/>
          <line id="fGuardTick" x1="12.8" y1="64.8" x2="4.2" y2="67.5" stroke="#a2dce8" stroke-width="2.6" stroke-linecap="round" style="display:none;"/>
        </svg>
        <button type="button" id="fReelBtn" aria-label="reel" style="position:relative;width:84px;height:84px;border-radius:50%;border:2px solid rgba(255,255,255,0.88);background:linear-gradient(155deg,rgba(255,255,255,0.40) 0%,rgba(255,255,255,0.14) 48%,rgba(185,228,255,0.24) 100%);box-shadow:0 0 0 1px rgba(10,28,46,0.34),inset 0 1.5px 1px rgba(255,255,255,0.88),inset 0 -2px 3px rgba(10,30,52,0.26),0 4px 14px rgba(8,24,42,0.28);display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:none;padding:0;pointer-events:auto;transition:background 0.12s,border-color 0.12s,transform 0.08s;">
          ${SVG_REEL_DIAL}
          ${SVG_REEL_CRANK}
          ${SVG_CAST_ARC}
          <span id="fDragKnob" style="position:absolute;right:0;bottom:4px;width:11px;height:11px;border-radius:50%;background:linear-gradient(180deg,#ffffff,#d8ecfa);box-shadow:0 0 0 1px rgba(10,28,46,0.35),0 1px 4px rgba(8,22,38,0.32);pointer-events:none;transition:transform 0.06s;"></span>
        </button>
      </div>
    `;
    uiRoot.appendChild(el);
    this.hudEl = el;

    // Dismiss Catch Card when tapping card/backdrop or Continue button
    el.querySelector('#fCatchWrap')?.addEventListener('click', () => {
      this.dismissCatchCard(true);
    });
    el.querySelector('#fCatchContinueBtn')?.addEventListener('click', e => {
      e.stopPropagation();
      this.dismissCatchCard(true);
    });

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
      // R2-P1-09 fix: clear latched reel if browser steals pointer capture
      reelBtn.addEventListener('lostpointercapture', onEnd);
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
  }

  private updateLiveHud(snap: DeepSeaSnapshot, fishScreenX: number, fishScreenY: number): void {
    const el = this.hudEl;
    if (!el) return;

    const fighting = snap.state === 'FIGHT';
    const danger = fighting && snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN;
    const guarded = fighting && snap.lineGuardTimer > 0;
    const ringCol = guarded
      ? '#a2dce8'
      : danger
        ? '#d9534f'
        : snap.tension < GAME_CONFIG.FIGHT.LOW_TENSION_WARN
          ? '#9ec5de'
          : snap.tension > 64
            ? '#e2b666'
            : '#78cfa8';

    // 1. Right-Edge Tall Vertical Cast Radar (bottom 0% -> top 100%, ONLY while holding reel to aim)
    const castRadar = el.querySelector<HTMLDivElement>('#fCastRadar');
    if (castRadar) {
      const aiming = snap.state === 'CAST' && snap.castSubPhase === 'AIM';
      castRadar.style.display = aiming ? 'block' : 'none';
      if (aiming) {
        const pctStr = `${(snap.castPower * 100).toFixed(1)}%`;
        const needle = castRadar.querySelector<HTMLElement>('#fCastNeedle');
        if (needle) needle.style.bottom = pctStr;
        const fill = castRadar.querySelector<HTMLElement>('#fCastFill');
        if (fill) fill.style.height = pctStr;
      }
    }

    // 2. Right-Edge Tall Vertical Dynamic Reel Gauge (contracts IN toward vertical center while reeling, color synced to reel tension ring!)
    const reelLine = el.querySelector<HTMLDivElement>('#fReelLine');
    const reelFill = el.querySelector<HTMLDivElement>('#fReelFill');
    if (reelLine && reelFill) {
      const showLine =
        (fighting && !!snap.fishId) ||
        (snap.state === 'CAST' && (snap.castSubPhase === 'FLYING' || snap.castSubPhase === 'WAITING_BITE'));
      reelLine.style.display = showLine ? 'flex' : 'none';
      if (showLine) {
        const spanPct = (10 + this.reelLineSpan * 86).toFixed(1);
        reelFill.style.height = `${spanPct}%`;
        const barCol = fighting ? ringCol : 'rgba(255, 255, 255, 0.90)';
        reelFill.style.background = barCol;
        reelFill.style.boxShadow = fighting
          ? `inset 1.5px 0 1px rgba(255,255,255,0.52), 0 0 7px ${ringCol}88`
          : 'inset 1.5px 0 1px rgba(255,255,255,0.60), 0 0 5px rgba(255,255,255,0.34)';
        const farDanger = fighting && snap.distance >= snap.maxDistance * 0.80;
        reelLine.style.borderColor =
          danger || farDanger
            ? 'rgba(236, 128, 122, 0.88)'
            : guarded
              ? 'rgba(162, 220, 232, 0.86)'
              : 'rgba(255, 255, 255, 0.52)';
      }
    }

    // 3. Apple Minimal Airborne Jump-Only 8-Way Slash Arrow (NEVER overlaps ocean surface during THRASH_SIDE!)
    const guide = el.querySelector<HTMLDivElement>('#fSwipeGuide');
    if (guide) {
      const showGuide = fighting && (snap.fishBehavior === 'JUMPING' || snap.fishBehavior === 'JUMP_TELEGRAPH');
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
                  <path d="M4 6 L15 16 L4 26" fill="none" stroke="rgba(6,20,38,0.64)" stroke-width="8.4" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M4 6 L15 16 L4 26" fill="none" stroke="url(#fLgFill)" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M4 6 L15 16 L4 26" fill="none" stroke="url(#fLgRim)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M4.6 5.8 L13.8 14.3" fill="none" stroke="rgba(255,255,255,0.96)" stroke-width="1.2" stroke-linecap="round"/>
                </g>
              </g>`;
            const svgLg = `<svg viewBox="0 0 92 32" width="96" height="34" aria-hidden="true" style="overflow:visible;">
                <defs>
                  <linearGradient id="fLgFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#ffffff" stop-opacity="0.90"/>
                    <stop offset="48%" stop-color="#dff4ff" stop-opacity="0.54"/>
                    <stop offset="100%" stop-color="#ffffff" stop-opacity="0.78"/>
                  </linearGradient>
                  <linearGradient id="fLgRim" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
                    <stop offset="55%" stop-color="#e4f4ff" stop-opacity="0.88"/>
                    <stop offset="100%" stop-color="#ffffff" stop-opacity="0.98"/>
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
              '<div class="f-timing-ring" style="width:42px;height:42px;border-radius:50%;border:2px solid rgba(255,255,255,0.85);box-shadow:0 0 0 2px rgba(8,22,40,0.35);"></div>';
          }
        }
        const halfW = snap.fishBehavior === 'JUMPING' ? 48 : 21;
        const halfH = snap.fishBehavior === 'JUMPING' ? 17 : 21;
        const horizonY = Math.round(this.scale.height * 0.34);
        // Keep 3-chevron arrow strictly inside unobstructed sky safe-zone and clearly above jumping fish silhouette!
        const minCx = Math.min(this.scale.width * 0.36, 138);
        const maxCx = Math.max(this.scale.width * 0.64, this.scale.width - 210);
        const cx = Math.max(minCx, Math.min(maxCx, fishScreenX));
        const targetY = snap.fishBehavior === 'JUMPING' ? Math.min(horizonY - 34, fishScreenY - 34) : fishScreenY - 10;
        const cy = Math.max(54, Math.min(this.scale.height - 64, targetY));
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
        const ready = fighting && pct >= 100;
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

    const castIdleOrAim = snap.state === 'CAST' && (snap.castSubPhase === 'IDLE' || snap.castSubPhase === 'AIM');

    const reelDial = el.querySelector<SVGElement>('#fReelDial');
    const reelCrank = el.querySelector<SVGElement>('#fReelCrank');
    const castIcon = el.querySelector<SVGElement>('#fCastIcon');
    if (castIcon) castIcon.style.opacity = castIdleOrAim ? '0.96' : '0';
    if (reelDial) reelDial.style.opacity = castIdleOrAim ? '0.26' : '0.92';
    if (reelCrank) {
      reelCrank.style.opacity = castIdleOrAim ? '0.18' : '0.98';
      reelCrank.style.transform = `rotate(${this.reelSpinDeg.toFixed(1)}deg)`;
    }

    if (reelWrap) reelWrap.classList.toggle('f-reel-danger', danger);
    if (tenSvg) tenSvg.style.opacity = fighting ? '1' : '0';
    if (tenArc && fighting) {
      const clamped = Math.max(0, Math.min(100, snap.tension));
      tenArc.style.strokeDashoffset = (TENSION_RING_CIRC * (1 - clamped / 100)).toFixed(2);
      tenArc.style.stroke = ringCol;
    }
    if (guardTick) guardTick.style.display = guarded ? 'block' : 'none';

    if (reelBtn) {
      const aiming = snap.state === 'CAST' && snap.castSubPhase === 'AIM';
      reelBtn.style.transform = aiming || snap.reeling ? 'scale(0.95)' : 'scale(1)';
      reelBtn.style.background = danger
        ? 'linear-gradient(155deg,rgba(242,132,126,0.38) 0%,rgba(217,83,79,0.22) 52%,rgba(255,190,186,0.26) 100%)'
        : guarded
          ? 'linear-gradient(155deg,rgba(204,244,255,0.42) 0%,rgba(162,220,232,0.22) 52%,rgba(220,248,255,0.28) 100%)'
          : snap.reeling || aiming
            ? 'linear-gradient(155deg,rgba(255,255,255,0.50) 0%,rgba(255,255,255,0.20) 50%,rgba(196,232,255,0.30) 100%)'
            : 'linear-gradient(155deg,rgba(255,255,255,0.40) 0%,rgba(255,255,255,0.14) 48%,rgba(185,228,255,0.24) 100%)';
      reelBtn.style.borderColor = danger
        ? 'rgba(236, 128, 122, 0.96)'
        : guarded
          ? 'rgba(186, 236, 246, 0.94)'
          : 'rgba(255, 255, 255, 0.9)';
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

    if (this.catchCardOpen) {
      this.renderCatchCard();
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

      if (snap.state === 'CAST' && snap.castSubPhase === 'AIM') {
        // Wind-up backswing animation while holding button to charge cast!
        const charge = Math.max(0, Math.min(1, snap.castPower));
        p2x = restTipX + charge * 48;
        p2y = restTipY - charge * 26;
        p1x = straightMidX + charge * 32;
        p1y = straightMidY + charge * 20;
      } else if (snap.state === 'CAST' && snap.castSubPhase === 'FLYING') {
        // Energetic forward whip-cast throw + elastic tip rebound!
        const u = Math.max(0, Math.min(1, snap.castFlyProgress));
        const whip = Math.sin(Math.min(1, u * 2.4) * Math.PI) * (1 - u * 0.55);
        const settle = Math.sin(u * Math.PI * 3.2) * (1 - u) * 0.35;
        p2x = restTipX - whip * 92 + settle * 24;
        p2y = restTipY + whip * 64 + settle * 18;
        p1x = straightMidX - whip * 24;
        p1y = straightMidY - whip * 42;
      } else if (flex > 0.001) {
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
        const thick = Math.max(2.6, 13.5 * (1 - u * 0.80));
        const col = u < 0.2 ? rodPal.handle : u < 0.32 ? rodPal.cork : u > 0.8 ? rodPal.tip : rodPal.blank;
        // Subtle dark optical backing along upper tapered tip so thin tip never blends into bright sky/island!
        if (u > 0.58) {
          rg.lineStyle(thick + 2.0, 0x102436, 0.32);
          rg.lineBetween(prevX, prevY, nx, ny);
        }
        rg.lineStyle(thick, col, 1);
        rg.lineBetween(prevX, prevY, nx, ny);
        // Glossy specular highlight ridge along upper rod
        rg.lineStyle(Math.max(1.1, thick * 0.28), rodPal.highlight, 0.78);
        rg.lineBetween(prevX - 1, prevY - 1, nx - 1, ny - 1);
        prevX = nx;
        prevY = ny;
      }

      // Draw 5 sleek integrated metallic rod guide brackets hugging the Bezier spine
      for (const u of [0.38, 0.54, 0.69, 0.83, 0.96]) {
        const [gx, gy] = bez(u);
        const [gx2, gy2] = bez(Math.min(1, u + 0.02));
        const tx = gx2 - gx;
        const ty = gy2 - gy;
        const tl = Math.hypot(tx, ty) || 1;
        const nx = ty / tl;
        const ny = -tx / tl;
        const gr = 3.2 * (1 - u * 0.48);
        rg.fillStyle(rodPal.eyelet, 0.9);
        rg.fillCircle(gx, gy, Math.max(1.2, gr * 0.65));
        rg.lineStyle(1.3, rodPal.eyelet, 0.92);
        rg.strokeCircle(gx + nx * (gr + 0.8), gy + ny * (gr + 0.8), gr);
      }

      // Minimal High-Contrast Rod-Tip Sight Bead (clean white-gold ferrule clearly visible on sky, rocks & sea!)
      rg.fillStyle(0x102436, 0.44);
      rg.fillCircle(p2x, p2y, 4.4);
      rg.fillStyle(0xffffff, 0.96);
      rg.fillCircle(p2x, p2y, 2.8);
      rg.fillStyle(rodPal.tip, 1);
      rg.fillCircle(p2x, p2y, 1.45);

      // Compute active lure/line tip position (handles dangling AIM lure, parabolic FLYING cast, bobbing WAIT, and FIGHT!)
      const isAiming = snap.state === 'CAST' && snap.castSubPhase === 'AIM';
      const isFlying = snap.state === 'CAST' && snap.castSubPhase === 'FLYING';
      const isWaiting = snap.state === 'CAST' && snap.castSubPhase === 'WAITING_BITE';
      if (snap.state === 'FIGHT' || isAiming || isFlying || isWaiting) {
        let lx = fishScreenX;
        let ly = snap.state === 'FIGHT' ? fishScreenY : waterSurfaceY;
        if (isAiming) {
          lx = p2x + Math.sin(this.wavePhase * 4.5) * 4;
          ly = p2y + 24;
        } else if (isFlying) {
          const u = Math.max(0, Math.min(1, snap.castFlyProgress));
          const easeU = 1 - Math.pow(1 - u, 1.35);
          lx = p2x + (fishScreenX - p2x) * easeU;
          ly = p2y + (waterSurfaceY - p2y) * easeU - 4 * 124 * u * (1 - u);
        } else if (isWaiting) {
          ly = waterSurfaceY + Math.sin(this.wavePhase * 4) * 2.5;
        }

        const lineCol =
          snap.lineGuardTimer > 0
            ? 0xa6dce8
            : snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN
              ? 0xd9534f
              : 0xf4f7f5;
        const slack =
          snap.state === 'FIGHT'
            ? (snap.reeling ? 3.5 : Math.max(9, (100 - snap.tension) * 0.36))
            : isAiming
              ? 3
              : isFlying
                ? 18
                : 12;
        const midX = (p2x + lx) * 0.5;
        const midY = (p2y + ly) * 0.5 + slack;

        // Subtle dark contrast shadow under line so thin monofilament stays readable over sunlit sea & sky
        rg.lineStyle(snap.state === 'FIGHT' ? 3.2 : 2.5, 0x0e2236, 0.28);
        rg.beginPath();
        rg.moveTo(p2x, p2y);
        const lSegs = 10;
        for (let i = 1; i <= lSegs; i++) {
          const u = i / lSegs;
          const omt = 1 - u;
          rg.lineTo(omt * omt * p2x + 2 * omt * u * midX + u * u * lx, omt * omt * p2y + 2 * omt * u * midY + u * u * ly);
        }
        rg.strokePath();

        rg.lineStyle(snap.state === 'FIGHT' ? 1.75 : 1.4, lineCol, snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN ? 0.94 : 0.84);
        rg.beginPath();
        rg.moveTo(p2x, p2y);
        for (let i = 1; i <= lSegs; i++) {
          const u = i / lSegs;
          const omt = 1 - u;
          rg.lineTo(omt * omt * p2x + 2 * omt * u * midX + u * u * lx, omt * omt * p2y + 2 * omt * u * midY + u * u * ly);
        }
        rg.strokePath();

        // Crisp Minimal Red-Ivory Bobber/Lure Marker during CAST (AIM / FLYING / WAITING_BITE) so the cast arc & landing pop clearly!
        if (isAiming || isFlying || isWaiting) {
          if (isWaiting) {
            const rip = 10 + ((this.wavePhase * 14) % 16);
            const ripAlpha = Math.max(0, 1 - (rip - 10) / 16) * 0.62;
            rg.lineStyle(1.4, 0xffffff, ripAlpha);
            rg.strokeEllipse(lx, waterSurfaceY + 1, rip * 2.1, rip * 0.65);
          }
          const br = isFlying ? 4.6 : 4.2;
          rg.fillStyle(0x102436, 0.42);
          rg.fillCircle(lx, ly, br + 1.5);
          rg.fillStyle(0xffffff, 0.98);
          rg.fillCircle(lx, ly + 0.6, br);
          rg.fillStyle(0xe0584f, 1);
          rg.fillCircle(lx, ly - 1.0, br * 0.78);
        }
      }
    }

    // 3. Lightweight zero-alloc weather overlay (rain/storm streaks or snow flakes, scaled by particleScale, +0 B VRAM)
    const wx = this.initData.getState()?.weather?.today ?? 'sun';
    if (this.waterFxGfx && this.quality.particleScale > 0 && (wx === 'rain' || wx === 'storm' || wx === 'snow')) {
      const wg = this.waterFxGfx;
      const baseN = wx === 'storm' ? 42 : wx === 'rain' ? 28 : 24;
      const count = Math.max(8, Math.round(baseN * Math.min(1, this.quality.particleScale)));
      if (wx === 'snow') {
        wg.fillStyle(0xf4fbff, 0.72);
        for (let i = 0; i < count; i++) {
          const sx = ((i * 197.3 + this.wavePhase * 18 + Math.sin(this.wavePhase + i) * 14) % (width + 40) + (width + 40)) % (width + 40) - 20;
          const sy = ((i * 93.7 + this.wavePhase * (42 + (i % 5) * 9)) % (height + 20) + (height + 20)) % (height + 20) - 10;
          wg.fillCircle(sx, sy, 1.4 + (i % 3) * 0.6);
        }
      } else {
        const slant = wx === 'storm' ? -11 : -5;
        const len = wx === 'storm' ? 20 : 14;
        const speed = wx === 'storm' ? 320 : 220;
        wg.lineStyle(wx === 'storm' ? 1.4 : 1.1, 0xd8f0ff, wx === 'storm' ? 0.54 : 0.42);
        for (let i = 0; i < count; i++) {
          const rx = ((i * 173.1 + this.wavePhase * slant * 16) % (width + 60) + (width + 60)) % (width + 60) - 30;
          const ry = ((i * 89.3 + this.wavePhase * speed) % (height + 40) + (height + 40)) % (height + 40) - 20;
          wg.lineBetween(rx, ry, rx + slant, ry + len);
        }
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
    // R2-P1-01 & R3-P1-03 fix: onUpdate() may trigger 02:00 passout -> exitFishingSpot() -> cleanup() (setting this.sim = null)!
    if (!this.ready || !this.sim) return;
    if (!blocked) this.sim.step(dtSec);
    const snap = this.sim.snapshot();

    // Sync time-of-day / weather backdrop tint when atmosphere bucket changes
    if (this.atmosphereKey() !== this.lastAtmosphereKey) {
      this.drawBackdrop();
    }

    // Scale wave & splash visuals cleanly with slow-mo timeScale + choppy seas during rain/storm
    const wxNow = this.initData.getState()?.weather?.today ?? 'sun';
    const choppyMult = wxNow === 'storm' ? 1.55 : wxNow === 'rain' ? 1.25 : 1.0;
    const visDt = blocked ? 0 : dtSec * snap.timeScale;
    this.wavePhase += visDt * 1.9 * choppyMult;
    if (this.dragFlashTimer > 0) this.dragFlashTimer = Math.max(0, this.dragFlashTimer - dtSec);

    // Smooth rotary reel crank velocity (spins briskly when reeling, coasts naturally on release!)
    const targetSpin = snap.state === 'FIGHT' && snap.reeling ? 460 + snap.tension * 2.2 : snap.state === 'CAST' && snap.castSubPhase === 'FLYING' ? -320 : 0;
    this.reelSpinVel += (targetSpin - this.reelSpinVel) * Math.min(1, dtSec * 9.5);
    this.reelSpinDeg = (this.reelSpinDeg + this.reelSpinVel * dtSec) % 360;

    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    const land = width >= height;

    // 2.5D Fish Projection & Unified iOS-Home Reel-Line Span (expands OUT on cast/thrash/run, contracts IN while reeling!)
    const distNorm = Math.max(
      0,
      Math.min(1, (snap.distance - GAME_CONFIG.FIGHT.MIN_DISTANCE) / Math.max(1, snap.maxDistance - GAME_CONFIG.FIGHT.MIN_DISTANCE))
    );
    const hpNorm = Math.max(0, Math.min(1, snap.fishHpPct / 100));
    let targetSpan = 0.55;
    if (snap.state === 'CAST' && snap.castSubPhase === 'FLYING') {
      targetSpan = 0.06 + snap.castFlyProgress * (0.48 + snap.castPower * 0.24);
    } else if (snap.state === 'CAST' && snap.castSubPhase === 'WAITING_BITE') {
      targetSpan = 0.54 + snap.castPower * 0.22;
    } else if (snap.state === 'FIGHT') {
      const combined = Math.min(1, distNorm * 0.62 + hpNorm * 0.38);
      const capturePull = distNorm > 0.8 ? combined : combined * (0.20 + 0.80 * Math.sqrt(hpNorm));
      const reelImpulse = snap.reeling ? -0.045 : snap.fishBehavior === 'THRASH_SIDE' ? 0.055 : 0.015;
      targetSpan = Math.max(0.02, Math.min(1, capturePull + reelImpulse));
    }
    this.reelLineSpan += (targetSpan - this.reelLineSpan) * Math.min(1, dtSec * 11);

    const visualDist = snap.state === 'FIGHT' ? Math.max(0, Math.min(1, this.reelLineSpan)) : distNorm;
    const proj = project25D(1.15 + visualDist * 5.6, horizonY + 28, height * 0.84);
    const waterSurfaceY = proj.y;
    const perspScale = proj.scale;
    const fishScreenX = width * (0.5 + snap.fishX * 0.36);
    const jumpScaleMult = 0.72 + (1 - visualDist) * 0.58;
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

    // Atlas bobber sprite hidden during procedural minimal bobber rendering (zero duplicate bobbers!)
    if (this.bobberImg) {
      this.bobberImg.setVisible(false);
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
        // Sleeker 2.5D fish scaling synchronized with visualDist (grows visibly nearer while reeling in!)
        const fScale = (0.38 + (1 - visualDist) * 0.54) * (land ? 1.0 : 0.86);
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
    // R1-P1-02 fix: cancel pending atlas load listeners so exiting mid-load never leaks VRAM!
    if (this.loadCompleteHandler) { this.load.off(Phaser.Loader.Events.COMPLETE, this.loadCompleteHandler); this.loadCompleteHandler = null; }
    if (this.loadErrorHandler) { this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.loadErrorHandler); this.loadErrorHandler = null; }
    if (this.load.isLoading()) this.load.reset();
    if (this.catchBannerTimer) { clearTimeout(this.catchBannerTimer); this.catchBannerTimer = null; }
    this.catchCardOpen = false;
    this.catchCardData = null;
    if (this.keyDownHandler) { window.removeEventListener('keydown', this.keyDownHandler); this.keyDownHandler = null; }
    if (this.keyUpHandler) { window.removeEventListener('keyup', this.keyUpHandler); this.keyUpHandler = null; }
    if (this.blurHandler) { window.removeEventListener('blur', this.blurHandler); this.blurHandler = null; }
    if (this.visHandler) { document.removeEventListener('visibilitychange', this.visHandler); this.visHandler = null; }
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
    this.spaceHeld = false;
    this.screenSwipeActive = false;
    this.swipePointerId = null;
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
