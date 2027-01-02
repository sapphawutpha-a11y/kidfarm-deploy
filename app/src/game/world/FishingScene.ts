/* First-Person Painterly Deep-Sea Fishing Scene (Phase 6.1.0).
 * - Painterly Thai Andaman/Gulf limestone karst panoramas & wooden longtail boat bow
 *   packed into ONE compact 512x512 WebP atlas (fishing_v61_atlas.webp, ~55 KB / 1 MB VRAM,
 *   unloaded immediately on scene shutdown for zero farm-world memory footprint).
 * - Strictly fishing-capable Riceberry ('berry') spirits sit on the boat cheering bench with
 *   minimalist clickable skill medallions above their heads (charge ring + live spirit energy -5).
 * - 1.7x enlarged non-obscuring airborne jump-counter swipe arrows + full 8-way keyboard parity. */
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
  resolveKeyboardSwipeDir,
  rollDeepSeaBaitBonus,
  spendBerrySkillEnergy,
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
import { THAI_COZY_PALETTE } from '../../assets/palette';
import { itemName, t } from '../../i18n';
import {
  BOAT_BOW_TEX_KEY,
  KARST_TEX_PREFIX,
  ensureBoatBowTexture,
  ensureKarstParallaxTexture,
} from './fishingPixelArt';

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
  onRefundCharter?: () => void;
  onSfx: (name: string) => void;
  onToast: (msg: string, kind?: '' | 'good' | 'bad', icon?: string) => void;
}

/** Internal dev telemetry toggle (dev builds may toggle via F9). */
export const SHOW_DEBUG = false;

const FISHING_V61_ATLAS_KEY = 'fishing_v61';
const SKILL_RING_R = 23;
const SKILL_RING_CIRC = 2 * Math.PI * SKILL_RING_R;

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
  coral_bay: { horizon: 0x4e8ec4, mid: 0x247496, near: 0x13324c, glint: 0xd9f4f2 },
  deep_trench: { horizon: 0x3b6e9e, mid: 0x1c4c78, near: 0x132642, glint: 0xc9e6ef },
  emerald_abyss: { horizon: 0x368c82, mid: 0x1e6060, near: 0x13324c, glint: 0xd9f4f2 },
};

interface RodPalette {
  handle: number;
  cork: number;
  blank: number;
  tip: number;
  highlight: number;
  eyelet: number;
}

/** Procedural 16-bit rod palette scaled by s.tools.rod upgrade level (0=Bamboo, 1=Copper, 2=Silver, 3+=Gold). */
const ROD_PALETTES: readonly RodPalette[] = [
  // Lv 0: Natural Bamboo / Teak Wood
  { handle: 0x5a351d, cork: 0xcfa25c, blank: 0xa66d3f, tip: 0xd9b470, highlight: 0xfcf4e2, eyelet: 0x3a2214 },
  // Lv 1: Brushed Copper Rod
  { handle: 0x4f301e, cork: 0xb46234, blank: 0xcf6a3c, tip: 0xf2a86b, highlight: 0xfffaf0, eyelet: 0x3a2214 },
  // Lv 2: Satin Silver Rod
  { handle: 0x241936, cork: 0x6e8c9e, blank: 0xb9beca, tip: 0xd9f4f2, highlight: 0xfffaf0, eyelet: 0x241936 },
  // Lv 3+: Warm Brushed Gold Rod
  { handle: 0x2d4c36, cork: 0xd49538, blank: 0xf0c456, tip: 0xfff0a8, highlight: 0xfffaf0, eyelet: 0x3a2214 },
];

// Two-layer Brass & Teak Rotary Winch Dial: stationary brass plate + spinning wooden crank!
const SVG_REEL_DIAL =
  '<svg id="fReelDial" viewBox="0 0 64 64" width="58" height="58" aria-hidden="true" style="position:absolute;pointer-events:none;shape-rendering:crispEdges;" fill="none">' +
  '<circle cx="32" cy="32" r="24" stroke="#cfa25c" stroke-opacity="0.72" stroke-width="2" stroke-dasharray="4 4"/>' +
  '<circle cx="32" cy="32" r="14" stroke="#e8d4ad" stroke-opacity="0.82" stroke-width="2"/>' +
  '<rect x="28" y="28" width="8" height="8" fill="#f0c456" stroke="#3a2214" stroke-width="2"/>' +
  '</svg>';

const SVG_REEL_CRANK =
  '<svg id="fReelCrank" viewBox="0 0 64 64" width="58" height="58" aria-hidden="true" style="position:absolute;pointer-events:none;will-change:transform;shape-rendering:crispEdges;" fill="none">' +
  '<line x1="32" y1="32" x2="50" y2="32" stroke="#3a2214" stroke-width="7"/>' +
  '<line x1="32" y1="32" x2="50" y2="32" stroke="#fcf4e2" stroke-width="3.5"/>' +
  '<rect x="46" y="26" width="11" height="12" rx="2" fill="#cfa25c" stroke="#3a2214" stroke-width="2"/>' +
  '<rect x="48" y="28" width="4" height="4" fill="#fff0a8"/>' +
  '</svg>';

const SVG_CAST_ARC =
  '<svg id="fCastIcon" viewBox="0 0 56 56" width="46" height="46" aria-hidden="true" style="position:absolute;pointer-events:none;transition:opacity 0.14s;" fill="none" stroke-linecap="square" stroke-linejoin="miter">' +
  '<path d="M16 40 Q22 18 42 15" stroke="#3a2214" stroke-width="5.5"/>' +
  '<path d="M16 40 Q22 18 42 15" stroke="#fff0a8" stroke-width="2.6"/>' +
  '<path d="M35 11 L43 15 L37 22" stroke="#3a2214" stroke-width="5.2"/>' +
  '<path d="M35 11 L43 15 L37 22" stroke="#fff0a8" stroke-width="2.4"/>' +
  '<rect x="12" y="38" width="6" height="6" fill="#fcf4e2" stroke="#3a2214" stroke-width="1.6"/>' +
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

interface ActiveSkillVfx {
  slot: ActiveSkillId;
  elapsed: number;
  duration: number;
  originX: number;
  originY: number;
}

export class FishingScene extends Phaser.Scene {
  private initData!: FishingSceneInitData;
  private sim: DeepSeaFishingSim | null = null;
  private ready = false;
  private quality: FishingQualityOpts = { waterLayers: 6, particleScale: 1, sunbeams: true };

  private bgGfx: Phaser.GameObjects.Graphics | null = null;
  private cloudGfx: Phaser.GameObjects.Graphics | null = null;
  private waterFxGfx: Phaser.GameObjects.Graphics | null = null;
  private rodGfx: Phaser.GameObjects.Graphics | null = null;
  private slashGfx: Phaser.GameObjects.Graphics | null = null;
  private horizonImg: Phaser.GameObjects.Image | null = null;
  private boatBowImg: Phaser.GameObjects.Image | null = null;
  private boatSpiritSprites: Array<{ sp: Phaser.GameObjects.Image; slot: number; id: number | null; stage: number }> = [];
  private spiritCheerTimer = 0;
  private activeSkillVfx: ActiveSkillVfx | null = null;
  private lastRodTipX = 0;
  private lastRodTipY = 0;
  private readonly rodPtsX = new Float32Array(30);
  private readonly rodPtsY = new Float32Array(30);
  private readonly rodNx = new Float32Array(30);
  private readonly rodNy = new Float32Array(30);
  private fishImg: Phaser.GameObjects.Image | null = null;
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
  private heldMoveDirs = new Set<'up' | 'down' | 'left' | 'right'>();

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

  // Cached HUD DOM refs populated once in mountHud() to avoid ~1,080 querySelector/sec at 60 FPS
  private hudRefs: {
    castRadar: HTMLDivElement | null;
    castNeedle: HTMLElement | null;
    castFill: HTMLElement | null;
    reelLine: HTMLDivElement | null;
    reelFill: HTMLElement | null;
    swipeGuide: HTMLDivElement | null;
    skillBtns: (HTMLButtonElement | null)[];
    skillArcs: (SVGCircleElement | null)[];
    skillEns: (HTMLElement | null)[];
    reelWrap: HTMLDivElement | null;
    tenSvg: SVGSVGElement | null;
    tenArc: SVGCircleElement | null;
    guardTick: SVGLineElement | null;
    knob: HTMLElement | null;
    reelBtn: HTMLButtonElement | null;
    reelDial: SVGElement | null;
    reelCrank: SVGElement | null;
    castIcon: SVGElement | null;
    dbg: HTMLDivElement | null;
  } | null = null;
  private lastSkillEnText = ['', '', ''];
  private lastReelStyleKey = '';

  constructor() {
    super({ key: 'FishingScene', active: false });
  }

  init(data: FishingSceneInitData): void {
    this.initData = data;
    this.quality = data.getQuality();
    this.ready = false;
    this.debugOpen = SHOW_DEBUG;
    this.catchCardOpen = false;
    this.catchCardData = null;
    this.lastEventSeqSeen = 0;
    this.lastTakeoffSeq = 0;
    this.lastLandingSeq = 0;
    this.reelSpinDeg = -35;
    this.reelSpinVel = 0;
    this.spiritCheerTimer = 0;
    this.heldMoveDirs.clear();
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

    const has25d = this.textures.exists('fishing_25d');
    const hasV61 = this.textures.exists(FISHING_V61_ATLAS_KEY);
    if (has25d && hasV61) {
      this.setupScene();
      return;
    }

    const base = `${getAssetBaseUrl()}assets/atlases/`;
    this.loadCompleteHandler = () => {
      if (this.scene?.isActive('FishingScene')) {
        this.setupScene();
      } else {
        // R1-P1-02 fix: if player exited mid-load, immediately free late-arriving atlases from VRAM!
        if (this.textures.exists('fishing_25d')) this.textures.remove('fishing_25d');
        if (this.textures.exists(FISHING_V61_ATLAS_KEY)) this.textures.remove(FISHING_V61_ATLAS_KEY);
      }
    };
    let loadFailed = false;
    this.loadErrorHandler = (file?: { key?: string }) => {
      if (loadFailed || !this.scene?.isActive('FishingScene')) return;
      // Only abort if primary fishing_25d fish atlas fails; fishing_v61 falls back gracefully to procedural textures
      if (file?.key === FISHING_V61_ATLAS_KEY) return;
      loadFailed = true;
      if (this.loadErrorHandler) {
        this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.loadErrorHandler);
      }
      this.initData.onRefundCharter?.();
      const errMsg = t('deep_sea.load_error');
      this.initData.onToast(errMsg !== 'deep_sea.load_error' ? errMsg : t('deep_sea.btn_back'), 'bad');
      this.initData.onExit();
    };
    if (!has25d) {
      this.load.atlas('fishing_25d', `${base}fishing_25d_atlas.webp`, `${base}fishing_25d_atlas.json`);
    }
    if (!hasV61) {
      this.load.atlas(FISHING_V61_ATLAS_KEY, `${base}fishing_v61_atlas.webp`, `${base}fishing_v61_atlas.json`);
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, this.loadCompleteHandler);
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, this.loadErrorHandler);
    this.load.start();
  }

  /** Exposed strictly for ?qa=1 live visual verification. */
  qaDebugControl(
    action: 'fight' | 'thrash' | 'jump' | 'cast_fly' | 'cast_aim' | 'catch_card' | 'skills' | 'companions0' | 'companions1' | 'companions3' | 'skill_vfx_1' | 'skill_vfx_2' | 'skill_vfx_3',
    fishId?: FishId,
    slashDir?: SwipeDir
  ): void {
    if (!this.sim) return;
    if (action !== 'catch_card' && action !== 'skills' && !action.startsWith('companions') && !action.startsWith('skill_vfx_')) {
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
    } else if (action === 'skill_vfx_1' || action === 'skill_vfx_2' || action === 'skill_vfx_3') {
      const slot = Number(action.slice(-1)) as ActiveSkillId;
      if (this.sim.state !== 'FIGHT') this.sim.beginFight(fishId ?? 'golden_marlin');
      if (this.boatSpiritSprites.length < 3) {
        const list: FishingCompanion[] = [
          { id: 1, type: 'berry', stage: 0 },
          { id: 2, type: 'berry', stage: 1 },
          { id: 3, type: 'berry', stage: 2 },
        ];
        this.sim.setCompanionSpirits(list);
        this.rebuildBoatSpirits(list);
      }
      this.sim.skillCharges = [100, 100, 100];
      this.sim.triggerSkill(slot);
      this.triggerSkillVfx(slot);
      if (this.activeSkillVfx) this.activeSkillVfx.elapsed = 0.44;
    } else if (action === 'companions0') {
      this.sim.setCompanionSpirits([]);
      this.rebuildBoatSpirits([]);
    } else if (action === 'companions1') {
      const list: FishingCompanion[] = [{ id: 1, type: 'berry', stage: 1 }];
      this.sim.setCompanionSpirits(list);
      this.sim.skillCharges[0] = 100;
      this.rebuildBoatSpirits(list);
    } else if (action === 'companions3') {
      const list: FishingCompanion[] = [
        { id: 1, type: 'berry', stage: 0 },
        { id: 2, type: 'berry', stage: 1 },
        { id: 3, type: 'berry', stage: 2 },
      ];
      this.sim.setCompanionSpirits(list);
      this.sim.skillCharges = [100, 100, 100];
      this.rebuildBoatSpirits(list);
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

  /**
   * Phase 6.1.0: Seat STRICTLY swimming/fishing-capable Riceberry ('berry') companions (0..3)
   * on the upgraded painterly Thai longtail boat deck! Clicking any cheering Berry spirit
   * triggers its skill slot directly.
   */
  private rebuildBoatSpirits(overrideCompanions?: readonly FishingCompanion[]): void {
    for (const item of this.boatSpiritSprites) item.sp.destroy();
    this.boatSpiritSprites = [];

    const source = overrideCompanions ?? this.initData.companionSpirits ?? [];
    const berryCrew = source.filter(c => c.type === 'berry').slice(0, 3);

    const hasWorldAtlas = this.textures.exists('world_entities');
    if (!hasWorldAtlas) return;
    const atlasTex = this.textures.get('world_entities');

    for (let i = 0; i < berryCrew.length; i++) {
      const comp = berryCrew[i];
      const stage = Math.max(0, Math.min(2, comp.stage ?? 0));
      const frameName = atlasTex.has(`sp_berry_walk_0`)
        ? `sp_berry_walk_0`
        : atlasTex.has(`sp_berry`)
          ? `sp_berry`
          : null;
      if (!frameName) continue;
      const slotNum = (i + 1) as ActiveSkillId;
      const sp = this.add
        .image(0, 0, 'world_entities', frameName)
        .setOrigin(0.5, 1)
        .setDepth(34)
        .setInteractive({ useHandCursor: true });
      sp.on('pointerdown', (_ptr: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        this.handleSkill(slotNum);
      });
      this.boatSpiritSprites.push({ sp, slot: i, id: typeof comp.id === 'number' ? comp.id : null, stage });
    }
    this.positionBoatAndSpirits();
  }

  private positionBoatAndSpirits(bobY = 0): void {
    if (!this.boatBowImg) return;
    const { width, height } = this.scale;
    const land = width >= height;
    const usePainterlyBoat = this.boatBowImg.texture.key === FISHING_V61_ATLAS_KEY;

    let bx = 0;
    let by = 0;
    let spiritScale = 0.85;
    let spiritPositions: Array<{ sx: number; sy: number; headY: number }> = [];
    const castSlotIdx = this.activeSkillVfx && this.activeSkillVfx.elapsed < 0.72 ? this.activeSkillVfx.slot - 1 : -1;
    const castLeapArc =
      castSlotIdx >= 0 && this.activeSkillVfx
        ? Math.sin(Math.min(1, this.activeSkillVfx.elapsed / 0.72) * Math.PI)
        : 0;

    if (usePainterlyBoat) {
      // Painterly boat_bow_v61 is 351x168; size comfortably at bottom-left with full prow visible!
      const targetW = land ? Math.min(410, Math.max(290, width * 0.34)) : Math.min(278, width * 0.68);
      const scale = Math.min(targetW / 351, (height * (land ? 0.28 : 0.21)) / 168);
      bx = Math.round(scale * 4);
      by = Math.round(height + scale * 12 + bobY);
      this.boatBowImg.setScale(scale).setPosition(bx, by);

      // Spacious deck & thwart bench coordinates in 351x168 boat space (clear of lantern/basket at x<150!)
      const deckSlots = [
        { x: 176, yFromBottom: 60 },
        { x: 232, yFromBottom: 56 },
        { x: 288, yFromBottom: 62 },
      ];
      spiritScale = Math.max(0.54, Math.min(1.05, scale * 0.82));
      const cheer = this.spiritCheerTimer;
      spiritPositions = this.boatSpiritSprites.map(item => {
        const anchor = deckSlots[item.slot] ?? deckSlots[1];
        const sx = Math.round(bx + anchor.x * scale);
        const hop = cheer > 0 ? -Math.round(Math.abs(Math.sin(cheer * 16 + item.slot * 1.1)) * Math.max(6, scale * 14)) : 0;
        const castLeap = item.slot === castSlotIdx ? -Math.round(castLeapArc * Math.max(16, scale * 26)) : 0;
        const idleBob = Math.round(Math.sin(this.wavePhase * 2.2 + item.slot * 1.4) * 1.5);
        const sy = Math.round(by - anchor.yFromBottom * scale + hop + castLeap + idleBob);
        const stageBoost = 1 + item.stage * 0.06;
        const castBoost = item.slot === castSlotIdx ? 1 + castLeapArc * 0.14 : 1;
        item.sp.setScale(spiritScale * stageBoost * castBoost).setPosition(sx, sy);
        const headY = sy - Math.round(item.sp.displayHeight * 0.96);
        return { sx, sy, headY };
      });
    } else {
      const scale = Math.max(2, Math.min(4, Math.round(Math.min((width * (land ? 0.36 : 0.66)) / 160, (height * 0.24) / 56))));
      bx = -Math.round(scale * 4);
      by = Math.round(height + scale * 2 + bobY);
      this.boatBowImg.setScale(scale).setPosition(bx, by);

      const benchSlots = [56, 86, 114];
      const cheer = this.spiritCheerTimer;
      spiritScale = Math.max(0.55, Math.min(1.15, scale * 0.30));
      spiritPositions = this.boatSpiritSprites.map(item => {
        const localX = benchSlots[item.slot] ?? 86;
        const sx = Math.round(bx + localX * scale);
        const hop = cheer > 0 ? -Math.round(Math.abs(Math.sin(cheer * 16 + item.slot * 1.1)) * (scale * 4)) : 0;
        const castLeap = item.slot === castSlotIdx ? -Math.round(castLeapArc * scale * 7) : 0;
        const idleBob = Math.round(Math.sin(this.wavePhase * 2.2 + item.slot * 1.4) * 1.2);
        const sy = Math.round(by - 17 * scale + hop + castLeap + idleBob);
        item.sp.setScale(spiritScale).setPosition(sx, sy);
        const headY = sy - Math.round(item.sp.displayHeight * 0.96);
        return { sx, sy, headY };
      });
    }

    // Anchor minimalist skill medallion badges cleanly ABOVE each cheering Berry spirit's head!
    if (this.hudEl) {
      const compact = width <= 520 || height <= 440;
      const badgeHalfW = compact ? 24 : 30;
      const badgeW = badgeHalfW * 2;
      const badgeH = compact ? 60 : 70;
      const minStep = compact ? 50 : 62;
      let prevX = -Infinity;
      for (let i = 0; i < 3; i++) {
        const btn = this.hudRefs?.skillBtns[i] ?? this.hudEl.querySelector<HTMLButtonElement>(`#fSkill${i + 1}`);
        if (!btn) continue;
        const pos = spiritPositions[i];
        if (!pos) continue;
        let x = Math.max(8, Math.min(width - badgeW - 8, Math.round(pos.sx - badgeHalfW)));
        if (prevX !== -Infinity && x < prevX + minStep) {
          x = Math.min(width - badgeW - 8, prevX + minStep);
        }
        prevX = x;
        const y = Math.max(66, Math.round(pos.headY - badgeH - 4));
        btn.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }
    }
  }

  private resolveHorizonTexture(island: IslandId): { key: string; frame?: string } {
    const frame = `karst_${island}`;
    if (this.textures.exists(FISHING_V61_ATLAS_KEY) && this.textures.get(FISHING_V61_ATLAS_KEY).has(frame)) {
      return { key: FISHING_V61_ATLAS_KEY, frame };
    }
    return { key: ensureKarstParallaxTexture(this, island) };
  }

  private setupScene(): void {
    const s = this.initData.getState();
    const ownedSpirits = s ? Array.from(new Set(s.spirits.map(sp => sp.type))) : [];
    const berryCompanions = (this.initData.companionSpirits ?? []).filter(c => c.type === 'berry').slice(0, 3);
    this.sim = new DeepSeaFishingSim({
      island: this.initData.island,
      rodLevel: s?.tools.rod ?? 0,
      ownedSpirits,
      companionSpirits: berryCompanions,
      baitKind: this.resolveActiveBait(s),
      seed: (Date.now() ^ Math.floor(Math.random() * 1e6)) >>> 0,
    });

    this.bgGfx = this.add.graphics().setDepth(0);
    this.cloudGfx = this.add.graphics().setDepth(2);
    const hTex = this.resolveHorizonTexture(this.sim.island);
    this.horizonImg = this.add.image(0, 0, hTex.key, hTex.frame).setOrigin(0.5, 1).setDepth(5);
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

    this.fishImg = this.add.image(0, 0, 'fishing_25d', 'fish_snapper_red').setDepth(24).setVisible(false);
    const hasPainterlyBoat =
      this.textures.exists(FISHING_V61_ATLAS_KEY) && this.textures.get(FISHING_V61_ATLAS_KEY).has('boat_bow_v61');
    this.boatBowImg = hasPainterlyBoat
      ? this.add.image(0, 0, FISHING_V61_ATLAS_KEY, 'boat_bow_v61').setOrigin(0, 1).setDepth(32)
      : this.add.image(0, 0, ensureBoatBowTexture(this)).setOrigin(0, 1).setDepth(32);
    this.rebuildBoatSpirits(berryCompanions);
    this.rodGfx = this.add.graphics().setDepth(40);
    this.nightTint = this.add.rectangle(0, 0, 100, 100, 0x16123b, 0).setOrigin(0).setDepth(44);
    this.slashGfx = this.add.graphics().setDepth(46);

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
    // Phase 6.1.0: When sailing with 0 Berry spirits, show a single gentle cozy hint on clean empty deck!
    if (berryCompanions.length === 0) {
      this.initData.onToast(t('deep_sea.bring_berry_hint'), '');
    }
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
    this.cameras.main.setRoundPixels(true);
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

  /** Layer 1 & Layer 3 base: Crisp 16-bit stepped pixel sky + pixel sun/moon + stepped ocean bands. */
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
      skyTop = lerpColor(skyTop, 0x132242, 0.78);
      skyBot = lerpColor(skyBot, 0x243458, 0.72);
      oHoriz = lerpColor(oHoriz, 0x13324c, 0.68);
      oMid = lerpColor(oMid, 0x10223a, 0.72);
      oNear = lerpColor(oNear, 0x0b172a, 0.76);
    } else if (isDusk) {
      skyTop = lerpColor(skyTop, 0x643d78, 0.45);
      skyBot = lerpColor(skyBot, 0xf2a86b, 0.62);
      oHoriz = lerpColor(oHoriz, 0xd49538, 0.34);
      oMid = lerpColor(oMid, 0x3b5878, 0.34);
    } else if (isDawn) {
      skyTop = lerpColor(skyTop, 0x7bb8de, 0.35);
      skyBot = lerpColor(skyBot, 0xf6c99e, 0.42);
      oHoriz = lerpColor(oHoriz, 0xc9e6ef, 0.25);
    }
    if (isOvercast) {
      const ov = wx === 'storm' ? 0.52 : 0.34;
      skyTop = lerpColor(skyTop, 0x4b4c63, ov);
      skyBot = lerpColor(skyBot, 0x6e8c9e, ov);
      oHoriz = lerpColor(oHoriz, 0x4f6d7d, ov * 0.85);
      oMid = lerpColor(oMid, 0x355066, ov * 0.85);
      oNear = lerpColor(oNear, 0x24384c, ov * 0.85);
    }

    const g = this.bgGfx;
    g.clear();

    // 1. Crisp 8-band stepped 16-bit Pixel Sky (authentic retro horizon banding!)
    const skyBands = 8;
    const bandH = Math.ceil((horizonY + 2) / skyBands);
    for (let i = 0; i < skyBands; i++) {
      g.fillStyle(lerpColor(skyTop, skyBot, i / (skyBands - 1)), 1);
      g.fillRect(0, i * bandH, width, bandH + 1);
    }

    // 2. Crisp 16-bit Pixel Sun or Crescent Moon + Twinkling Pixel Stars at night
    const px = 4;
    if (isNight) {
      // Twinkling pixel stars
      g.fillStyle(0xfff0a8, 0.85);
      for (let i = 0; i < 18; i++) {
        const sx = Math.round((((i * 193 + 47) % 100) / 100) * width / px) * px;
        const sy = Math.round((((i * 71 + 19) % 72) / 100) * horizonY / px) * px;
        g.fillRect(sx, sy, px, px);
      }
      // Pixel Moon (upper right)
      const mx = Math.round((width * 0.78) / px) * px;
      const my = Math.round((horizonY * 0.32) / px) * px;
      g.fillStyle(0xfff0a8, 1);
      g.fillRect(mx - px * 2, my - px * 3, px * 5, px * 6);
      g.fillRect(mx - px * 3, my - px * 2, px * 7, px * 4);
      g.fillStyle(skyTop, 1);
      g.fillRect(mx, my - px * 2, px * 3, px * 4);
    } else if (!isOvercast) {
      // Warm 16-bit Pixel Sun hovering gently above limestone karsts
      const sx = Math.round((width * (isDusk ? 0.56 : 0.76)) / px) * px;
      const sy = Math.round((horizonY * (isDusk ? 0.72 : 0.34)) / px) * px;
      g.fillStyle(isDusk ? 0xf2a86b : 0xfff0a8, 0.42);
      g.fillRect(sx - px * 4, sy - px * 3, px * 8, px * 6);
      g.fillRect(sx - px * 3, sy - px * 4, px * 6, px * 8);
      g.fillStyle(isDusk ? 0xf0c456 : 0xfffaf0, 1);
      g.fillRect(sx - px * 2, sy - px * 3, px * 4, px * 6);
      g.fillRect(sx - px * 3, sy - px * 2, px * 6, px * 4);
    }

    // 3. Crisp 10-band stepped 16-bit Pixel Ocean (deepens toward boat bow!)
    const oceanBands = 10;
    const oceanH = height - horizonY;
    for (let i = 0; i < oceanBands; i++) {
      const t0 = Math.pow(i / oceanBands, 1.35);
      const t1 = Math.pow((i + 1) / oceanBands, 1.35);
      const y0 = Math.floor(horizonY + t0 * oceanH);
      const y1 = Math.ceil(horizonY + t1 * oceanH) + 1;
      const u = i / (oceanBands - 1);
      const col = u < 0.45 ? lerpColor(oHoriz, oMid, u / 0.45) : lerpColor(oMid, oNear, (u - 0.45) / 0.55);
      g.fillStyle(col, 1);
      g.fillRect(0, y0, width, y1 - y0);
    }

    // 4. Crisp 2px pixel horizon glint line
    g.fillStyle(isDusk ? 0xf2a86b : isNight ? 0x6e8c9e : 0xd9f4f2, isNight ? 0.25 : 0.55);
    g.fillRect(0, horizonY, width, 2);

    // Subtle karst tint harmonized with time of day / overcast
    if (this.horizonImg) {
      if (isNight) this.horizonImg.setTint(0x6e82b4);
      else if (isDusk) this.horizonImg.setTint(0xf5bfa0);
      else if (isOvercast) this.horizonImg.setTint(0xb6c6d2);
      else this.horizonImg.clearTint();
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    this.drawBackdrop();
    this.nightTint?.setSize(width, height);

    if (this.horizonImg) {
      if (this.horizonImg.texture.key === FISHING_V61_ATLAS_KEY) {
        const fw = Math.max(1, this.horizonImg.frame?.width ?? 508);
        const fh = Math.max(1, this.horizonImg.frame?.height ?? 80);
        // Fit full painterly Andaman/Gulf panorama spanning viewport + parallax sway margin
        const sx = (width * 1.14) / fw;
        const maxSy = Math.max(1, (horizonY - 12) / fh);
        const sy = Math.min(maxSy, Math.max(sx * 0.92, Math.min(maxSy, 2.2)));
        this.horizonImg.setScale(sx, sy);
        this.horizonImg.setPosition(Math.round(width * 0.5), horizonY + 2);
      } else {
        const intScaleX = Math.max(2, Math.ceil((width * 1.14) / 320));
        const maxScaleY = Math.max(1, Math.floor((horizonY - 10) / 72));
        const kScale = Math.max(2, Math.min(intScaleX, Math.max(2, maxScaleY)));
        this.horizonImg.setScale(Math.max(intScaleX, kScale), kScale);
        this.horizonImg.setPosition(Math.round(width * 0.5), horizonY + 2);
      }
    }

    this.positionBoatAndSpirits();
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
    // R6A-P3-06 fix: never allow switching islands mid-fight!
    if (!this.sim || !this.initData.hasBoat || this.sim.state === 'FIGHT') return;
    const s = this.initData.getState();
    if (!s || !isIslandUnlocked(s, next)) return;
    this.dismissCatchCard(false);
    this.sim.setIsland(next);
    const hTex = this.resolveHorizonTexture(this.sim.island);
    this.horizonImg?.setTexture(hTex.key, hTex.frame);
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
      1: { bg: '#d9f4f2', border: '#247496', text: '#13324c' },
      2: { bg: '#c9e6ef', border: '#4e8ec4', text: '#13324c' },
      3: { bg: '#fff0a8', border: '#d49538', text: '#3a2214' },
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
        castBadge.style.background = data.castGrade === 'perfect' ? '#f0c456' : '#6ec485';
        castBadge.style.borderColor = '#3a2214';
        castBadge.style.color = '#3a2214';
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

    // Render crisp pixel fish artwork from already-loaded fishing_25d atlas (+0 B extra VRAM!) with icon fallback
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
          const dw = Math.round(frame.cutWidth * sc);
          const dh = Math.round(frame.cutHeight * sc);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(
            srcImg,
            frame.cutX,
            frame.cutY,
            frame.cutWidth,
            frame.cutHeight,
            Math.round((cvs.width - dw) * 0.5),
            Math.round((cvs.height - dh) * 0.5),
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
      this.spiritCheerTimer = Math.max(this.spiritCheerTimer, 0.9);
      this.initData.onSfx('win');
      // R4-P3-22 fix: always show jump counter feedback even when the counter hit finishes the fish (lastEvent === 'win')
      this.initData.onToast(t('deep_sea.jump_counter_ok'), 'good');
    }
  }

  private handleSkill(slot: ActiveSkillId): void {
    // R6A-P2-06 fix: respect modal/dialog blocking state!
    if (this.initData.isBlocked?.() || !this.sim) return;
    if (this.sim.state !== 'FIGHT' || slot > this.sim.activeSkillCount) return;
    const idx = slot - 1;
    if (this.sim.skillCharges[idx] < 100) return;
    const s = this.initData.getState();
    const spiritId = this.sim.companionIds[idx] ?? null;
    const cost = GAME_CONFIG.SKILLS.SPIRIT_ENERGY_COST;
    // R7-P2-05 fix: check Berry spirit energy BEFORE triggerSkill, and spend energy ONLY after triggerSkill succeeds!
    if (s && spiritId !== null) {
      const sp = s.spirits.find(x => x.id === spiritId && x.type === 'berry');
      if (!sp || (sp.en ?? 0) < cost) {
        this.initData.onSfx('error');
        this.initData.onToast(t('deep_sea.spirit_tired', { cost }), 'bad');
        return;
      }
    }
    if (this.sim.triggerSkill(slot)) {
      if (s && spiritId !== null) {
        spendBerrySkillEnergy(s, spiritId, cost);
      }
      this.spiritCheerTimer = Math.max(this.spiritCheerTimer, 1.2);
      this.triggerSkillVfx(slot);
      this.initData.onSfx('spirit_skill');
      this.initData.onToast(t(`deep_sea.skill_${slot}_toast`), 'good');
      this.initData.onHudSync?.();
      this.refreshHudMeta();
    }
  }

  private triggerSkillVfx(slot: ActiveSkillId): void {
    const caster = this.boatSpiritSprites.find(item => item.slot === slot - 1) ?? this.boatSpiritSprites[0];
    const originX = caster ? caster.sp.x : Math.round(this.scale.width * 0.24);
    const originY = caster ? caster.sp.y - Math.round(caster.sp.displayHeight * 0.55) : Math.round(this.scale.height * 0.82);
    this.activeSkillVfx = {
      slot,
      elapsed: 0,
      duration: 1.45,
      originX,
      originY,
    };
    if (slot === 1) {
      this.cameras.main.shake(140, 0.0045);
    }
  }

  private handleWin(fishId: FishId): void {
    const s = this.initData.getState();
    if (!s) return;
    this.spiritCheerTimer = 1.6;
    const curIsland = this.sim?.island ?? this.initData.island;
    const prevIslandIdx = ISLAND_IDS.indexOf(curIsland);
    const wasComplete = prevIslandIdx >= 0 ? islandProgress(s, ISLAND_IDS[prevIslandIdx]).complete : false;

    const fKey = `fish_${fishId}`;
    const isNew = !s.collection.discovered[fKey];

    const bait = this.resolveActiveBait(s);
    if (bait !== 'none') {
      consumeBait(s, bait);
      // R5-P2-02 fix: pass { item } placeholder matching deep_sea.bait_used in th.ts/en.ts!
      const baitMsg = t('deep_sea.bait_used', { item: itemName(bait) });
      if (baitMsg !== 'deep_sea.bait_used') {
        this.initData.onToast(baitMsg, 'good', itemIconSrc(bait) || undefined);
      }
      // R6A-P2-09 fix: regular bait grants a lucky coin pouch chance so Coral Bay EV is positive!
      if (bait === 'bait') {
        const coinBonus = rollDeepSeaBaitBonus(s);
        if (coinBonus > 0) {
          this.initData.onToast(
            t('deep_sea.bait_bonus_coins', { price: coinBonus.toLocaleString() }),
            'good',
            itemIconSrc('coin') || undefined
          );
        }
      }
      // R4-P1-02: Golden Bait grants a real treasure bonus roll on deep-sea catch!
      if (bait === 'bait_gold') {
        const bonus = treasureLoot(s, 'bait_gold');
        const bonusTxt = bonus.money
          ? `+${bonus.money.toLocaleString()} ${t('thb')}`
          : bonus.key
            ? `${itemName(bonus.key)}${(bonus.n ?? 1) > 1 ? ` ×${bonus.n}` : ''}`
            : '';
        if (bonusTxt) {
          this.initData.onToast(
            bonusTxt,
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
    this.heldMoveDirs.clear();
    if (hadHeld && this.sim) {
      if (this.sim.state === 'CAST' && this.sim.castSubPhase === 'AIM') {
        this.sim.resetToCast();
      } else {
        this.sim.setReeling(false);
      }
    }
  }

  private codeToCardinal(code: string): 'up' | 'down' | 'left' | 'right' | null {
    if (code === 'KeyW' || code === 'ArrowUp') return 'up';
    if (code === 'KeyS' || code === 'ArrowDown') return 'down';
    if (code === 'KeyA' || code === 'ArrowLeft') return 'left';
    if (code === 'KeyD' || code === 'ArrowRight') return 'right';
    return null;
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
        // R6A-P2-01 fix: prevent Escape from bubbling into World/Input Settings modal opener!
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (this.catchCardOpen) {
          this.dismissCatchCard(true);
          return;
        }
        this.initData.onExit();
        return;
      }
      if (this.initData.isBlocked?.() || !this.sim) return;
      const card = this.codeToCardinal(e.code);
      if (card) {
        e.preventDefault();
        this.heldMoveDirs.add(card);
        // R6A-P2-05 fix: 2-key diagonal chords + tolerant matching cardinal key for diagonal jump counters!
        const dir = resolveKeyboardSwipeDir(this.heldMoveDirs, card, this.sim.jumpSlashDir);
        this.handleSwipe(dir);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.sim.state === 'FIGHT' && this.sim.fishBehavior === 'JUMPING' && !this.spaceHeld) {
          if (this.sim.jumpSlashDir === 'down') this.handleSwipe('down');
          return;
        }
        this.spaceHeld = true;
        this.startCastOrReel();
      } else if (e.code === 'Digit1') {
        this.handleSkill(1);
      } else if (e.code === 'Digit2') {
        this.handleSkill(2);
      } else if (e.code === 'Digit3') {
        this.handleSkill(3);
      }
    };
    this.keyUpHandler = (e: KeyboardEvent) => {
      const card = this.codeToCardinal(e.code);
      if (card) this.heldMoveDirs.delete(card);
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
    // Register in capture phase so Escape is intercepted strictly BEFORE global bubble listeners (R6A-P2-01)
    window.addEventListener('keydown', this.keyDownHandler, true);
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

    // Phase 6.1.0: Minimalist clickable skill medallions anchored above each cheering Berry spirit!
    const skillCost = GAME_CONFIG.SKILLS.SPIRIT_ENERGY_COST;
    const skBadgesHtml = ([1, 2, 3] as const)
      .map(slot => {
        const iconSrc = staticIconUrl(`skill_fishing_${slot}`) || '';
        const skTitle = t(`deep_sea.skill_${slot}_name`);
        return `
          <button type="button" class="f-sp-badge" id="fSkill${slot}" data-slot="${slot}" aria-label="${skTitle}" title="${skTitle}">
            <span class="f-sp-ring-box">
              <svg class="f-sp-ring-svg" viewBox="0 0 54 54" aria-hidden="true">
                <circle cx="27" cy="27" r="${SKILL_RING_R}" fill="none" stroke="#3a2214" stroke-width="5"/>
                <circle cx="27" cy="27" r="${SKILL_RING_R}" fill="none" stroke="#7d4d2c" stroke-width="2.5"/>
                <circle id="fSkillArc${slot}" cx="27" cy="27" r="${SKILL_RING_R}" fill="none" stroke="#6db4ea" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="${SKILL_RING_CIRC.toFixed(2)}" stroke-dashoffset="${SKILL_RING_CIRC.toFixed(2)}" transform="rotate(-90 27 27)"/>
              </svg>
              ${iconSrc ? `<img class="f-sp-icon" src="${iconSrc}" alt="">` : ''}
              <span class="f-sp-hotkey">${slot}</span>
            </span>
            <span class="f-sp-en" id="fSkillEn${slot}">100⚡ -${skillCost}</span>
          </button>`;
      })
      .join('');

    const pBottom = (CAST_PERFECT_MIN * 100).toFixed(1);
    const pHeight = ((CAST_PERFECT_MAX - CAST_PERFECT_MIN) * 100).toFixed(1);
    const gBottom = (CAST_GREAT_MIN * 100).toFixed(1);
    const gHeight = ((CAST_GREAT_MAX - CAST_GREAT_MIN) * 100).toFixed(1);

    el.innerHTML = `
      <div id="fDbgPanel"></div>

      <!-- Right-Edge Tall Vertical Teak-Framed Dynamic Reel Gauge -->
      <div id="fReelLine" class="f-right-gauge">
        <div class="f-reel-midtick"></div>
        <div id="fReelFill"></div>
      </div>

      <!-- Right-Edge Tall Vertical Teak-Framed Cast Radar (ONLY visible while aiming cast!) -->
      <div id="fCastRadar" class="f-right-gauge">
        <div class="f-cast-zone" style="bottom:${gBottom}%;height:${gHeight}%;background:#6ec485;"></div>
        <div class="f-cast-zone" style="bottom:${pBottom}%;height:${pHeight}%;background:#f0c456;"></div>
        <div id="fCastFill"></div>
        <div id="fCastNeedle"></div>
      </div>

      <!-- 1.7x Larger Non-Obscuring Airborne Jump-Counter 8-Way Slash Arrow -->
      <div id="fSwipeGuide"></div>

      <!-- Minimalist On-Boat Cheering Berry Spirit Skill Medallions (0..3, zero leg overlap!) -->
      <div id="fBoatSkillsLayer">${skBadgesHtml}</div>

      <!-- Catch Card Overlay (z-index 36 strictly ABOVE #fReelWrap 32! R6A-P3-04) -->
      <div id="fCatchWrap">
        <div id="fCatchCard">
          <div class="f-catch-hdr">
            <div class="f-catch-badges">
              <span id="fCatchTitle"></span>
              <span id="fCatchNewBadge"></span>
              <span id="fCatchCastBadge"></span>
            </div>
            <span id="fCatchTier"></span>
          </div>

          <div class="f-catch-hero">
            <div class="f-catch-artbox">
              <canvas id="fCatchArt" width="132" height="78"></canvas>
              <img id="fCatchArtImg" alt="">
            </div>
            <div class="f-catch-meta">
              <div id="fCatchName"></div>
              <div class="f-catch-badges"><span id="fCatchPrice"></span></div>
              <div id="fCatchOwned"></div>
            </div>
          </div>

          <div class="f-catch-grid">
            <div class="f-catch-cell">
              <span id="fCatchIslandLbl" class="f-catch-cell-lbl"></span>
              <span id="fCatchIslandVal" class="f-catch-cell-val"></span>
              <span id="fCatchIslandProg"></span>
            </div>
            <div class="f-catch-cell" style="justify-content:center;">
              <span id="fCatchStoreLbl" class="f-catch-cell-lbl"></span>
              <span id="fCatchStoreVal" class="f-catch-cell-val"></span>
            </div>
          </div>

          <div id="fCatchUnlockBar"></div>

          <div class="f-catch-foot">
            <span id="fCatchHint"></span>
            <button type="button" class="btn small mint" id="fCatchContinueBtn"></button>
          </div>
        </div>
      </div>

      <!-- Bottom-Right: Warm Teak & Brass Rotary Winch Reel Button + Tension Ring -->
      <div id="fReelWrap">
        <svg id="fTensionSvg" viewBox="0 0 104 104" width="104" height="104" aria-hidden="true">
          <circle cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="#3a2214" stroke-width="6.5"/>
          <circle cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="#7d4d2c" stroke-width="3.6"/>
          <circle id="fTensionArc" cx="52" cy="52" r="${TENSION_RING_R}" fill="none" stroke="#6ec485" stroke-width="4.2" stroke-linecap="butt" stroke-dasharray="${TENSION_RING_CIRC.toFixed(2)}" stroke-dashoffset="${TENSION_RING_CIRC.toFixed(2)}" transform="rotate(-90 52 52)"/>
          <line id="fGuardTick" x1="12.8" y1="64.8" x2="4.2" y2="67.5" stroke="#6db4ea" stroke-width="3" stroke-linecap="square" style="display:none;"/>
        </svg>
        <button type="button" id="fReelBtn" aria-label="reel">
          ${SVG_REEL_DIAL}
          ${SVG_REEL_CRANK}
          ${SVG_CAST_ARC}
          <span id="fDragKnob"></span>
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
          this.pushSlashPoint(e.clientX, e.clientY, 0xfff0a8);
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

    // Bind 3 On-Spirit Active Skill Badges (pointerdown for zero-latency touch/mouse + keyboard click a11y)
    for (const slot of [1, 2, 3] as const) {
      const btn = el.querySelector<HTMLButtonElement>(`#fSkill${slot}`);
      if (!btn) continue;
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        this.handleSkill(slot);
      });
      btn.addEventListener('click', e => {
        // Only activate via keyboard (Enter/Space) when detail === 0 so pointerdown never double-fires
        if (e.detail === 0) {
          e.preventDefault();
          e.stopPropagation();
          this.handleSkill(slot);
        }
      });
    }

    this.hudRefs = {
      castRadar: el.querySelector<HTMLDivElement>('#fCastRadar'),
      castNeedle: el.querySelector<HTMLElement>('#fCastNeedle'),
      castFill: el.querySelector<HTMLElement>('#fCastFill'),
      reelLine: el.querySelector<HTMLDivElement>('#fReelLine'),
      reelFill: el.querySelector<HTMLDivElement>('#fReelFill'),
      swipeGuide: el.querySelector<HTMLDivElement>('#fSwipeGuide'),
      skillBtns: [1, 2, 3].map(s => el.querySelector<HTMLButtonElement>(`#fSkill${s}`)),
      skillArcs: [1, 2, 3].map(s => el.querySelector<SVGCircleElement>(`#fSkillArc${s}`)),
      skillEns: [1, 2, 3].map(s => el.querySelector<HTMLElement>(`#fSkillEn${s}`)),
      reelWrap: el.querySelector<HTMLDivElement>('#fReelWrap'),
      tenSvg: el.querySelector<SVGSVGElement>('#fTensionSvg'),
      tenArc: el.querySelector<SVGCircleElement>('#fTensionArc'),
      guardTick: el.querySelector<SVGLineElement>('#fGuardTick'),
      knob: el.querySelector<HTMLElement>('#fDragKnob'),
      reelBtn: el.querySelector<HTMLButtonElement>('#fReelBtn'),
      reelDial: el.querySelector<SVGElement>('#fReelDial'),
      reelCrank: el.querySelector<SVGElement>('#fReelCrank'),
      castIcon: el.querySelector<SVGElement>('#fCastIcon'),
      dbg: el.querySelector<HTMLDivElement>('#fDbgPanel'),
    };
    this.lastSkillEnText = ['', '', ''];
    this.lastReelStyleKey = '';
  }

  private updateLiveHud(snap: DeepSeaSnapshot, fishScreenX: number, fishScreenY: number): void {
    const refs = this.hudRefs;
    if (!refs) return;

    const fighting = snap.state === 'FIGHT';
    const danger = fighting && snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN;
    const guarded = fighting && snap.lineGuardTimer > 0;
    const ringCol = guarded
      ? THAI_COZY_PALETTE.skyAccent
      : danger
        ? THAI_COZY_PALETTE.chiliRed
        : snap.tension < GAME_CONFIG.FIGHT.LOW_TENSION_WARN
          ? THAI_COZY_PALETTE.skyMid
          : snap.tension > 64
            ? THAI_COZY_PALETTE.brassLight
            : THAI_COZY_PALETTE.mintAccent;

    // 1. Right-Edge Tall Vertical Cast Radar (bottom 0% -> top 100%, ONLY while holding reel to aim)
    const { castRadar, castNeedle, castFill } = refs;
    if (castRadar) {
      const aiming = snap.state === 'CAST' && snap.castSubPhase === 'AIM';
      castRadar.style.display = aiming ? 'block' : 'none';
      if (aiming) {
        const pctStr = `${(snap.castPower * 100).toFixed(1)}%`;
        if (castNeedle) castNeedle.style.bottom = pctStr;
        if (castFill) castFill.style.height = pctStr;
      }
    }

    // 2. Right-Edge Tall Vertical Teak Dynamic Reel Gauge (contracts IN toward vertical center while reeling)
    const { reelLine, reelFill } = refs;
    if (reelLine && reelFill) {
      const showLine =
        (fighting && !!snap.fishId) ||
        (snap.state === 'CAST' && (snap.castSubPhase === 'FLYING' || snap.castSubPhase === 'WAITING_BITE'));
      reelLine.style.display = showLine ? 'flex' : 'none';
      if (showLine) {
        const spanPct = (10 + this.reelLineSpan * 86).toFixed(1);
        reelFill.style.height = `${spanPct}%`;
        reelFill.style.background = fighting ? ringCol : '#fcf4e2';
        const farDanger = fighting && snap.distance >= snap.maxDistance * 0.80;
        reelLine.style.borderColor =
          danger || farDanger
            ? THAI_COZY_PALETTE.chiliRed
            : guarded
              ? THAI_COZY_PALETTE.skyAccent
              : THAI_COZY_PALETTE.bambooGold;
      }
    }

    // 3. Phase 6.1.0: 1.7x Larger Non-Obscuring Airborne Jump-Counter 8-Way Swipe Arrow (164x56px!)
    const guide = refs.swipeGuide;
    if (guide) {
      const showGuide = fighting && (snap.fishBehavior === 'JUMPING' || snap.fishBehavior === 'JUMP_TELEGRAPH');
      if (showGuide) {
        const mode = snap.fishBehavior === 'JUMPING' ? `jump_${snap.jumpSlashDir}` : 'warn';
        if (this.lastSwipeMode !== mode) {
          this.lastSwipeMode = mode;
          if (snap.fishBehavior === 'JUMPING') {
            const deg = SWIPE_DIR_ANGLE_DEG[snap.jumpSlashDir];
            const mkChev = (tx: number, cls: string) => `
              <g transform="translate(${tx}, 0)">
                <g class="${cls}">
                  <path d="M6 8 L25 28 L6 48" fill="none" stroke="#3a2214" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M6 8 L25 28 L6 48" fill="none" stroke="#f0c456" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M7 9.5 L23 26.5" fill="none" stroke="#fffaf0" stroke-width="2.2" stroke-linecap="round"/>
                </g>
              </g>`;
            const svgPx = `<svg viewBox="0 0 164 56" width="164" height="56" aria-hidden="true" style="overflow:visible;">
                ${mkChev(14, 'f-lg-chev-1')}
                ${mkChev(60, 'f-lg-chev-2')}
                ${mkChev(106, 'f-lg-chev-3')}
              </svg>`;
            guide.innerHTML = `
              <div style="position:relative;width:164px;height:56px;display:flex;align-items:center;justify-content:center;transform:rotate(${deg}deg);filter:drop-shadow(0 3px 0 rgba(36,25,54,0.55));">
                ${svgPx}
              </div>`;
          } else {
            guide.innerHTML =
              '<div class="f-timing-ring" style="width:58px;height:58px;border-radius:10px;border:3.5px solid #f0c456;box-shadow:0 0 0 2.5px #3a2214;"></div>';
          }
        }
        const halfW = snap.fishBehavior === 'JUMPING' ? 82 : 29;
        const halfH = snap.fishBehavior === 'JUMPING' ? 28 : 29;
        const safeLeft = Math.max(halfW + 12, 98);
        const safeRight = Math.max(safeLeft, this.scale.width - halfW - 64);
        let cx = Math.max(safeLeft, Math.min(safeRight, fishScreenX));
        let cy = fishScreenY - (snap.fishBehavior === 'JUMPING' ? 82 : 52);
        // If the jumping fish is near the top HUD, place the large arrow cleanly to the clear horizontal side so it NEVER covers the fish!
        if (snap.fishBehavior === 'JUMPING' && cy < 72) {
          cy = Math.max(76, Math.min(this.scale.height - 130, fishScreenY - 12));
          const sideOff = fishScreenX > this.scale.width * 0.52 ? -136 : 136;
          cx = Math.max(safeLeft, Math.min(safeRight, fishScreenX + sideOff));
        } else {
          cy = Math.max(66, Math.min(this.scale.height - 120, cy));
        }
        guide.style.display = 'flex';
        guide.style.transform = `translate3d(${Math.round(cx - halfW)}px, ${Math.round(cy - halfH)}px, 0)`;
      } else {
        guide.style.display = 'none';
      }
    }

    // 4. Minimalist On-Boat Cheering Berry Spirit Skill Medallions (charge ring + live Berry spirit energy -5!)
    const s = this.initData.getState();
    const skillCost = GAME_CONFIG.SKILLS.SPIRIT_ENERGY_COST;
    for (let i = 0; i < 3; i++) {
      const unlocked = i < snap.activeSkillCount && i < this.boatSpiritSprites.length;
      const btn = refs.skillBtns[i];
      if (!btn) continue;
      btn.style.display = unlocked ? 'flex' : 'none';
      if (!unlocked) continue;
      const pct = Math.max(0, Math.min(100, Math.round(snap.skillCharges[i])));
      const spId = snap.companionIds[i] ?? null;
      const spObj = s && spId !== null ? s.spirits.find(x => x.id === spId && x.type === 'berry') : null;
      const spEn = spObj ? Math.round(spObj.en) : BALANCE.SPIRIT_ENERGY.MAX;
      const tired = spEn < skillCost;
      const ready = fighting && pct >= 100 && !tired;

      const arc = refs.skillArcs[i];
      if (arc) {
        arc.style.strokeDashoffset = (SKILL_RING_CIRC * (1 - pct / 100)).toFixed(2);
        arc.style.stroke = tired ? '#cf5248' : ready ? '#f0c456' : '#6db4ea';
      }
      const enEl = refs.skillEns[i];
      const enTxt = `${spEn}⚡ -${skillCost}`;
      if (enEl && this.lastSkillEnText[i] !== enTxt) {
        this.lastSkillEnText[i] = enTxt;
        enEl.textContent = enTxt;
      }
      btn.classList.toggle('is-ready', ready);
      btn.classList.toggle('is-tired', tired);
    }

    // 5. Warm Teak & Brass Rotary Winch Reel Button + Tension Ring
    const { reelWrap, tenSvg, tenArc, guardTick, knob, reelBtn, reelDial, reelCrank, castIcon, dbg } = refs;

    if (knob) {
      knob.style.transform = `translate3d(${Math.round(this.dragKnobX)}px, ${Math.round(this.dragKnobY)}px, 0)`;
    }

    const castIdleOrAim = snap.state === 'CAST' && (snap.castSubPhase === 'IDLE' || snap.castSubPhase === 'AIM');

    if (castIcon) castIcon.style.opacity = castIdleOrAim ? '0.96' : '0';
    if (reelDial) reelDial.style.opacity = castIdleOrAim ? '0.26' : '0.95';
    if (reelCrank) {
      reelCrank.style.opacity = castIdleOrAim ? '0.18' : '1';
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
      const styleKey = `${danger ? 1 : 0}${guarded ? 1 : 0}${aiming || snap.reeling ? 1 : 0}`;
      if (this.lastReelStyleKey !== styleKey) {
        this.lastReelStyleKey = styleKey;
        reelBtn.style.transform = aiming || snap.reeling ? 'scale(0.95)' : 'scale(1)';
        reelBtn.style.background = danger
          ? 'radial-gradient(circle at 38% 32%,#cf5248 0%,#8c2d4c 70%,#4f1a28 100%)'
          : guarded
            ? 'radial-gradient(circle at 38% 32%,#6db4ea 0%,#247496 68%,#13324c 100%)'
            : snap.reeling || aiming
              ? 'radial-gradient(circle at 38% 32%,#cfa25c 0%,#a66d3f 56%,#5a351d 100%)'
              : 'radial-gradient(circle at 38% 32%,#a66d3f 0%,#7d4d2c 55%,#5a351d 100%)';
        reelBtn.style.borderColor = danger ? '#f6a8c0' : guarded ? '#d9f4f2' : '#3a2214';
      }
    }

    // 6. Dev Telemetry Panel (hidden by default; dev builds may toggle via F9)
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

    const exitBtn = actRow?.querySelector<HTMLButtonElement>('#fExitBtn');
    if (exitBtn) exitBtn.textContent = t('deep_sea.btn_back');

    const switchBtn = actRow?.querySelector<HTMLButtonElement>('#fSwitchBtn');
    if (switchBtn) {
      const list = unlockedIslands(s);
      switchBtn.style.display = this.initData.hasBoat && list.length > 1 ? 'inline-flex' : 'none';
      switchBtn.textContent = t('deep_sea.btn_switch_island');
      // R6A-P3-06 fix: disable switching islands mid-fight!
      switchBtn.disabled = snap.state === 'FIGHT';
      switchBtn.style.opacity = snap.state === 'FIGHT' ? '0.52' : '1';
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
    const s = this.initData.getState();
    const min = s ? ((s.time.min % 1440) + 1440) % 1440 : 660;
    const hr = min / 60;
    const wx = s?.weather?.today ?? 'sun';
    const isNight = hr >= 19.2 || hr < 5.5;
    const isDusk = hr >= 16.5 && hr < 19.2;
    const isOvercast = wx === 'rain' || wx === 'storm';

    // Layer 1b: Drifting 16-bit Stepped Pixel Clouds (4px pixel grid, parallax 0.08x!)
    if (this.cloudGfx) {
      const cg = this.cloudGfx;
      cg.clear();
      const px = 4;
      const cHi = isNight ? 0x6e8c9e : isOvercast ? 0xb9beca : isDusk ? 0xfff0a8 : 0xfffaf0;
      const cMid = isNight ? 0x4b4c63 : isOvercast ? 0x6e8c9e : isDusk ? 0xf2a86b : 0xe8d4ad;
      const cAlpha = isNight ? 0.55 : isOvercast ? 0.85 : 0.92;
      const cloudDefs: Array<[number, number, number, number]> = [
        [0.10, 0.22, 16, 4],
        [0.38, 0.16, 12, 3],
        [0.64, 0.26, 18, 4],
        [0.88, 0.18, 14, 3],
      ];
      const span = width + 140;
      for (let i = 0; i < cloudDefs.length; i++) {
        const [fx, fy, cols, rows] = cloudDefs[i];
        const rawX = ((fx * span + this.wavePhase * (3.2 + (i % 2) * 1.4)) % span + span) % span - 70;
        const cx = Math.round(rawX / px) * px;
        const cy = Math.round((horizonY * fy) / px) * px;
        const cw = cols * px;
        // Stepped 16-bit cumulus silhouette (flat bottom, puffy stepped top)
        cg.fillStyle(cMid, cAlpha);
        cg.fillRect(cx, cy + px, cw, (rows - 1) * px);
        cg.fillStyle(cHi, cAlpha);
        cg.fillRect(cx + px * 2, cy, cw - px * 4, (rows - 1) * px);
        cg.fillRect(cx + px * 4, cy - px, Math.max(px * 4, cw - px * 9), px * 2);
      }
    }

    // Layer 2 Parallax Sway: Thai Limestone Karsts gently shift opposite fish pull & wave swell
    if (this.horizonImg) {
      const swayX = -snap.fishX * 16 + Math.sin(this.wavePhase * 0.42) * 4;
      this.horizonImg.setX(Math.round(width * 0.5 + swayX));
    }

    // Layer 3: Crisp 16-bit Pixel Ocean Wave Bars, Pixel Seafoam Wake & Square Pixel Spray Droplets
    if (this.waterFxGfx) {
      const wg = this.waterFxGfx;
      wg.clear();

      // Stepped 16-bit horizontal pixel wave glint bars snapped to 2px/4px grid
      const rippleCount = Math.max(18, Math.round(34 * Math.max(0.5, this.quality.waterLayers / 6)));
      for (let i = 0; i < rippleCount; i++) {
        const zNorm = (i * 0.6180339887) % 1;
        const z = 1.2 + zNorm * 5.6;
        const p = project25D(z, horizonY + 8, height - 12);
        const drift = (6 + (1 - zNorm) * 14) * (i % 2 === 0 ? 1 : -1);
        const rawX = (((i * 239.3 + this.wavePhase * drift) % (width + 90)) + (width + 90)) % (width + 90) - 45;
        const pxStep = zNorm > 0.55 ? 2 : 4;
        const bx = Math.round(rawX / pxStep) * pxStep;
        const bw = Math.max(pxStep * 2, Math.round(((12 + (1 - zNorm) * 30) * (0.75 + ((i * 19) % 7) * 0.08)) / pxStep) * pxStep);
        const bh = zNorm > 0.5 ? 2 : 4;
        const yOff = Math.sin(this.wavePhase * 1.1 + i * 1.7) * (0.8 + (1 - zNorm) * 1.5);
        const by = Math.round((p.y + yOff) / 2) * 2;
        const shimmer = 0.5 + 0.5 * Math.sin(this.wavePhase * 1.8 + i * 2.3);
        const nearSun = 1 - Math.min(1, Math.abs(bx / Math.max(1, width) - 0.58) * 2.1);
        const alpha = (0.14 + (1 - zNorm) * 0.16 + nearSun * 0.12) * shimmer;
        wg.fillStyle(pal.glint, alpha);
        wg.fillRect(bx - Math.round(bw * 0.5), by, bw, bh);
        if (bh >= 4 && shimmer > 0.65) {
          wg.fillStyle(0xfffaf0, alpha * 0.8);
          wg.fillRect(bx - Math.round(bw * 0.25), by, Math.max(4, Math.round(bw * 0.4)), 2);
        }
      }

      // 16-bit Pixel Seafoam Wake & Stepped Ripples around fighting fish
      if (snap.state === 'FIGHT') {
        const activeThrash = snap.fishBehavior === 'THRASH_SIDE' ? 1.25 : 1.0;
        const wakeRx = Math.round((38 + Math.sin(this.wavePhase * 7.5) * 6) * (0.68 + perspScale * 0.72) * activeThrash);
        const wakeRy = Math.max(6, Math.round(wakeRx * 0.24));
        const fx = Math.round(fishScreenX / 2) * 2;
        const fy = Math.round(waterSurfaceY / 2) * 2;

        // Stepped pixel foam bed (3 concentric pixel rectangles — crisp 16-bit silhouette!)
        const fAlpha = snap.fishBehavior === 'JUMPING' ? 0.22 : 0.45;
        wg.fillStyle(0xd9f4f2, fAlpha);
        wg.fillRect(fx - wakeRx, fy - Math.round(wakeRy * 0.5), wakeRx * 2, wakeRy);
        wg.fillStyle(0xfffaf0, fAlpha + 0.2);
        wg.fillRect(fx - Math.round(wakeRx * 0.7), fy - Math.round(wakeRy * 0.35), Math.round(wakeRx * 1.4), Math.max(4, Math.round(wakeRy * 0.7)));
        // Expanding pixel foam side crests
        const ringW = Math.round(wakeRx * 1.35);
        wg.fillStyle(0xfffaf0, snap.fishBehavior === 'JUMPING' ? 0.35 : 0.75);
        wg.fillRect(fx - ringW, fy - 2, 10, 4);
        wg.fillRect(fx + ringW - 10, fy - 2, 10, 4);
        wg.fillRect(fx - Math.round(ringW * 0.55), fy + wakeRy, Math.round(ringW * 1.1), 2);

        // Pixel spray blocks kicking up while thrashing on water surface
        if (snap.fishBehavior !== 'JUMPING') {
          for (let k = -2; k <= 2; k++) {
            const ph = this.wavePhase * 8.5 + k * 1.9;
            const lift = Math.abs(Math.sin(ph));
            const px = Math.round((fx + k * wakeRx * 0.34 + Math.sin(ph * 0.8) * 4) / 2) * 2;
            const py = Math.round((fy - lift * (10 + activeThrash * 8)) / 2) * 2;
            const sz = Math.max(4, Math.round((4 + (2 - Math.abs(k))) * (0.75 + perspScale * 0.35) / 2) * 2);
            wg.fillStyle(0xfffaf0, 0.65 + lift * 0.28);
            wg.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
          }
        }
      }

      // Square 16-bit Pixel Water Spray Droplets (crisp blocks, zero blurred circles!)
      for (const d of this.droplets) {
        if (!d.active) continue;
        const alpha = Math.max(0, Math.min(0.92, d.life / d.maxLife));
        const sz = d.r >= 3.4 ? 6 : 4;
        const dx = Math.round(d.x / 2) * 2;
        const dy = Math.round(d.y / 2) * 2;
        wg.fillStyle(0xd9f4f2, alpha * 0.75);
        wg.fillRect(dx - sz * 0.5, dy - sz * 0.5, sz, sz);
        wg.fillStyle(0xfffaf0, alpha);
        wg.fillRect(dx - sz * 0.5, dy - sz * 0.5, Math.max(2, sz - 2), Math.max(2, sz - 2));
      }
    }

    // 2. Smooth Painterly Tapered Watercolor Fishing Rod + Smooth Line & Wooden Bobber (0 MB extra RAM!)
    if (this.rodGfx) {
      const rg = this.rodGfx;
      rg.clear();

      const rodLv = Math.max(0, Math.min(ROD_PALETTES.length - 1, snap.rodLevel));
      const rodPal = ROD_PALETTES[rodLv];
      const darkShade = lerpColor(rodPal.blank, 0x2a180e, 0.42);
      const wrapCol = rodLv === 0 ? 0x6e4120 : rodLv === 1 ? 0x8f2d28 : rodLv === 2 ? 0x2e6485 : 0xb56918;

      // Anchor rod handle at bottom-right directly behind rotary winch button
      const p0x = Math.min(width - 54, Math.max(width * 0.78, width - 78));
      const p0y = height + 24;

      // Natural resting rod geometry (smooth graceful lean toward center-right)
      const restTipX = p0x - Math.min(136, width * 0.148);
      const restTipY = Math.max(horizonY * 0.74, height * 0.25);
      const straightMidX = (p0x + restTipX) * 0.5;
      const straightMidY = (p0y + restTipY) * 0.5;

      const tenNorm = snap.state === 'FIGHT' ? Math.max(0, Math.min(1, snap.tension / 100)) : 0;
      const flex = snap.state === 'FIGHT' ? Math.min(1, 0.36 + Math.pow(tenNorm, 0.72) * 0.74) : 0;
      const shakeX = tenNorm > 0.8 ? Math.sin(this.wavePhase * 46) * 3.5 : 0;

      let p1x = straightMidX;
      let p1y = straightMidY;
      let p2x = restTipX;
      let p2y = restTipY;

      if (snap.state === 'CAST' && snap.castSubPhase === 'AIM') {
        const charge = Math.max(0, Math.min(1, snap.castPower));
        p2x = restTipX + charge * 48;
        p2y = restTipY - charge * 26;
        p1x = straightMidX + charge * 32;
        p1y = straightMidY + charge * 20;
      } else if (snap.state === 'CAST' && snap.castSubPhase === 'FLYING') {
        const u = Math.max(0, Math.min(1, snap.castFlyProgress));
        const whip = Math.sin(Math.min(1, u * 2.4) * Math.PI) * (1 - u * 0.55);
        const settle = Math.sin(u * Math.PI * 3.2) * (1 - u) * 0.35;
        p2x = restTipX - whip * 92 + settle * 24;
        p2y = restTipY + whip * 64 + settle * 18;
        p1x = straightMidX - whip * 24;
        p1y = straightMidY - whip * 42;
      } else if (flex > 0.001) {
        const targetPullX = restTipX + (fishScreenX - restTipX) * (0.42 + flex * 0.42) + shakeX;
        const targetPullY =
          restTipY +
          (fishScreenY - restTipY) * (0.18 + flex * 0.42) +
          flex * 76 +
          (snap.fishBehavior === 'JUMPING' ? -38 : 0);
        p2x = restTipX + (targetPullX - restTipX) * Math.min(1, 0.52 + flex * 0.48);
        p2y = Math.max(horizonY * 0.42, Math.min(height * 0.74, restTipY + (targetPullY - restTipY) * Math.min(1, 0.52 + flex * 0.48)));
        p1x = straightMidX + flex * 56;
        p1y = straightMidY - flex * 96;
      }

      // Sample 28 smooth quadratic spline points + unit normals into pre-allocated Float32Arrays (0 GC!)
      const segs = 28;
      const ptsX = this.rodPtsX;
      const ptsY = this.rodPtsY;
      const nxs = this.rodNx;
      const nys = this.rodNy;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const omt = 1 - u;
        ptsX[i] = omt * omt * p0x + 2 * omt * u * p1x + u * u * p2x;
        ptsY[i] = omt * omt * p0y + 2 * omt * u * p1y + u * u * p2y;
        const tx = 2 * omt * (p1x - p0x) + 2 * u * (p2x - p1x);
        const ty = 2 * omt * (p1y - p0y) + 2 * u * (p2y - p1y);
        const tl = Math.hypot(tx, ty) || 1;
        // Normal pointing to upper-left (lit side)
        nxs[i] = ty / tl;
        nys[i] = -tx / tl;
      }

      const radiusAt = (u: number): number => {
        if (u < 0.16) return 8.6 - u * 4;
        if (u < 0.24) return 7.9; // brass reel seat collar
        const t = (u - 0.24) / 0.76;
        return 5.8 * Math.pow(1 - t, 0.78) + 1.55;
      };

      const fillQuad = (
        x0: number, y0: number, x1: number, y1: number,
        x2: number, y2: number, x3: number, y3: number
      ) => {
        rg.beginPath();
        rg.moveTo(x0, y0);
        rg.lineTo(x1, y1);
        rg.lineTo(x2, y2);
        rg.lineTo(x3, y3);
        rg.closePath();
        rg.fillPath();
      };

      // Pass 1: Warm dark-sepia watercolor ink silhouette outline
      rg.fillStyle(0x3a2214, 0.94);
      for (let i = 0; i < segs; i++) {
        const r0 = radiusAt(i / segs) + 1.8;
        const r1 = radiusAt((i + 1) / segs) + 1.8;
        fillQuad(
          ptsX[i] + nxs[i] * r0, ptsY[i] + nys[i] * r0,
          ptsX[i + 1] + nxs[i + 1] * r1, ptsY[i + 1] + nys[i + 1] * r1,
          ptsX[i + 1] - nxs[i + 1] * r1, ptsY[i + 1] - nys[i + 1] * r1,
          ptsX[i] - nxs[i] * r0, ptsY[i] - nys[i] * r0
        );
      }

      // Pass 2: Tapered shaded rod body (cork grip -> brass reel seat -> shaded blank -> sunlit tip)
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const uMid = (u0 + u1) * 0.5;
        const r0 = radiusAt(u0);
        const r1 = radiusAt(u1);

        let bodyCol: number;
        let shadeCol: number;
        if (uMid < 0.08) {
          bodyCol = rodPal.handle;
          shadeCol = 0x2b170c;
        } else if (uMid < 0.19) {
          bodyCol = rodPal.cork;
          shadeCol = lerpColor(rodPal.cork, 0x4a2912, 0.36);
        } else if (uMid < 0.25) {
          bodyCol = 0xe8bc5a; // brushed brass reel seat
          shadeCol = 0x9c6822;
        } else {
          const bt = Math.min(1, (uMid - 0.25) / 0.75);
          bodyCol = lerpColor(rodPal.blank, rodPal.tip, bt * 0.72);
          shadeCol = lerpColor(darkShade, rodPal.blank, bt * 0.35);
        }

        // Full base ribbon
        rg.fillStyle(bodyCol, 1);
        fillQuad(
          ptsX[i] + nxs[i] * r0, ptsY[i] + nys[i] * r0,
          ptsX[i + 1] + nxs[i + 1] * r1, ptsY[i + 1] + nys[i + 1] * r1,
          ptsX[i + 1] - nxs[i + 1] * r1, ptsY[i + 1] - nys[i + 1] * r1,
          ptsX[i] - nxs[i] * r0, ptsY[i] - nys[i] * r0
        );

        // Soft shaded underside (bottom-right half)
        rg.fillStyle(shadeCol, 0.72);
        fillQuad(
          ptsX[i] - nxs[i] * (r0 * 0.08), ptsY[i] - nys[i] * (r0 * 0.08),
          ptsX[i + 1] - nxs[i + 1] * (r1 * 0.08), ptsY[i + 1] - nys[i + 1] * (r1 * 0.08),
          ptsX[i + 1] - nxs[i + 1] * r1, ptsY[i + 1] - nys[i + 1] * r1,
          ptsX[i] - nxs[i] * r0, ptsY[i] - nys[i] * r0
        );

        // Delicate sunlit specular gleam along upper-left edge
        rg.fillStyle(rodPal.highlight, uMid >= 0.19 && uMid < 0.25 ? 0.85 : 0.56);
        fillQuad(
          ptsX[i] + nxs[i] * (r0 * 0.84), ptsY[i] + nys[i] * (r0 * 0.84),
          ptsX[i + 1] + nxs[i + 1] * (r1 * 0.84), ptsY[i + 1] + nys[i + 1] * (r1 * 0.84),
          ptsX[i + 1] + nxs[i + 1] * (r1 * 0.26), ptsY[i + 1] + nys[i + 1] * (r1 * 0.26),
          ptsX[i] + nxs[i] * (r0 * 0.26), ptsY[i] + nys[i] * (r0 * 0.26)
        );
      }

      // Pass 3: Cork grip ring bands, bamboo/tier ferrule thread wraps & mini mounted brass reel spool
      const seatIdx = 6; // u ≈ 0.214
      const sx = ptsX[seatIdx];
      const sy = ptsY[seatIdx];
      const snx = nxs[seatIdx];
      const sny = nys[seatIdx];
      // Side-mounted miniature brushed brass spinning reel on handle
      const reelX = sx + snx * 13;
      const reelY = sy + sny * 13;
      rg.lineStyle(3, 0x3a2214, 1);
      rg.lineBetween(sx + snx * 5, sy + sny * 5, reelX, reelY);
      rg.lineStyle(1.6, 0xe8bc5a, 1);
      rg.lineBetween(sx + snx * 5, sy + sny * 5, reelX, reelY);
      rg.fillStyle(0x3a2214, 1);
      rg.fillCircle(reelX, reelY, 7.2);
      rg.fillStyle(0xdca444, 1);
      rg.fillCircle(reelX, reelY, 5.4);
      rg.fillStyle(0xfff4c2, 0.85);
      rg.fillCircle(reelX - 1.5, reelY - 1.5, 2.2);

      // Decorative bamboo nodes / metallic ferrule wraps along the blank
      for (const idx of [10, 14, 18, 22, 26]) {
        const u = idx / segs;
        const r = radiusAt(u) + 0.6;
        const x = ptsX[idx];
        const y = ptsY[idx];
        const nx = nxs[idx];
        const ny = nys[idx];
        rg.lineStyle(2.8, wrapCol, 0.95);
        rg.lineBetween(x - nx * r, y - ny * r, x + nx * r, y + ny * r);
        rg.lineStyle(1.1, rodLv >= 2 ? 0xfffaf0 : 0xf4d482, 0.8);
        rg.lineBetween(x - nx * (r * 0.65), y - ny * (r * 0.65), x + nx * (r * 0.65), y + ny * (r * 0.65));

        // Sleek curved metallic guide ring offset gracefully on upper-left of rod
        const ringOff = r + 3.2 - u * 1.4;
        const ringR = Math.max(2.1, 3.8 - u * 1.8);
        const gx = x + nx * ringOff;
        const gy = y + ny * ringOff;
        rg.lineStyle(1.6, 0x3a2214, 0.9);
        rg.lineBetween(x + nx * (r * 0.7), y + ny * (r * 0.7), gx, gy);
        rg.lineStyle(2.2, 0x3a2214, 0.92);
        rg.strokeCircle(gx, gy, ringR);
        rg.lineStyle(1.2, rodLv >= 2 ? 0xd9f4f2 : 0xf8dc8c, 0.95);
        rg.strokeCircle(gx, gy, ringR - 0.3);
      }

      // Glossy Ruby-Gold Rod Tip Sight Bead
      const tipX = ptsX[segs];
      const tipY = ptsY[segs];
      this.lastRodTipX = tipX;
      this.lastRodTipY = tipY;
      rg.fillStyle(0x3a2214, 1);
      rg.fillCircle(tipX, tipY, 4.2);
      rg.fillStyle(rodLv >= 3 ? 0xffe46b : 0xe05848, 1);
      rg.fillCircle(tipX, tipY, 2.8);
      rg.fillStyle(0xfffaf0, 0.95);
      rg.fillCircle(tipX - 0.9, tipY - 0.9, 1.1);

      // Smooth Painterly Fishing Line + Painted Red-Cream Wooden Bobber during CAST / FIGHT
      const isAiming = snap.state === 'CAST' && snap.castSubPhase === 'AIM';
      const isFlying = snap.state === 'CAST' && snap.castSubPhase === 'FLYING';
      const isWaiting = snap.state === 'CAST' && snap.castSubPhase === 'WAITING_BITE';
      if (snap.state === 'FIGHT' || isAiming || isFlying || isWaiting) {
        let lx = fishScreenX;
        let ly = snap.state === 'FIGHT' ? fishScreenY : waterSurfaceY;
        if (isAiming) {
          lx = tipX + Math.sin(this.wavePhase * 4.5) * 4;
          ly = tipY + 24;
        } else if (isFlying) {
          const u = Math.max(0, Math.min(1, snap.castFlyProgress));
          const easeU = 1 - Math.pow(1 - u, 1.35);
          lx = tipX + (fishScreenX - tipX) * easeU;
          ly = tipY + (waterSurfaceY - tipY) * easeU - 4 * 124 * u * (1 - u);
        } else if (isWaiting) {
          ly = waterSurfaceY + Math.sin(this.wavePhase * 4) * 2.5;
        }

        const lineCol =
          snap.lineGuardTimer > 0
            ? 0x7ae8f5
            : snap.tension > GAME_CONFIG.FIGHT.DANGER_MIN
              ? 0xe85a4f
              : 0xfff8e6;
        const slack =
          snap.state === 'FIGHT'
            ? (snap.reeling ? 3.5 : Math.max(9, (100 - snap.tension) * 0.36))
            : isAiming
              ? 3
              : isFlying
                ? 18
                : 12;
        const midX = (tipX + lx) * 0.5;
        const midY = (tipY + ly) * 0.5 + slack;

        // Smooth 20-segment quadratic polyline (soft drop shadow + crisp taut fishing line + optional aqua shield glow)
        const lineSegs = 20;
        const drawLinePass = (w: number, col: number, alpha: number, offY: number) => {
          rg.lineStyle(w, col, alpha);
          rg.beginPath();
          rg.moveTo(tipX, tipY + offY);
          for (let i = 1; i <= lineSegs; i++) {
            const u = i / lineSegs;
            const omt = 1 - u;
            rg.lineTo(
              omt * omt * tipX + 2 * omt * u * midX + u * u * lx,
              omt * omt * tipY + 2 * omt * u * midY + u * u * ly + offY
            );
          }
          rg.strokePath();
        };
        if (snap.lineGuardTimer > 0) {
          drawLinePass(6, 0x5ee0f0, 0.28 + 0.12 * Math.sin(this.wavePhase * 7), 0);
        }
        drawLinePass(2.4, 0x1e2c3e, 0.34, 1.5);
        drawLinePass(1.8, lineCol, 0.94, 0);

        // Smooth Painted Red-Cream Wooden Bobber during CAST
        if (isAiming || isFlying || isWaiting) {
          if (isWaiting) {
            const rip = 10 + ((this.wavePhase * 15) % 18);
            const ripAlpha = Math.max(0, 1 - (rip - 10) / 18) * 0.72;
            rg.lineStyle(1.6, 0xd9f4f2, ripAlpha);
            rg.strokeEllipse(lx, waterSurfaceY + 2, rip * 2, rip * 0.65);
          }
          rg.fillStyle(0x3a2214, 1);
          rg.fillCircle(lx, ly, 6.8);
          rg.fillStyle(0xfffaf0, 1);
          rg.fillCircle(lx, ly, 5.2);
          // Upper crimson hemisphere
          rg.fillStyle(0xd94b42, 1);
          rg.slice(lx, ly, 5.2, Math.PI, Math.PI * 2, false);
          rg.fillPath();
          // Tiny wooden antenna pin + highlight
          rg.lineStyle(1.6, 0x3a2214, 1);
          rg.lineBetween(lx, ly - 5, lx, ly - 10);
          rg.fillStyle(0xfff4c2, 0.9);
          rg.fillCircle(lx - 1.8, ly - 1.8, 1.5);
        }
      }
    }

    // 3. Lightweight zero-alloc 16-bit pixel weather overlay (rain/storm streaks or pixel snow)
    if (this.waterFxGfx && this.quality.particleScale > 0 && (wx === 'rain' || wx === 'storm' || wx === 'snow')) {
      const wg = this.waterFxGfx;
      const baseN = wx === 'storm' ? 42 : wx === 'rain' ? 28 : 24;
      const count = Math.max(8, Math.round(baseN * Math.min(1, this.quality.particleScale)));
      if (wx === 'snow') {
        wg.fillStyle(0xfffaf0, 0.8);
        for (let i = 0; i < count; i++) {
          const sx = Math.round(((((i * 197.3 + this.wavePhase * 18 + Math.sin(this.wavePhase + i) * 14) % (width + 40)) + (width + 40)) % (width + 40) - 20) / 2) * 2;
          const sy = Math.round(((((i * 93.7 + this.wavePhase * (42 + (i % 5) * 9)) % (height + 20)) + (height + 20)) % (height + 20) - 10) / 2) * 2;
          wg.fillRect(sx, sy, 4, 4);
        }
      } else {
        const slant = wx === 'storm' ? -8 : -4;
        const len = wx === 'storm' ? 16 : 12;
        const speed = wx === 'storm' ? 320 : 220;
        wg.lineStyle(2, 0xd9f4f2, wx === 'storm' ? 0.56 : 0.44);
        for (let i = 0; i < count; i++) {
          const rx = Math.round(((((i * 173.1 + this.wavePhase * slant * 16) % (width + 60)) + (width + 60)) % (width + 60) - 30) / 2) * 2;
          const ry = Math.round(((((i * 89.3 + this.wavePhase * speed) % (height + 40)) + (height + 40)) % (height + 40) - 20) / 2) * 2;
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
    if (this.spiritCheerTimer > 0) this.spiritCheerTimer = Math.max(0, this.spiritCheerTimer - dtSec);

    // Smooth rotary reel crank velocity (spins briskly when reeling, coasts naturally on release!)
    const targetSpin = snap.state === 'FIGHT' && snap.reeling ? 460 + snap.tension * 2.2 : snap.state === 'CAST' && snap.castSubPhase === 'FLYING' ? -320 : 0;
    this.reelSpinVel += (targetSpin - this.reelSpinVel) * Math.min(1, dtSec * 9.5);
    this.reelSpinDeg = (this.reelSpinDeg + this.reelSpinVel * dtSec) % 360;

    const { width, height } = this.scale;
    const horizonY = Math.round(height * 0.34);
    const land = width >= height;

    // Gentle wave bobbing for the wooden Thai longtail boat bow & seated Rice Spirits
    const boatBobY = Math.round(Math.sin(this.wavePhase * 1.35) * 2.5);
    this.positionBoatAndSpirits(boatBobY);
    for (const item of this.boatSpiritSprites) {
      item.sp.setFlipX(snap.fishX < -0.15);
    }

    // 2.5D Fish Projection & Unified Reel-Line Span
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
        this.spiritCheerTimer = Math.max(this.spiritCheerTimer, 0.7);
        this.initData.onSfx('bite');
      } else if (snap.lastEvent === 'jump_takeoff') {
        this.spiritCheerTimer = Math.max(this.spiritCheerTimer, 0.8);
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

    // Update 2.5D Fish Sprite (distance scaling + airborne parabola + pitch rotation!)
    if (this.fishImg) {
      const showFish = snap.state === 'FIGHT' && !!snap.fishId;
      this.fishImg.setVisible(showFish);
      if (showFish && snap.fishId) {
        const fKey = `fish_${snap.fishId}`;
        if (this.fishImg.frame?.name !== fKey && this.textures.get('fishing_25d')?.has(fKey)) {
          this.fishImg.setTexture('fishing_25d', fKey);
        }
        const fScale = (0.38 + (1 - visualDist) * 0.54) * (land ? 1.0 : 0.86);
        const wiggle =
          snap.fishBehavior === 'THRASH_SIDE'
            ? Math.sin(nowMs * 0.032) * 0.24
            : snap.fishBehavior === 'STUNNED'
              ? Math.sin(nowMs * 0.012) * 0.14
              : 0;
        const rot = snap.fishBehavior === 'JUMPING' ? snap.jumpPitch : wiggle;
        this.fishImg
          .setPosition(Math.round(fishScreenX), Math.round(fishScreenY))
          .setScale(fScale)
          .setFlipX(snap.fishFacing < 0)
          .setRotation(rot)
          .setAlpha(snap.fishBehavior === 'JUMPING' ? 1.0 : 0.95);
        if (snap.fishBehavior === 'STUNNED') this.fishImg.setTint(0xfff0a8);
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

    // Advance active Berry spirit skill scene VFX
    if (this.activeSkillVfx) {
      this.activeSkillVfx.elapsed += dtSec;
      if (this.activeSkillVfx.elapsed >= this.activeSkillVfx.duration) {
        this.activeSkillVfx = null;
      }
    }

    // Draw crisp gold-cream swipe blade trace + Berry spirit skill scene VFX (0 MB extra RAM!)
    if (this.slashGfx) {
      const sg = this.slashGfx;
      sg.clear();
      this.drawSkillVfx(sg, snap, fishScreenX, fishScreenY, waterSurfaceY);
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
          sg.lineStyle(Math.max(2, Math.round(4 * frac)), 0xfff0a8, 0.92 * frac);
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

  private drawSkillVfx(
    sg: Phaser.GameObjects.Graphics,
    snap: DeepSeaSnapshot,
    fishX: number,
    fishY: number,
    waterY: number
  ): void {
    const { width, height } = this.scale;
    const drawStar4 = (cx: number, cy: number, r: number, col: number, alpha: number) => {
      sg.fillStyle(col, alpha);
      sg.beginPath();
      sg.moveTo(cx, cy - r);
      sg.lineTo(cx + r * 0.28, cy - r * 0.28);
      sg.lineTo(cx + r, cy);
      sg.lineTo(cx + r * 0.28, cy + r * 0.28);
      sg.lineTo(cx, cy + r);
      sg.lineTo(cx - r * 0.28, cy + r * 0.28);
      sg.lineTo(cx - r, cy);
      sg.lineTo(cx - r * 0.28, cy - r * 0.28);
      sg.closePath();
      sg.fillPath();
    };

    // Subtle persistent cues while Stunned or Line Guard is active during FIGHT
    if (snap.state === 'FIGHT' && snap.fishBehavior === 'STUNNED') {
      const t = this.wavePhase * 2.4;
      sg.lineStyle(2, 0xd8b8ff, 0.45);
      sg.strokeEllipse(fishX, fishY - 12, 76, 24);
      for (let i = 0; i < 4; i++) {
        const a = t + (i * Math.PI) / 2;
        const sx = fishX + Math.cos(a) * 38;
        const sy = fishY - 12 + Math.sin(a) * 12;
        drawStar4(sx, sy, 6.5, i % 2 === 0 ? 0xfff0a8 : 0xe4c6ff, 0.85);
      }
    }
    if (snap.state === 'FIGHT' && snap.lineGuardTimer > 0) {
      const t = this.wavePhase * 2.0;
      const gAlpha = Math.min(0.55, snap.lineGuardTimer * 0.25);
      sg.lineStyle(2.2, 0x6ae8f5, gAlpha);
      sg.strokeEllipse(fishX, waterY + 4, 96, 30);
      for (let i = 0; i < 4; i++) {
        const a = t + (i * Math.PI) / 2;
        const rx = fishX + Math.cos(a) * 48;
        const ry = waterY + 4 + Math.sin(a) * 15;
        sg.fillStyle(0xd9f9ff, gAlpha * 1.4);
        sg.fillCircle(rx, ry, 2.8);
      }
    }

    const vfx = this.activeSkillVfx;
    if (!vfx) return;
    const p = Math.max(0, Math.min(1, vfx.elapsed / vfx.duration));
    const fadeOut = p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1;
    const slot = vfx.slot;

    // Color theme per Berry Spirit skill
    const primary = slot === 1 ? 0xffd25a : slot === 2 ? 0xc896ff : 0x5be3f5;
    const glow = slot === 1 ? 0xfff5c0 : slot === 2 ? 0xf6b8d8 : 0xcbfaff;
    const deep = slot === 1 ? 0xd98620 : slot === 2 ? 0x7b4ec4 : 0x1e8eb0;

    // 1. Gentle soft screen aura pulse at cast impact (no heavy blur!)
    if (p < 0.55) {
      const pulse = Math.sin((p / 0.55) * Math.PI);
      sg.fillStyle(primary, pulse * 0.11);
      sg.fillRect(0, 0, width, height);
    }

    // 2. Leaping casting spirit glowing aura halo + sparkles
    const caster = this.boatSpiritSprites.find(item => item.slot === slot - 1);
    const ox = caster ? caster.sp.x : vfx.originX;
    const oy = caster ? caster.sp.y - Math.round(caster.sp.displayHeight * 0.52) : vfx.originY;
    if (p < 0.62) {
      const ap = p / 0.62;
      const haloR = 16 + ap * 34;
      const ha = (1 - ap) * 0.85;
      sg.fillStyle(primary, ha * 0.28);
      sg.fillCircle(ox, oy, haloR * 0.72);
      sg.lineStyle(3, glow, ha);
      sg.strokeCircle(ox, oy, haloR);
      for (let i = 0; i < 6; i++) {
        const a = ap * 4.5 + (i * Math.PI) / 3;
        drawStar4(ox + Math.cos(a) * haloR, oy + Math.sin(a) * haloR * 0.78, 5 + (1 - ap) * 4, glow, ha);
      }
    }

    // 3. Curved luminous energy arc traveling from casting spirit to fish/water
    const tx = slot === 3 ? (fishX + (this.lastRodTipX || fishX)) * 0.5 : fishX;
    const ty = slot === 3 ? (fishY + (this.lastRodTipY || fishY)) * 0.5 : fishY;
    const ctrlX = (ox + tx) * 0.5 - (slot === 2 ? 32 : 12);
    const ctrlY = Math.min(oy, ty) - Math.max(70, height * 0.16);
    if (p < 0.68) {
      const beamP = Math.min(1, p / 0.42);
      const beamFade = p > 0.42 ? Math.max(0, 1 - (p - 0.42) / 0.26) : 1;
      const segs = 18;
      const maxI = Math.max(1, Math.round(segs * beamP));
      // Outer soft watercolor aura ribbon
      sg.lineStyle(11, primary, 0.28 * beamFade);
      sg.beginPath();
      sg.moveTo(ox, oy);
      for (let i = 1; i <= maxI; i++) {
        const u = i / segs;
        const omt = 1 - u;
        sg.lineTo(
          omt * omt * ox + 2 * omt * u * ctrlX + u * u * tx,
          omt * omt * oy + 2 * omt * u * ctrlY + u * u * ty
        );
      }
      sg.strokePath();
      // Crisp bright inner beam
      sg.lineStyle(4, glow, 0.92 * beamFade);
      sg.beginPath();
      sg.moveTo(ox, oy);
      for (let i = 1; i <= maxI; i++) {
        const u = i / segs;
        const omt = 1 - u;
        sg.lineTo(
          omt * omt * ox + 2 * omt * u * ctrlX + u * u * tx,
          omt * omt * oy + 2 * omt * u * ctrlY + u * u * ty
        );
      }
      sg.strokePath();
      // Traveling orb head
      const hu = maxI / segs;
      const homt = 1 - hu;
      const hx = homt * homt * ox + 2 * homt * hu * ctrlX + hu * hu * tx;
      const hy = homt * homt * oy + 2 * homt * hu * ctrlY + hu * hu * ty;
      sg.fillStyle(primary, 0.45 * beamFade);
      sg.fillCircle(hx, hy, 15);
      sg.fillStyle(0xffffff, 0.95 * beamFade);
      sg.fillCircle(hx, hy, 6.5);
    }

    // 4. Signature Impact VFX at Fish / Water Surface (p >= 0.16)
    if (p < 0.16) return;
    const ip = Math.min(1, (p - 0.16) / 0.84);

    if (slot === 1) {
      // SKILL 1 (Power Strike): Golden radiant burst + sunlit water surge pulling fish inward!
      const ringR = 26 + ip * 118;
      sg.lineStyle(5 * fadeOut, primary, 0.85 * fadeOut);
      sg.strokeEllipse(fishX, waterY + 4, ringR * 2, ringR * 0.68);
      sg.lineStyle(2.5 * fadeOut, 0xffffff, 0.88 * fadeOut);
      sg.strokeEllipse(fishX, waterY + 4, ringR * 1.4, ringR * 0.46);

      // 8 golden sunlit surge rays + starburst sparkles
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + ip * 0.35;
        const r0 = 18 + ip * 26;
        const r1 = 44 + ip * 78;
        sg.lineStyle(3.2 * fadeOut, i % 2 === 0 ? primary : glow, 0.85 * fadeOut);
        sg.lineBetween(
          fishX + Math.cos(a) * r0,
          fishY + Math.sin(a) * r0 * 0.65,
          fishX + Math.cos(a) * r1,
          fishY + Math.sin(a) * r1 * 0.65
        );
        drawStar4(
          fishX + Math.cos(a + 0.2) * (30 + ip * 58),
          fishY + Math.sin(a + 0.2) * (20 + ip * 38) - ip * 14,
          7 + (1 - ip) * 5,
          glow,
          0.9 * fadeOut
        );
      }
      // Bright sunbeam flash core
      if (ip < 0.4) {
        const coreA = 1 - ip / 0.4;
        sg.fillStyle(0xfff9d6, coreA * 0.65);
        sg.fillCircle(fishX, fishY, 26 + ip * 42);
      }
    } else if (slot === 2) {
      // SKILL 2 (Shock Interrupt): Violet-gold moonlight ripple rings + drifting soft lotus petals!
      const r1 = 24 + ip * 108;
      const r2 = 16 + ip * 76;
      sg.lineStyle(4 * fadeOut, primary, 0.82 * fadeOut);
      sg.strokeEllipse(fishX, waterY + 4, r1 * 2, r1 * 0.72);
      sg.lineStyle(2.5 * fadeOut, 0xfff0a8, 0.88 * fadeOut);
      sg.strokeEllipse(fishX, waterY + 4, r2 * 2, r2 * 0.65);

      // 8 drifting pink-cream watercolor lotus petals + golden twinkle stars
      for (let i = 0; i < 8; i++) {
        const a = ip * 2.8 + (i * Math.PI) / 4;
        const rad = 34 + ip * 62;
        const px = fishX + Math.cos(a) * rad;
        const py = fishY + Math.sin(a) * rad * 0.56 - Math.sin(ip * Math.PI) * 24;
        sg.fillStyle(i % 2 === 0 ? 0xffc8dc : 0xffeef6, 0.9 * fadeOut);
        sg.fillEllipse(px, py, 13, 6.5);
        sg.lineStyle(1.2, deep, 0.55 * fadeOut);
        sg.strokeEllipse(px, py, 13, 6.5);
        if (i % 2 === 0) {
          drawStar4(px + 8, py - 8, 6.5, 0xfff0a8, 0.9 * fadeOut);
        }
      }
    } else {
      // SKILL 3 (Line Guard): Cyan whirlpool shield arcs + floating aquatic diamond runes!
      const spin = ip * 5.2;
      const wr = 34 + Math.sin(ip * Math.PI) * 58;
      // 3 swirling cyan whirlpool barrier arcs
      for (let k = 0; k < 3; k++) {
        const startA = spin + (k * Math.PI * 2) / 3;
        sg.lineStyle(4.5 * fadeOut, k === 0 ? glow : primary, 0.84 * fadeOut);
        sg.beginPath();
        sg.arc(fishX, fishY, wr * (0.78 + k * 0.14), startA, startA + 1.35, false);
        sg.strokePath();
      }
      // Protective cyan water ripple under fish
      sg.lineStyle(3 * fadeOut, primary, 0.72 * fadeOut);
      sg.strokeEllipse(fishX, waterY + 4, (40 + ip * 86) * 2, (40 + ip * 86) * 0.62);

      // 6 glowing diamond aquatic runes circling fish & line
      for (let i = 0; i < 6; i++) {
        const a = -spin * 0.7 + (i * Math.PI) / 3;
        const rx = fishX + Math.cos(a) * (wr + 14);
        const ry = fishY + Math.sin(a) * (wr * 0.62 + 8);
        const ds = 6.5;
        sg.fillStyle(glow, 0.92 * fadeOut);
        sg.beginPath();
        sg.moveTo(rx, ry - ds);
        sg.lineTo(rx + ds * 0.65, ry);
        sg.lineTo(rx, ry + ds);
        sg.lineTo(rx - ds * 0.65, ry);
        sg.closePath();
        sg.fillPath();
        sg.lineStyle(1.4, deep, 0.8 * fadeOut);
        sg.strokePath();
      }
    }
  }

  private cleanup(): void {
    this.ready = false;
    // R1-P1-02 fix: cancel pending atlas load listeners so exiting mid-load never leaks VRAM!
    if (this.loadCompleteHandler) { this.load.off(Phaser.Loader.Events.COMPLETE, this.loadCompleteHandler); this.loadCompleteHandler = null; }
    if (this.loadErrorHandler) { this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.loadErrorHandler); this.loadErrorHandler = null; }
    if (this.load.isLoading()) this.load.reset();
    this.catchCardOpen = false;
    this.catchCardData = null;
    if (this.keyDownHandler) { window.removeEventListener('keydown', this.keyDownHandler, true); this.keyDownHandler = null; }
    if (this.keyUpHandler) { window.removeEventListener('keyup', this.keyUpHandler); this.keyUpHandler = null; }
    if (this.blurHandler) { window.removeEventListener('blur', this.blurHandler); this.blurHandler = null; }
    if (this.visHandler) { document.removeEventListener('visibilitychange', this.visHandler); this.visHandler = null; }
    if (this.resizeHandler) { this.scale.off('resize', this.resizeHandler); this.resizeHandler = null; }
    if (this.winResizeHandler) { window.removeEventListener('resize', this.winResizeHandler); this.winResizeHandler = null; }
    this.hudEl?.remove();
    this.hudEl = null;
    this.hudRefs = null;
    this.lastSkillEnText = ['', '', ''];
    this.lastReelStyleKey = '';
    this.topActionsEl?.remove();
    this.topActionsEl = null;
    this.sim = null;
    this.bgGfx = null;
    this.cloudGfx = null;
    this.waterFxGfx = null;
    this.rodGfx = null;
    this.slashGfx = null;
    this.slashPts = [];
    this.activeSkillVfx = null;
    this.spaceHeld = false;
    this.heldMoveDirs.clear();
    this.screenSwipeActive = false;
    this.swipePointerId = null;
    this.lastSwipeMode = '';
    this.horizonImg = null;
    this.boatBowImg = null;
    this.boatSpiritSprites = [];
    this.spiritCheerTimer = 0;
    this.fishImg = null;
    this.nightTint = null;
    this.splashRings = [];
    this.droplets = [];
    this.reelPointerId = null;
    this.lastViewW = 0;
    this.lastViewH = 0;
    if (this.textures.exists('fishing_25d')) {
      this.textures.remove('fishing_25d');
    }
    if (this.textures.exists(FISHING_V61_ATLAS_KEY)) {
      this.textures.remove(FISHING_V61_ATLAS_KEY);
    }
    if (this.textures.exists(BOAT_BOW_TEX_KEY)) {
      this.textures.remove(BOAT_BOW_TEX_KEY);
    }
    for (const isl of ISLAND_IDS) {
      const k = `${KARST_TEX_PREFIX}${isl}`;
      if (this.textures.exists(k)) this.textures.remove(k);
    }
  }
}

export type { FishBehavior };
