/* Phaser 3 Main World Scene (Phase 5.0).
 * Fixes Phase 4.36:
 *   #2  Flat 1.85x bicycle speed ONLY while actively riding outdoors (disables sprint boost)
 *   #17 Incubator dedup & translucent pulsing golden shimmer via InteriorRenderer
 *   #18 House Lv2 lamp clear of bed/pillow via map.ts
 *   #19 Smith clear of stool + L1 courier idle + L4 fisher + L5 vet via NpcManager
 *   #20 Spirits & dog check map.water & snap via nearestWalkable()
 *   L3  All 8 shop counter depth slices via InteriorRenderer
 *   L6  Arrange mode downward camera shift
 *   L10 Mobile portrait framing zoom polish
 *   Emergency save hook on WebGL context loss. */
import Phaser from 'phaser';
import {
  BALANCE,
  CROPS,
  ORCHARD_TREES,
  aliveAnimals,
  aliveChickens,
  barnReady,
  buildingStatus,
  calendar,
  canBoardWithFisher,
  carriedChicken,
  carriedPet,
  digSpots,
  getField,
  growthStage,
  hasPrivateBoat,
  liftOptions,
  mineGen,
  playerBikeSpeedMult,
  playerWalkSpeedMult,
  readyMachineItems,
  todayContestCategory,
  type GameState,
  type MachineKind,
  type MineRock,
} from '../../core';
import { addImg, applyTex, getFrameSize, hasFrame, itemIconSrc, preloadWorldAtlases, texKeyOf, WALK_FRAMES } from '../../assets';
import { isThai, t, tList } from '../../i18n';
import { ActionFxManager } from './actionFx';
import { AnimalBellSystem, type BellTarget } from './animalBell';
import { buildBakedGround, type GroundTilemapHandle } from './groundCompositor';
import { canPlaceSprinklerAt, getSprinklerTile, HouseFurnitureRenderer } from './houseFurniture';
import { InteriorRenderer } from './interiors';
import { buildWorldMap, isSolid, isWater, nearestWalkable, roomAt, TS, type InteractObj, type RoomRect, type WorldMap } from './map';
import { NpcManager } from './npcSystem';
import { OverlayScene } from './OverlayScene';
import { PetSystem } from './petSystem';
import { applyRoomLevelsToMap, roomLevels, ZONES419 } from './roomZones';
import { ROOM_PROFILES } from './roomProfiles';
import { SpiritSystem } from './spiritSystem';
import { ensureThaiNatureTextures, isThaiNatureKey, THAI_NATURE_SCALE } from './thaiNature';
import { WorldAmbiance } from './worldAmbiance';

const BASE_SPEED = 72;
const SPRINT_BOOST = 0.58; // foot sprint = 1.58x (113.76 px/s); bike = flat 1.85x (133.2 px/s)
const INV_S = 0.25; // 1 / ART_SCALE (4)
const PLAYER_BASE_SCALE = INV_S * 1.16; // 0.29 — exact 1:1 parity with npcSystem.ts (INV_SCALE=0.29), animals & bicycle
const SHOP_ROOMS = new Set(['shop', 'clinic', 'smithy', 'restaurant', 'tent', 'hut', 'carpenter', 'rancher']);

export interface WorldActionTarget {
  tx: number;
  ty: number;
  px: number;
  py: number;
  room: string;
  type: 'npc' | 'wild' | 'spirit' | 'chicken' | 'animal' | 'pet' | 'obj' | 'field' | 'rock' | 'forage' | 'dig' | 'tree' | 'water' | 'none';
  id?: string | number;
  obj?: InteractObj;
  rock?: MineRock;
  forageId?: number;
  treeKey?: string;
  waterKind?: 'pond' | 'river' | 'sea';
}

export interface WorldSceneHooks {
  getState: () => GameState | null;
  getDir: () => { x: number; y: number };
  isSprinting: () => boolean;
  isBlockingUI: () => boolean;
  consumeAction: () => boolean;
  consumeCmd: () => string | undefined;
  onUpdate: (dt: number) => void;
  onInteract: (target: WorldActionTarget) => void;
  onDoorEntered: (room: string, tx: number, ty: number) => void;
  onDoorFade?: (apply: () => void) => void;
  onToast: (msg: string, kind?: '' | 'good' | 'bad', icon?: string) => void;
  onSfx: (name: string) => void;
  onFootstep: (run: boolean) => void;
  onEmergencySave: () => void;
  onReady: () => void;
  onCycleSpirit: () => void;
  onNearCallableSpiritChange?: (near: boolean) => void;
  onSpiritClick?: (id: number) => void;
  onDirty: () => void;
  onMineLadderDown: (nextFloor: number) => void;
  onMineChest: () => void;
  onMineLiftPrompt?: () => void;
  onLeverClick?: (actionType: 'coopDoor' | 'barnDoor') => void;
  getActiveTool?: () => string;
  getArrangeState?: () => { active: boolean; selected: string; onSelect: (id: string) => void; onDrag: (wx: number, wy: number) => void } | null;
  isSprinklerMoveMode?: () => boolean;
}

interface LeverAnim {
  sprite: Phaser.GameObjects.Image;
  open: boolean | null;
  timer: ReturnType<typeof setTimeout> | null;
}

interface CritterEnt {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  icon?: Phaser.GameObjects.Image | null;
  iconKey?: string | null;
  tx: number;
  ty: number;
  wait: number;
  t: number;
  base: string;
  graze?: boolean;
  peck?: boolean;
}

export class WorldScene extends Phaser.Scene {
  public ready = false;
  public map!: WorldMap;
  public room = 'house';
  public mineFloor = 1;
  public ridingBike = false;
  public playerPos = { x: 0, y: 0, dir: 0, faceX: 0, faceY: 1, anim: 0, flipX: false };
  public hooks: WorldSceneHooks | null = null;
  public npcs!: NpcManager;
  public spirits!: SpiritSystem;
  public pets!: PetSystem;
  public interiors!: InteriorRenderer;
  public furniture!: HouseFurnitureRenderer;
  public fx!: ActionFxManager;
  public bell!: AnimalBellSystem;
  public ambiance!: WorldAmbiance;

  public overlay: OverlayScene | null = null;
  private groundLayer: GroundTilemapHandle | null = null;
  private decorSprites: Phaser.GameObjects.Image[] = [];
  private decorShadows: Phaser.GameObjects.Ellipse[] = [];
  private buildingSprites = new Map<string, Phaser.GameObjects.Image>();
  private chopTreeSprites = new Map<string, Phaser.GameObjects.Image>();
  private chopTreeShadows = new Map<string, Phaser.GameObjects.Ellipse>();
  private lastTargetMarkerCol = -1;
  private stumpSprites = new Map<string, Phaser.GameObjects.Image>();
  private fieldSprites = new Map<string, Phaser.GameObjects.Image>();
  private cropSprites = new Map<string, Phaser.GameObjects.Image>();
  private cropSparkles = new Map<string, Phaser.GameObjects.Image>();
  private orchardSprites = new Map<number, Phaser.GameObjects.Image>();
  private orchardSparkles = new Map<number, Phaser.GameObjects.Image>();
  private pastureSprites = new Map<string, Phaser.GameObjects.Image>();
  private nestEggSprites: Phaser.GameObjects.Image[] = [];
  private dirtSprites: Phaser.GameObjects.Image[] = [];
  private dirtFxObjs: Phaser.GameObjects.GameObject[] = [];
  private troughEmptyOverlays: Phaser.GameObjects.Image[] = [];
  private machineReadyObjs: Phaser.GameObjects.Container[] = [];
  private chickenSprites = new Map<number, CritterEnt>();
  private animalSprites = new Map<string, CritterEnt>();
  private forageSprites = new Map<number, { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse }>();
  private digSprites = new Map<string, Phaser.GameObjects.Image>();
  private mineRocks: Array<{ data: MineRock; img: Phaser.GameObjects.Image }> = [];
  private mineChest: Phaser.GameObjects.Image | null = null;
  private mineChestLabel: Phaser.GameObjects.Text | null = null;
  private mineLadderDown: Phaser.GameObjects.Image | null = null;
  private mineLiftProp: Phaser.GameObjects.Image | null = null;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private playerSprite!: Phaser.GameObjects.Image;
  private rideSprite!: Phaser.GameObjects.Image;
  private parkedBikeSprite!: Phaser.GameObjects.Image;
  private parkedBikeShadow!: Phaser.GameObjects.Ellipse;
  private mooredBoatSprite: Phaser.GameObjects.Image | null = null;
  private mooredBoatLoading = false;
  private carrySprite!: Phaser.GameObjects.Image;
  private targetMarker!: Phaser.GameObjects.Rectangle;
  private roomBg45!: Phaser.GameObjects.Rectangle;
  private roomMoodTint!: Phaser.GameObjects.Rectangle;
  private soupSteam: Phaser.GameObjects.Rectangle[] = [];
  private arrangeBox!: Phaser.GameObjects.Graphics;
  private sprinklerGhost: Phaser.GameObjects.Image | null = null;
  private masks: Phaser.GameObjects.Rectangle[] = [];
  private coopLever: LeverAnim | null = null;
  private barnLever: LeverAnim | null = null;
  private field2Done = false;
  private lastLevelCheckMs = 0;
  private lastDoorToastMs = 0;
  private lastNearCallableSpirit: boolean | null = null;
  private doorHold: string | null = null;
  private teleporting = false;
  private stuckTimer = 0;
  private sprintBlend = 0;
  private cameraShiftY = 0;
  private arrangeWideCam = false;
  private draggingFurn = false;
  private extraSolid = new Set<number>();
  private dirty = false;
  private warpCooldown = 0;
  private bakedSeason: 0 | 1 | 2 | 3 = 0;
  private baseZoom = 3.25;
  private lastFitW: number | null = null;
  private lastFitH: number | null = null;
  private arrangeBoxDrawn = false;
  private chickenByIdScratch = new Map<number, ReturnType<typeof aliveChickens>[number]>();
  private chickenVisScratch: Array<{ ent: CritterEnt; area: RoomRect }> = [];
  private animalVisScratch: CritterEnt[] = [];
  private orchardTagBg!: Phaser.GameObjects.Graphics;
  private orchardTagText!: Phaser.GameObjects.Text;
  private lastOrchardTagKey = '';

  constructor() {
    super({ key: 'World' });
  }

  preload(): void {
    preloadWorldAtlases(this);
  }

  create(): void {
    ensureThaiNatureTextures(this);
    this.map = buildWorldMap();
    this.drawGround();
    this.interiors = new InteriorRenderer(this, this.map);
    this.interiors.build();
    this.furniture = new HouseFurnitureRenderer(this, this.map);
    this.drawDecor();

    this.playerShadow = this.add.ellipse(0, 0, 12, 4.4, 0x241936, 0.30);
    this.playerSprite = addImg(this, 0, 0, 'p_f_0_0').setOrigin(0.5, 1).setScale(PLAYER_BASE_SCALE);
    this.rideSprite = addImg(this, 0, 0, 'ride_f_front_0').setOrigin(0.5, 1).setVisible(false);
    this.parkedBikeShadow = this.add.ellipse(0, 0, 16, 4.6, 0x241936, 0.28).setVisible(false);
    this.parkedBikeSprite = addImg(this, 0, 0, 'p_bicycle').setOrigin(0.5, 1).setVisible(false);
    this.parkedBikeSprite.setInteractive({ useHandCursor: true });
    this.parkedBikeSprite.on('pointerdown', (_ptr: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      if (this.room === 'out' && !this.ridingBike && !this.hooks?.isBlockingUI()) {
        if (Math.hypot(this.playerPos.x - this.parkedBikeSprite.x, this.playerPos.y - this.parkedBikeSprite.y) < 38) {
          this.toggleBike();
        }
      }
    });
    this.carrySprite = addImg(this, 0, 0, 'hen_native_0').setOrigin(0.5, 1).setScale(INV_S).setVisible(false);
    this.targetMarker = this.add.rectangle(0, 0, TS, TS).setStrokeStyle(0.8, 0xffffff, 0.45).setFillStyle(0xffffff, 0.08).setOrigin(0).setDepth(-400).setVisible(false);
    this.roomBg45 = this.add.rectangle(0, 0, 10, 10, 0xc89f6d).setOrigin(0).setDepth(-1050).setVisible(false);
    this.roomMoodTint = this.add.rectangle(0, 0, 10, 10, 0xffffff, 0).setOrigin(0).setDepth(134500).setVisible(false);
    this.soupSteam = [0, 1, 2].map(() =>
      this.add.rectangle(38 * TS + 8, 17 * TS - 2, 2.5, 2, 0xfff8eb, 0.65).setDepth(17.5 * TS + 20).setVisible(false)
    );
    this.arrangeBox = this.add.graphics().setDepth(148000);
    this.orchardTagBg = this.add.graphics().setDepth(149200).setVisible(false);
    this.orchardTagText = this.add
      .text(0, 0, '', {
        fontFamily: '"Prompt", "Kanit", sans-serif',
        fontSize: '18px',
        color: '#3f2814',
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setScale(0.28)
      .setResolution(2)
      .setDepth(149201)
      .setVisible(false);
    this.masks = [0, 1, 2, 3].map(() => this.add.rectangle(0, 0, 10, 10, 0x2b2140).setOrigin(0).setDepth(200000));

    this.fx = new ActionFxManager(this);
    this.bell = new AnimalBellSystem(this);
    this.ambiance = new WorldAmbiance(this, this.map);
    this.ambiance.build();

    this.npcs = new NpcManager(this, this.map, () => this.room, () => this.roomPlayerScale());
    this.spirits = new SpiritSystem(
      this,
      this.map,
      (px, py) => this.solidAt(px, py),
      (msg, kind) => this.hooks?.onToast(msg, kind),
      name => this.hooks?.onSfx(name),
      () => { this.dirty = true; this.hooks?.onDirty(); },
      id => this.hooks?.onSpiritClick?.(id)
    );
    this.pets = new PetSystem(this, this.map, (px, py) => this.solidAt(px, py));

    // Arrange Mode pointer drag/select directly on canvas (v4.36 game18.js parity!)
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      const arr = this.hooks?.getArrangeState?.();
      if (!arr || !arr.active || this.room !== 'house') return;
      const wp = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
      const s = this.hooks?.getState();
      if (s && this.furniture) {
        const hit = this.furniture.findNearbyFurn(s, Math.floor(wp.x / TS), Math.floor(wp.y / TS));
        if (hit) arr.onSelect(hit);
      }
      this.draggingFurn = true;
    });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (!this.draggingFurn) return;
      const arr = this.hooks?.getArrangeState?.();
      if (!arr || !arr.active || this.room !== 'house') { this.draggingFurn = false; return; }
      const wp = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
      arr.onDrag(wp.x, wp.y);
    });
    this.input.on('pointerup', () => { this.draggingFurn = false; });

    this.cameras.main.setRoundPixels(false);
    this.cameras.main.setBackgroundColor('#2b2140');
    const onScaleResize = (gameSize: Phaser.Structs.Size) => this.fitZoom(gameSize);
    this.scale.on('resize', onScaleResize);
    const onWinResize = () => {
      const iw = window.innerWidth;
      const ih = window.innerHeight;
      if (this.scale && (this.scale.width !== iw || this.scale.height !== ih)) {
        this.scale.resize(iw, ih);
      }
      this.fitZoom({ width: iw, height: ih });
    };
    let orientationTimer: ReturnType<typeof setTimeout> | null = null;
    const onOrientation = () => {
      if (orientationTimer !== null) clearTimeout(orientationTimer);
      orientationTimer = setTimeout(() => {
        orientationTimer = null;
        onWinResize();
      }, 120);
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.hooks?.onEmergencySave();
    };
    window.addEventListener('resize', onWinResize);
    window.addEventListener('orientationchange', onOrientation);
    this.game.canvas?.addEventListener('webglcontextlost', onContextLost);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onScaleResize);
      if (orientationTimer !== null) {
        clearTimeout(orientationTimer);
        orientationTimer = null;
      }
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('orientationchange', onOrientation);
      this.game.canvas?.removeEventListener('webglcontextlost', onContextLost);
      for (const c of this.machineReadyObjs) {
        this.tweens.killTweensOf(c);
        c.destroy(true);
      }
      this.machineReadyObjs = [];
      if (this.coopLever?.timer) { clearTimeout(this.coopLever.timer); this.coopLever.timer = null; }
      if (this.barnLever?.timer) { clearTimeout(this.barnLever.timer); this.barnLever.timer = null; }
      this.fx?.destroy();
      this.groundLayer?.destroy();
      this.groundLayer = null;
      this.interiors?.unloadAll();
    });
    this.fitZoom();

    this.scene.launch('Overlay');
    this.overlay = this.scene.get('Overlay') as OverlayScene;
    this.scene.bringToTop('Overlay');

    const rend = this.game.renderer;
    if (rend && 'on' in rend) {
      const onRestore = () => {
        if (this.map) this.drawGround();
      };
      rend.on(Phaser.Renderer.Events.RESTORE_WEBGL, onRestore);
      this.events.once('shutdown', () => rend.off(Phaser.Renderer.Events.RESTORE_WEBGL, onRestore));
    }

    this.ready = true;
    this.hooks?.onReady();
  }

  private hasTex(k: string): boolean {
    return hasFrame(this, k);
  }

  syncArtTextures(): void {
    if (this.map) {
      this.drawGround();
      this.drawDecor();
    }
    this.interiors?.syncActiveRoom(this.room);
    this.ambiance?.build();
    const s = this.hooks?.getState();
    if (s && this.furniture) {
      this.furniture.refresh(s, this.playerPos.x, this.playerPos.y, this.room);
    }
  }

  private drawGround(): void {
    if (!this.map) return;
    this.groundLayer = buildBakedGround(this, this.map, this.groundLayer, this.bakedSeason);
  }

  /** R5-P2 #21 + R2-P2-08 fix: sync seasonal ground palette, swap sakura canopies outside Spring, & apply foliage tints. */
  private syncSeasonVisuals(s: GameState): void {
    const season = calendar(s.time.day).season;
    if (season !== this.bakedSeason) {
      this.bakedSeason = season;
      this.drawGround();
    }
    const foliageTint = season === 2 ? 0xf2b56e : season === 3 ? 0xc8e4ff : season === 1 ? 0xf8ffeb : 0xffffff;
    for (let i = 0; i < this.decorSprites.length; i++) {
      const im = this.decorSprites[i];
      const origKey = (im.getData('origKey') as string | undefined) ?? texKeyOf(im);
      // Outside Spring (season > 0), sakura trees become seasonal green/autumn/snowy canopies instead of pink blossoms!
      if (origKey === 'treeSakura') {
        const want = season === 0 ? 'treeSakura' : 'tree';
        if (texKeyOf(im) !== want && hasFrame(this, want)) applyTex(this, im, want);
      }
      const tk = texKeyOf(im);
      if (/^(tree|treeDark|treeSakura|bush|bushFlower|palm|thai_ratchaphruek|thai_flamboyant|thai_raintree|thai_bamboo|thai_banana)/.test(tk)) {
        if (foliageTint === 0xffffff) im.clearTint();
        else im.setTint(foliageTint);
      }
    }
  }

  private drawDecor(): void {
    for (const im of this.decorSprites) im.destroy();
    this.decorSprites = [];
    for (const sh of this.decorShadows) sh.destroy();
    this.decorShadows = [];
    this.buildingSprites.clear();
    this.chopTreeSprites.clear();
    this.chopTreeShadows.clear();
    const chopSet = new Set(this.map.chopTrees.map(ct => `${ct.x},${ct.y}`));
    const DECOR_SCALE: Record<string, number> = {
      granary: 1.55,
      well: 1.45,
      bin: 1.1,
      flowerPot: 1.2,
      sign: 1.15,
    };
    for (const d of this.map.decor) {
      if (!hasFrame(this, d.key)) continue;
      const bldg = /^(house|coop|shop|clinic|smithy|restaurant|tent|hut|barn|p_carpenter_house|p_rancher_house|arena)$/.test(d.key);
      const src = getFrameSize(this, d.key);
      let scale = INV_S;
      let x = d.x;
      if (isThaiNatureKey(d.key)) {
        scale = THAI_NATURE_SCALE[d.key];
        if (src && src.width) {
          x = d.x + TS * 0.5 - (src.width * scale) / 2;
        }
      } else if (d.key === 'p_carpenter_house' || d.key === 'p_rancher_house') {
        scale = src && src.width ? (5 * TS) / src.width : INV_S;
      } else {
        const mul = DECOR_SCALE[d.key] ?? 1.0;
        scale = INV_S * mul;
        if (src && src.width && mul !== 1) {
          x -= (src.width * INV_S * (mul - 1)) / 2;
        }
      }
      const im = addImg(this, x, d.y, d.key).setOrigin(0, d.anchorBottom ? 1 : 0).setScale(scale);
      im.setData('origKey', d.key);
      im.setDepth(d.flat ? -500 : d.front ? 100000 : bldg ? d.y - 2 : d.y);
      this.decorSprites.push(im);
      if (bldg) this.buildingSprites.set(d.key, im);
      const dtx = Math.floor(d.x / TS);
      const dty = Math.floor((d.y - (d.anchorBottom ? 2 : 0)) / TS);
      const isTree = /^(tree|treeDark|treeSakura|palm|thai_ratchaphruek|thai_flamboyant|thai_raintree|thai_bamboo|thai_banana)$/.test(d.key);
      const isThaiProp = /^thai_(dragon_jar|coop_basket|bamboo_bench|clothesline|herb_pots|soup_pot|garland_stand)$/.test(d.key);
      let treeShadow: Phaser.GameObjects.Ellipse | null = null;
      if ((isTree || isThaiProp) && !d.flat) {
        const cx = x + im.displayWidth * 0.5;
        const cy = d.anchorBottom ? d.y - 2 : d.y + im.displayHeight - 2;
        const sw = isTree ? Math.max(14, im.displayWidth * 0.58) : Math.max(10, im.displayWidth * 0.72);
        const sh = isTree ? (d.key === 'thai_raintree' ? 9 : 6) : 4.2;
        treeShadow = this.add.ellipse(cx, cy, sw, sh, 0x241936, isTree ? 0.28 : 0.24).setDepth(cy - 3);
        this.decorShadows.push(treeShadow);
      }
      if (chopSet.has(`${dtx},${dty}`)) {
        this.chopTreeSprites.set(`${dtx},${dty}`, im);
        if (treeShadow) this.chopTreeShadows.set(`${dtx},${dty}`, treeShadow);
      }
    }
  }

  /** Calibrated player & NPC indoor scale matching each 1024x768 interior backdrop's door/furniture ratio. */
  roomPlayerScale(): number {
    const lvl = this.map?.lvl419;
    if (this.room === 'house') return (lvl?.house ?? 1) >= 2 ? 1.52 : 1.34;
    if (this.room === 'coop') {
      const cl = lvl?.coop ?? 1;
      return cl >= 3 ? 1.42 : cl >= 2 ? 1.3 : 1.18;
    }
    if (this.room === 'barn') {
      return (lvl?.barn ?? 1) >= 2 ? 1.32 : 1.18;
    }
    return 1.0;
  }

  /** Crisp Integer Zoom (3 / 4) outdoors + comfortable room-fitting zoom indoors with setRoundPixels(true). */
  fitZoom(gameSize?: { width: number; height: number }, force = false): void {
    const w = gameSize?.width ?? this.scale.width;
    const h = gameSize?.height ?? this.scale.height;
    if (force || this.lastFitW === null || this.lastFitH === null || Math.abs(w - this.lastFitW) >= 4 || Math.abs(h - this.lastFitH) >= 130) {
      this.lastFitW = w;
      this.lastFitH = h;
      const rawZ = Math.min(w / (14 * TS), h / (9 * TS));
      this.baseZoom = Math.max(3, Math.min(4, Math.round(rawZ)));
    }
    let z = this.baseZoom;
    if (this.room !== 'out' && this.room !== 'mine') {
      const rm = this.map?.rooms[this.room];
      if (rm) {
        const rw = (rm.x1 - rm.x0 + 1) * TS;
        const rh = (rm.y1 - rm.y0 + 1) * TS;
        const fitRoom = Math.min((w - 16) / rw, (h - 44) / rh);
        if (h > w) {
          z = Math.round(Math.min(4.5, Math.max(this.baseZoom, (h * 0.5) / (10 * TS))) * 2) / 2;
        } else if (fitRoom < z) {
          z = Math.max(2.5, Math.floor(fitRoom * 2) / 2);
        }
      }
    }
    this.cameras.main.setSize(w, h);
    this.cameras.main.setZoom(z);
    this.cameras.main.setRoundPixels(false);
    this.updateRoomMasks();
    if (this.playerPos.x || this.playerPos.y) this.updateCamera();
  }

  hasCallableSpiritNearby(): boolean {
    return this.spirits.hasCallableNearby(this.playerPos.x, this.playerPos.y, this.room);
  }

  /** Exact Phase 4.36 room-clamped camera center (world.js:1315-1323), smooth sub-pixel scroll. */
  updateCamera(): void {
    const cam = this.cameras.main;
    const rm = this.map?.rooms[this.room] ?? this.map?.rooms.out;
    if (!rm) return;
    const rx = rm.x0 * TS;
    const ry = rm.y0 * TS;
    const rw = (rm.x1 - rm.x0 + 1) * TS;
    const rh = (rm.y1 - rm.y0 + 1) * TS;

    if (this.arrangeWideCam && this.room === 'house') {
      const z = Math.max(1.8, Math.min(cam.width / (rw + 24), (cam.height * 0.68) / (rh + 24)));
      cam.setZoom(z);
      cam.centerOn(rx + rw / 2, ry + rh / 2 + this.cameraShiftY);
      return;
    }

    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    let cx = this.playerPos.x;
    let cy = this.playerPos.y - 8 + this.cameraShiftY;
    cx = rw <= vw ? rx + rw / 2 : Phaser.Math.Clamp(cx, rx + vw / 2, rx + rw - vw / 2);
    cy = rh <= vh ? ry + rh / 2 : Phaser.Math.Clamp(cy, ry + vh / 2, ry + rh - vh / 2);
    cam.centerOn(cx, cy);
  }

  private updateRoomMasks(): void {
    if (this.masks.length < 4 || !this.map) return;
    const [mTop, mBot, mLeft, mRight] = this.masks;
    const PAD = 2000;
    if (this.room === 'out') {
      this.roomBg45?.setVisible(false);
      this.roomMoodTint?.setVisible(false);
      this.cameras.main.setBackgroundColor('#2b2140');
      mTop.setVisible(false);
      mLeft.setVisible(false);
      mRight.setVisible(false);
      const yBottom = 40 * TS;
      mBot.setPosition(-PAD, yBottom).setSize(this.map.W * TS + PAD * 2, PAD).setVisible(true);
      return;
    }
    const rm = this.map.rooms[this.room];
    if (!rm) return;
    const x0 = rm.x0 * TS;
    const y0 = rm.y0 * TS;
    const x1 = (rm.x1 + 1) * TS;
    const y1 = (rm.y1 + 1) * TS;
    const isMine = this.room === 'mine';
    this.cameras.main.setBackgroundColor(isMine ? '#1e192b' : '#2b2140');
    this.roomBg45
      ?.setPosition(x0, y0)
      .setSize(x1 - x0, y1 - y0)
      .setFillStyle(isMine ? 0x1e192b : 0x2b2140)
      .setVisible(true);
    const prof = ROOM_PROFILES[this.room];
    if (prof && prof.moodAlpha > 0) {
      this.roomMoodTint
        ?.setPosition(x0, y0)
        .setSize(x1 - x0, y1 - y0)
        .setFillStyle(prof.moodTint, prof.moodAlpha)
        .setVisible(true);
    } else {
      this.roomMoodTint?.setVisible(false);
    }
    mTop.setPosition(x0 - PAD, y0 - PAD).setSize(x1 - x0 + PAD * 2, PAD).setVisible(true);
    mBot.setPosition(x0 - PAD, y1).setSize(x1 - x0 + PAD * 2, PAD).setVisible(true);
    mLeft.setPosition(x0 - PAD, y0).setSize(PAD, y1 - y0).setVisible(true);
    mRight.setPosition(x1, y0).setSize(PAD, y1 - y0).setVisible(true);
  }

  setCameraShiftY(offsetY: number, wide = false): void {
    this.cameraShiftY = offsetY;
    this.arrangeWideCam = wide;
    if (!wide) this.fitZoom();
    this.updateCamera();
  }

  syncRoomLevels(s: GameState, opts?: { noMove?: boolean }): boolean {
    const changed = applyRoomLevelsToMap(this.map, s);
    if (!changed.length) return false;
    if (!opts?.noMove && changed.includes(this.room as 'coop' | 'barn' | 'house')) {
      const rmName = this.room as 'coop' | 'barn' | 'house';
      const lv = this.map.lvl419?.[rmName] ?? 1;
      const z = ZONES419[`${rmName}${lv}`];
      const at = rmName === 'house' ? [this.map.spawn.x, this.map.spawn.y] : z?.arrive;
      if (at) {
        this.playerPos.x = at[0] * TS + 8;
        this.playerPos.y = at[1] * TS + 14;
      }
    }
    this.interiors?.syncActiveRoom(this.room);
    this.updateRoomMasks();
    this.fitZoom(undefined, true);
    this.refreshWorld(s);
    return true;
  }

  loadState(s: GameState): void {
    this.syncRoomLevels(s, { noMove: true });
    this.unlockField2IfNeeded(s);

    // Phase 4.23/5.6.0 pos423 guard: rescue player onto nearest walkable tile if organic map changes overlap saved coords
    let startRoom = this.map.spawn.room;
    let startX = this.map.spawn.x * TS + 8;
    let startY = this.map.spawn.y * TS + 14;
    const saved = s.player.pos423;
    if (saved && saved.room && this.map.rooms[saved.room] && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const rm = this.map.rooms[saved.room];
      const tx = Math.floor(saved.x / TS);
      const ty = Math.floor((saved.y - 2) / TS);
      const inRect = tx >= rm.x0 && tx <= rm.x1 && ty >= rm.y0 && ty <= rm.y1;
      const walkable = !this.blocked(saved.x, saved.y);
      const isDoor = !!this.map.doors[`${tx},${ty}`];
      if (inRect && walkable && !isDoor && saved.room !== 'mine') {
        startRoom = saved.room;
        startX = saved.x;
        startY = saved.y;
      } else if (inRect && saved.room !== 'mine') {
        const [rx, ry] = nearestWalkable(this.map, tx, ty);
        const rescuedX = rx * TS + 8;
        const rescuedY = ry * TS + 14;
        const rInRect = rx >= rm.x0 && rx <= rm.x1 && ry >= rm.y0 && ry <= rm.y1;
        if (rInRect && !this.blocked(rescuedX, rescuedY) && !this.map.doors[`${rx},${ry}`]) {
          startRoom = saved.room;
          startX = rescuedX;
          startY = rescuedY;
        }
      }
    }

    this.room = startRoom;
    this.interiors?.syncActiveRoom(startRoom);
    this.playerPos.x = startX;
    this.playerPos.y = startY;
    this.ridingBike = false;
    this.bell.clear();
    this.npcs.reset(s);
    this.spirits.sync(s);
    this.pets.sync(s);
    this.refreshWorld(s);
    this.fitZoom(undefined, true);
    this.updateCamera();
  }

  private ensureItemIconTex(texKey: string, itemKey: string, onLoaded: () => void): boolean {
    if (this.hasTex(texKey)) return true;
    const src = itemIconSrc(itemKey);
    if (!src) return false;
    const img = new Image();
    img.onload = () => {
      if (!this.scene || !this.textures) return;
      if (!this.textures.exists(texKey)) this.textures.addImage(texKey, img);
      onLoaded();
    };
    img.src = src;
    return false;
  }

  /**
   * Renders bobbing floating ready-item badges above the Cheese Press and Spinning Wheel
   * inside the Barn (Lv1 & Lv2) whenever finished goods are waiting to be collected.
   */
  private syncMachineReadyOverlays(s: GameState): void {
    for (const c of this.machineReadyObjs) {
      this.tweens.killTweensOf(c);
      c.destroy(true);
    }
    this.machineReadyObjs = [];
    if (this.room !== 'barn') return;

    const barnLv = this.map.lvl419?.barn ?? 1;
    const anchors: Record<MachineKind, [number, number]> =
      barnLv >= 2
        ? { press: [61.45, 85.4], wheel: [61.85, 89.25] }
        : { press: [76.95, 44.75], wheel: [77.35, 47.65] };

    for (const kind of ['press', 'wheel'] as const) {
      const ready = readyMachineItems(s, kind);
      if (!ready.length) continue;
      const [tx, ty] = anchors[kind];
      const cx = tx * TS;
      const cy = ty * TS;
      const texKey = kind === 'press' ? 'icon_cheese' : 'icon_yarn';
      const sampleItem = kind === 'press' ? 'cheese_C' : 'yarn_C';

      const container = this.add.container(cx, cy).setDepth((ty + 2.5) * TS + 40);
      const shadow = this.add.ellipse(0, 7.2, 10, 3.2, 0x2e1b0e, 0.28);
      const halo = this.add.circle(0, 0, 7.4, 0xffe48a, 0.36);
      const badge = this.add.circle(0, 0, 6.2, 0xfff8e6, 0.96).setStrokeStyle(0.9, 0xd89632, 1);
      container.add([shadow, halo, badge]);

      const hasIcon = this.ensureItemIconTex(texKey, sampleItem, () => {
        if (this.room === 'barn') this.syncMachineReadyOverlays(s);
      });
      if (hasIcon) {
        const icon = addImg(this, 0, -0.2, texKey).setDisplaySize(9.5, 9.5);
        container.add(icon);
      }

      if (ready.length > 1) {
        const pillBg = this.add.circle(4.6, 4.6, 3.3, 0x5a3418, 0.96).setStrokeStyle(0.6, 0xfff2cc, 1);
        const pillTxt = this.add
          .text(4.6, 4.6, `×${ready.length}`, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#fff8e6',
            resolution: 4,
          })
          .setOrigin(0.5, 0.5)
          .setScale(0.32);
        pillTxt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
        container.add([pillBg, pillTxt]);
      }

      this.tweens.add({
        targets: container,
        y: cy - 2.2,
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.machineReadyObjs.push(container);
    }
  }

  private unlockField2IfNeeded(s: GameState): void {
    const unlocked = Boolean(s.p43?.done?.field2);
    if (!this.field2Done && unlocked) {
      this.field2Done = true;
      for (const [x, y] of this.map.field2Tiles) {
        this.map.fieldTiles.add(`${x},${y}`);
        if (this.map.ground[y]) this.map.ground[y][x] = 'soil';
        if (this.map.solid[y]) this.map.solid[y][x] = false;
      }
      this.drawGround();
    } else if (this.field2Done && !unlocked) {
      // R14-SAVE-01: restore locked Field 2 when loading a save without field2 unlocked
      this.field2Done = false;
      for (const [x, y] of this.map.field2Tiles) {
        this.map.fieldTiles.delete(`${x},${y}`);
        if (this.map.ground[y]) this.map.ground[y][x] = 'grass';
      }
      this.drawGround();
    }
  }

  /** NPC/Spirit/Pet walkability (does NOT block npcOnly or outdoor door tiles). */
  solidAt(px: number, py: number): boolean {
    const tx = Math.floor(px / TS);
    const ty = Math.floor(py / TS);
    return isSolid(this.map, tx, ty, this.extraSolid);
  }

  /** Player-only collision: blocks map.npcOnly behind shop counters AND outdoor doors while walking (Items 3B & 5A!). */
  playerSolidAt(px: number, py: number): boolean {
    const tx = Math.floor(px / TS);
    const ty = Math.floor(py / TS);
    if (isSolid(this.map, tx, ty, this.extraSolid)) return true;
    if (this.map.npcOnly[ty]?.[tx]) return true;
    if (this.room === 'out' && !this.teleporting && this.map.doors[`${tx},${ty}`]) return true;
    return false;
  }

  /** 4-corner hitbox matching v4.36 world.js:972 (prevents clipping into counters/walls). */
  blocked(x: number, y: number): boolean {
    return (
      this.playerSolidAt(x - 5, y - 4) ||
      this.playerSolidAt(x + 5, y - 4) ||
      this.playerSolidAt(x - 5, y) ||
      this.playerSolidAt(x + 5, y)
    );
  }

  toggleBike(): boolean {
    const s = this.hooks?.getState();
    if (!s || !s.p42.owned.bicycle) return false;
    // R5-P2-05 fix: block parked-bike clicks, Action button, and B key while placing sprinkler!
    if (this.hooks?.isSprinklerMoveMode?.()) return false;
    if (this.room !== 'out') {
      this.ridingBike = false;
      this.hooks?.onToast(t('p422.bike_out_only'), 'bad');
      return false;
    }
    // R6-A04-06 fix: disallow mounting bicycle while actively carrying a chicken or pet!
    if (!this.ridingBike && (s.player.carrying || s.player.carryingPet)) {
      this.hooks?.onSfx('error');
      this.hooks?.onToast(t('bike_no_carry'), 'bad');
      return false;
    }
    this.ridingBike = !this.ridingBike;
    this.sprintBlend = 0;
    if (!this.ridingBike) {
      s.p420.bikeAt = [Math.round(this.playerPos.x), Math.round(this.playerPos.y)];
    }
    this.hooks?.onSfx('ui');
    this.hooks?.onToast(
      isThai()
        ? (this.ridingBike ? 'ขึ้นขี่จักรยานแล้ว!' : 'จอดจักรยานแล้ว')
        : (this.ridingBike ? 'Riding bicycle!' : 'Bicycle parked'),
      'good',
      itemIconSrc('tv_bicycle') || undefined
    );
    this.syncBikeSprites(s);
    this.hooks?.onDirty();
    return this.ridingBike;
  }

  setRidingBike(on: boolean): boolean {
    const s = this.hooks?.getState();
    if (!s || !s.p42.owned.bicycle) return false;
    if (on && this.room !== 'out') return false;
    if (this.ridingBike === on) return on;
    return this.toggleBike();
  }

  private syncPierBoat(s: GameState): void {
    const owned = hasPrivateBoat(s);
    const fisherOpen = canBoardWithFisher(s).ok;
    const show = this.room === 'out' && (owned || fisherOpen);
    if (!show) {
      this.mooredBoatSprite?.setVisible(false);
      return;
    }
    if (!this.mooredBoatSprite && !this.mooredBoatLoading) {
      const mount = () => {
        if (!this.textures?.exists('moored_boat') || this.mooredBoatSprite) return;
        this.mooredBoatSprite = this.add
          .image(58.2 * TS, 36.6 * TS, 'moored_boat')
          .setOrigin(0.5, 0.72)
          .setScale(0.36)
          .setDepth(36.6 * TS)
          .setInteractive({ useHandCursor: true });
        this.mooredBoatSprite.on('pointerdown', (_ptr: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
          ev?.stopPropagation?.();
          if (this.room === 'out' && !this.hooks?.isBlockingUI()) {
            this.hooks?.onInteract({
              tx: 55, ty: 36, px: 55 * TS + 8, py: 36 * TS + 12,
              room: 'out', type: 'obj', obj: { type: 'pier' },
            });
          }
        });
      };
      if (this.textures.exists('moored_boat')) {
        mount();
      } else {
        this.mooredBoatLoading = true;
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          this.mooredBoatLoading = false;
          if (!this.scene || !this.textures) return;
          if (!this.textures.exists('moored_boat')) this.textures.addImage('moored_boat', img);
          mount();
          if (this.mooredBoatSprite) {
            this.mooredBoatSprite.setVisible(this.room === 'out' && (owned || canBoardWithFisher(s).ok));
          }
        };
        img.onerror = () => { this.mooredBoatLoading = false; };
        const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/');
        img.src = `${base.endsWith('/') ? base : `${base}/`}assets/icons/moored_boat.webp`;
      }
    }
    if (this.mooredBoatSprite) {
      this.mooredBoatSprite.setVisible(true);
      this.mooredBoatSprite.setTint(owned ? 0xffffff : 0xddefff);
    }
  }

  private syncBikeSprites(s: GameState): void {
    const owns = !!s.p42.owned.bicycle;
    const showParked = owns && !this.ridingBike && this.room === 'out' && this.hasTex('p_bicycle');
    if (showParked) {
      let [bx, by] = s.p420.bikeAt ?? [6 * TS, 6.2 * TS];
      const btx = Math.floor(bx / TS);
      const bty = Math.floor((by - 2) / TS);
      if (isSolid(this.map, btx, bty, this.extraSolid) || isWater(this.map, btx, bty)) {
        const [rx, ry] = nearestWalkable(this.map, btx, bty);
        bx = rx * TS + 8;
        by = ry * TS + 14;
        s.p420.bikeAt = [Math.round(bx), Math.round(by)];
      } else if (!s.p420.bikeAt) {
        s.p420.bikeAt = [Math.round(bx), Math.round(by)];
      }
      const src = getFrameSize(this, 'p_bicycle');
      const sc = src && src.width ? 17 / src.width : INV_S;
      this.parkedBikeSprite.setPosition(bx, by).setScale(sc).setDepth(by).setVisible(true);
      this.parkedBikeShadow.setPosition(bx, by - 1).setDepth(by - 1).setVisible(true);
    } else {
      this.parkedBikeSprite.setVisible(false);
      this.parkedBikeShadow.setVisible(false);
    }
  }

  private ensureSparkleTex(): string {
    const k = 'fx_sparkle_clean';
    if (this.textures.exists(k)) return k;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, 24, 24);
      // 4-point golden-white transparent star sparkle (zero opaque disc background)
      g.fillStyle = '#fff9c4';
      g.strokeStyle = '#e6a817';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(12, 2);
      g.quadraticCurveTo(13.2, 10.8, 22, 12);
      g.quadraticCurveTo(13.2, 13.2, 12, 22);
      g.quadraticCurveTo(10.8, 13.2, 2, 12);
      g.quadraticCurveTo(10.8, 10.8, 12, 2);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(12, 12, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    this.textures.addCanvas(k, c);
    return k;
  }

  private ensureSeedlingTex(): string {
    const k = 'crop_stage_0';
    if (this.textures.exists(k)) return k;
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, 32, 32);
      // Soft dark soil shadow & tiny dirt mound at base
      g.fillStyle = 'rgba(42, 26, 14, 0.34)';
      g.beginPath();
      g.ellipse(16, 28, 9, 3.2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#6f4a2d';
      g.beginPath();
      g.ellipse(16, 26.8, 6.2, 2.5, 0, 0, Math.PI * 2);
      g.fill();
      // Tender central sprout stem
      g.strokeStyle = '#2d5c22';
      g.lineWidth = 3.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(16, 26.5);
      g.quadraticCurveTo(15.5, 20.5, 16.2, 16);
      g.stroke();
      g.strokeStyle = '#73be43';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(16, 26.2);
      g.quadraticCurveTo(15.6, 20.5, 16.2, 16.2);
      g.stroke();
      // Left leaf
      g.save();
      g.translate(15.6, 17.5);
      g.rotate(-0.62);
      g.fillStyle = '#69bd3c';
      g.strokeStyle = '#29531f';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(-5.2, -1.2, 6.2, 3.6, -0.15, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#bce973';
      g.beginPath();
      g.ellipse(-5.6, -2.0, 3.2, 1.4, -0.15, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // Right leaf
      g.save();
      g.translate(16.6, 16.6);
      g.rotate(0.54);
      g.fillStyle = '#78cc47';
      g.strokeStyle = '#29531f';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(5.5, -1.2, 6.6, 3.8, 0.12, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#d1f68c';
      g.beginPath();
      g.ellipse(5.8, -2.1, 3.4, 1.5, 0.12, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // Tiny central leaf bud highlight
      g.fillStyle = '#e5fca8';
      g.beginPath();
      g.arc(16.2, 15.2, 1.5, 0, Math.PI * 2);
      g.fill();
    }
    this.textures.addCanvas(k, c);
    this.textures.get(k)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return k;
  }

  markDirty(): void {
    this.dirty = true;
  }

  enterMineFloor(s: GameState, floor: number): void {
    this.mineFloor = Math.max(1, Math.min(BALANCE.MINE_MAX_FLOOR, floor));
    this.clearMine();
    // R14-MINE-TRAP-POS: always place player on safe mine entrance tile when changing floors
    this.playerPos.x = 51 * TS + 8;
    this.playerPos.y = 45 * TS + 12;
    const { rocks, chest } = mineGen(s, this.mineFloor, this.map.mineCells);
    this.extraSolid.clear();
    const ensureRockTex = (kind: string): string => {
      const k = `rock_${kind}`;
      if (hasFrame(this, k)) return k;
      // On-demand procedural rock fallback so mine boulders never render as 4x4 __WHITE dots
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const g = c.getContext('2d');
      if (g) {
        g.fillStyle = 'rgba(40,24,48,0.28)';
        g.beginPath(); g.ellipse(32, 54, 22, 7, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#a89eb4';
        g.strokeStyle = '#4e3c56';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(12, 48); g.lineTo(16, 22); g.lineTo(32, 14); g.lineTo(50, 22); g.lineTo(54, 48);
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#c8bfd4';
        g.beginPath(); g.moveTo(18, 26); g.lineTo(32, 18); g.lineTo(44, 24); g.lineTo(34, 34); g.closePath(); g.fill();
        const oreCol = kind === 'copper' ? '#e88e4a' : kind === 'silver' ? '#eef3ff' : kind === 'gold' ? '#ffd84a' : kind === 'gem' ? '#ff6296' : '';
        if (oreCol) {
          g.fillStyle = oreCol;
          for (const [ox, oy, or] of [[24, 32, 5], [38, 36, 4.5], [31, 43, 4]]) {
            g.beginPath(); g.arc(ox, oy, or, 0, Math.PI * 2); g.fill();
          }
        }
      }
      this.textures.addCanvas(k, c);
      return k;
    };
    for (const r of rocks) {
      // Never block safe spawn tile (51, 45)
      if (r.x === 51 && r.y === 45) continue;
      const key = ensureRockTex(r.type);
      const img = addImg(this, r.x * TS + 8, r.y * TS + 14, key).setOrigin(0.5, 1).setScale(INV_S).setDepth(r.y * TS + 14);
      if (r.rich) img.setTint(0xffe08a);
      this.mineRocks.push({ data: r, img });
      this.extraSolid.add(r.y * this.map.W + r.x);
    }
    if (chest) {
      const key = hasFrame(this, 'chest') ? 'chest' : '__WHITE';
      this.mineChest = addImg(this, chest.x * TS + 8, chest.y * TS + 14, key)
        .setOrigin(0.5, 1)
        .setScale(INV_S)
        .setDepth(chest.y * TS + 14)
        .setInteractive({ useHandCursor: true });
      this.mineChest.on('pointerdown', () => {
        if (this.room !== 'mine' || this.hooks?.isBlockingUI() || !this.mineChest) return;
        if (Math.hypot(this.playerPos.x - this.mineChest.x, this.playerPos.y - this.mineChest.y) > 38) return;
        this.claimMineChest();
      });
      this.mineChestLabel = this.add
        .text(chest.x * TS + 8, chest.y * TS - 2, '💎', { fontSize: '6px', resolution: 4 })
        .setOrigin(0.5, 1)
        .setDepth(chest.y * TS + 16);
    }
    // Render mine elevator p_lift prop on checkpoint/entry floors when unlocked
    const isCp = this.mineFloor === 1 || this.mineFloor in BALANCE.P42.LIFT;
    if (isCp && hasFrame(this, 'p_lift') && (liftOptions(s).length > 0 || this.mineFloor > 1)) {
      const src = getFrameSize(this, 'p_lift');
      const sc = 22 / Math.max(1, src?.width || 96);
      this.mineLiftProp = addImg(this, 53 * TS, 44 * TS, 'p_lift')
        .setOrigin(0.5, 1)
        .setScale(sc)
        .setDepth(44 * TS - 1)
        .setInteractive({ useHandCursor: true });
      this.mineLiftProp.on('pointerdown', () => {
        if (this.room !== 'mine' || this.hooks?.isBlockingUI() || !this.mineLiftProp) return;
        if (Math.hypot(this.playerPos.x - this.mineLiftProp.x, this.playerPos.y - this.mineLiftProp.y) > 38) return;
        this.hooks?.onMineLiftPrompt?.();
      });
    }
  }

  claimMineChest(): boolean {
    if (!this.mineChest || this.room !== 'mine') return false;
    this.mineChest.destroy();
    this.mineChest = null;
    this.mineChestLabel?.destroy();
    this.mineChestLabel = null;
    this.hooks?.onMineChest();
    return true;
  }

  getRockSprite(rock: MineRock): Phaser.GameObjects.Image | null {
    return this.mineRocks.find(x => x.data === rock)?.img ?? null;
  }

  playToolAnim(kind: string, tx?: number, ty?: number): void {
    this.fx?.playActionAnim(kind, this.playerSprite, { x: this.playerPos.faceX, y: this.playerPos.faceY }, tx, ty);
  }

  startFishingVisual(): void {
    this.fx?.startFishingVisual(this.playerPos.x, this.playerPos.y, { x: this.playerPos.faceX, y: this.playerPos.faceY });
  }

  stopFishingVisual(): void {
    this.fx?.stopFishingVisual();
  }

  removeMineRock(rock: MineRock): void {
    const idx = this.mineRocks.findIndex(x => x.data === rock);
    if (idx >= 0) {
      const entry = this.mineRocks[idx];
      entry.img.destroy();
      this.extraSolid.delete(rock.y * this.map.W + rock.x);
      this.mineRocks.splice(idx, 1);
      if (rock.ladder && this.mineFloor < BALANCE.MINE_MAX_FLOOR) {
        const key = hasFrame(this, 'ladderDown') ? 'ladderDown' : '__WHITE';
        let lx = Math.max(51, Math.min(64, rock.x));
        let ly = Math.max(44, Math.min(53, rock.y));
        // P2-11 fix: ensure ladderDown never lands on an unbroken rock in extraSolid
        if (this.extraSolid.has(ly * this.map.W + lx)) {
          const openCell = this.map.mineCells.find(
            ([mx, my]) => mx >= 51 && mx <= 64 && my >= 44 && my <= 53 && !this.extraSolid.has(my * this.map.W + mx)
          );
          if (openCell) {
            lx = openCell[0];
            ly = openCell[1];
          }
        }
        this.mineLadderDown = addImg(this, lx * TS + 8, ly * TS + 8, key)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(16, 16)
          .setDepth(-450);
      }
    }
  }

  hasMineRocksInRange(cx: number, cy: number, radius = 2): boolean {
    return this.mineRocks.some(r => Math.abs(r.data.x - cx) <= radius && Math.abs(r.data.y - cy) <= radius);
  }

  blastMineRocks(cx: number, cy: number, radius = 2): MineRock[] {
    const hit: MineRock[] = [];
    for (const r of [...this.mineRocks]) {
      if (Math.abs(r.data.x - cx) <= radius && Math.abs(r.data.y - cy) <= radius) {
        hit.push(r.data);
        this.removeMineRock(r.data);
      }
    }
    this.fx?.shake(190, 0.006);
    this.fx?.fxBurst('fx_dust', cx * TS + 8, cy * TS + 8, 8, 0.3);
    return hit;
  }

  ringBell(): { n: number; loved: number } | null {
    const s = this.hooks?.getState();
    if (!s || !s.p420.bell) return null;
    const targets: BellTarget[] = [];
    for (const [cid, ent] of this.chickenSprites) {
      if (!ent.img.visible) continue;
      if (roomAt(this.map, Math.floor(ent.img.x / TS), Math.floor((ent.img.y - 2) / TS)) !== this.room) continue;
      targets.push({ sp: ent.img, kind: 'chicken', entityId: cid, loved: false });
    }
    for (const [aid, ent] of this.animalSprites) {
      if (!ent.img.visible) continue;
      if (roomAt(this.map, Math.floor(ent.img.x / TS), Math.floor((ent.img.y - 2) / TS)) !== this.room) continue;
      targets.push({ sp: ent.img, kind: 'animal', entityId: aid, loved: false });
    }
    if (this.room === 'out') {
      for (const p of this.pets.getBellEntries()) {
        targets.push({ sp: p.sp, kind: p.kind, entityId: p.kind, loved: false });
      }
    }
    this.hooks?.onSfx('coin');
    this.fx?.playActionAnim('bell', this.playerSprite, { x: this.playerPos.faceX, y: this.playerPos.faceY });
    const res = this.bell.ring(s, this.playerPos.x, this.playerPos.y, targets, this.time.now, (o, tx, ty, sec) => {
      if (o.kind === 'chicken') {
        const ent = this.chickenSprites.get(Number(o.entityId));
        if (ent) { ent.tx = tx; ent.ty = ty; ent.wait = sec; }
      } else if (o.kind === 'animal') {
        const ent = this.animalSprites.get(String(o.entityId));
        if (ent) { ent.tx = tx; ent.ty = ty; ent.wait = sec; }
      } else {
        this.pets.summon(o.kind, tx, ty, sec);
      }
    });
    return res;
  }

  showBrushStatus(): { n: number; clean: number } | null {
    const s = this.hooks?.getState();
    if (!s || !s.ranch.tools.brush) return null;
    const targets: BellTarget[] = [];
    for (const [aid, ent] of this.animalSprites) {
      if (!ent.img.visible) continue;
      if (roomAt(this.map, Math.floor(ent.img.x / TS), Math.floor((ent.img.y - 2) / TS)) !== this.room) continue;
      targets.push({ sp: ent.img, kind: 'animal', entityId: aid, loved: false });
    }
    if (!targets.length) return { n: 0, clean: 0 };
    return this.bell.showBrushStatus(s, targets, this.time.now);
  }

  private clearMine(): void {
    for (const r of this.mineRocks) r.img.destroy();
    this.mineRocks = [];
    this.mineChest?.destroy();
    this.mineChest = null;
    this.mineChestLabel?.destroy();
    this.mineChestLabel = null;
    this.mineLadderDown?.destroy();
    this.mineLadderDown = null;
    this.mineLiftProp?.destroy();
    this.mineLiftProp = null;
    this.extraSolid.clear();
  }

  teleportTo(s: GameState, room: string, tx: number, ty: number, opts?: { floor?: number }): void {
    const prevRoom = this.room;
    this.lastNearCallableSpirit = null;
    if (prevRoom === 'out' && room !== 'out' && this.ridingBike) {
      s.p420.bikeAt = [Math.round(this.playerPos.x), Math.round(this.playerPos.y)];
      this.ridingBike = false;
    }
    if (prevRoom === 'mine' && room !== 'mine') {
      this.mineFloor = 1;
      this.spirits.recallFromRoom('mine');
    }
    this.teleporting = true;
    this.room = room;
    this.interiors?.syncActiveRoom(room);
    if (room !== 'out') this.ridingBike = false;
    const [wx, wy] = nearestWalkable(this.map, tx, ty, 8, this.extraSolid);
    this.playerPos.x = wx * TS + 8;
    this.playerPos.y = wy * TS + 12;
    // R13-WARP-FACE & R13-P3-02: reset facing downward and clear overhead bell/brush badges on room change
    if (room !== prevRoom) {
      this.playerPos.faceX = 0;
      this.playerPos.faceY = 1;
      this.bell.clear();
    }
    this.warpCooldown = 0.55;
    this.doorHold = null;
    this.stuckTimer = 0;
    this.teleporting = false;

    if (room === 'mine') {
      const targetFloor = opts?.floor ?? 1;
      this.enterMineFloor(s, targetFloor);
      if (targetFloor === 1 && s.p42.checkpoints.length > 0 && prevRoom !== 'mine') {
        window.setTimeout(() => {
          if (this.room === 'mine' && this.mineFloor === 1) this.hooks?.onMineLiftPrompt?.();
        }, 420);
      }
    } else {
      this.clearMine();
    }
    this.cameras.main.fadeIn(160, 26, 18, 40);
    this.spirits.teleportFollowers(s, this.playerPos.x, this.playerPos.y);
    this.fitZoom();
    this.updateCamera();
    this.hooks?.onDoorEntered(room, wx, wy);
    this.refreshWorld(s);
  }

  /** Friendly localized toast when a shop is within open hours but the shopkeeper hasn't arrived yet (Phase 5.12). */
  private shopWaitingToast(npcId: string | null): string {
    const rawName = npcId ? t(`npc.${npcId}`) : '';
    const npcName = rawName && !rawName.startsWith('npc.') ? rawName : (isThai() ? 'เจ้าของร้าน' : 'The shopkeeper');
    return isThai()
      ? `${npcName} กำลังเดินมาร้าน รอสักครู่นะ!`
      : `${npcName} is on the way to open the shop!`;
  }

  tryDoor(room: string): { ok: boolean; reason?: string } {
    const s = this.hooks?.getState();
    if (!s) return { ok: false, reason: 'no_state' };
    if (room === 'barn' && !barnReady(s)) {
      this.hooks?.onSfx('error');
      this.hooks?.onToast(t('p4.barn_locked'), 'bad');
      return { ok: false, reason: 'barn_locked' };
    }
    if (SHOP_ROOMS.has(room)) {
      const st = buildingStatus(s, room);
      if (!st.open) {
        const wds = tList('weekday');
        const hol = st.holiday ?? -1;
        const holTxt = hol >= 0 ? t('npc_holiday_fmt', { wd: wds[hol] ?? '' }) : t('npc_shop_daily');
        const msg = st.state === 'festival'
          ? t('npc_festival_closed_hint')
          : t('npc_closed_hint', {
              open: `${String(st.openH ?? 9).padStart(2, '0')}:00`,
              close: `${String(st.closeH ?? 17).padStart(2, '0')}:00`,
              hol: holTxt,
            });
        const now = performance.now();
        if (now - this.lastDoorToastMs > 2200) {
          this.lastDoorToastMs = now;
          this.hooks?.onSfx('error');
          this.hooks?.onToast(msg, 'bad');
        }
        return { ok: false, reason: st.state };
      }
      if (!this.npcs.isShopkeeperOnDuty(room)) {
        // R1-CARP-ONSITE fix: when Carpenter is actively building on the farm, tell the player he's on site instead of "commuting to open"!
        const carpOnSite = room === 'carpenter' && !!(s.p43?.job && s.p43.job.minLeft > 0);
        const now = performance.now();
        if (now - this.lastDoorToastMs > 2200) {
          this.lastDoorToastMs = now;
          this.hooks?.onSfx('error');
          this.hooks?.onToast(carpOnSite ? t('sys.carpenter_onsite') : this.shopWaitingToast(st.npcId), 'bad');
        }
        return { ok: false, reason: carpOnSite ? 'carpenter_onsite' : 'npc_commuting' };
      }
    }
    const doorEntry = Object.values(this.map.doors).find(d => d.room === room);
    if (!doorEntry) return { ok: false, reason: 'no_door' };
    this.hooks?.onSfx('door');
    this.teleportTo(s, room, doorEntry.to[0], doorEntry.to[1]);
    return { ok: true };
  }

  private randIn(a: RoomRect): [number, number] {
    for (let i = 0; i < 20; i++) {
      const tx = a.x0 + Math.floor(Math.random() * Math.max(1, a.x1 - a.x0 + 1));
      const ty = a.y0 + Math.floor(Math.random() * Math.max(1, a.y1 - a.y0 + 1));
      if (!isSolid(this.map, tx, ty)) return [tx * TS + 8, ty * TS + 14];
    }
    return [((a.x0 + a.x1) / 2) * TS + 8, ((a.y0 + a.y1) / 2) * TS + 14];
  }

  private isBlockedInArea(x: number, y: number, a: RoomRect): boolean {
    const tx = Math.floor(x / TS);
    const ty = Math.floor((y - 2) / TS);
    if (tx < a.x0 || tx > a.x1 || ty < a.y0 || ty > a.y1) return true;
    return isSolid(this.map, tx, ty);
  }

  private syncLever(
    slot: 'coop' | 'barn',
    x: number,
    y: number,
    depth: number,
    isOpen: boolean,
    roomName: 'coop' | 'barn',
    actionType: 'coopDoor' | 'barnDoor'
  ): void {
    const hasArt = this.hasTex('deco423_lever_open') && this.hasTex('deco423_lever_closed');
    if (!hasArt) return;
    const targetTex = isOpen ? 'deco423_lever_open' : 'deco423_lever_closed';
    const src = getFrameSize(this, targetTex);
    const baseScale = 13.5 / Math.max(1, src?.height ?? 96);
    let anim = slot === 'coop' ? this.coopLever : this.barnLever;
    if (!anim) {
      const sprite = addImg(this, x, y, targetTex).setOrigin(0.42, 0.52).setScale(baseScale).setDepth(depth);
      sprite.setInteractive({ useHandCursor: true });
      sprite.on('pointerdown', (_ptr: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        if (this.room === roomName && !this.hooks?.isBlockingUI()) {
          this.hooks?.onLeverClick?.(actionType);
        }
      });
      anim = { sprite, open: null, timer: null };
      if (slot === 'coop') this.coopLever = anim;
      else this.barnLever = anim;
    }
    anim.sprite.setPosition(x, y).setDepth(depth).setVisible(this.room === roomName);
    if (anim.open !== isOpen) {
      if (anim.timer) { clearTimeout(anim.timer); anim.timer = null; }
      if (anim.open === null) {
        applyTex(this, anim.sprite, targetTex);
        anim.sprite.setScale(baseScale).setAngle(0);
      } else {
        this.tweens.killTweensOf(anim.sprite);
        applyTex(this, anim.sprite, 'deco423_lever_mid');
        anim.sprite.setScale(baseScale * 0.92, baseScale * 1.08).setAngle(isOpen ? -6 : 6);
        const fx = this.add.circle(x, y - 5, 2.5, isOpen ? 0x7ef28d : 0xff7a6b, 0.85).setDepth(depth + 2);
        this.tweens.add({ targets: fx, scale: 3.2, alpha: 0, duration: 240, ease: 'Quad.easeOut', onComplete: () => fx.destroy() });
        const ref = anim;
        anim.timer = setTimeout(() => {
          ref.timer = null;
          if (!ref.sprite.scene) return;
          applyTex(this, ref.sprite, targetTex);
          this.tweens.add({ targets: ref.sprite, scaleX: baseScale, scaleY: baseScale, angle: 0, duration: 150, ease: 'Back.easeOut' });
        }, 75);
      }
      anim.open = isOpen;
    }
  }

  refreshWorld(s: GameState): void {
    this.syncSeasonVisuals(s);
    // 1) Fields & crops (use 't_tillWet' / 't_till' — fixes invisible soil!) + ripe sparkle + wilted visual (R6-A03-01)
    for (const [k, im] of this.fieldSprites) {
      if (!s.fields[k]) { im.destroy(); this.fieldSprites.delete(k); }
    }
    for (const [k, im] of this.cropSprites) {
      if (!s.fields[k]?.crop) { im.destroy(); this.cropSprites.delete(k); }
    }
    for (const [k, sp] of this.cropSparkles) {
      if (!s.fields[k]?.crop?.ripe || s.fields[k]?.crop?.wilted) { sp.destroy(); this.cropSparkles.delete(k); }
    }
    for (const [k, f] of Object.entries(s.fields)) {
      const [fx, fy] = k.split(',').map(Number);
      const soilKey = f.watered ? (this.hasTex('t_tillWet') ? 't_tillWet' : 'tillWet') : (this.hasTex('t_till') ? 't_till' : 'till');
      let sp = this.fieldSprites.get(k);
      if (!sp && hasFrame(this, soilKey)) {
        sp = addImg(this, fx * TS, fy * TS, soilKey).setOrigin(0).setDisplaySize(TS, TS).setDepth(-950);
        this.fieldSprites.set(k, sp);
      } else if (sp && hasFrame(this, soilKey) && texKeyOf(sp) !== soilKey) {
        applyTex(this, sp, soilKey);
        sp.setDisplaySize(TS, TS);
      }
      if (f.crop) {
        const def = CROPS[f.crop.type];
        const stage = f.crop.ripe ? 2 : f.crop.age >= Math.floor(def.days / 2) ? 1 : 0;
        const exactKey = `crop_${f.crop.type}_${stage}`;
        const ripeKey = `crop_${f.crop.type}_2`;
        // R2-P1-03 fix: world_props_atlas only packs stage-2 ripe sprites; synthesize crisp stage-0 seedling & scaled stage-1 young shoots!
        const useSeedling = stage === 0 && !hasFrame(this, exactKey);
        const useMidScale = stage === 1 && !hasFrame(this, exactKey);
        const cKey = hasFrame(this, exactKey)
          ? exactKey
          : useSeedling
            ? this.ensureSeedlingTex()
            : ripeKey;
        const baseSx = useSeedling ? 0.46 : useMidScale ? INV_S * 0.68 : INV_S;
        const baseSy = useSeedling ? 0.46 : useMidScale ? INV_S * 0.62 : INV_S;

        let csp = this.cropSprites.get(k);
        if (!csp && hasFrame(this, cKey)) {
          csp = addImg(this, fx * TS + 8, fy * TS + 14, cKey).setOrigin(0.5, 1).setScale(baseSx, baseSy).setDepth(fy * TS + 12);
          this.cropSprites.set(k, csp);
        } else if (csp && hasFrame(this, cKey) && texKeyOf(csp) !== cKey) {
          applyTex(this, csp, cKey);
        }
        if (csp) {
          if (f.crop.wilted) {
            csp.setTint(0x8c6d46).setScale(baseSx * 0.92, baseSy * 0.72).setAngle(14);
          } else if (useMidScale) {
            csp.setTint(0xd2f5b0).setScale(baseSx, baseSy).setAngle(0);
          } else {
            csp.clearTint().setScale(baseSx, baseSy).setAngle(0);
          }
        }
        if (f.crop.ripe && !f.crop.wilted && !this.cropSparkles.has(k)) {
          const spKey = this.ensureSparkleTex();
          const sk = addImg(this, fx * TS + 12, fy * TS + 2, spKey).setScale(0.42).setDepth(fy * TS + 13);
          this.cropSparkles.set(k, sk);
        }
      }
    }

    // 1b) Barn exterior swap (barnSite <-> barn)
    const barnImg = this.buildingSprites.get('barn');
    if (barnImg) {
      const wantBarn = barnReady(s) ? 'barn' : 'barnSite';
      if (texKeyOf(barnImg) !== wantBarn && this.hasTex(wantBarn)) applyTex(this, barnImg, wantBarn);
    }

    // 1c) Choppable trees -> p_stump swap
    for (const ct of this.map.chopTrees) {
      const ck = `${ct.x},${ct.y}`;
      const isStump = (s.p43?.stumps?.[ck] ?? 0) > 0;
      const treeSp = this.chopTreeSprites.get(ck);
      if (treeSp) treeSp.setVisible(!isStump);
      const treeSh = this.chopTreeShadows.get(ck);
      if (treeSh) treeSh.setVisible(!isStump);
      if (isStump && !this.stumpSprites.has(ck) && this.hasTex('p_stump')) {
        const src = getFrameSize(this, 'p_stump');
        const sc = 16 / Math.max(1, src?.width || 64);
        const st = addImg(this, ct.x * TS + 8, (ct.y + 1) * TS, 'p_stump').setOrigin(0.5, 1).setScale(sc).setDepth((ct.y + 1) * TS);
        this.stumpSprites.set(ck, st);
      } else if (!isStump && this.stumpSprites.has(ck)) {
        this.stumpSprites.get(ck)!.destroy();
        this.stumpSprites.delete(ck);
      }
    }

    // 1d) Orchard trees (all 6 slots — R6B-P3-10: dormant blue-green tint & no ripe fruit/sparkles in Winter!)
    const orchardList = s.orchard ?? [];
    const orchardWinter = calendar(s.time.day).season === 3;
    this.map.orchardSpots.forEach(([ox, oy], idx) => {
      const slot = orchardList[idx];
      const existing = this.orchardSprites.get(idx);
      if (!slot) {
        if (existing) { existing.destroy(); this.orchardSprites.delete(idx); }
        const spk = this.orchardSparkles.get(idx);
        if (spk) { spk.destroy(); this.orchardSparkles.delete(idx); }
        return;
      }
      // Stage 0 = sapling, stage 1 = cultivated mature orchard tree, stage >= 2 = fruiting species tree (dormant in Winter)
      const grown = slot.stage >= 1;
      const fruiting = slot.stage >= 2 && !orchardWinter;
      const key = fruiting
        ? (this.hasTex(`tree_${slot.type}`) ? `tree_${slot.type}` : 'tree_sapling')
        : (this.hasTex('tree_sapling') ? 'tree_sapling' : 'bushFlower');
      const sc = fruiting ? INV_S : grown ? INV_S * 1.18 : INV_S * 0.78;
      const oyBase = (oy + 0.88) * TS;
      if (this.hasTex(key)) {
        let im = existing;
        if (!im) {
          im = addImg(this, ox * TS + 8, oyBase, key).setOrigin(0.5, 1).setScale(sc).setDepth((oy + 1) * TS);
          this.orchardSprites.set(idx, im);
        } else {
          if (texKeyOf(im) !== key) applyTex(this, im, key);
          im.setPosition(ox * TS + 8, oyBase).setScale(sc);
        }
        if (orchardWinter) im.setTint(0x9ec0d4);
        else im.clearTint();
      }
      if (fruiting && !this.orchardSparkles.has(idx)) {
        const spKey = this.ensureSparkleTex();
        this.orchardSparkles.set(idx, addImg(this, ox * TS + 11, oy * TS - 6, spKey).setScale(0.48).setDepth((oy + 1) * TS + 2));
      } else if (!fruiting && this.orchardSparkles.has(idx)) {
        this.orchardSparkles.get(idx)!.destroy();
        this.orchardSparkles.delete(idx);
      }
    });

    // 1e) Pasture grass (grass_0/1/2)
    for (const [k, im] of this.pastureSprites) {
      if (!s.ranch.pasture[k]) { im.destroy(); this.pastureSprites.delete(k); }
    }
    for (const [k, g] of Object.entries(s.ranch.pasture)) {
      const [gx, gy] = k.split(',').map(Number);
      const gk = `grass_${Math.min(2, g.stage)}`;
      const existing = this.pastureSprites.get(k);
      if (!existing && this.hasTex(gk)) {
        this.pastureSprites.set(k, addImg(this, gx * TS + 8, (gy + 1) * TS, gk).setOrigin(0.5, 1).setScale(INV_S).setDepth((gy + 1) * TS - 3));
      } else if (existing && this.hasTex(gk) && texKeyOf(existing) !== gk) {
        applyTex(this, existing, gk);
      }
    }

    // 1f) Coop nest eggs (centered inside straw nestSpots across Lv1-Lv3!), dirt patches & empty trough overlays
    for (const im of this.nestEggSprites) im.destroy();
    this.nestEggSprites = [];
    if (this.room === 'coop' && s.nest.length > 0) {
      const spots = this.map.coopLayout.nestSpots?.length ? this.map.coopLayout.nestSpots : this.map.coopLayout.nests;
      for (let i = 0; i < s.nest.length; i++) {
        const [nx, ny] = spots[i % spots.length];
        const e = s.nest[i];
        const ek = e.breed === 'golden' ? 'eggG' : `egg${e.grade}`;
        const key = this.hasTex(ek) ? ek : this.hasTex('eggC') ? 'eggC' : '';
        if (!key) continue;
        const layer = Math.floor(i / spots.length);
        const jitterX = layer > 0 ? ((layer % 2 === 1 ? -1 : 1) * 2.5) : 0;
        const jitterY = layer > 0 ? -1.5 : 0;
        this.nestEggSprites.push(
          addImg(this, nx * TS + jitterX, ny * TS + jitterY, key).setScale(0.18).setDepth(ny * TS + 10 + layer)
        );
      }
    }
    for (const im of this.dirtSprites) im.destroy();
    this.dirtSprites = [];
    for (const fx of this.dirtFxObjs) {
      this.tweens.killTweensOf(fx);
      fx.destroy();
    }
    this.dirtFxObjs = [];
    if (this.room === 'coop' && s.coop.clean < 90 && (this.hasTex('coop_dirt_0') || this.hasTex('dirt'))) {
      const nDirt = s.coop.clean < 45 ? 6 : s.coop.clean < 70 ? 4 : 2;
      const cf = this.map.areas.coopFloor;
      const spanX = Math.max(2, cf.x1 - cf.x0 - 1);
      const spanY = Math.max(2, cf.y1 - cf.y0);
      const fracSpots: Array<[number, number]> = [
        [0.18, 0.30], [0.78, 0.36], [0.46, 0.66], [0.24, 0.74],
        [0.74, 0.72], [0.52, 0.28],
      ];
      const troughSet = new Set(this.map.coopLayout.trough.map(([tx, ty]) => `${tx},${ty}`));
      for (let i = 0; i < nDirt; i++) {
        const [fx, fy] = fracSpots[i % fracSpots.length];
        let tx = Math.round(cf.x0 + 0.5 + fx * spanX);
        const ty = Math.round(cf.y0 + 0.3 + fy * spanY);
        if (troughSet.has(`${tx},${ty}`)) tx = tx + 1 <= cf.x1 ? tx + 1 : Math.max(cf.x0, tx - 1);
        const dx = tx * TS + 8;
        const dy = ty * TS + 9;
        const dirtTex = i % 2 === 1 && this.hasTex('coop_dirt_1')
          ? 'coop_dirt_1'
          : this.hasTex('coop_dirt_0')
            ? 'coop_dirt_0'
            : 'dirt';
        const dSrc = getFrameSize(this, dirtTex);
        const dScale = dSrc && dSrc.width ? 24 / dSrc.width : INV_S;
        this.dirtSprites.push(
          addImg(this, dx, dy, dirtTex).setScale(dScale).setAlpha(0.92).setDepth(-450)
        );
        // Soft painterly drifting dust motes when coop is noticeably dirty (< 55%) — blends with watercolor style
        if (s.coop.clean < 55 && i < 3) {
          const mote = this.add.circle(dx + (i - 1) * 2, dy - 4, 1.4, 0xc7a368, 0.42).setDepth(-440);
          this.tweens.add({
            targets: mote,
            y: dy - 12,
            x: dx + (i % 2 === 0 ? 3 : -3),
            alpha: 0,
            duration: 1800 + i * 260,
            repeat: -1,
            ease: 'Sine.easeOut',
          });
          this.dirtFxObjs.push(mote);
        }
      }
    }
    for (const im of this.troughEmptyOverlays) im.destroy();
    this.troughEmptyOverlays = [];
    if (this.room === 'coop' && s.coop.trough <= 0 && this.hasTex('deco423_trough_empty')) {
      const arts = this.map.coopLayout.troughArts?.length
        ? this.map.coopLayout.troughArts
        : [this.map.coopLayout.troughArt];
      for (const a of arts) {
        this.troughEmptyOverlays.push(
          addImg(this, a.x * TS, a.y * TS, 'deco423_trough_empty')
            .setOrigin(0, 0)
            .setDisplaySize(a.w * TS, a.h * TS)
            .setDepth((a.y + a.h) * TS - 2)
        );
      }
    }
    if (this.room === 'barn' && s.ranch.trough <= 0 && this.map.barnTroughArt) {
      const barnLv = this.map.lvl419?.barn ?? 1;
      const tArt = this.map.barnTroughArt;
      // R6A-P2-03 fix: derive Barn Lv2's 3 feed bays dynamically from this.map.barnTroughArt so ZONES419.barn2 troughs show empty cleanly
      const bays =
        barnLv >= 2
          ? [
              { x: tArt.x, y: tArt.y, w: tArt.w * 0.30, h: Math.max(0.32, tArt.h) },
              { x: tArt.x + tArt.w * 0.37, y: tArt.y, w: tArt.w * 0.28, h: Math.max(0.32, tArt.h) },
              { x: tArt.x + tArt.w * 0.72, y: tArt.y, w: tArt.w * 0.28, h: Math.max(0.32, tArt.h) },
            ]
          : [tArt];
      for (const bay of bays) {
        const ov = this.add
          .rectangle(bay.x * TS, bay.y * TS, bay.w * TS, bay.h * TS, 0x6b4628, 0.88)
          .setOrigin(0, 0)
          .setDepth(bay.y * TS + 4);
        this.troughEmptyOverlays.push(ov as unknown as Phaser.GameObjects.Image);
      }
    }

    this.syncMachineReadyOverlays(s);
    this.unlockField2IfNeeded(s);

    // 2) Chickens (with 3-stage chick scale, elder tint, sick icon, door-toggle relocation)
    const alive = aliveChickens(s);
    const cIds = new Set(alive.map(c => c.id));
    for (const [id, ent] of this.chickenSprites) {
      if (!cIds.has(id)) { ent.icon?.destroy(); ent.img.destroy(); ent.shadow.destroy(); this.chickenSprites.delete(id); }
    }
    for (const c of alive) {
      if (s.player.carrying === c.id) {
        const ent = this.chickenSprites.get(c.id);
        if (ent) { ent.icon?.setVisible(false); ent.img.setVisible(false); ent.shadow.setVisible(false); }
        continue;
      }
      const inOut = c.place === 'out' || s.coop.doorOpen;
      const show = (this.room === 'out' && inOut) || (this.room === 'coop' && c.place === 'coop' && !s.coop.doorOpen);
      const area = inOut ? this.map.areas.pasture : this.map.areas.coopFloor;
      const gs = growthStage(c);
      const base = c.stage === 'chick' ? `chick_${c.breed}` : c.sex === 'rooster' ? `roo_${c.breed}` : `hen_${c.breed}`;
      const finalBase = hasFrame(this, `${base}_0`) ? base : 'hen_native';
      const finalKey = hasFrame(this, `${finalBase}_0`) ? `${finalBase}_0` : '__WHITE';
      const cScale = INV_S * (gs === 'chick' ? 0.55 : gs === 'young' ? 0.78 : 1.0);
      let ent = this.chickenSprites.get(c.id);
      if (!ent) {
        let x = c.px ?? NaN;
        let y = c.py ?? NaN;
        if (!Number.isFinite(x) || !Number.isFinite(y) || this.isBlockedInArea(x, y, area)) {
          [x, y] = this.randIn(area);
          c.px = Math.round(x);
          c.py = Math.round(y);
        }
        const shadow = this.add.ellipse(x, y - 1, 9.5, 3.2, 0x241936, 0.28);
        const img = addImg(this, x, y, finalKey).setOrigin(0.5, 1).setScale(cScale);
        const [wx, wy] = Math.random() < 0.65 ? this.randIn(area) : [x, y];
        ent = { img, shadow, icon: null, iconKey: null, tx: wx, ty: wy, wait: Math.random() * 0.4, t: 0, base: finalBase };
        this.chickenSprites.set(c.id, ent);
      } else {
        const wasHidden = !ent.img.visible;
        ent.base = finalBase;
        applyTex(this, ent.img, finalKey);
        ent.img.setScale(cScale);
        // If chicken was just put down from carrying (or explicitly repositioned via c.px/c.py), place at exact drop spot!
        if (wasHidden && show && Number.isFinite(c.px) && Number.isFinite(c.py)) {
          const dtx = Math.floor(c.px! / TS);
          const dty = Math.floor((c.py! - 2) / TS);
          if (!isSolid(this.map, dtx, dty) && !isWater(this.map, dtx, dty)) {
            ent.img.setPosition(c.px!, c.py!);
            ent.shadow.setPosition(c.px!, c.py! - 1);
            const [wx, wy] = Math.random() < 0.65 ? this.randIn(area) : [c.px!, c.py!];
            ent.tx = wx;
            ent.ty = wy;
            ent.wait = Math.random() * 0.35;
          }
        } else if (wasHidden && show) {
          ent.wait = Math.min(ent.wait, Math.random() * 0.35);
          if (Math.hypot(ent.tx - ent.img.x, ent.ty - ent.img.y) <= 1 && Math.random() < 0.65) {
            const [wx, wy] = this.randIn(area);
            ent.tx = wx;
            ent.ty = wy;
          }
        }
        const curTx = Math.floor(ent.img.x / TS);
        const curTy = Math.floor((ent.img.y - 2) / TS);
        const curRoom = roomAt(this.map, curTx, curTy);
        const expectedRoom = inOut ? 'out' : 'coop';
        if (curRoom !== expectedRoom || isSolid(this.map, curTx, curTy) || isWater(this.map, curTx, curTy)) {
          const [rx, ry] = this.randIn(area);
          ent.img.setPosition(rx, ry);
          ent.shadow.setPosition(rx, ry - 1);
          ent.tx = rx;
          ent.ty = ry;
          c.px = Math.round(rx);
          c.py = Math.round(ry);
        }
      }
      if (c.stage === 'elder') ent.img.setTint(0xe8e0f0);
      else ent.img.clearTint();
      const wantCkIcon = c.sick ? 'sick' : null;
      if (ent.iconKey !== wantCkIcon) {
        ent.icon?.destroy();
        ent.icon = wantCkIcon && this.hasTex('sick') ? addImg(this, ent.img.x, ent.img.y - 16, 'sick').setScale(INV_S * 0.7) : null;
        ent.iconKey = wantCkIcon;
      }
      ent.img.setVisible(show).setDepth(ent.img.y);
      ent.shadow.setVisible(show).setDepth(ent.img.y - 1);
      ent.icon?.setVisible(show).setPosition(ent.img.x, ent.img.y - ent.img.displayHeight - 3).setDepth(ent.img.y + 1);
    }

    // 3) Barn animals (shared pasture beside barn, floating sick/milk/wool icons, elder tint)
    if (barnReady(s)) {
      const animals = aliveAnimals(s);
      const aIds = new Set(animals.map(a => a.id));
      for (const [id, ent] of this.animalSprites) {
        if (!aIds.has(id)) { ent.icon?.destroy(); ent.img.destroy(); ent.shadow.destroy(); this.animalSprites.delete(id); }
      }
      const area = s.ranch.doorOpen ? this.map.areas.pasture : this.map.areas.barnFloor;
      for (const a of animals) {
        const show = (this.room === 'barn' && !s.ranch.doorOpen) || (this.room === 'out' && s.ranch.doorOpen);
        const prefBase =
          a.stage === 'baby'
            ? `baby_${a.kind}`
            : a.kind === 'sheep' && !a.ready && a.woolDays < 1
              ? 'sheepS'
              : a.kind;
        const finalBase = hasFrame(this, `${prefBase}_0`) ? prefBase : a.kind;
        const finalKey = hasFrame(this, `${finalBase}_0`) ? `${finalBase}_0` : `${a.kind}_0`;
        const scale = a.stage === 'baby' ? 0.17 : a.kind === 'cow' ? 0.24 : 0.21;
        let ent = this.animalSprites.get(a.id);
        if (!ent) {
          const [x, y] = this.randIn(area);
          const shadow = this.add.ellipse(x, y - 1, 13.5, 4, 0x241936, 0.28);
          const img = addImg(this, x, y, finalKey).setOrigin(0.5, 1).setScale(scale);
          const [wx, wy] = Math.random() < 0.65 ? this.randIn(area) : [x, y];
          ent = { img, shadow, icon: null, iconKey: null, tx: wx, ty: wy, wait: Math.random() * 0.4, t: 0, base: finalBase };
          this.animalSprites.set(a.id, ent);
        } else {
          const wasHidden = !ent.img.visible;
          ent.base = finalBase;
          applyTex(this, ent.img, finalKey);
          ent.img.setScale(scale);
          if (this.isBlockedInArea(ent.img.x, ent.img.y, area)) {
            const [rx, ry] = this.randIn(area);
            ent.img.setPosition(rx, ry);
            ent.shadow.setPosition(rx, ry - 1);
            const [wx, wy] = Math.random() < 0.65 ? this.randIn(area) : [rx, ry];
            ent.tx = wx;
            ent.ty = wy;
            ent.wait = Math.random() * 0.35;
          } else if (wasHidden && show) {
            ent.wait = Math.min(ent.wait, Math.random() * 0.35);
            if (Math.hypot(ent.tx - ent.img.x, ent.ty - ent.img.y) <= 1.5 && Math.random() < 0.65) {
              const [wx, wy] = this.randIn(area);
              ent.tx = wx;
              ent.ty = wy;
            }
          }
        }
        if (a.stage === 'elder') ent.img.setTint(0xe8e0f0);
        else ent.img.clearTint();
        const want = a.sick ? 'sick' : a.ready ? (a.kind === 'cow' ? 'ri_milk' : 'ri_wool') : null;
        if (ent.iconKey !== want) {
          ent.icon?.destroy();
          ent.icon = want && this.hasTex(want) ? addImg(this, ent.img.x, ent.img.y - 30, want).setScale(want === 'sick' ? INV_S : INV_S * 0.28) : null;
          ent.iconKey = want;
        }
        ent.img.setVisible(show).setDepth(ent.img.y);
        ent.shadow.setVisible(show).setDepth(ent.img.y - 1);
        ent.icon?.setVisible(show).setPosition(ent.img.x, ent.img.y - ent.img.displayHeight - 4).setDepth(ent.img.y + 1);
      }
    }

    // 3b) Animated 3-frame wall levers (Coop Lv1-3 + Barn Lv1-2)
    const coopLv = this.map.lvl419?.coop ?? 1;
    const cl = this.map.coopLayout;
    const [clx, cly] = coopLv >= 2 && cl.sw ? cl.sw : [26.45, 49.65];
    const coopLeverDepth = (coopLv >= 3 ? 95 : coopLv >= 2 ? 93 : 50) * TS + 6;
    this.syncLever('coop', clx * TS, cly * TS, coopLeverDepth, !!s.coop.doorOpen, 'coop', 'coopDoor');

    const barnLv = this.map.lvl419?.barn ?? 1;
    const [blx, bly] = barnLv >= 2 ? [49.45, 91.55] : [68.25, 49.55];
    const barnLeverDepth = (barnLv >= 2 ? 91.55 : 49.55) * TS + 6;
    this.syncLever('barn', blx * TS, bly * TS, barnLeverDepth, !!s.ranch.doorOpen, 'barn', 'barnDoor');

    // 3c) House furniture, wall calendar & outdoor TV/deco/pet props
    this.furniture?.refresh(s, this.playerPos.x, this.playerPos.y, this.room);
    this.syncBikeSprites(s);
    this.syncPierBoat(s);
    this.ambiance?.refreshSigns(s, this.room);

    // 4) Forage items (filter !f.picked, use forage_${f.type} + shadow!)
    const activeForage = s.forage.filter(f => !f.picked);
    const fIds = new Set(activeForage.map(f => f.id));
    for (const [id, ent] of this.forageSprites) {
      if (!fIds.has(id)) { ent.img.destroy(); ent.shadow.destroy(); this.forageSprites.delete(id); }
    }
    for (const f of activeForage) {
      if (this.forageSprites.has(f.id)) continue;
      const spot = this.map.forageSpots[f.spot % this.map.forageSpots.length];
      if (!spot) continue;
      const key = this.hasTex(`forage_${f.type}`)
        ? `forage_${f.type}`
        : this.hasTex(`i_forage_${f.type}`)
          ? `i_forage_${f.type}`
          : this.hasTex('flowerPot') ? 'flowerPot' : '__WHITE';
      const fx = spot[0] * TS + 8;
      const fy = spot[1] * TS + 14;
      const shadow = this.add.ellipse(fx, fy - 1, 9, 3, 0x241936, 0.26).setDepth(fy - 1);
      const im = addImg(this, fx, fy, key).setOrigin(0.5, 1).setScale(INV_S).setDepth(fy);
      this.forageSprites.set(f.id, { img: im, shadow });
    }

    // 5) Beach dig spots (p_dig_spot width 9px, depth -600)
    const dSpots = digSpots(s, this.map.beachCells);
    const dKeys = new Set(dSpots.map(d => `${d.x},${d.y}`));
    for (const [k, im] of this.digSprites) {
      if (!dKeys.has(k)) { im.destroy(); this.digSprites.delete(k); }
    }
    for (const d of dSpots) {
      const k = `${d.x},${d.y}`;
      if (this.digSprites.has(k)) continue;
      const key = this.hasTex('p_dig_spot') ? 'p_dig_spot' : this.hasTex('shell') ? 'shell' : '__WHITE';
      const src = getFrameSize(this, key);
      const sc = 9 / Math.max(1, src?.width || 48);
      const im = addImg(this, d.x * TS + 8, d.y * TS + 12, key).setOrigin(0.5, 0.5).setScale(sc).setDepth(-600).setAlpha(0.92);
      this.digSprites.set(k, im);
    }

    this.spirits.sync(s);
    this.pets.sync(s);
  }

  /** Full-tile reach targetTile() matching v4.36 world.js:1174-1182 (fixes missed bed/furniture edges!). */
  targetTile(): WorldActionTarget {
    const fx = this.playerPos.faceX;
    const fy = this.playerPos.faceY;
    const feetX = this.playerPos.x;
    const feetY = this.playerPos.y - 3;
    const bodyY = this.playerPos.y - 10;
    let tx = Math.floor(feetX / TS) + fx;
    let ty = Math.floor(feetY / TS) + fy;
    if (!this.map.interact[`${tx},${ty}`]) {
      const btx = Math.floor(feetX / TS) + fx;
      const bty = Math.floor(bodyY / TS) + fy;
      if (this.map.interact[`${btx},${bty}`]) {
        tx = btx;
        ty = bty;
      }
    }
    const px = tx * TS + 8;
    const py = ty * TS + 8;
    const base: WorldActionTarget = { tx, ty, px, py, room: this.room, type: 'none' };
    const activeTool = this.hooks?.getActiveTool?.() ?? '';

    const npc = this.npcs.at(px, py) ?? this.npcs.at(feetX, feetY);
    if (npc) return { ...base, type: 'npc', id: npc.id };

    const wildId = this.spirits.wildAt(px, py) ?? this.spirits.wildAt(feetX, feetY);
    if (wildId !== null) return { ...base, type: 'wild', id: wildId };

    const rawObj = this.map.interact[`${tx},${ty}`];
    const sNow = this.hooks?.getState();
    const obj = rawObj?.type === 'festivalBooth' && (!sNow || !todayContestCategory(sNow)) ? undefined : rawObj;
    // Fixed objects (except pasture) win over following spirits, animals, and chickens standing nearby
    const objFirst = !!obj && obj.type !== 'pasture';

    // R6B-P3-07 fix: pier sailing interaction wins over following Berry spirits when standing at the pier
    if (obj?.type === 'pier') return { ...base, type: 'obj', obj };

    // v6.6.0 fix: never hijack work-tool actions to talk to a following spirit; with bare hands,
    // check ONLY the facing tile (not under feet) and let fixed objects win first. Direct tap/click
    // on a spirit sprite or the Spirit Squad HUD still opens its card anytime (even when angry!).
    const canTalkSpirit = (!activeTool || activeTool === 'hand') && !objFirst;
    if (canTalkSpirit) {
      const sp = this.spirits.at(px, py, this.room);
      if (sp) return { ...base, type: 'spirit', id: sp.id };
    }

    if (this.room === 'out') {
      const pk = this.pets.at(px, py, this.room) ?? this.pets.at(feetX, feetY, this.room);
      if (pk) return { ...base, type: 'pet', id: pk };
    }

    if (!objFirst) {
      let bestCk: { id: number; d: number } | null = null;
      for (const [cid, ent] of this.chickenSprites) {
        if (!ent.img.visible) continue;
        const d = Math.min(
          Math.hypot(ent.img.x - px, ent.img.y - 6 - py),
          Math.hypot(ent.img.x - feetX, ent.img.y - 6 - feetY)
        );
        if (d < 18 && (!bestCk || d < bestCk.d)) bestCk = { id: cid, d };
      }
      if (bestCk) return { ...base, type: 'chicken', id: bestCk.id };

      let bestAn: { id: string; d: number } | null = null;
      for (const [aid, ent] of this.animalSprites) {
        if (!ent.img.visible) continue;
        const d = Math.min(
          Math.hypot(ent.img.x - px, ent.img.y - 8 - py),
          Math.hypot(ent.img.x - feetX, ent.img.y - 8 - feetY)
        );
        if (d < 22 && (!bestAn || d < bestAn.d)) bestAn = { id: aid, d };
      }
      if (bestAn) return { ...base, type: 'animal', id: bestAn.id };
    }
    for (const [fid, ent] of this.forageSprites) {
      if (ent.img.visible && Math.hypot(ent.img.x - px, ent.img.y - 6 - py) < 16) {
        return { ...base, type: 'forage', forageId: fid };
      }
    }
    if (this.room === 'mine') {
      for (const r of this.mineRocks) {
        if (Math.hypot(r.img.x - px, r.img.y - 6 - py) < 16) {
          return { ...base, type: 'rock', rock: r.data };
        }
      }
    }
    if (activeTool === 'axe' && this.room === 'out') {
      for (const ct of this.map.chopTrees) {
        if (Math.abs(ct.x - tx) <= 1 && Math.abs(ct.y - ty) <= 1) {
          const ck = `${ct.x},${ct.y}`;
          if ((this.hooks?.getState()?.p43?.stumps?.[ck] ?? 0) <= 0) {
            return { ...base, tx: ct.x, ty: ct.y, type: 'tree', treeKey: ck };
          }
        }
      }
    }
    if (obj) return { ...base, type: 'obj', obj };

    // R6A-P3-13: inside shop rooms, allow talking across the counter when standing off-center or facing sideways along the counter aisle
    if (SHOP_ROOMS.has(this.room)) {
      const ptx = Math.floor(feetX / TS);
      const pty = Math.floor(feetY / TS);
      const isCounterObj = (o: InteractObj | undefined): o is InteractObj =>
        !!o && (o.type === 'counter' || o.type === 'npcCounter' || o.type === 'carpenter' || o.type === 'rancher');
      for (const ox of [0, -1, 1]) {
        const cx = ptx + ox;
        const cy = pty - 1;
        const cObj = this.map.interact[`${cx},${cy}`];
        if (isCounterObj(cObj)) {
          return { ...base, tx: cx, ty: cy, px: cx * TS + 8, py: cy * TS + 8, type: 'obj', obj: cObj };
        }
      }
    }

    if (this.room === 'out' && this.map.fieldTiles.has(`${tx},${ty}`)) {
      return { ...base, type: 'field' };
    }
    if (this.room === 'out' && this.digSprites.has(`${tx},${ty}`)) {
      return { ...base, type: 'dig' };
    }
    // Check 1..2 tiles ahead for water when using rod (16px and 26px)
    if (this.room === 'out') {
      const dists = activeTool === 'rod' ? [16, 26] : [16];
      for (const d of dists) {
        const wtx = Math.floor((this.playerPos.x + fx * d) / TS);
        const wty = Math.floor((this.playerPos.y - 4 + fy * d) / TS);
        if (isWater(this.map, wtx, wty)) {
          const wk = this.map.water[wty]?.[wtx];
          if (wk === 'pond' || wk === 'river' || wk === 'sea') {
            return { ...base, tx: wtx, ty: wty, type: 'water', waterKind: wk };
          }
        }
      }
    }
    return base;
  }

  override update(time: number, dms: number): void {
    if (!this.ready || !this.hooks) return;
    const s = this.hooks.getState();
    if (!s) return;
    const dt = Math.min(dms / 1000, 0.05);
    this.hooks.onUpdate(dt);
    if (this.warpCooldown > 0) this.warpCooldown = Math.max(0, this.warpCooldown - dt);

    const blocking = this.hooks.isBlockingUI();
    let dx = 0;
    let dy = 0;
    if (!blocking) {
      const dir = this.hooks.getDir();
      dx = dir.x;
      dy = dir.y;
    }

    const rawMag = Math.hypot(dx, dy);
    const mag = Math.min(1, rawMag);
    if (rawMag > 0.05) {
      dx /= rawMag;
      dy /= rawMag;
      this.playerPos.faceX = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
      this.playerPos.faceY = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
      if (Math.abs(dx) >= Math.abs(dy)) {
        this.playerPos.dir = 2;
        this.playerPos.flipX = dx < 0;
      } else {
        this.playerPos.dir = dy < 0 ? 1 : 0;
        this.playerPos.flipX = false;
      }

      // R6A-P3-11: bicycle base 2.20x (158.4 px/s) beats full-buff sprinting and stacks with active speed dish (+12%), never stacks with foot sprint
      const targetSprint = !this.ridingBike && this.hooks.isSprinting() ? 1 : 0;
      this.sprintBlend += (targetSprint - this.sprintBlend) * Math.min(1, dt * 8);
      const speedMult = this.ridingBike
        ? playerBikeSpeedMult(s)
        : (1 + this.sprintBlend * SPRINT_BOOST) * playerWalkSpeedMult(s, this.room);
      const step = BASE_SPEED * speedMult * mag * dt;

      const nx = this.playerPos.x + dx * step;
      const ny = this.playerPos.y + dy * step;
      if (!this.blocked(nx, ny)) {
        this.playerPos.x = nx;
        this.playerPos.y = ny;
        this.stuckTimer = 0;
      } else if (!this.blocked(nx, this.playerPos.y)) {
        this.playerPos.x = nx;
        this.stuckTimer = 0;
      } else if (!this.blocked(this.playerPos.x, ny)) {
        this.playerPos.y = ny;
        this.stuckTimer = 0;
      } else {
        // ±3px corner-slide around tile edges (v4.36 world.js:1008-1014)
        for (const off of [3, -3]) {
          if (Math.abs(dx) > Math.abs(dy) && !this.blocked(nx, this.playerPos.y + off)) {
            this.playerPos.y += off * dt * 12;
            break;
          }
          if (Math.abs(dy) > Math.abs(dx) && !this.blocked(this.playerPos.x + off, ny)) {
            this.playerPos.x += off * dt * 12;
            break;
          }
        }
        // Anti-stuck snap if somehow lodged inside a solid cell > 300ms (R6-A08-03: respects extraSolid, npcOnly, and out doors!)
        if (this.blocked(this.playerPos.x, this.playerPos.y)) {
          this.stuckTimer += dt;
          if (this.stuckTimer > 0.3) {
            const stx = Math.floor(this.playerPos.x / TS);
            const sty = Math.floor((this.playerPos.y - 2) / TS);
            let found: [number, number] | null = null;
            for (let rad = 1; rad <= 6 && !found; rad++) {
              for (let ody = -rad; ody <= rad && !found; ody++) {
                for (let odx = -rad; odx <= rad && !found; odx++) {
                  if (Math.abs(odx) !== rad && Math.abs(ody) !== rad) continue;
                  const cx = stx + odx;
                  const cy = sty + ody;
                  if (this.map.doors[`${cx},${cy}`]) continue;
                  if (!this.blocked(cx * TS + 8, cy * TS + 12)) found = [cx, cy];
                }
              }
            }
            const [wx, wy] = found ?? nearestWalkable(this.map, stx, sty, 8, this.extraSolid);
            this.playerPos.x = wx * TS + 8;
            this.playerPos.y = wy * TS + 12;
            this.stuckTimer = 0;
          }
        }
      }

      this.playerPos.anim += dt * (this.ridingBike ? 9.5 : 8.5 * speedMult);
      if (!this.ridingBike) {
        this.hooks.onFootstep(speedMult > 1.2);
        this.fx?.emitSprintDust(dt, this.playerPos.x, this.playerPos.y, speedMult > 1.2);
      }

      // v4.36 checkDoor(): probe 8px ahead when facing door + doorHold anti-spam!
      // P0 R5-A01-01 fix: mine ladderUp is on the NORTH wall (faceY < 0), so allow mine doors on faceY < 0!
      if (this.warpCooldown <= 0) {
        const probeY = this.playerPos.y - 2 + this.playerPos.faceY * 8;
        const ptx = Math.floor(this.playerPos.x / TS);
        const pty = Math.floor(probeY / TS);
        const curTx = Math.floor(this.playerPos.x / TS);
        const curTy = Math.floor((this.playerPos.y - 2) / TS);
        const dk = `${ptx},${pty}`;
        const curDk = `${curTx},${curTy}`;
        const facingDoor = this.room === 'out' || this.room === 'mine' ? this.playerPos.faceY < 0 : this.playerPos.faceY > 0;
        const door = facingDoor ? (this.map.doors[dk] ?? this.map.doors[curDk]) : undefined;
        if (door) {
          if (this.doorHold !== dk) {
            if (door.room === 'barn' && !barnReady(s)) {
              this.doorHold = dk;
              this.hooks.onSfx('error');
              this.hooks.onToast(t('p4.barn_locked'), 'bad');
            } else if (SHOP_ROOMS.has(door.room)) {
              const st = buildingStatus(s, door.room);
              if (!st.open) {
                this.doorHold = dk;
                const now = performance.now();
                if (now - this.lastDoorToastMs > 2200) {
                  this.lastDoorToastMs = now;
                  const wds = tList('weekday');
                  const hol = st.holiday ?? -1;
                  const holTxt = hol >= 0 ? t('npc_holiday_fmt', { wd: wds[hol] ?? '' }) : t('npc_shop_daily');
                  const msg = st.state === 'festival'
                    ? t('npc_festival_closed_hint')
                    : t('npc_closed_hint', {
                        open: `${String(st.openH ?? 9).padStart(2, '0')}:00`,
                        close: `${String(st.closeH ?? 17).padStart(2, '0')}:00`,
                        hol: holTxt,
                      });
                  this.hooks.onSfx('error');
                  this.hooks.onToast(msg, 'bad');
                }
              } else if (!this.npcs.isShopkeeperOnDuty(door.room)) {
                this.doorHold = dk;
                const now = performance.now();
                if (now - this.lastDoorToastMs > 2200) {
                  this.lastDoorToastMs = now;
                  this.hooks.onSfx('error');
                  this.hooks.onToast(this.shopWaitingToast(st.npcId), 'bad');
                }
              } else {
                this.hooks.onSfx('door');
                this.warpCooldown = 0.65;
                if (this.hooks.onDoorFade) {
                  this.teleporting = true;
                  this.hooks.onDoorFade(() => {
                    try { this.teleportTo(s, door.room, door.to[0], door.to[1]); } finally { this.teleporting = false; }
                  });
                } else {
                  this.teleportTo(s, door.room, door.to[0], door.to[1]);
                }
              }
            } else {
              this.hooks.onSfx('door');
              this.warpCooldown = 0.65;
              if (this.hooks.onDoorFade) {
                this.teleporting = true;
                this.hooks.onDoorFade(() => {
                  try { this.teleportTo(s, door.room, door.to[0], door.to[1]); } finally { this.teleporting = false; }
                });
              } else {
                this.teleportTo(s, door.room, door.to[0], door.to[1]);
              }
            }
          }
        } else {
          this.doorHold = null;
        }
        if (this.mineChest && Math.hypot(this.playerPos.x - this.mineChest.x, this.playerPos.y - this.mineChest.y) < 16) {
          this.claimMineChest();
        }
        if (this.mineLadderDown && Math.hypot(this.playerPos.x - this.mineLadderDown.x, this.playerPos.y - this.mineLadderDown.y) < 11) {
          if (this.mineFloor >= BALANCE.MINE_MAX_FLOOR) {
            this.hooks.onToast(t('mine_bottom'), 'bad');
            this.warpCooldown = 1.0;
          } else {
            this.hooks.onMineLadderDown(this.mineFloor + 1);
            this.playerPos.x = 51 * TS + 8;
            this.playerPos.y = 45 * TS + 12;
            this.warpCooldown = 0.8;
          }
        }
      }
    } else {
      this.sprintBlend = Math.max(0, this.sprintBlend - dt * 10);
      this.playerPos.anim = 0;
      this.doorHold = null;
      this.fx?.emitSprintDust(dt, this.playerPos.x, this.playerPos.y, false);
    }

    // Closing-time shop auto-evict (v4.36 world.js:1113-1127)
    if (SHOP_ROOMS.has(this.room) && this.warpCooldown <= 0) {
      const st = buildingStatus(s, this.room);
      if (!st.open) {
        const exitDoor = Object.values(this.map.doors).find(d => d.room === 'out' && roomAt(this.map, d.to[0], d.to[1]) === 'out');
        const shopDoor = Object.entries(this.map.doors).find(([, d]) => d.room === this.room);
        if (shopDoor) {
          const [dx2, dy2] = shopDoor[0].split(',').map(Number);
          const signTitle = t(`signs.${this.room}.title`);
          const bName = t(`bld.${this.room}`);
          const label = signTitle !== `signs.${this.room}.title` ? signTitle : bName !== `bld.${this.room}` ? bName : this.room;
          const openStr = `${String(st.openH ?? 9).padStart(2, '0')}:00`;
          const closeStr = `${String(st.closeH ?? 17).padStart(2, '0')}:00`;
          if (st.state === 'festival') {
            this.hooks.onToast(t('npc_festival_closed_hint'), 'bad');
          } else if (st.state === 'holiday') {
            const wds = tList('weekday');
            const hol = st.holiday ?? -1;
            const holTxt = hol >= 0 ? t('npc_holiday_fmt', { wd: wds[hol] ?? '' }) : t('npc_shop_daily');
            this.hooks.onToast(`${label} · ${t('npc_closed_hint', { open: openStr, close: closeStr, hol: holTxt })}`, 'bad');
          } else {
            this.hooks.onToast(t('door_closing', { building: label, open: openStr, close: closeStr }), 'bad');
          }
          this.teleportTo(s, 'out', dx2, dy2 + 1);
        } else if (exitDoor) {
          this.teleportTo(s, 'out', exitDoor.to[0], exitDoor.to[1]);
        }
      }
    }

    // Commands (whistle / throw / cycle)
    const cmd = this.hooks.consumeCmd();
    if (cmd === 'whistle') this.spirits.whistle(this.playerPos.x, this.playerPos.y, this.room);
    else if (cmd === 'throw') {
      if (!this.ridingBike && !s.player.carrying && !s.player.carryingPet) {
        this.spirits.throwTo(
          s, this.playerPos.x, this.playerPos.y,
          this.playerPos.x + this.playerPos.faceX * 64,
          this.playerPos.y + this.playerPos.faceY * 64,
          this.room
        );
      }
    } else if (cmd === 'cycle') {
      this.spirits.cycleType(s);
      this.hooks.onCycleSpirit();
    }

    // Action button (R6-A08-02 fix: resolve interactive target FIRST so parked bike never hijacks doors/NPCs/crops!)
    if (!blocking && this.hooks.consumeAction()) {
      if (this.room === 'mine' && this.mineChest && Math.hypot(this.playerPos.x - this.mineChest.x, this.playerPos.y - this.mineChest.y) < 26) {
        this.claimMineChest();
      } else {
      const tgt = this.targetTile();
      const nearBike =
        this.room === 'out' &&
        !this.ridingBike &&
        this.parkedBikeSprite.visible &&
        Math.hypot(this.playerPos.x - this.parkedBikeSprite.x, this.playerPos.y - this.parkedBikeSprite.y) < 18;
      if (nearBike && tgt.type === 'none') {
        this.toggleBike();
      } else {
        this.hooks.onInteract(tgt);
      }
      }
    }

    // Animated morning water spray around owned sprinkler (R6-A03-02)
    if (this.room === 'out' && s.p42.owned.sprinkler && this.fx) {
      const [spx, spy] = getSprinklerTile(s);
      const minOfDay = ((s.time.min % 1440) + 1440) % 1440;
      this.fx.emitSprinklerSpray(dt, spx * TS, spy * TS, minOfDay < 10 * 60);
    }

    // Gentle rising 16-bit steam puffs above Maprang's outdoor tom-yum soup pot (38, 17)
    if (this.soupSteam.length) {
      const showSteam = this.room === 'out';
      for (let i = 0; i < this.soupSteam.length; i++) {
        const puff = this.soupSteam[i];
        if (!showSteam) {
          puff.setVisible(false);
          continue;
        }
        const phase = ((time * 0.00055 + i / this.soupSteam.length) % 1);
        const px = 38 * TS + 8 + Math.sin(phase * Math.PI * 2 + i) * 2.2;
        const py = 17 * TS - 1 - phase * 11;
        const a = Math.sin(phase * Math.PI) * 0.62;
        puff.setPosition(Math.round(px), Math.round(py)).setAlpha(a).setVisible(true);
      }
    }

    // Save position in state in-place (pos423 compatibility, zero per-frame object allocation!)
    const rxPos = Math.round(this.playerPos.x);
    const ryPos = Math.round(this.playerPos.y);
    if (s.player.pos423) {
      s.player.pos423.room = this.room;
      s.player.pos423.x = rxPos;
      s.player.pos423.y = ryPos;
      s.player.pos423.day = s.time.day;
    } else {
      s.player.pos423 = { room: this.room, x: rxPos, y: ryPos, day: s.time.day };
    }

    // Periodically check room upgrades (e.g. carpenter finishes job during play)
    if (time - this.lastLevelCheckMs > 1000) {
      this.lastLevelCheckMs = time;
      const curLv = roomLevels(s);
      if (
        this.map.lvl419 &&
        (curLv.coop !== this.map.lvl419.coop || curLv.barn !== this.map.lvl419.barn || curLv.house !== this.map.lvl419.house)
      ) {
        this.syncRoomLevels(s);
      }
    }

    // Update player & bike visuals (exact v4.36 scale + idle pose + pw_ 4-frame walk + raised-arm carry pose + bike bob)
    const g = s.player.gender === 'm' ? 'm' : 'f';
    const pMul = this.roomPlayerScale();
    const pScale = PLAYER_BASE_SCALE * pMul;
    const dirName = this.playerPos.dir === 1 ? 'back' : this.playerPos.dir === 2 ? 'side' : 'front';
    const moving = mag > 0.05;
    const cc = carriedChicken(s);
    const cp = carriedPet(s);
    const pwIdle = `pw_p_${g}_${this.playerPos.dir}_0`;
    const standIdle = `p_${g}_${this.playerPos.dir}_0`;
    const hasPw = this.hasTex(pwIdle);
    const carryFrameIdx = moving ? Math.floor(this.playerPos.anim) % WALK_FRAMES : 0;
    const carryPoseKey = `p_${g}_carry_${this.playerPos.dir}_${carryFrameIdx}`;
    let pk: string;
    if ((cc || cp) && this.hasTex(carryPoseKey)) {
      pk = carryPoseKey;
    } else if (!moving && this.hasTex(standIdle)) {
      pk = standIdle;
    } else if (hasPw) {
      const f = moving ? Math.floor(this.playerPos.anim * 0.75) % 4 : 0;
      pk = `pw_p_${g}_${this.playerPos.dir}_${f}`;
    } else {
      const f = moving ? 1 + (Math.floor(this.playerPos.anim) % Math.max(1, WALK_FRAMES - 1)) : 0;
      pk = `p_${g}_${this.playerPos.dir}_${f}`;
    }
    applyTex(this, this.playerSprite, pk);

    const breath = Math.sin(time / 520);
    const sx = moving ? pScale : pScale * (1 - breath * 0.006);
    const sy = moving ? pScale : pScale * (1 + breath * 0.008);
    const rideTexKey = `ride_${g}_${dirName}_${moving ? Math.floor(this.playerPos.anim) % 4 : 0}`;
    const showRider = this.ridingBike && this.room === 'out' && this.hasTex(rideTexKey);

    if (showRider) {
      this.playerSprite.setVisible(false);
      applyTex(this, this.rideSprite, rideTexKey);
      const rSrc = getFrameSize(this, rideTexKey);
      const rScale = rSrc && rSrc.height ? (30 * pMul) / rSrc.height : 0.34 * pMul;
      const bob = moving ? Math.abs(Math.sin(time / 95)) * 0.6 : 0;
      this.rideSprite
        .setVisible(true)
        .setPosition(this.playerPos.x, this.playerPos.y - bob)
        .setScale(rScale)
        .setFlipX(this.playerPos.dir === 2 && this.playerPos.flipX)
        .setDepth(this.playerPos.y);
      this.playerShadow
        .setPosition(this.playerPos.x, this.playerPos.y - 1)
        .setScale(1.25 * pMul, 1.0 * pMul)
        .setDepth(this.playerPos.y - 1);
    } else {
      this.rideSprite.setVisible(false);
      this.playerSprite
        .setVisible(true)
        .setPosition(this.playerPos.x, this.playerPos.y)
        .setScale(sx, sy)
        .setFlipX(this.playerPos.flipX)
        .setDepth(this.playerPos.y);
      if (this.fx.busyUntil <= time) this.playerSprite.setAngle(0);
      this.playerShadow
        .setPosition(this.playerPos.x, this.playerPos.y - 1)
        .setScale(pMul, pMul)
        .setDepth(this.playerPos.y - 1);
    }

    // Carried chicken or pet perched cleanly between raised cupped hands (Harvest Moon style)
    if (cc) {
      const cb = cc.stage === 'chick' ? `chick_${cc.breed}` : cc.sex === 'rooster' ? `roo_${cc.breed}` : `hen_${cc.breed}`;
      const ck = this.hasTex(`${cb}_0`) ? `${cb}_0` : 'hen_native_0';
      applyTex(this, this.carrySprite, ck);
      const carryBob = moving ? Math.abs(Math.sin(this.playerPos.anim * 1.4)) * 1.0 : Math.sin(time / 480) * 0.35;
      const hostH = showRider ? this.rideSprite.displayHeight : 96 * pScale;
      const headTopY = this.playerPos.y - hostH * 0.90 - carryBob;
      const carryShiftX = this.playerPos.dir === 2 ? (this.playerPos.flipX ? -0.6 : 0.6) * pMul : -1.0 * pMul;
      this.carrySprite
        .setVisible(true)
        .setOrigin(0.5, 1)
        .setPosition(this.playerPos.x + carryShiftX, headTopY)
        .setScale(INV_S * pMul * (cc.stage === 'chick' ? 0.55 : 0.82))
        .setFlipX(this.playerPos.dir === 2 ? this.playerPos.flipX : false)
        .setDepth(this.playerPos.y + 2);
    } else if (cp) {
      const petKey = this.hasTex(`pet_${cp}_carry`)
        ? `pet_${cp}_carry`
        : this.hasTex(`pet_${cp}_sit`)
          ? `pet_${cp}_sit`
          : `critter_${cp}`;
      applyTex(this, this.carrySprite, petKey);
      const pSrc = getFrameSize(this, petKey);
      const pTargetH = (cp === 'dog' ? 15.5 : 13.5) * pMul;
      const cScale = pSrc && pSrc.height ? pTargetH / pSrc.height : 0.14 * pMul;
      const carryBob = moving ? Math.abs(Math.sin(this.playerPos.anim * 1.4)) * 1.0 : Math.sin(time / 480) * 0.35;
      const hostH = showRider ? this.rideSprite.displayHeight : 96 * pScale;
      const headTopY = this.playerPos.y - hostH * 0.88 - carryBob;
      const carryShiftX = this.playerPos.dir === 2 ? (this.playerPos.flipX ? -0.5 : 0.5) * pMul : 0;
      this.carrySprite
        .setVisible(true)
        .setOrigin(0.5, 1)
        .setPosition(this.playerPos.x + carryShiftX, headTopY)
        .setScale(cScale)
        .setFlipX(this.playerPos.dir === 2 ? this.playerPos.flipX : false)
        .setDepth(this.playerPos.y + 2);
    } else {
      this.carrySprite.setVisible(false);
    }

    // Tile cursor visible ONLY outdoors on fieldTiles when holding hoe/can/seed (Green = valid, Red = blocked)
    const activeTool = this.hooks.getActiveTool?.() ?? '';
    const needFieldCursor = !blocking && this.room === 'out' && (activeTool === 'hoe' || activeTool === 'can' || activeTool === 'seed');
    const placingSprinkler = !blocking && this.room === 'out' && !!this.hooks.isSprinklerMoveMode?.();
    const tgtTx = Math.floor(this.playerPos.x / TS) + this.playerPos.faceX;
    const tgtTy = Math.floor((this.playerPos.y - 3) / TS) + this.playerPos.faceY;
    const showCursor = needFieldCursor && !placingSprinkler && this.map.fieldTiles.has(`${tgtTx},${tgtTy}`);
    if (showCursor) {
      const f = getField(s, tgtTx, tgtTy);
      const canUse =
        activeTool === 'hoe'
          ? !f || !!f.crop?.wilted
          : activeTool === 'can'
            ? !!(f && !f.watered && !f.crop?.wilted)
            : !!(f && !f.crop);
      const col = canUse ? 0x48c966 : 0xe05248;
      if (this.lastTargetMarkerCol !== col) {
        this.lastTargetMarkerCol = col;
        this.targetMarker.setStrokeStyle(1.1, col, 0.92).setFillStyle(col, 0.20);
      }
      this.targetMarker.setPosition(tgtTx * TS, tgtTy * TS).setVisible(true);
    } else if (this.targetMarker.visible) {
      this.targetMarker.setVisible(false);
    }

    // Arrange Mode flashing gold selection box OR Outdoor Free Sprinkler Placement Ghost (dirty-guarded!)
    const arr = this.hooks.getArrangeState?.();
    if (arr?.active && this.room === 'house') {
      this.arrangeBox.clear();
      this.arrangeBoxDrawn = true;
      const selSp = this.furniture.getSprite(arr.selected);
      if (selSp && selSp.visible) {
        const alpha = 0.55 + Math.abs(Math.sin(time / 220)) * 0.45;
        this.arrangeBox.lineStyle(1.4, 0xffd24a, alpha);
        this.arrangeBox.strokeRect(
          selSp.x - selSp.displayWidth / 2 - 2,
          selSp.y - selSp.displayHeight - 2,
          selSp.displayWidth + 4,
          selSp.displayHeight + 4
        );
      }
      this.sprinklerGhost?.setVisible(false);
    } else if (placingSprinkler) {
      this.arrangeBox.clear();
      this.arrangeBoxDrawn = true;
      const [curSx, curSy] = getSprinklerTile(s);
      const valid = canPlaceSprinklerAt(this.map, s, tgtTx, tgtTy, [Math.floor(curSx), Math.floor(curSy)]);
      const col = valid ? 0x48c966 : 0xe05248;
      this.arrangeBox.fillStyle(col, 0.24);
      this.arrangeBox.fillRect(tgtTx * TS + 1, tgtTy * TS + 1, TS - 2, TS - 2);
      this.arrangeBox.lineStyle(1.4, col, 0.95);
      this.arrangeBox.strokeRect(tgtTx * TS + 0.5, tgtTy * TS + 0.5, TS - 1, TS - 1);
      if (!this.sprinklerGhost && hasFrame(this, 'p_sprinkler')) {
        const src = getFrameSize(this, 'p_sprinkler');
        const sc = src && src.width > 0 ? (0.9 * TS) / src.width : INV_S;
        this.sprinklerGhost = addImg(this, 0, 0, 'p_sprinkler').setOrigin(0.5, 1).setScale(sc).setAlpha(0.8);
      }
      if (this.sprinklerGhost) {
        this.sprinklerGhost
          .setVisible(true)
          .setPosition((tgtTx + 0.5) * TS, (tgtTy + 0.9) * TS)
          .setDepth((tgtTy + 1) * TS + 50)
          .setTint(valid ? 0xffffff : 0xff8a80);
      }
    } else {
      if (this.arrangeBoxDrawn) {
        this.arrangeBox.clear();
        this.arrangeBoxDrawn = false;
      }
      if (this.sprinklerGhost?.visible) this.sprinklerGhost.setVisible(false);
    }

    // Update world entities & wandering critters
    this.npcs.update(dt, s, time);
    this.updateChickens(dt, s);
    this.updateAnimals(dt, s);
    this.spirits.update(dt, s, this.playerPos.x, this.playerPos.y, this.playerPos.faceX, this.playerPos.faceY);
    const nearSp = this.hasCallableSpiritNearby();
    if (nearSp !== this.lastNearCallableSpirit) {
      this.lastNearCallableSpirit = nearSp;
      this.hooks.onNearCallableSpiritChange?.(nearSp);
    }
    this.pets.update(dt, this.room, cp);
    this.resolvePlayerSeparation(dt);
    this.interiors.updateIncubator(s, this.room, time);
    this.bell.update(s, time);
    this.fx.updateFishingVisual(dt, this.playerPos.x, this.playerPos.y, { x: this.playerPos.faceX, y: this.playerPos.faceY });
    this.fx.emitStoveSteam(dt, 6 * TS + 4, 105 * TS - 2, this.room === 'house');
    this.ambiance.update(dt, time, s, this.room, this.playerPos.x, this.playerPos.y, '', r => this.npcs.isShopkeeperOnDuty(r));

    // Room-clamped camera follow (or wide-view in Arrange Mode!)
    this.updateCamera();

    // Overlay ambient tint & weather
    this.overlay?.setLighting(s.time.min, this.room === 'out', s.weather.today, Math.floor((s.time.day - 1) / 28) % 4, this.room === 'mine');

    // v6.6.0: automatic cozy floating label above nearest orchard tree within proximity
    this.updateOrchardLabel(s, blocking);

    if (this.dirty) {
      this.dirty = false;
      this.refreshWorld(s);
    }
  }

  /** Cozy floating label above the nearest orchard plot when walking near or inside the orchard (dirty-guarded, 0 GC). */
  private updateOrchardLabel(s: GameState, blocking: boolean): void {
    if (!this.orchardTagBg || !this.orchardTagText) return;
    if (this.room !== 'out' || blocking) {
      if (this.lastOrchardTagKey !== '') {
        this.lastOrchardTagKey = '';
        this.orchardTagBg.setVisible(false);
        this.orchardTagText.setVisible(false);
      }
      return;
    }
    const px = this.playerPos.x;
    const py = this.playerPos.y - 4;
    let bestIdx = -1;
    let bestDist = 36;
    for (let i = 0; i < this.map.orchardSpots.length; i++) {
      const [ox, oy] = this.map.orchardSpots[i];
      const cx = (ox + 0.5) * TS;
      const cy = (oy + 0.5) * TS;
      const d = Math.hypot(px - cx, py - cy);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) {
      if (this.lastOrchardTagKey !== '') {
        this.lastOrchardTagKey = '';
        this.orchardTagBg.setVisible(false);
        this.orchardTagText.setVisible(false);
      }
      return;
    }

    const [ox, oy] = this.map.orchardSpots[bestIdx];
    const slot = s.orchard[bestIdx];
    const season = calendar(s.time.day).season;
    let label = '';
    let accentColor = 0x7b532f;
    let fillColor = 0xfdf6e3;
    if (!slot) {
      label = t('orchard_tag_empty');
      accentColor = 0x8b6b48;
    } else {
      const treeName = t(`orchard_trees.${slot.type}`);
      const def = ORCHARD_TREES[slot.type];
      if (season === 3) {
        label = `${treeName} (${t('orchard_tag_winter')})`;
        accentColor = 0x5c7c99;
        fillColor = 0xf2f7fc;
      } else if (slot.stage >= 2) {
        label = `${treeName} - ${t('orchard_tag_ready')}`;
        accentColor = 0x4f8a2b;
        fillColor = 0xf7fde8;
      } else {
        const daysLeft = Math.max(1, (slot.stage === 0 ? def.growDays : def.fruitDays) - slot.age);
        label = `${treeName} (${t('orchard_tag_days', { n: daysLeft })})`;
      }
    }

    const tagKey = `${bestIdx}|${label}|${isThai() ? 'th' : 'en'}`;
    if (tagKey !== this.lastOrchardTagKey) {
      this.lastOrchardTagKey = tagKey;
      const cx = (ox + 0.5) * TS;
      const yOffset = slot ? (slot.stage === 0 ? 18 : 28) : 13;
      const cy = oy * TS - yOffset;
      this.orchardTagText.setText(label).setPosition(cx, cy).setVisible(true);
      const tw = this.orchardTagText.displayWidth;
      const th = this.orchardTagText.displayHeight;
      const padX = 4;
      const padY = 2.2;
      const w = Math.max(24, tw + padX * 2);
      const h = Math.max(9, th + padY * 2);
      this.orchardTagBg.clear();
      this.orchardTagBg.fillStyle(0x2d1b0e, 0.22);
      this.orchardTagBg.fillRoundedRect(cx - w / 2 + 0.6, cy - h / 2 + 0.9, w, h, 3);
      this.orchardTagBg.fillStyle(fillColor, 0.96);
      this.orchardTagBg.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 3);
      this.orchardTagBg.lineStyle(0.85, accentColor, 0.95);
      this.orchardTagBg.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 3);
      this.orchardTagBg.setVisible(true);
    }
  }

  getAnimalPos(aid: string): { x: number; y: number } | null {
    const ent = this.animalSprites.get(aid);
    return ent && ent.img.visible ? { x: ent.img.x, y: ent.img.y } : null;
  }

  getChickenPos(cid: number): { x: number; y: number } | null {
    const ent = this.chickenSprites.get(cid);
    return ent && ent.img.visible ? { x: ent.img.x, y: ent.img.y } : null;
  }

  /** Soft separation preventing the player from standing on top of NPCs, spirits, or livestock (zero-alloc!). */
  private resolvePlayerSeparation(dt: number): void {
    if (this.teleporting || this.warpCooldown > 0.25) return;
    const px = this.playerPos.x;
    const py = this.playerPos.y;
    let pushX = 0;
    let pushY = 0;
    const accum = (bx: number, by: number, r: number) => {
      const dx = px - bx;
      const dy = py - by;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        const d = Math.sqrt(d2);
        const nx = d > 0.1 ? dx / d : 0;
        const ny = d > 0.1 ? dy / d : 1;
        const overlap = r - d;
        pushX += nx * overlap;
        pushY += ny * overlap;
      }
    };
    const npcs = this.npcs.list;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (n.hidden || !n.img.visible) continue;
      if (roomAt(this.map, Math.floor(n.img.x / TS), Math.floor((n.img.y - 2) / TS)) !== this.room) continue;
      accum(n.img.x, n.img.y, 11.5);
    }
    for (const e of this.spirits.ents.values()) {
      if (e.mode === 'fly' || !e.img.visible) continue;
      if (roomAt(this.map, Math.floor(e.img.x / TS), Math.floor((e.img.y - 2) / TS)) !== this.room) continue;
      accum(e.img.x, e.img.y, 10.5);
    }
    if (this.room === 'out') {
      const wilds = this.spirits.getWildPositions();
      for (let i = 0; i < wilds.length; i++) {
        accum(wilds[i].x, wilds[i].y, 11);
      }
    }
    for (const ent of this.animalSprites.values()) {
      if (!ent.img.visible) continue;
      accum(ent.img.x, ent.img.y, 13.5);
    }
    if (pushX !== 0 || pushY !== 0) {
      const step = Math.min(1, dt * 8);
      const tx = px + pushX * step;
      const ty = py + pushY * step;
      let moved = false;
      if (!this.blocked(tx, ty)) {
        this.playerPos.x = tx;
        this.playerPos.y = ty;
        moved = true;
      } else if (!this.blocked(tx, py)) {
        this.playerPos.x = tx;
        moved = true;
      } else if (!this.blocked(px, ty)) {
        this.playerPos.y = ty;
        moved = true;
      }
      if (moved) {
        if (this.rideSprite.visible) {
          this.rideSprite.setPosition(this.playerPos.x, this.rideSprite.y + (this.playerPos.y - py)).setDepth(this.playerPos.y);
        } else {
          this.playerSprite.setPosition(this.playerPos.x, this.playerPos.y).setDepth(this.playerPos.y);
        }
        this.playerShadow.setPosition(this.playerPos.x, this.playerPos.y - 1).setDepth(this.playerPos.y - 1);
      }
    }
  }

  private updateChickens(dt: number, s: GameState): void {
    if (!this.chickenSprites.size) return;
    const byId = this.chickenByIdScratch;
    byId.clear();
    for (let i = 0; i < s.chickens.length; i++) {
      byId.set(s.chickens[i].id, s.chickens[i]);
    }
    const visibleList = this.chickenVisScratch;
    visibleList.length = 0;
    for (const [cid, ent] of this.chickenSprites) {
      if (!ent.img.visible) continue;
      const c = byId.get(cid);
      if (!c) continue;
      const area = c.place === 'out' || s.coop.doorOpen ? this.map.areas.pasture : this.map.areas.coopFloor;
      visibleList.push({ ent, area });
      const curTx = Math.floor(ent.img.x / TS);
      const curTy = Math.floor((ent.img.y - 2) / TS);
      const curRoom = roomAt(this.map, curTx, curTy);
      const expectedRoom = c.place === 'out' || s.coop.doorOpen ? 'out' : 'coop';
      if (curRoom !== expectedRoom || isSolid(this.map, curTx, curTy) || isWater(this.map, curTx, curTy)) {
        const [rx, ry] = this.randIn(area);
        ent.img.setPosition(rx, ry);
        ent.shadow.setPosition(rx, ry - 1);
        ent.tx = rx;
        ent.ty = ry;
      }
      // Phase 5 (v6.0.0) Micro-Delights: hungry/curious chickens trot toward player holding feed;
      // non-native outdoor chickens hurry under coop eaves during rain/storm
      const holdingFeed = this.hooks?.getActiveTool?.() === 'feed' && expectedRoom === this.room;
      if (holdingFeed) {
        const pdx = this.playerPos.x - ent.img.x;
        const pdy = this.playerPos.y - ent.img.y;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist > 15 && pdist < 76) {
          ent.tx = this.playerPos.x - (pdx / pdist) * 14;
          ent.ty = this.playerPos.y - (pdy / pdist) * 14;
          ent.wait = 0.25;
        }
      } else if (expectedRoom === 'out' && (s.weather.today === 'rain' || s.weather.today === 'storm') && c.breed !== 'native') {
        const shelterX = 13 * TS + 8;
        const shelterY = 6 * TS + 12;
        if (Math.hypot(shelterX - ent.img.x, shelterY - ent.img.y) > 22) {
          ent.tx = shelterX + ((cid % 3) - 1) * 7;
          ent.ty = shelterY;
          ent.wait = 0.4;
        }
      }
      ent.wait -= dt;
      const dx = ent.tx - ent.img.x;
      const dy = ent.ty - ent.img.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        const speed = holdingFeed ? 30 : 20;
        const step = Math.min(speed * dt, dist);
        const vx = (dx / dist) * step;
        const vy = (dy / dist) * step;
        const ntx = Math.floor((ent.img.x + vx) / TS);
        const nty = Math.floor((ent.img.y + vy - 2) / TS);
        if (!isSolid(this.map, ntx, nty) && !isWater(this.map, ntx, nty) && roomAt(this.map, ntx, nty) === expectedRoom) {
          ent.img.x += vx;
          ent.img.y += vy;
          if (Math.abs(dx) > 3.5) ent.img.flipX = dx < 0;
          ent.t += dt * (holdingFeed ? 9 : 6);
        } else {
          ent.tx = ent.img.x;
          ent.ty = ent.img.y;
          ent.wait = 0.4;
          ent.t = 0;
        }
      } else if (ent.wait <= 0) {
        const [nx, ny] = this.randIn(area);
        ent.tx = nx;
        ent.ty = ny;
        ent.wait = 1.0 + Math.random() * 2.2;
      } else {
        ent.t = 0;
      }
      const tk = `${ent.base}_${Math.floor(ent.t) % 2}`;
      applyTex(this, ent.img, tk);
    }
    // Gentle crop brush sway when the player walks past planted field tiles (zero per-frame alloc)
    if (this.room === 'out' && this.cropSprites.size > 0) {
      const px = this.playerPos.x;
      const py = this.playerPos.y;
      for (const sp of this.cropSprites.values()) {
        const cdx = sp.x - px;
        const cdy = sp.y - py;
        const d2 = cdx * cdx + cdy * cdy;
        if (d2 < 324) {
          const target = cdx >= 0 ? 8.5 : -8.5;
          sp.angle += (target - sp.angle) * Math.min(1, dt * 14);
        } else if (Math.abs(sp.angle) > 0.15) {
          sp.angle *= Math.max(0, 1 - dt * 8);
        } else if (sp.angle !== 0) {
          sp.angle = 0;
        }
      }
    }
    // Gentle anti-jitter pairwise separation so chickens don't stack on top of each other
    for (let i = 0; i < visibleList.length; i++) {
      for (let j = i + 1; j < visibleList.length; j++) {
        const a = visibleList[i].ent;
        const b = visibleList[j].ent;
        const dx = b.img.x - a.img.x;
        const dy = b.img.y - a.img.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 144) {
          const d = Math.sqrt(d2);
          const nx = d > 0.1 ? dx / d : 1;
          const ny = d > 0.1 ? dy / d : 0;
          const push = (12 - d) * Math.min(1, dt * 3.2) * 0.5;
          if (!this.isBlockedInArea(a.img.x - nx * push, a.img.y - ny * push, visibleList[i].area)) {
            a.img.x -= nx * push;
            a.img.y -= ny * push;
          }
          if (!this.isBlockedInArea(b.img.x + nx * push, b.img.y + ny * push, visibleList[j].area)) {
            b.img.x += nx * push;
            b.img.y += ny * push;
          }
        }
      }
    }
    // Sync state coords, depth, shadow, and icon AFTER separation (zero 1-frame lag)
    for (const [cid, ent] of this.chickenSprites) {
      if (!ent.img.visible) continue;
      const c = byId.get(cid);
      if (!c) continue;
      c.px = Math.round(ent.img.x);
      c.py = Math.round(ent.img.y);
      ent.img.setDepth(ent.img.y);
      ent.shadow.setPosition(ent.img.x, ent.img.y - 1).setDepth(ent.img.y - 1);
      ent.icon?.setPosition(ent.img.x, ent.img.y - ent.img.displayHeight - 3).setDepth(ent.img.y + 1);
    }
  }

  private updateAnimals(dt: number, s: GameState): void {
    if (!this.animalSprites.size) return;
    const area = s.ranch.doorOpen ? this.map.areas.pasture : this.map.areas.barnFloor;
    const hasCowWalk4 = this.hasTex('cow_walk_0');
    const visibleList = this.animalVisScratch;
    visibleList.length = 0;
    for (const ent of this.animalSprites.values()) {
      if (!ent.img.visible) continue;
      visibleList.push(ent);
      if (this.isBlockedInArea(ent.img.x, ent.img.y, area)) {
        const [rx, ry] = this.randIn(area);
        ent.img.setPosition(rx, ry);
        ent.shadow.setPosition(rx, ry - 1);
        ent.tx = rx;
        ent.ty = ry;
      }
      const dx = ent.tx - ent.img.x;
      const dy = ent.ty - ent.img.y;
      const dist = Math.hypot(dx, dy);
      const isAdultCow = ent.base === 'cow';
      const useCowWalk4 = isAdultCow && hasCowWalk4;
      let moving = false;
      if (dist > 2.2) {
        const moveSpeed = isAdultCow ? 14.5 : 15.5;
        const step = Math.min(moveSpeed * dt, dist);
        const vx = (dx / dist) * step;
        const vy = (dy / dist) * step;
        if (!this.isBlockedInArea(ent.img.x + vx, ent.img.y + vy, area)) {
          ent.img.x += vx;
          ent.img.y += vy;
          moving = true;
          // v6.6.0 anti-jitter deadzone: never flip left/right on tiny horizontal wobble
          if (Math.abs(dx) > 4.5) ent.img.flipX = dx < 0;
          ent.t += dt * (useCowWalk4 ? 4.2 : 3.4);
        } else {
          ent.tx = ent.img.x;
          ent.ty = ent.img.y;
          ent.wait = 0.6 + Math.random() * 0.9;
          ent.graze = Math.random() < 0.35;
        }
      } else {
        ent.wait -= dt;
        if (ent.wait <= 0) {
          const [nx, ny] = this.randIn(area);
          ent.tx = nx;
          ent.ty = ny;
          ent.wait = 0.9 + Math.random() * 1.5;
          ent.graze = Math.random() < 0.35;
        }
      }
      const tk = moving
        ? useCowWalk4
          ? `cow_walk_${Math.floor(ent.t) % 4}`
          : `${ent.base}_${Math.floor(ent.t) % 2}`
        : ent.graze && ent.wait > 0.35 && this.hasTex(`${ent.base}_graze`)
          ? `${ent.base}_graze`
          : `${ent.base}_0`;
      applyTex(this, ent.img, tk);
      ent.img.setOrigin(0.5, 1);
    }
    // Gentle anti-jitter pairwise separation so cows & sheep part smoothly without vibrating
    for (let i = 0; i < visibleList.length; i++) {
      for (let j = i + 1; j < visibleList.length; j++) {
        const a = visibleList[i];
        const b = visibleList[j];
        const dx = b.img.x - a.img.x;
        const dy = b.img.y - a.img.y;
        const d = Math.hypot(dx, dy);
        if (d < 22) {
          const nx = d > 0.1 ? dx / d : 1;
          const ny = d > 0.1 ? dy / d : 0;
          const push = (22 - d) * Math.min(1, dt * 3.2) * 0.45;
          if (!this.isBlockedInArea(a.img.x - nx * push, a.img.y - ny * push, area)) {
            a.img.x -= nx * push;
            a.img.y -= ny * push;
          }
          if (!this.isBlockedInArea(b.img.x + nx * push, b.img.y + ny * push, area)) {
            b.img.x += nx * push;
            b.img.y += ny * push;
          }
        }
      }
    }
    // Sync depth, shadow, and icon AFTER separation (zero 1-frame lag)
    for (let i = 0; i < visibleList.length; i++) {
      const ent = visibleList[i];
      ent.img.setDepth(ent.img.y);
      ent.shadow.setPosition(ent.img.x, ent.img.y - 1).setDepth(ent.img.y - 1);
      ent.icon?.setPosition(ent.img.x, ent.img.y - ent.img.displayHeight - 4).setDepth(ent.img.y + 1);
    }
  }

  getVisualTelemetry() {
    const s = this.hooks?.getState() ?? null;
    const ptx = Math.floor(this.playerPos.x / TS);
    const pty = Math.floor((this.playerPos.y - 2) / TS);
    const slice = this.interiors?.getCounterSliceInfo(this.room) ?? null;
    const soilSet = new Set<string>();
    const cropSet = new Set<string>();
    for (const im of this.fieldSprites.values()) soilSet.add(texKeyOf(im));
    for (const im of this.cropSprites.values()) cropSet.add(texKeyOf(im));
    const rockTexSet = new Set<string>();
    for (const r of this.mineRocks) rockTexSet.add(texKeyOf(r.img));
    return {
      activeToolAnim: this.fx?.getToolTelemetry() ?? { active: false, tex: '', lastKind: '', count: 0, fxCount: 0 },
      fishingVis: this.fx?.getFishingTelemetry() ?? { active: false, phase: 'idle', hasBobber: false, hasAlert: false },
      counterAudit: {
        room: this.room,
        slice,
        player: {
          x: Math.round(this.playerPos.x * 10) / 10,
          y: Math.round(this.playerPos.y * 10) / 10,
          depth: Math.round(this.playerSprite.depth * 10) / 10,
          inNpcOnly: !!this.map?.npcOnly[pty]?.[ptx],
        },
        npcs: this.npcs.list
          .filter(n => !n.hidden && roomAt(this.map, Math.floor(n.img.x / TS), Math.floor((n.img.y - 2) / TS)) === this.room)
          .map(n => ({
            id: n.id,
            x: Math.round(n.img.x * 10) / 10,
            y: Math.round(n.img.y * 10) / 10,
            depth: Math.round(n.img.depth * 10) / 10,
            displayH: Math.round(n.img.displayHeight * 10) / 10,
            tex: texKeyOf(n.img),
            atWork: this.npcs.atWork(n.id),
          })),
      },
      mineAudit: {
        floor: this.mineFloor,
        rockCount: this.mineRocks.length,
        rockTextures: [...rockTexSet],
        liftVisible: !!this.mineLiftProp?.visible,
        ladderDownVisible: !!this.mineLadderDown?.visible,
      },
      fieldAudit: {
        soilTextures: [...soilSet],
        cropTextures: [...cropSet],
        orchardCount: this.orchardSprites.size,
        pastureCount: this.pastureSprites.size,
      },
      houseAudit: {
        furnitureIds: s ? this.furniture.getHouseInteractIds(s) : [],
        arrangeActive: this.arrangeWideCam,
      },
      signsCount: this.ambiance?.getSignsCount() ?? 0,
      hasDoorHold: this.doorHold !== null,
      stumpCount: this.stumpSprites.size,
    };
  }

  getDebugSnapshot() {
    const rm = this.map?.rooms[this.room];
    const cam = this.cameras.main;
    return {
      room: this.room,
      zoom: cam.zoom,
      playerTex: this.ridingBike && this.rideSprite.visible ? texKeyOf(this.rideSprite) : texKeyOf(this.playerSprite),
      playerVisible: this.playerSprite.visible,
      playerScreenH: (this.ridingBike && this.rideSprite.visible ? this.rideSprite.displayHeight : this.playerSprite.displayHeight) * cam.zoom,
      playerPos: { x: Math.round(this.playerPos.x * 10) / 10, y: Math.round(this.playerPos.y * 10) / 10 },
      shadowPos: { x: Math.round(this.playerShadow.x * 10) / 10, y: Math.round(this.playerShadow.y * 10) / 10 },
      riderTex: texKeyOf(this.rideSprite),
      riderVisible: this.rideSprite.visible,
      parkedBikeVisible: this.parkedBikeSprite.visible,
      targetMarkerVisible: this.targetMarker.visible,
      coopLeverVisible: !!this.coopLever?.sprite.visible,
      coopLeverTex: this.coopLever ? texKeyOf(this.coopLever.sprite) : '',
      barnLeverVisible: !!this.barnLever?.sprite.visible,
      barnLeverTex: this.barnLever ? texKeyOf(this.barnLever.sprite) : '',
      furnitureVisibleCount: this.furniture?.visibleFurnitureCount ?? 0,
      calendarVisible: this.furniture?.calendarVisible ?? false,
      fieldTilesCount: this.map?.fieldTiles.size ?? 0,
      roomLevels: this.map?.lvl419 ?? null,
      roomRect: rm ?? null,
      counterSlices: this.interiors?.getCounterSliceEntries() ?? [],
      npcSprites: this.npcs.list.map(n => ({
        id: n.id,
        tex: texKeyOf(n.img),
        visible: n.img.visible,
        hidden: n.hidden,
        room: roomAt(this.map, Math.floor(n.img.x / TS), Math.floor((n.img.y - 2) / TS)),
        atWork: this.npcs.atWork(n.id),
      })),
      chickens: [...this.chickenSprites.entries()].map(([id, e]) => ({ id, x: Math.round(e.img.x), y: Math.round(e.img.y), visible: e.img.visible })),
      animals: [...this.animalSprites.entries()].map(([id, e]) => ({ id, x: Math.round(e.img.x), y: Math.round(e.img.y), visible: e.img.visible })),
    };
  }
}
