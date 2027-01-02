/* Live Interactive 4-Lane Thai Village Chicken Race Scene (v6.6.0).
 * - Decoupled Phaser Scene: sleeps World + Overlay while racing (0 World CPU/GPU cost).
 * - Zero extra image assets: reuses already-loaded world_entities chicken & NPC sprites (~0 MB extra RAM).
 * - Horizontal 4-lane Thai village track with cheering villagers behind bamboo fence, festive bunting,
 *   tailwind gusts, mud puddles, pre-allocated dust/spark particle pools, single-button Golden-Zone
 *   Timing Cheer (Turbo Dash on Gold, zero penalty on miss), finish ribbon snap, podium ceremony,
 *   and mid-race forfeit guard on Esc/Exit. */
import Phaser from 'phaser';
import {
  RACE_TIERS,
  applyRaceCheerBoost,
  buildRaceTrackGimmicks,
  evaluateRaceCheer,
  raceFinish,
  raceGimmickSpeedMult,
  type BreedId,
  type GameState,
  type RaceTrackGimmick,
} from '../../core';
import { addImg, applyTex, hasFrame } from '../../assets';
import { isThai, t } from '../../i18n';

export interface ChickenRaceInitData {
  cid: number;
  tierIdx: number;
  youSpd: number;
  aiSpds: number[];
  getState: () => GameState | null;
  onFinish: (place: number, money: number) => void;
  onExit: (reopenMenu?: boolean) => void;
  onSfx: (name: string) => void;
  onToast: (msg: string, kind?: '' | 'good' | 'bad', icon?: string) => void;
}

interface RacerEntry {
  lane: number;
  isYou: boolean;
  name: string;
  breed: BreedId;
  sex: 'hen' | 'rooster';
  spriteBase: string;
  baseSpd: number;
  progress: number; // 0..100
  boost: number;
  boostTimer: number;
  turboActive: boolean;
  animT: number;
  finishOrder: number;
  finishTime: number;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  nameBg: Phaser.GameObjects.Graphics;
  nameTxt: Phaser.GameObjects.Text;
  rankTxt: Phaser.GameObjects.Text;
  turboHalo: Phaser.GameObjects.Ellipse;
}

interface ParticleDot {
  obj: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface SpectatorEnt {
  sprite: Phaser.GameObjects.Image;
  baseY: number;
  phase: number;
  hop: number;
}

const RIVAL_POOL: ReadonlyArray<{ breed: BreedId; sex: 'hen' | 'rooster'; th: string; en: string }> = [
  { breed: 'native',  sex: 'rooster', th: 'เจ้าลมกรด',  en: 'Gale' },
  { breed: 'golden',  sex: 'hen',     th: 'น้องทองกวาว', en: 'Goldie' },
  { breed: 'leghorn', sex: 'hen',     th: 'พี่สายฟ้า',  en: 'Bolt' },
  { breed: 'rir',     sex: 'rooster', th: 'เจ้าแดงเดือด', en: 'Blaze' },
  { breed: 'silkie',  sex: 'hen',     th: 'เจ้าปุยเมฆ',  en: 'Cloud' },
];

const CROWD_NPCS = ['pha', 'cook', 'vet', 'smith', 'rancher', 'carpenter'] as const;
const FONT_UI = '"Prompt", "Kanit", sans-serif';

export class ChickenRaceScene extends Phaser.Scene {
  private initData!: ChickenRaceInitData;
  private phase: 'countdown' | 'racing' | 'podium' = 'countdown';
  private pausedForExit = false;
  private raceElapsed = 0;
  private countdownTimer = 1.65;
  private ribbonSnapped = false;
  private ribbonSnapT = 0;
  private finishCommitted = false;

  // Golden-zone timing cheer state
  private gaugePos = 0.15;
  private gaugeDir = 1;
  private cheerCooldown = 0;
  private cheerFlashTimer = 0;
  private cheerFlashGolden = false;

  // Layout geometry (recomputed on resize)
  private W = 1280;
  private H = 800;
  private trackLeft = 140;
  private trackRight = 1140;
  private trackTop = 180;
  private trackBottom = 560;
  private laneH = 95;
  private gaugeX = 200;
  private gaugeY = 660;
  private gaugeW = 420;
  private gaugeH = 26;

  // Scene display objects
  private bgGfx!: Phaser.GameObjects.Graphics;
  private dynamicGfx!: Phaser.GameObjects.Graphics;
  private buntingGfx!: Phaser.GameObjects.Graphics;
  private gaugeGfx!: Phaser.GameObjects.Graphics;
  private spectators: SpectatorEnt[] = [];
  private racers: RacerEntry[] = [];
  private gimmicks: RaceTrackGimmick[] = [];
  private dustPool: ParticleDot[] = [];
  private sparkPool: ParticleDot[] = [];
  private confettiPool: ParticleDot[] = [];
  private dustEmitAccum = 0;

  // Text & HUD objects
  private headerTitle!: Phaser.GameObjects.Text;
  private headerSub!: Phaser.GameObjects.Text;
  private countdownTxt!: Phaser.GameObjects.Text;
  private calloutTxt!: Phaser.GameObjects.Text;
  private calloutTimer = 0;
  private cheerBtnBg!: Phaser.GameObjects.Graphics;
  private cheerBtnTxt!: Phaser.GameObjects.Text;
  private cheerBtnZone!: Phaser.GameObjects.Zone;
  private exitBtnBg!: Phaser.GameObjects.Graphics;
  private exitBtnTxt!: Phaser.GameObjects.Text;
  private exitBtnZone!: Phaser.GameObjects.Zone;
  private gaugeHintTxt!: Phaser.GameObjects.Text;

  // Overlays (Forfeit Confirm & Podium)
  private confirmContainer: Phaser.GameObjects.Container | null = null;
  private podiumContainer: Phaser.GameObjects.Container | null = null;
  private podiumSprites: Phaser.GameObjects.Image[] = [];

  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private resultPlace = 1;
  private resultMoney = 0;

  constructor() {
    super({ key: 'ChickenRaceScene', active: false });
  }

  init(data: ChickenRaceInitData): void {
    this.initData = data;
    this.phase = 'countdown';
    this.pausedForExit = false;
    this.raceElapsed = 0;
    this.countdownTimer = 1.65;
    this.ribbonSnapped = false;
    this.ribbonSnapT = 0;
    this.finishCommitted = false;
    this.gaugePos = 0.12;
    this.gaugeDir = 1;
    this.cheerCooldown = 0;
    this.cheerFlashTimer = 0;
    this.calloutTimer = 0;
    this.dustEmitAccum = 0;
    this.racers = [];
    this.spectators = [];
    this.dustPool = [];
    this.sparkPool = [];
    this.confettiPool = [];
    this.podiumSprites = [];
    this.confirmContainer = null;
    this.podiumContainer = null;
    this.gimmicks = buildRaceTrackGimmicks(data.tierIdx);
  }

  create(): void {
    this.W = this.scale.width || window.innerWidth;
    this.H = this.scale.height || window.innerHeight;
    this.cameras.main.setBackgroundColor('#d8ecc2');

    this.bgGfx = this.add.graphics().setDepth(10);
    this.buntingGfx = this.add.graphics().setDepth(18);
    this.dynamicGfx = this.add.graphics().setDepth(35);
    this.gaugeGfx = this.add.graphics().setDepth(120);

    // Pre-allocated dust, golden spark, and confetti pools (0 GC per frame!)
    for (let i = 0; i < 18; i++) {
      this.dustPool.push({
        obj: this.add.circle(0, 0, 4, 0xe8d7b6, 0).setDepth(52).setVisible(false),
        vx: 0, vy: 0, life: 0, maxLife: 0.45, active: false,
      });
    }
    for (let i = 0; i < 18; i++) {
      this.sparkPool.push({
        obj: this.add.circle(0, 0, 3.5, 0xffd54f, 0).setDepth(68).setVisible(false),
        vx: 0, vy: 0, life: 0, maxLife: 0.5, active: false,
      });
    }
    const confColors = [0xff7043, 0xffca28, 0x66bb6a, 0x42a5f5, 0xf48fb1, 0xfff8e1];
    for (let i = 0; i < 24; i++) {
      this.confettiPool.push({
        obj: this.add.circle(0, 0, 4, confColors[i % confColors.length], 0).setDepth(215).setVisible(false),
        vx: 0, vy: 0, life: 0, maxLife: 1.5, active: false,
      });
    }

    this.buildSpectators();
    this.buildRacers();
    this.buildHud();
    this.layoutAll();

    // Tapping anywhere on the track triggers Cheer while racing (mobile-friendly!)
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.phase !== 'racing' || this.pausedForExit) return;
      // Ignore top-right exit button zone
      if (ptr.y < 64 && ptr.x > this.W - 150) return;
      this.tryCheer();
    });

    // Keyboard controls: Space/Enter -> Cheer; Escape -> Forfeit guard (or exit podium)
    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.scene.isActive('ChickenRaceScene')) return;
      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (this.phase === 'podium') {
          this.initData.onExit(false);
        } else if (this.pausedForExit) {
          this.hideForfeitConfirm();
        } else {
          this.showForfeitConfirm();
        }
        return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (this.phase === 'racing' && !this.pausedForExit) {
          this.tryCheer();
        }
      }
    };
    window.addEventListener('keydown', this.keyHandler, { capture: true });

    this.resizeHandler = () => {
      if (!this.scene.isActive('ChickenRaceScene')) return;
      const iw = window.innerWidth;
      const ih = window.innerHeight;
      if (this.scale && (this.scale.width !== iw || this.scale.height !== ih)) {
        this.scale.resize(iw, ih);
      }
      this.W = this.scale.width || iw;
      this.H = this.scale.height || ih;
      this.layoutAll();
    };
    this.scale.on('resize', this.resizeHandler);
    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('orientationchange', this.resizeHandler);

    this.events.once('shutdown', () => {
      if (this.keyHandler) {
        window.removeEventListener('keydown', this.keyHandler, { capture: true });
        this.keyHandler = null;
      }
      if (this.resizeHandler) {
        this.scale.off('resize', this.resizeHandler);
        window.removeEventListener('resize', this.resizeHandler);
        window.removeEventListener('orientationchange', this.resizeHandler);
        this.resizeHandler = null;
      }
    });

    this.initData.onSfx('bell');
  }

  private buildSpectators(): void {
    for (let i = 0; i < CROWD_NPCS.length; i++) {
      const id = CROWD_NPCS[i];
      const key = hasFrame(this, `p_${id}_0_0`) ? `p_${id}_0_0` : 'p_pha_0_0';
      const spr = addImg(this, 0, 0, key).setOrigin(0.5, 1).setDepth(22);
      this.spectators.push({ sprite: spr, baseY: 0, phase: i * 1.15, hop: 0 });
    }
  }

  private buildRacers(): void {
    const s = this.initData.getState();
    const playerCk = s?.chickens.find(x => x.id === this.initData.cid);
    const pBreed: BreedId = playerCk?.breed ?? 'native';
    const pSex: 'hen' | 'rooster' = playerCk?.sex === 'rooster' ? 'rooster' : 'hen';
    const pName = playerCk?.name ?? (isThai() ? 'ไก่ของคุณ' : 'Your Chicken');

    const pickSpriteBase = (breed: BreedId, sex: 'hen' | 'rooster'): string => {
      const base = sex === 'rooster' ? `roo_${breed}` : `hen_${breed}`;
      return hasFrame(this, `${base}_0`) ? base : 'hen_native';
    };

    const rivals = RIVAL_POOL.filter(r => r.breed !== pBreed).slice(0, 3);
    while (rivals.length < 3) rivals.push(RIVAL_POOL[rivals.length % RIVAL_POOL.length]);

    const entries: Array<{
      isYou: boolean;
      name: string;
      breed: BreedId;
      sex: 'hen' | 'rooster';
      spd: number;
    }> = [
      { isYou: true, name: pName, breed: pBreed, sex: pSex, spd: this.initData.youSpd },
      ...rivals.map((r, idx) => ({
        isYou: false,
        name: isThai() ? r.th : r.en,
        breed: r.breed,
        sex: r.sex,
        spd: this.initData.aiSpds[idx] ?? 13,
      })),
    ];

    for (let lane = 0; lane < entries.length; lane++) {
      const e = entries[lane];
      const spriteBase = pickSpriteBase(e.breed, e.sex);
      const shadow = this.add.ellipse(0, 0, 34, 11, 0x3b2615, 0.30).setDepth(45 + lane * 4);
      const turboHalo = this.add.ellipse(0, 0, 44, 18, 0xffd54f, 0).setDepth(46 + lane * 4);
      const sprite = addImg(this, 0, 0, `${spriteBase}_0`).setOrigin(0.5, 1).setDepth(48 + lane * 4);
      const nameBg = this.add.graphics().setDepth(80);
      const nameTxt = this.add
        .text(0, 0, e.isYou ? `${e.name}` : e.name, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: e.isYou ? 'bold' : 'normal',
          color: e.isYou ? '#5c3100' : '#4a3520',
        })
        .setOrigin(0, 0.5)
        .setDepth(81);
      const rankTxt = this.add
        .text(0, 0, `#${lane + 1}`, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          fontStyle: 'bold',
          color: e.isYou ? '#fff8e1' : '#5e442c',
        })
        .setOrigin(0.5, 0.5)
        .setDepth(82);

      this.racers.push({
        lane,
        isYou: e.isYou,
        name: e.name,
        breed: e.breed,
        sex: e.sex,
        spriteBase,
        baseSpd: e.spd,
        progress: 0,
        boost: 0,
        boostTimer: 0,
        turboActive: false,
        animT: lane * 0.4,
        finishOrder: 0,
        finishTime: 0,
        sprite,
        shadow,
        nameBg,
        nameTxt,
        rankTxt,
        turboHalo,
      });
    }
  }

  private buildHud(): void {
    const tier = RACE_TIERS[this.initData.tierIdx] ?? RACE_TIERS[0];
    const cupKey = `race_cup_${tier.id}`;
    const cupTitle = t(cupKey) !== cupKey ? t(cupKey) : tier.id.toUpperCase();

    this.headerTitle = this.add
      .text(0, 0, `${t('race_scene_title')} - ${cupTitle}`, {
        fontFamily: FONT_UI,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#4a2c10',
        stroke: '#fff8e6',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(130);

    this.headerSub = this.add
      .text(0, 0, t('race_scene_hint'), {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#6b4a26',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(130);

    this.exitBtnBg = this.add.graphics().setDepth(132);
    this.exitBtnTxt = this.add
      .text(0, 0, t('race_exit_btn'), {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fff8eb',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(133);
    this.exitBtnZone = this.add
      .zone(0, 0, 92, 34)
      .setDepth(134)
      .setInteractive({ useHandCursor: true });
    this.exitBtnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      if (this.phase === 'podium') this.initData.onExit(false);
      else this.showForfeitConfirm();
    });

    this.countdownTxt = this.add
      .text(0, 0, '3', {
        fontFamily: FONT_UI,
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#fff7d6',
        stroke: '#7c3f0c',
        strokeThickness: 10,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(160);

    this.calloutTxt = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffeb3b',
        stroke: '#6d3100',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(155)
      .setVisible(false);

    this.gaugeHintTxt = this.add
      .text(0, 0, t('race_gauge_label'), {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#5a3918',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(125);

    this.cheerBtnBg = this.add.graphics().setDepth(124);
    this.cheerBtnTxt = this.add
      .text(0, 0, t('race_cheer_btn'), {
        fontFamily: FONT_UI,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#4e2700',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(125);
    this.cheerBtnZone = this.add
      .zone(0, 0, 170, 52)
      .setDepth(126)
      .setInteractive({ useHandCursor: true });
    this.cheerBtnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      if (this.phase === 'racing' && !this.pausedForExit) this.tryCheer();
    });
  }

  private layoutAll(): void {
    const W = this.W;
    const H = this.H;
    const compact = W < 620 || H < 460;
    const portrait = H > W;

    const headerH = compact ? 54 : 68;
    const crowdH = compact ? (portrait ? 78 : 54) : 96;
    const bottomH = compact ? (portrait ? 128 : 88) : 118;

    this.trackTop = headerH + crowdH;
    this.trackBottom = Math.max(this.trackTop + 168, H - bottomH);
    this.laneH = (this.trackBottom - this.trackTop) / 4;

    const leftPad = compact ? 10 : Math.min(130, Math.round(W * 0.1));
    const rightPad = compact ? 24 : Math.min(84, Math.round(W * 0.065));
    this.trackLeft = leftPad + (compact ? 102 : 108);
    this.trackRight = Math.max(this.trackLeft + 160, W - rightPad);

    // Header positioning
    this.headerTitle.setFontSize(compact ? 15 : 21).setPosition(W * 0.5 - (compact ? 26 : 0), compact ? 19 : 24);
    this.headerSub.setFontSize(compact ? 11 : 13).setPosition(W * 0.5 - (compact ? 26 : 0), compact ? 38 : 47);

    const exW = compact ? 74 : 92;
    const exH = compact ? 28 : 34;
    const exX = W - exW / 2 - (compact ? 10 : 18);
    const exY = compact ? 24 : 30;
    this.exitBtnBg.clear();
    this.exitBtnBg.fillStyle(0x6d3f1d, 0.96);
    this.exitBtnBg.fillRoundedRect(exX - exW / 2, exY - exH / 2, exW, exH, 8);
    this.exitBtnBg.lineStyle(2, 0xf2d19b, 0.9);
    this.exitBtnBg.strokeRoundedRect(exX - exW / 2, exY - exH / 2, exW, exH, 8);
    this.exitBtnTxt.setFontSize(compact ? 12 : 14).setPosition(exX, exY);
    this.exitBtnZone.setPosition(exX, exY).setSize(exW, exH);

    // Spectators along bamboo fence behind trackTop
    const fenceY = this.trackTop - (compact ? 8 : 14);
    const crowdSpan = Math.max(200, W - 80);
    const npcScale = compact ? 0.42 : 0.62;
    for (let i = 0; i < this.spectators.length; i++) {
      const sp = this.spectators[i];
      const frac = (i + 0.5) / this.spectators.length;
      sp.baseY = fenceY - 2;
      sp.sprite.setPosition(40 + frac * crowdSpan, sp.baseY).setScale(npcScale);
    }

    // Bottom Cheer bar geometry
    const btnW = compact ? (portrait ? Math.min(240, W - 40) : 138) : 184;
    const btnH = compact ? (portrait ? 44 : 42) : 52;
    if (portrait) {
      this.gaugeW = Math.min(320, W - 44);
      this.gaugeH = 22;
      this.gaugeX = (W - this.gaugeW) / 2;
      this.gaugeY = this.trackBottom + 30;
      const btnX = W / 2;
      const btnY = this.gaugeY + this.gaugeH + 34;
      this.positionCheerButton(btnX, btnY, btnW, btnH, compact);
      this.gaugeHintTxt.setPosition(W / 2, this.gaugeY - 14);
    } else {
      const totalW = Math.min(W - 40, compact ? 560 : 690);
      this.gaugeW = Math.max(180, totalW - btnW - 22);
      this.gaugeH = compact ? 22 : 28;
      const startX = (W - (this.gaugeW + btnW + 20)) / 2;
      this.gaugeX = startX;
      this.gaugeY = this.trackBottom + (H - this.trackBottom) * 0.5 - this.gaugeH * 0.5 + 8;
      const btnX = this.gaugeX + this.gaugeW + 20 + btnW / 2;
      const btnY = this.gaugeY + this.gaugeH / 2;
      this.positionCheerButton(btnX, btnY, btnW, btnH, compact);
      this.gaugeHintTxt.setPosition(this.gaugeX + this.gaugeW / 2, this.gaugeY - 15);
    }

    this.countdownTxt.setPosition(W / 2, (this.trackTop + this.trackBottom) / 2);

    this.drawStaticBackground();
    this.syncRacerVisuals(0);
    this.drawCheerGauge();
    if (this.confirmContainer) {
      this.hideForfeitConfirm();
      this.showForfeitConfirm();
    }
    if (this.phase === 'podium' && this.podiumContainer) {
      this.showPodiumOverlay();
    }
  }

  private positionCheerButton(cx: number, cy: number, w: number, h: number, compact: boolean): void {
    this.cheerBtnBg.clear();
    this.cheerBtnBg.fillStyle(0x7a4208, 0.35);
    this.cheerBtnBg.fillRoundedRect(cx - w / 2, cy - h / 2 + 3, w, h, 12);
    this.cheerBtnBg.fillStyle(0xffca28, 1);
    this.cheerBtnBg.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 12);
    this.cheerBtnBg.fillStyle(0xffe082, 0.7);
    this.cheerBtnBg.fillRoundedRect(cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h * 0.44, 9);
    this.cheerBtnBg.lineStyle(2.5, 0x6b3a08, 1);
    this.cheerBtnBg.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 12);
    this.cheerBtnTxt.setFontSize(compact ? 14 : 17).setPosition(cx, cy);
    this.cheerBtnZone.setPosition(cx, cy).setSize(w, h);
  }

  private drawStaticBackground(): void {
    const g = this.bgGfx;
    const W = this.W;
    const H = this.H;
    g.clear();

    // Warm Thai morning sky & sunny rolling village pasture
    g.fillStyle(0xcfe9f7, 1);
    g.fillRect(0, 0, W, this.trackTop * 0.62);
    g.fillStyle(0xb5dc88, 1);
    g.fillRect(0, this.trackTop * 0.56, W, this.trackTop * 0.46);
    g.fillStyle(0x9bc96b, 1);
    g.fillEllipse(W * 0.2, this.trackTop * 0.65, W * 0.55, 58);
    g.fillEllipse(W * 0.8, this.trackTop * 0.68, W * 0.52, 54);

    // Bottom cozy wooden control deck
    g.fillStyle(0xf6ecd3, 1);
    g.fillRect(0, this.trackBottom, W, H - this.trackBottom);
    g.fillStyle(0x8c5a2b, 1);
    g.fillRect(0, this.trackBottom, W, 5);

    // Bamboo crowd fence behind the top rail
    const fenceY = this.trackTop - 10;
    g.fillStyle(0x9e713c, 1);
    g.fillRect(0, fenceY - 6, W, 4);
    g.fillRect(0, fenceY + 2, W, 4);
    for (let x = 16; x < W; x += 34) {
      g.fillStyle(0x7c5324, 1);
      g.fillRect(x - 3, fenceY - 12, 6, 22);
      g.fillStyle(0xc29356, 1);
      g.fillRect(x - 1, fenceY - 12, 2, 20);
    }

    // 4-lane earthen Thai village dirt & turf racetrack
    for (let lane = 0; lane < 4; lane++) {
      const y0 = this.trackTop + lane * this.laneH;
      const isPlayerLane = lane === 0;
      const laneColor = isPlayerLane ? 0xe9cfa0 : lane % 2 === 1 ? 0xdec08d : 0xe4c897;
      g.fillStyle(laneColor, 1);
      g.fillRect(0, y0, W, this.laneH);

      // Subtle grass verge strips along lane dividers
      g.fillStyle(0x8db85e, 0.55);
      g.fillRect(0, y0, W, 3);
      // Wooden lane divider rail
      g.fillStyle(0x9f6b36, 0.9);
      g.fillRect(0, y0 + this.laneH - 3, W, 3);
      g.fillStyle(0xdcb47e, 0.55);
      g.fillRect(0, y0 + this.laneH - 3, W, 1);
    }

    // Distance markers (25%, 50%, 75%)
    const span = this.trackRight - this.trackLeft;
    g.lineStyle(1.5, 0xfff6e0, 0.45);
    for (const frac of [0.25, 0.5, 0.75]) {
      const mx = this.trackLeft + span * frac;
      g.lineBetween(mx, this.trackTop + 4, mx, this.trackBottom - 4);
    }

    // Starting chalk line
    g.fillStyle(0xfff9ea, 0.9);
    g.fillRect(this.trackLeft - 3, this.trackTop, 5, this.trackBottom - this.trackTop);

    // Checkered Thai fair finish line
    const cell = Math.max(8, Math.round(this.laneH / 7));
    const cols = 2;
    const rows = Math.ceil((this.trackBottom - this.trackTop) / cell);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        g.fillStyle((r + c) % 2 === 0 ? 0xffffff : 0xc63c2e, 0.94);
        g.fillRect(
          this.trackRight + c * cell,
          this.trackTop + r * cell,
          cell,
          Math.min(cell, this.trackBottom - (this.trackTop + r * cell))
        );
      }
    }

    // Static track gimmick bases (mud puddles + tailwind floor shimmer zones)
    for (const gm of this.gimmicks) {
      const yMid = this.trackTop + (gm.lane + 0.54) * this.laneH;
      const x0 = this.trackLeft + (gm.start / 100) * span;
      const x1 = this.trackLeft + (gm.end / 100) * span;
      const gw = Math.max(24, x1 - x0);
      const gh = Math.max(20, this.laneH * 0.46);
      if (gm.kind === 'mud') {
        g.fillStyle(0x6e4728, 0.78);
        g.fillEllipse(x0 + gw / 2, yMid + 4, gw, gh);
        g.fillStyle(0x8c5e38, 0.65);
        g.fillEllipse(x0 + gw * 0.42, yMid + 2, gw * 0.65, gh * 0.58);
      } else {
        g.fillStyle(0xb8f2e6, 0.34);
        g.fillRoundedRect(x0, yMid - gh * 0.55, gw, gh * 1.05, 10);
        g.lineStyle(1.5, 0x5ec6b0, 0.65);
        g.strokeRoundedRect(x0, yMid - gh * 0.55, gw, gh * 1.05, 10);
      }
    }
  }

  private drawDynamicTrackFx(nowSec: number): void {
    const g = this.dynamicGfx;
    const span = this.trackRight - this.trackLeft;
    g.clear();

    // Animated tailwind gust wind streaks
    for (const gm of this.gimmicks) {
      if (gm.kind !== 'gust') continue;
      const yMid = this.trackTop + (gm.lane + 0.54) * this.laneH;
      const x0 = this.trackLeft + (gm.start / 100) * span;
      const x1 = this.trackLeft + (gm.end / 100) * span;
      const gw = Math.max(24, x1 - x0);
      g.lineStyle(2, 0xffffff, 0.78);
      for (let k = 0; k < 3; k++) {
        const phase = (nowSec * 1.8 + k * 0.33 + gm.lane * 0.17) % 1;
        const sx = x0 + phase * (gw - 18);
        const sy = yMid - 10 + k * 9;
        g.lineBetween(sx, sy, sx + 16, sy);
      }
    }

    // Silk finish ribbon across finish line (snaps & flutters when 1st chicken crosses!)
    const rx = this.trackRight + 2;
    g.lineStyle(5, 0xe53935, 0.92);
    if (!this.ribbonSnapped) {
      const sway = Math.sin(nowSec * 5) * 2.5;
      g.lineBetween(rx, this.trackTop, rx + sway, (this.trackTop + this.trackBottom) / 2);
      g.lineBetween(rx + sway, (this.trackTop + this.trackBottom) / 2, rx, this.trackBottom);
    } else {
      const k = Math.min(1, this.ribbonSnapT * 2.2);
      const midY = (this.trackTop + this.trackBottom) / 2;
      g.lineBetween(rx, this.trackTop, rx + 26 * k, midY - 26 * k);
      g.lineBetween(rx, this.trackBottom, rx + 26 * k, midY + 26 * k);
    }

    // Swaying festive Thai temple-fair bunting overhead above cheering villagers
    const bg = this.buntingGfx;
    bg.clear();
    const flagColors = [0xe53935, 0xffca28, 0x26a69a, 0xff8a65, 0xfff8e1];
    const compact = this.W < 620 || this.H < 460;
    const topY = Math.max(46, this.trackTop - (compact ? 48 : 82));
    bg.lineStyle(1.5, 0x7a542d, 0.8);
    bg.lineBetween(0, topY, this.W, topY);
    for (let x = 14, idx = 0; x < this.W; x += 28, idx++) {
      const sway = Math.sin(nowSec * 3.2 + idx * 0.55) * 2.2;
      bg.fillStyle(flagColors[idx % flagColors.length], 0.92);
      bg.fillTriangle(x - 10, topY, x + 10, topY, x + sway, topY + 13);
    }
  }

  private drawCheerGauge(): void {
    const g = this.gaugeGfx;
    g.clear();
    const x = this.gaugeX;
    const y = this.gaugeY;
    const w = this.gaugeW;
    const h = this.gaugeH;

    // Teak outer frame
    g.fillStyle(0x5c3717, 1);
    g.fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 10);
    g.fillStyle(0xf5e6c8, 1);
    g.fillRoundedRect(x, y, w, h, 7);

    // Golden sweet spot (37% - 63%)
    const gx0 = x + w * 0.37;
    const gw = w * (0.63 - 0.37);
    g.fillStyle(this.cheerFlashTimer > 0 && this.cheerFlashGolden ? 0xfff176 : 0xffca28, 0.92);
    g.fillRoundedRect(gx0, y + 2, gw, h - 4, 5);
    g.lineStyle(1.5, 0xd88200, 0.9);
    g.strokeRoundedRect(gx0, y + 2, gw, h - 4, 5);

    // Cooldown tint overlay when recovering
    if (this.cheerCooldown > 0) {
      const frac = Math.min(1, this.cheerCooldown / 0.82);
      g.fillStyle(0x7a5938, 0.25);
      g.fillRoundedRect(x, y, w * frac, h, 6);
    }

    // Sweeping cursor needle
    const cx = x + this.gaugePos * w;
    const inGold = this.gaugePos >= 0.37 && this.gaugePos <= 0.63;
    g.fillStyle(inGold ? 0x2e7d32 : 0xc62828, 1);
    g.fillRoundedRect(cx - 4, y - 5, 8, h + 10, 4);
    g.fillStyle(0xffffff, 0.95);
    g.fillRoundedRect(cx - 1.5, y - 2, 3, h + 4, 2);
  }

  private tryCheer(): void {
    if (this.cheerCooldown > 0 || this.phase !== 'racing') return;
    const res = evaluateRaceCheer(this.gaugePos);
    const you = this.racers[0];
    if (!you) return;
    this.cheerCooldown = 0.82;
    this.cheerFlashTimer = 0.42;
    this.cheerFlashGolden = res.golden;
    const nextBoost = applyRaceCheerBoost(you, res);
    you.boost = nextBoost.boost;
    you.boostTimer = nextBoost.boostTimer;
    you.turboActive = nextBoost.turboActive;

    // Make cheering village crowd hop with excitement!
    for (const sp of this.spectators) sp.hop = res.golden ? 1.0 : 0.45;

    this.calloutTxt
      .setText(res.golden ? t('race_turbo_dash') : t('race_cheer_go'))
      .setColor(res.golden ? '#fff176' : '#dcedc8')
      .setPosition(you.sprite.x, you.sprite.y - Math.max(46, you.sprite.displayHeight * 0.72))
      .setScale(res.golden ? 1.15 : 0.92)
      .setAlpha(1)
      .setVisible(true);
    this.calloutTimer = 1.05;

    if (res.golden) {
      this.initData.onSfx('win');
      for (let i = 0; i < 8; i++) this.spawnSpark(you.sprite.x - 6, you.sprite.y - 16);
    } else {
      this.initData.onSfx('ui');
    }
  }

  private spawnDust(x: number, y: number, isMud: boolean): void {
    for (const p of this.dustPool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.36 + Math.random() * 0.16;
      p.vx = -(28 + Math.random() * 26);
      p.vy = -(12 + Math.random() * 20);
      p.obj
        .setPosition(x, y)
        .setFillStyle(isMud ? 0x6d4221 : 0xefe2c6, 0.85)
        .setScale(0.7 + Math.random() * 0.5)
        .setVisible(true);
      return;
    }
  }

  private spawnSpark(x: number, y: number): void {
    for (const p of this.sparkPool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.22;
      p.vx = -(38 + Math.random() * 48);
      p.vy = (Math.random() - 0.5) * 44;
      p.obj
        .setPosition(x, y)
        .setFillStyle(Math.random() < 0.5 ? 0xffd54f : 0xfff8e1, 0.95)
        .setScale(0.8 + Math.random() * 0.6)
        .setVisible(true);
      return;
    }
  }

  private spawnConfettiBurst(): void {
    for (const p of this.confettiPool) {
      p.active = true;
      p.life = 0;
      p.maxLife = 1.6 + Math.random() * 1.0;
      p.vx = (Math.random() - 0.5) * 160;
      p.vy = -(90 + Math.random() * 130);
      p.obj.setPosition(this.W * 0.5 + (Math.random() - 0.5) * 220, this.H * 0.42).setAlpha(1).setVisible(true);
    }
  }

  private updatePool(pool: ParticleDot[], dt: number, gravity: number): void {
    for (const p of pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.obj.setVisible(false);
        continue;
      }
      p.vy += gravity * dt;
      p.obj.x += p.vx * dt;
      p.obj.y += p.vy * dt;
      p.obj.setAlpha(Math.max(0, 1 - p.life / p.maxLife));
    }
  }

  private syncRacerVisuals(dt: number): void {
    const span = this.trackRight - this.trackLeft;
    const compact = this.W < 620 || this.H < 460;
    const ckScale = Math.max(0.46, Math.min(0.96, (this.laneH * 0.94) / 64));

    // Compute live rankings
    const ranked = [...this.racers].sort((a, b) => {
      if (a.finishOrder && b.finishOrder) return a.finishOrder - b.finishOrder;
      if (a.finishOrder) return -1;
      if (b.finishOrder) return 1;
      return b.progress - a.progress;
    });
    const rankMap = new Map<number, number>();
    ranked.forEach((r, idx) => rankMap.set(r.lane, idx + 1));

    const plaqueX = compact ? 8 : 16;
    const plaqueW = Math.max(58, this.trackLeft - plaqueX - 10);
    const plaqueH = Math.min(34, this.laneH - 12);

    for (const r of this.racers) {
      const yBase = this.trackTop + (r.lane + 0.78) * this.laneH;
      const xPos = this.trackLeft + (r.progress / 100) * span;
      const frameIdx = this.phase === 'racing' ? Math.floor(r.animT) % 2 : 0;
      applyTex(this, r.sprite, `${r.spriteBase}_${frameIdx}`);
      const hop = this.phase === 'racing' ? Math.abs(Math.sin(r.animT * Math.PI)) * (r.turboActive ? 7 : 3.2) : 0;
      r.sprite.setPosition(xPos, yBase - hop).setScale(ckScale).setFlipX(false);
      r.shadow.setPosition(xPos, yBase - 2).setScale(ckScale * 1.45);
      r.turboHalo
        .setPosition(xPos - 2, yBase - Math.max(14, r.sprite.displayHeight * 0.35))
        .setAlpha(r.turboActive && this.phase === 'racing' ? 0.42 : 0);

      // Left lane plaque with name + live rank badge
      const py = this.trackTop + (r.lane + 0.5) * this.laneH;
      const rk = rankMap.get(r.lane) ?? r.lane + 1;
      r.nameBg.clear();
      r.nameBg.fillStyle(r.isYou ? 0xfff3c4 : 0xfbf4e4, 0.94);
      r.nameBg.fillRoundedRect(plaqueX, py - plaqueH / 2, plaqueW, plaqueH, 7);
      r.nameBg.lineStyle(r.isYou ? 2 : 1.2, r.isYou ? 0xd98600 : 0xa57c50, 0.95);
      r.nameBg.strokeRoundedRect(plaqueX, py - plaqueH / 2, plaqueW, plaqueH, 7);
      // Rank pill on left edge of plaque
      const pillW = compact ? 22 : 26;
      r.nameBg.fillStyle(rk === 1 ? 0xd88200 : r.isYou ? 0x8b5a2b : 0xdcc7a1, 1);
      r.nameBg.fillRoundedRect(plaqueX + 3, py - plaqueH / 2 + 3, pillW, plaqueH - 6, 5);
      r.rankTxt
        .setText(`#${rk}`)
        .setFontSize(compact ? 10 : 12)
        .setColor(rk === 1 || r.isYou ? '#fffdf5' : '#4a321a')
        .setPosition(plaqueX + 3 + pillW / 2, py);
      r.nameTxt
        .setFontSize(compact ? 11 : 13)
        .setPosition(plaqueX + pillW + 7, py);

      // Emit dust/sparks behind running chickens
      if (this.phase === 'racing' && dt > 0 && r.progress < 100) {
        if (r.turboActive && Math.random() < dt * 18) {
          this.spawnSpark(xPos - 10, yBase - 14);
        }
      }
    }
  }

  override update(time: number, dms: number): void {
    const dt = Math.min(0.05, dms / 1000);
    const nowSec = time / 1000;

    // Gentle spectator animation
    for (const sp of this.spectators) {
      if (sp.hop > 0) sp.hop = Math.max(0, sp.hop - dt * 2.2);
      const bob = Math.abs(Math.sin(nowSec * (4 + sp.hop * 6) + sp.phase)) * (2.5 + sp.hop * 8);
      sp.sprite.y = sp.baseY - bob;
    }

    this.drawDynamicTrackFx(nowSec);
    this.updatePool(this.dustPool, dt, 24);
    this.updatePool(this.sparkPool, dt, -10);
    this.updatePool(this.confettiPool, dt, 180);

    if (this.calloutTimer > 0) {
      this.calloutTimer = Math.max(0, this.calloutTimer - dt);
      this.calloutTxt.y -= dt * 26;
      this.calloutTxt.setAlpha(Math.min(1, this.calloutTimer * 2.4));
      if (this.calloutTimer <= 0) this.calloutTxt.setVisible(false);
    }

    if (this.pausedForExit) return;

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      if (this.countdownTimer > 1.1) this.countdownTxt.setText('3');
      else if (this.countdownTimer > 0.55) this.countdownTxt.setText('2');
      else if (this.countdownTimer > 0.05) this.countdownTxt.setText('1');
      else {
        this.phase = 'racing';
        this.countdownTxt.setText(t('race_go_banner'));
        this.initData.onSfx('win');
        this.time.delayedCall(420, () => {
          if (this.countdownTxt?.active) this.countdownTxt.setVisible(false);
        });
      }
      this.drawCheerGauge();
      return;
    }

    if (this.phase === 'racing') {
      this.raceElapsed += dt;
      if (this.cheerCooldown > 0) this.cheerCooldown = Math.max(0, this.cheerCooldown - dt);
      if (this.cheerFlashTimer > 0) this.cheerFlashTimer = Math.max(0, this.cheerFlashTimer - dt);

      // Oscillate Golden-Zone timing gauge smoothly
      const gaugeSpeed = 1.25 + this.initData.tierIdx * 0.16;
      this.gaugePos += this.gaugeDir * gaugeSpeed * dt;
      if (this.gaugePos >= 1) {
        this.gaugePos = 1;
        this.gaugeDir = -1;
      } else if (this.gaugePos <= 0) {
        this.gaugePos = 0;
        this.gaugeDir = 1;
      }
      this.drawCheerGauge();

      let finishedCount = 0;
      for (const r of this.racers) if (r.finishOrder > 0) finishedCount++;

      this.dustEmitAccum += dt;
      const emitDustNow = this.dustEmitAccum >= 0.09;
      if (emitDustNow) this.dustEmitAccum = 0;

      for (const r of this.racers) {
        if (r.boostTimer > 0) {
          r.boostTimer = Math.max(0, r.boostTimer - dt);
          if (r.boostTimer <= 0) {
            r.boost = 0;
            r.turboActive = false;
          }
        }
        const laneGimmicks = this.gimmicks.filter(g => g.lane === r.lane);
        const gm = raceGimmickSpeedMult(r.progress, laneGimmicks, r.turboActive);
        // Pace race to ~9-11 dramatic seconds on screen
        const effSpd = (r.baseSpd + r.boost) * gm.mult * 0.62;
        if (r.progress < 100) {
          r.progress = Math.min(100, r.progress + effSpd * dt);
          r.animT += dt * (r.turboActive ? 14 : gm.activeKind === 'mud' ? 5.5 : 9.2);
          if (emitDustNow) {
            const xPos = this.trackLeft + (r.progress / 100) * (this.trackRight - this.trackLeft);
            const yBase = this.trackTop + (r.lane + 0.78) * this.laneH;
            this.spawnDust(xPos - 8, yBase - 2, gm.activeKind === 'mud');
          }
          if (r.progress >= 100 && r.finishOrder === 0) {
            finishedCount++;
            r.finishOrder = finishedCount;
            r.finishTime = this.raceElapsed;
            if (!this.ribbonSnapped) {
              this.ribbonSnapped = true;
              this.initData.onSfx('bell');
              for (const sp of this.spectators) sp.hop = 1.0;
            }
          }
        }
      }

      if (this.ribbonSnapped) {
        this.ribbonSnapT += dt;
        // Finish cleanly once player finishes or 0.9s after the winner crosses
        const youDone = this.racers[0]?.finishOrder > 0;
        if ((youDone && this.ribbonSnapT >= 0.45) || this.ribbonSnapT >= 1.1) {
          this.commitRaceFinish();
        }
      }

      this.syncRacerVisuals(dt);
    }
  }

  private commitRaceFinish(): void {
    if (this.finishCommitted) return;
    this.finishCommitted = true;
    this.phase = 'podium';

    const ranked = [...this.racers].sort((a, b) => {
      if (a.finishOrder && b.finishOrder) return a.finishOrder - b.finishOrder;
      if (a.finishOrder) return -1;
      if (b.finishOrder) return 1;
      return b.progress - a.progress;
    });
    const place = ranked.findIndex(r => r.isYou) + 1;
    const s = this.initData.getState();
    const res = s ? raceFinish(s, this.initData.cid, this.initData.tierIdx, place) : { money: 0, place };
    this.resultPlace = place;
    this.resultMoney = res.money;

    if (place === 1) {
      this.initData.onSfx('win');
      this.spawnConfettiBurst();
    } else {
      this.initData.onSfx('bell');
    }
    this.initData.onFinish(place, res.money);
    this.showPodiumOverlay();
  }

  private showForfeitConfirm(): void {
    if (this.confirmContainer || this.phase === 'podium') return;
    this.pausedForExit = true;
    const W = this.W;
    const H = this.H;
    const cw = Math.min(360, W - 36);
    const ch = 152;
    const c = this.add.container(W / 2, H / 2).setDepth(240);

    const dim = this.add.rectangle(0, 0, W, H, 0x1e1309, 0.56).setInteractive();
    const card = this.add.graphics();
    card.fillStyle(0xfef7e4, 1);
    card.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 14);
    card.lineStyle(3, 0x7b4c20, 1);
    card.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 14);

    const msg = this.add
      .text(0, -32, t('race_forfeit_prompt'), {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#4e2d10',
        align: 'center',
        wordWrap: { width: cw - 36 },
      })
      .setOrigin(0.5, 0.5);

    const mkBtn = (bx: number, label: string, bg: number, fg: string, onClick: () => void) => {
      const bw = Math.min(138, (cw - 44) / 2);
      const bh = 38;
      const g = this.add.graphics();
      g.fillStyle(bg, 1);
      g.fillRoundedRect(bx - bw / 2, 26 - bh / 2, bw, bh, 9);
      const txt = this.add.text(bx, 26, label, { fontFamily: FONT_UI, fontSize: '14px', fontStyle: 'bold', color: fg }).setOrigin(0.5);
      const zone = this.add.zone(bx, 26, bw, bh).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        onClick();
      });
      return [g, txt, zone];
    };

    const stayBtn = mkBtn(-cw * 0.24, t('race_keep_racing'), 0x4f8a2b, '#ffffff', () => this.hideForfeitConfirm());
    const quitBtn = mkBtn(cw * 0.24, t('race_forfeit_confirm'), 0xc63c2e, '#ffffff', () => {
      this.initData.onToast(t('race_forfeited_toast'), 'bad');
      this.initData.onExit(false);
    });

    c.add([dim, card, msg, ...stayBtn, ...quitBtn]);
    this.confirmContainer = c;
  }

  private hideForfeitConfirm(): void {
    this.confirmContainer?.destroy(true);
    this.confirmContainer = null;
    this.pausedForExit = false;
  }

  private showPodiumOverlay(): void {
    this.podiumContainer?.destroy(true);
    for (const im of this.podiumSprites) im.destroy();
    this.podiumSprites = [];

    const W = this.W;
    const H = this.H;
    const compact = W < 540 || H < 440;
    const cw = Math.min(460, W - 28);
    const ch = Math.min(350, H - 28);
    const c = this.add.container(W / 2, H / 2).setDepth(210);

    const dim = this.add.rectangle(0, 0, W, H, 0x261708, 0.54).setInteractive();
    const card = this.add.graphics();
    card.fillStyle(0xfff9ea, 1);
    card.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 16);
    card.lineStyle(3.5, 0x8b5624, 1);
    card.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 16);

    const ranked = [...this.racers].sort((a, b) => {
      if (a.finishOrder && b.finishOrder) return a.finishOrder - b.finishOrder;
      if (a.finishOrder) return -1;
      if (b.finishOrder) return 1;
      return b.progress - a.progress;
    });

    const titleStr = this.resultPlace === 1 ? t('race_podium_win') : t('race_podium_place', { n: this.resultPlace });
    const unit = isThai() ? 'บาท' : 'THB';
    const prizeStr =
      this.resultMoney > 0
        ? this.resultPlace === 2
          ? t('race_podium_refund', { money: this.resultMoney.toLocaleString(), unit })
          : t('race_podium_prize', { money: this.resultMoney.toLocaleString(), unit })
        : t('race_podium_no_prize');

    const titleTxt = this.add
      .text(0, -ch / 2 + (compact ? 26 : 32), titleStr, {
        fontFamily: FONT_UI,
        fontSize: compact ? '19px' : '23px',
        fontStyle: 'bold',
        color: this.resultPlace === 1 ? '#b86800' : '#4e2e11',
      })
      .setOrigin(0.5);
    const subTxt = this.add
      .text(0, -ch / 2 + (compact ? 48 : 58), prizeStr, {
        fontFamily: FONT_UI,
        fontSize: compact ? '13px' : '15px',
        fontStyle: 'bold',
        color: this.resultMoney > 0 ? '#2e7d32' : '#6e5235',
      })
      .setOrigin(0.5);

    // Visual 3-step village podium (#2 left, #1 center tallest, #3 right) with real chicken sprites!
    const podBaseY = ch / 2 - (compact ? 72 : 84);
    const stepW = Math.min(110, (cw - 54) / 3);
    const slots = [
      { idx: 1, dx: -stepW - 6, h: compact ? 46 : 56, col: 0xcfd8dc, border: 0x78909c, rank: '#2' },
      { idx: 0, dx: 0,          h: compact ? 68 : 82, col: 0xffd54f, border: 0xc68400, rank: '#1' },
      { idx: 2, dx: stepW + 6,  h: compact ? 36 : 44, col: 0xd7a87e, border: 0x8d5b34, rank: '#3' },
    ];

    const podItems: Phaser.GameObjects.GameObject[] = [dim, card, titleTxt, subTxt];
    for (const sl of slots) {
      const racer = ranked[sl.idx];
      if (!racer) continue;
      card.fillStyle(sl.col, 1);
      card.fillRoundedRect(sl.dx - stepW / 2, podBaseY - sl.h, stepW, sl.h, 8);
      card.lineStyle(2, sl.border, 1);
      card.strokeRoundedRect(sl.dx - stepW / 2, podBaseY - sl.h, stepW, sl.h, 8);

      const spr = addImg(this, sl.dx, podBaseY - sl.h - 2, `${racer.spriteBase}_0`)
        .setOrigin(0.5, 1)
        .setScale(compact ? 0.64 : 0.86);
      this.podiumSprites.push(spr);

      const rLbl = this.add
        .text(sl.dx, podBaseY - sl.h + 15, sl.rank, {
          fontFamily: FONT_UI,
          fontSize: compact ? '13px' : '15px',
          fontStyle: 'bold',
          color: '#3e240c',
        })
        .setOrigin(0.5);
      const nLbl = this.add
        .text(sl.dx, podBaseY - 12, racer.name, {
          fontFamily: FONT_UI,
          fontSize: compact ? '11px' : '12px',
          fontStyle: racer.isYou ? 'bold' : 'normal',
          color: racer.isYou ? '#6e3200' : '#4a331d',
        })
        .setOrigin(0.5);
      podItems.push(spr, rLbl, nLbl);
    }

    // Action buttons at bottom of podium card
    const btnY = ch / 2 - (compact ? 32 : 38);
    const bw = Math.min(168, (cw - 48) / 2);
    const bh = compact ? 36 : 42;
    const mkPodBtn = (bx: number, label: string, bg: number, fg: string, onClick: () => void) => {
      const g = this.add.graphics();
      g.fillStyle(bg, 1);
      g.fillRoundedRect(bx - bw / 2, btnY - bh / 2, bw, bh, 10);
      const txt = this.add.text(bx, btnY, label, { fontFamily: FONT_UI, fontSize: compact ? '13px' : '14px', fontStyle: 'bold', color: fg }).setOrigin(0.5);
      const zone = this.add.zone(bx, btnY, bw, bh).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        onClick();
      });
      return [g, txt, zone];
    };

    podItems.push(
      ...mkPodBtn(-cw * 0.23, t('race_again_btn'), 0xf5a623, '#3f2000', () => this.initData.onExit(true)),
      ...mkPodBtn(cw * 0.23, t('race_back_village'), 0x4f8a2b, '#ffffff', () => this.initData.onExit(false))
    );

    c.add(podItems);
    this.podiumContainer = c;
  }

  /** Dev/QA helpers for deterministic visual verification. */
  qaForceMidRace(goldenCheer = true): void {
    this.phase = 'racing';
    this.countdownTxt.setVisible(false);
    const pcts = [58, 52, 46, 40];
    this.racers.forEach((r, i) => {
      r.progress = pcts[i] ?? 45;
      r.animT = 1.2 + i * 0.5;
    });
    this.gaugePos = 0.5;
    this.cheerCooldown = 0;
    this.syncRacerVisuals(0.016);
    if (goldenCheer) this.tryCheer();
    this.drawCheerGauge();
  }

  qaForcePodium(place = 1): void {
    this.phase = 'racing';
    this.countdownTxt.setVisible(false);
    this.racers.forEach((r, i) => {
      const order = i === 0 ? place : i < place ? i : i + 1;
      r.finishOrder = order;
      r.progress = order === 1 ? 100 : 96 - order * 2;
    });
    this.ribbonSnapped = true;
    this.ribbonSnapT = 1.2;
    this.syncRacerVisuals(0);
    this.commitRaceFinish();
  }

  qaState(): { phase: string; racers: Array<{ name: string; progress: number; turboActive: boolean }>; pausedForExit: boolean } {
    return {
      phase: this.phase,
      pausedForExit: this.pausedForExit,
      racers: this.racers.map(r => ({ name: r.name, progress: Math.round(r.progress), turboActive: r.turboActive })),
    };
  }
}
