/* Shared Live Village Contest Stage Scene (v6.7.0).
 * - Decoupled Phaser Scene for ALL 4 official village contests: Egg, Chicken, Cow & Sheep.
 * - Zero extra image files (~0 MB extra RAM): reuses already-loaded world_entities & fx_ui sprites.
 * - Festive Thai Village Plaza stage with swaying bunting, wooden pavilion, red velvet runner,
 *   3 live villager judges with rising score paddles, cheering villager crowd, 3 real contestant
 *   pedestals, interactive Show-Off cheer beat, dramatic winner spotlight, confetti burst, and
 *   full desktop + mobile portrait/landscape live resize support. */
import Phaser from 'phaser';
import type { AllNpcId, ContestStagePlan } from '../../core';
import { addImg, getFrameSize, hasFrame } from '../../assets';
import { isThai, t } from '../../i18n';

export interface ContestStageInitData {
  plan: ContestStagePlan;
  onExit: () => void;
  onSfx: (name: string) => void;
}

interface JudgeSlot {
  npcId: AllNpcId;
  sprite: Phaser.GameObjects.Image;
  baseY: number;
  paddleBg: Phaser.GameObjects.Graphics;
  paddleScoreTxt: Phaser.GameObjects.Text;
  paddleLabelTxt: Phaser.GameObjects.Text;
  revealed: boolean;
  revealAnim: number; // 0..1
}

interface ContestantSlot {
  isPlayer: boolean;
  name: string;
  ownerLabel: string;
  spriteKey: string;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  plaqueBg: Phaser.GameObjects.Graphics;
  nameTxt: Phaser.GameObjects.Text;
  scoreTxt: Phaser.GameObjects.Text;
  scores: [number, number, number];
  total: number;
  hop: number;
  pedX: number;
  pedTopY: number;
}

interface CrowdActor {
  sprite: Phaser.GameObjects.Image;
  baseY: number;
  phase: number;
  hop: number;
}

interface ConfettiDot {
  obj: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const ALL_VILLAGERS: readonly AllNpcId[] = ['pha', 'rancher', 'cook', 'vet', 'smith', 'carpenter', 'teller', 'fisher'];
const FONT_UI = '"Prompt", "Kanit", sans-serif';

export class ContestStageScene extends Phaser.Scene {
  private initData!: ContestStageInitData;
  private plan!: ContestStagePlan;
  private phase: 'cheer' | 'judging' | 'result' = 'cheer';
  private judgeStep = 0; // 0..3 revealed
  private judgeTimer = 0;
  private elapsed = 0;
  private confettiFired = false;

  private W = 1280;
  private H = 800;
  private stageTop = 210;
  private stageBottom = 590;

  private bgGfx!: Phaser.GameObjects.Graphics;
  private buntingGfx!: Phaser.GameObjects.Graphics;
  private spotlightGfx!: Phaser.GameObjects.Graphics;
  private headerTitle!: Phaser.GameObjects.Text;
  private headerSub!: Phaser.GameObjects.Text;
  private actionBtnBg!: Phaser.GameObjects.Graphics;
  private actionBtnTxt!: Phaser.GameObjects.Text;
  private actionBtnZone!: Phaser.GameObjects.Zone;
  private exitBtnBg!: Phaser.GameObjects.Graphics;
  private exitBtnTxt!: Phaser.GameObjects.Text;
  private exitBtnZone!: Phaser.GameObjects.Zone;
  private calloutTxt!: Phaser.GameObjects.Text;
  private calloutTimer = 0;

  private judges: JudgeSlot[] = [];
  private contestants: ContestantSlot[] = [];
  private crowd: CrowdActor[] = [];
  private sparkles: ConfettiDot[] = [];
  private confetti: ConfettiDot[] = [];
  private resultContainer: Phaser.GameObjects.Container | null = null;

  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;

  constructor() {
    super({ key: 'ContestStageScene', active: false });
  }

  init(data: ContestStageInitData): void {
    this.initData = data;
    this.plan = data.plan;
    this.phase = 'cheer';
    this.judgeStep = 0;
    this.judgeTimer = 0;
    this.elapsed = 0;
    this.confettiFired = false;
    this.calloutTimer = 0;
    this.judges = [];
    this.contestants = [];
    this.crowd = [];
    this.sparkles = [];
    this.confetti = [];
    this.resultContainer = null;
  }

  create(): void {
    this.W = this.scale.width || window.innerWidth;
    this.H = this.scale.height || window.innerHeight;
    this.cameras.main.setBackgroundColor('#d6ecb8');

    this.bgGfx = this.add.graphics().setDepth(10);
    this.buntingGfx = this.add.graphics().setDepth(18);
    this.spotlightGfx = this.add.graphics().setDepth(42);

    // Zero-GC particle pools
    for (let i = 0; i < 18; i++) {
      this.sparkles.push({
        obj: this.add.circle(0, 0, 4, i % 2 === 0 ? 0xffd54f : 0xff80ab, 0).setDepth(95).setVisible(false),
        vx: 0, vy: 0, life: 0, maxLife: 0.7, active: false,
      });
    }
    const confColors = [0xff7043, 0xffca28, 0x66bb6a, 0x42a5f5, 0xf48fb1, 0xfff8e1];
    for (let i = 0; i < 28; i++) {
      this.confetti.push({
        obj: this.add.circle(0, 0, 4.5, confColors[i % confColors.length], 0).setDepth(215).setVisible(false),
        vx: 0, vy: 0, life: 0, maxLife: 1.8, active: false,
      });
    }

    this.buildCrowd();
    this.buildJudges();
    this.buildContestants();
    this.buildHud();
    this.layoutAll();

    // Tap anywhere on stage advances current beat cleanly
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (ptr.y < 64 && ptr.x > this.W - 150) return;
      this.handlePrimaryAction();
    });

    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.scene.isActive('ContestStageScene')) return;
      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        this.initData.onExit();
        return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (this.phase === 'result') this.initData.onExit();
        else this.handlePrimaryAction();
      }
    };
    window.addEventListener('keydown', this.keyHandler, { capture: true });

    this.resizeHandler = () => {
      if (!this.scene.isActive('ContestStageScene')) return;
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

  private buildCrowd(): void {
    const judgeSet = new Set<AllNpcId>(this.plan.judges);
    const audience = ALL_VILLAGERS.filter(id => !judgeSet.has(id));
    for (let i = 0; i < audience.length; i++) {
      const id = audience[i];
      const key = hasFrame(this, `p_${id}_0_0`) ? `p_${id}_0_0` : 'p_pha_0_0';
      const spr = addImg(this, 0, 0, key).setOrigin(0.5, 1).setDepth(24);
      this.crowd.push({ sprite: spr, baseY: 0, phase: i * 1.1, hop: 0 });
    }
  }

  private buildJudges(): void {
    const isEgg = this.plan.category === 'egg';
    const criteriaKeys = isEgg
      ? ['contest_crit_egg_1', 'contest_crit_egg_2', 'contest_crit_egg_3']
      : ['contest_crit_1', 'contest_crit_2', 'contest_crit_3'];

    for (let i = 0; i < 3; i++) {
      const npcId = this.plan.judges[i];
      const key = hasFrame(this, `p_${npcId}_0_0`) ? `p_${npcId}_0_0` : 'p_pha_0_0';
      const sprite = addImg(this, 0, 0, key).setOrigin(0.5, 1).setDepth(30);
      const paddleBg = this.add.graphics().setDepth(38);
      const paddleScoreTxt = this.add
        .text(0, 0, '', {
          fontFamily: FONT_UI,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#5c2c00',
        })
        .setOrigin(0.5)
        .setDepth(39)
        .setVisible(false);
      const paddleLabelTxt = this.add
        .text(0, 0, t(criteriaKeys[i]), {
          fontFamily: FONT_UI,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#6b421c',
        })
        .setOrigin(0.5)
        .setDepth(39);

      this.judges.push({
        npcId,
        sprite,
        baseY: 0,
        paddleBg,
        paddleScoreTxt,
        paddleLabelTxt,
        revealed: false,
        revealAnim: 0,
      });
    }
  }

  private buildContestants(): void {
    const th = isThai();
    const r0 = this.plan.rivals[0];
    const r1 = this.plan.rivals[1];
    const raw: Array<{
      isPlayer: boolean;
      name: string;
      ownerLabel: string;
      spriteKey: string;
      scores: [number, number, number];
      total: number;
    }> = [
      {
        isPlayer: false,
        name: th ? r0.entryNameTh : r0.entryNameEn,
        ownerLabel: t(`npc.${r0.ownerNpc}`),
        spriteKey: r0.spriteKey,
        scores: r0.scores,
        total: r0.total,
      },
      {
        isPlayer: true,
        name: this.plan.playerEntryName,
        ownerLabel: t('contest_your_entry'),
        spriteKey: this.plan.playerSpriteKey,
        scores: this.plan.playerScores,
        total: this.plan.playerTotal,
      },
      {
        isPlayer: false,
        name: th ? r1.entryNameTh : r1.entryNameEn,
        ownerLabel: t(`npc.${r1.ownerNpc}`),
        spriteKey: r1.spriteKey,
        scores: r1.scores,
        total: r1.total,
      },
    ];

    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      const fallback = this.plan.category === 'egg' ? 'eggS' : this.plan.category === 'cow' ? 'cow_0' : this.plan.category === 'sheep' ? 'sheep_0' : 'hen_native_0';
      const texKey = hasFrame(this, c.spriteKey) ? c.spriteKey : fallback;
      const shadow = this.add.ellipse(0, 0, 56, 14, 0x3b2410, 0.30).setDepth(52);
      const sprite = addImg(this, 0, 0, texKey).setOrigin(0.5, 1).setDepth(55 + (c.isPlayer ? 4 : 0));
      const plaqueBg = this.add.graphics().setDepth(70);
      const nameTxt = this.add
        .text(0, 0, c.name, {
          fontFamily: FONT_UI,
          fontSize: '14px',
          fontStyle: c.isPlayer ? 'bold' : 'normal',
          color: c.isPlayer ? '#5c2b00' : '#4a341e',
          align: 'center',
        })
        .setOrigin(0.5, 0.5)
        .setDepth(72);
      const scoreTxt = this.add
        .text(0, 0, c.ownerLabel, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          fontStyle: 'bold',
          color: c.isPlayer ? '#a65a00' : '#735434',
          align: 'center',
        })
        .setOrigin(0.5, 0.5)
        .setDepth(72);

      this.contestants.push({
        isPlayer: c.isPlayer,
        name: c.name,
        ownerLabel: c.ownerLabel,
        spriteKey: texKey,
        sprite,
        shadow,
        plaqueBg,
        nameTxt,
        scoreTxt,
        scores: c.scores,
        total: c.total,
        hop: 0,
        pedX: 0,
        pedTopY: 0,
      });
    }
  }

  private buildHud(): void {
    const titleKey = `contest_title_${this.plan.category}`;
    this.headerTitle = this.add
      .text(0, 0, t(titleKey), {
        fontFamily: FONT_UI,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#4e2a0c',
        stroke: '#fff8e6',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(130);

    this.headerSub = this.add
      .text(0, 0, t('contest_stage_sub'), {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#6b4924',
      })
      .setOrigin(0.5)
      .setDepth(130);

    this.exitBtnBg = this.add.graphics().setDepth(132);
    this.exitBtnTxt = this.add
      .text(0, 0, t('race_exit_btn'), {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fff8eb',
      })
      .setOrigin(0.5)
      .setDepth(133);
    this.exitBtnZone = this.add.zone(0, 0, 88, 34).setDepth(134).setInteractive({ useHandCursor: true });
    this.exitBtnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      this.initData.onExit();
    });

    this.calloutTxt = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#fff176',
        stroke: '#6e3000',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(155)
      .setVisible(false);

    this.actionBtnBg = this.add.graphics().setDepth(124);
    this.actionBtnTxt = this.add
      .text(0, 0, t('contest_showoff_btn'), {
        fontFamily: FONT_UI,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#4e2700',
      })
      .setOrigin(0.5)
      .setDepth(125);
    this.actionBtnZone = this.add.zone(0, 0, 220, 50).setDepth(126).setInteractive({ useHandCursor: true });
    this.actionBtnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      this.handlePrimaryAction();
    });
  }

  private layoutAll(): void {
    const W = this.W;
    const H = this.H;
    const compact = W < 620 || H < 460;
    const portrait = H > W;
    const narrow = W < 500;

    const headerH = compact ? 54 : 68;
    const bottomH = compact ? (portrait ? 96 : 68) : 94;
    this.stageTop = headerH + (compact ? (portrait ? 128 : 82) : 132);
    this.stageBottom = Math.max(this.stageTop + 148, H - bottomH);

    // Header
    this.headerTitle.setFontSize(compact ? 16 : 23).setPosition(W * 0.5 - (compact ? 24 : 0), compact ? 19 : 25);
    this.headerSub.setFontSize(compact ? 11 : 13).setPosition(W * 0.5 - (compact ? 24 : 0), compact ? 38 : 49);

    const exW = compact ? 70 : 88;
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

    // Crowd flanking left & right edges (on narrow portrait screens, place 2 spectators cleanly along mid-stage sides!)
    const crowdScale = compact ? 0.38 : 0.56;
    const crowdY = narrow ? this.stageTop + 115 : this.stageTop + (compact ? 22 : 34);
    for (let i = 0; i < this.crowd.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const rank = Math.floor(i / 2);
      if (narrow && rank >= 2) {
        this.crowd[i].sprite.setVisible(false);
        continue;
      }
      this.crowd[i].sprite.setVisible(true);
      const margin = narrow ? 24 : compact ? 26 + rank * 28 : Math.min(130, W * 0.085) + rank * 56;
      const cx = side < 0 ? margin : W - margin;
      const cy = narrow ? crowdY + rank * 54 : crowdY;
      this.crowd[i].baseY = cy;
      this.crowd[i].sprite.setPosition(cx, cy).setScale(crowdScale);
    }

    // 3 Judges centered behind wooden judge table
    const judgeScale = compact ? (portrait ? 0.44 : 0.38) : 0.62;
    const judgeSpan = Math.min(compact ? W * 0.58 : 420, W - 90);
    const judgeY = this.stageTop + (compact ? 6 : 14);
    for (let i = 0; i < this.judges.length; i++) {
      const j = this.judges[i];
      const jx = W / 2 + (i - 1) * (judgeSpan / 2);
      j.baseY = judgeY;
      j.sprite.setPosition(jx, judgeY).setScale(judgeScale);
    }

    // 3 Contestant pedestals along lower stage
    const pedSpan = Math.min(compact ? W * 0.68 : 660, W - (compact ? 96 : 160));
    const pedBaseY = this.stageBottom - (compact ? 50 : 62);
    for (let i = 0; i < this.contestants.length; i++) {
      const c = this.contestants[i];
      c.pedX = W / 2 + (i - 1) * (pedSpan / 2);
      c.pedTopY = pedBaseY - (c.isPlayer ? (compact ? 18 : 26) : (compact ? 6 : 10));
      const sz = getFrameSize(this, c.spriteKey);
      const targetH = this.plan.category === 'egg'
        ? (compact ? 42 : 58)
        : this.plan.category === 'cow'
          ? (compact ? 62 : 96)
          : (compact ? 56 : 84);
      const sc = targetH / Math.max(16, sz?.height || 64);
      c.sprite.setScale(sc).setPosition(c.pedX, c.pedTopY - 2).setFlipX(false);
      c.shadow.setPosition(c.pedX, c.pedTopY - 2).setScale(compact ? 0.85 : 1.15);
    }

    // Bottom primary action button
    const btnW = compact ? Math.min(248, W - 36) : 268;
    const btnH = compact ? 42 : 50;
    const btnX = W / 2;
    const btnY = this.stageBottom + (H - this.stageBottom) / 2;
    this.drawActionButton(btnX, btnY, btnW, btnH, compact);

    this.drawStaticStage();
    this.drawContestantPlaques();
    this.drawJudgePaddles();
    this.drawSpotlight();

    if (this.phase === 'result' && this.resultContainer) {
      this.showResultOverlay();
    }
  }

  private drawActionButton(cx: number, cy: number, w: number, h: number, compact: boolean): void {
    const show = this.phase !== 'result';
    this.actionBtnBg.clear().setVisible(show);
    this.actionBtnTxt.setVisible(show);
    this.actionBtnZone.setVisible(show);
    if (!show) return;

    const isCheer = this.phase === 'cheer';
    this.actionBtnBg.fillStyle(0x6e3a08, 0.32);
    this.actionBtnBg.fillRoundedRect(cx - w / 2, cy - h / 2 + 3, w, h, 12);
    this.actionBtnBg.fillStyle(isCheer ? 0xffca28 : 0x66bb6a, 1);
    this.actionBtnBg.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 12);
    this.actionBtnBg.fillStyle(isCheer ? 0xffe082 : 0xa5d6a7, 0.65);
    this.actionBtnBg.fillRoundedRect(cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h * 0.44, 9);
    this.actionBtnBg.lineStyle(2.5, isCheer ? 0x6b3a08 : 0x2e5e22, 1);
    this.actionBtnBg.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 12);

    this.actionBtnTxt
      .setText(isCheer ? t('contest_showoff_btn') : t('contest_next_judge_btn'))
      .setColor(isCheer ? '#4e2700' : '#ffffff')
      .setFontSize(compact ? 14 : 17)
      .setPosition(cx, cy);
    this.actionBtnZone.setPosition(cx, cy).setSize(w, h);
  }

  private drawStaticStage(): void {
    const g = this.bgGfx;
    const W = this.W;
    const H = this.H;
    const compact = W < 620 || H < 460;
    g.clear();

    // Sunny sky & rolling village pasture hills
    g.fillStyle(0xcbe8f8, 1);
    g.fillRect(0, 0, W, this.stageTop * 0.72);
    g.fillStyle(0xb3db86, 1);
    g.fillRect(0, this.stageTop * 0.62, W, this.stageTop * 0.45);
    g.fillStyle(0x9ac86a, 1);
    g.fillEllipse(W * 0.18, this.stageTop * 0.72, W * 0.5, 64);
    g.fillEllipse(W * 0.82, this.stageTop * 0.74, W * 0.48, 58);

    // Rain tree foliage silhouettes framing far top corners
    g.fillStyle(0x6da34d, 0.85);
    g.fillCircle(24, this.stageTop - 22, compact ? 46 : 74);
    g.fillCircle(W - 24, this.stageTop - 22, compact ? 46 : 74);

    // Wooden Thai village contest stage deck
    g.fillStyle(0xd9b37c, 1);
    g.fillRect(0, this.stageTop, W, this.stageBottom - this.stageTop);
    // Warm plank horizontal seams
    g.lineStyle(1, 0xb5864c, 0.45);
    for (let y = this.stageTop + 26; y < this.stageBottom; y += 26) {
      g.lineBetween(0, y, W, y);
    }
    // Stage front wooden trim & bottom control deck
    g.fillStyle(0x8c5a2b, 1);
    g.fillRect(0, this.stageTop - 6, W, 8);
    g.fillStyle(0xf6ecd3, 1);
    g.fillRect(0, this.stageBottom, W, H - this.stageBottom);
    g.fillStyle(0x8c5a2b, 1);
    g.fillRect(0, this.stageBottom, W, 5);

    // Red velvet carpet runner down center of stage
    const carpW = Math.min(compact ? 148 : 236, W * 0.36);
    g.fillStyle(0xc6352b, 0.92);
    g.fillRect(W / 2 - carpW / 2, this.stageTop + 2, carpW, this.stageBottom - this.stageTop - 2);
    g.lineStyle(3, 0xffd54f, 0.9);
    g.lineBetween(W / 2 - carpW / 2 + 5, this.stageTop + 2, W / 2 - carpW / 2 + 5, this.stageBottom);
    g.lineBetween(W / 2 + carpW / 2 - 5, this.stageTop + 2, W / 2 + carpW / 2 - 5, this.stageBottom);

    // Draped wooden judge table across upper stage
    const tblW = Math.min(compact ? W - 44 : 520, W - 40);
    const tblH = compact ? 22 : 30;
    const tblY = this.stageTop + (compact ? 2 : 8);
    g.fillStyle(0x6e4219, 1);
    g.fillRoundedRect(W / 2 - tblW / 2, tblY, tblW, tblH, 6);
    g.fillStyle(0xfff5db, 0.96);
    g.fillRoundedRect(W / 2 - tblW / 2 + 4, tblY + 3, tblW - 8, tblH - 8, 4);
    g.lineStyle(2, 0xd98600, 0.9);
    g.strokeRoundedRect(W / 2 - tblW / 2 + 4, tblY + 3, tblW - 8, tblH - 8, 4);

    // 3 wooden showcase pedestals
    const pedW = compact ? Math.min(104, (W - 36) / 3) : 164;
    for (const c of this.contestants) {
      const ph = this.stageBottom - c.pedTopY - (compact ? 38 : 48);
      const px = c.pedX - pedW / 2;
      g.fillStyle(0x4a2c12, 0.25);
      g.fillRoundedRect(px + 3, c.pedTopY + 3, pedW, Math.max(18, ph), 8);
      g.fillStyle(c.isPlayer ? 0xffd54f : 0xe7cca0, 1);
      g.fillRoundedRect(px, c.pedTopY, pedW, Math.max(18, ph), 8);
      g.lineStyle(c.isPlayer ? 2.5 : 1.5, c.isPlayer ? 0xb86800 : 0x8f6233, 1);
      g.strokeRoundedRect(px, c.pedTopY, pedW, Math.max(18, ph), 8);
    }
  }

  private drawContestantPlaques(): void {
    const compact = this.W < 620 || this.H < 460;
    const pw = compact ? Math.min(106, (this.W - 32) / 3) : 168;
    const ph = compact ? 34 : 42;
    const py = this.stageBottom - ph / 2 - 4;

    for (const c of this.contestants) {
      c.plaqueBg.clear();
      c.plaqueBg.fillStyle(c.isPlayer ? 0xfff3c4 : 0xfdf6e4, 0.97);
      c.plaqueBg.fillRoundedRect(c.pedX - pw / 2, py - ph / 2, pw, ph, 7);
      c.plaqueBg.lineStyle(c.isPlayer ? 2 : 1.3, c.isPlayer ? 0xd98600 : 0x9b6e3f, 1);
      c.plaqueBg.strokeRoundedRect(c.pedX - pw / 2, py - ph / 2, pw, ph, 7);

      c.nameTxt.setFontSize(compact ? 11 : 14).setPosition(c.pedX, py - (compact ? 7 : 9));

      // Live running score total as judges reveal paddles
      let running = 0;
      for (let k = 0; k < this.judgeStep; k++) running += c.scores[k];
      const subText = this.judgeStep > 0
        ? `${running.toFixed(1)} / ${(this.judgeStep * 10).toFixed(0)}`
        : c.ownerLabel;
      c.scoreTxt
        .setText(subText)
        .setFontSize(compact ? 10 : 12)
        .setPosition(c.pedX, py + (compact ? 8 : 10));
    }
  }

  private drawJudgePaddles(): void {
    const compact = this.W < 620 || this.H < 460;
    const pw = compact ? 52 : 66;
    const ph = compact ? 28 : 34;

    for (let i = 0; i < this.judges.length; i++) {
      const j = this.judges[i];
      const jx = j.sprite.x;
      const headTop = j.baseY - Math.max(compact ? 38 : 58, j.sprite.displayHeight);
      const baseTop = headTop - ph / 2 - (compact ? 6 : 8);
      j.paddleLabelTxt
        .setFontSize(compact ? 10 : 12)
        .setPosition(jx, this.stageTop + (compact ? 13 : 22));

      j.paddleBg.clear();
      if (!j.revealed) {
        j.paddleScoreTxt.setVisible(false);
        continue;
      }
      const lift = (1 - j.revealAnim) * 14;
      const cy = baseTop + lift;
      // Wooden handle stick extending neatly to just above head
      j.paddleBg.fillStyle(0x7c4b1e, 1);
      j.paddleBg.fillRect(jx - 2, cy + ph / 2 - 1, 4, compact ? 9 : 11);
      // Cream-gold score paddle sign
      j.paddleBg.fillStyle(0xfff9e6, 0.98);
      j.paddleBg.fillRoundedRect(jx - pw / 2, cy - ph / 2, pw, ph, 7);
      j.paddleBg.lineStyle(2, 0xd98600, 1);
      j.paddleBg.strokeRoundedRect(jx - pw / 2, cy - ph / 2, pw, ph, 7);

      const pScore = this.plan.playerScores[i];
      j.paddleScoreTxt
        .setText(pScore.toFixed(1))
        .setFontSize(compact ? 14 : 18)
        .setPosition(jx, cy)
        .setVisible(true);
    }
  }

  private drawSpotlight(): void {
    const g = this.spotlightGfx;
    g.clear();
    let targetX = this.contestants[1]?.pedX ?? this.W / 2;
    let color = 0xfff3b0;
    let alpha = 0.22;

    if (this.phase === 'result') {
      if (this.plan.outcome === 'gold') {
        targetX = this.contestants[1]?.pedX ?? this.W / 2;
        color = 0xffe066;
        alpha = 0.30;
      } else {
        targetX = this.contestants[0]?.pedX ?? this.W / 3;
        color = 0xffe8a3;
        alpha = 0.24;
      }
    }

    g.fillStyle(color, alpha);
    g.fillTriangle(targetX - 18, 0, targetX + 18, 0, targetX - 90, this.stageBottom - 16);
    g.fillTriangle(targetX + 18, 0, targetX + 90, this.stageBottom - 16, targetX - 90, this.stageBottom - 16);
  }

  private handlePrimaryAction(): void {
    if (this.phase === 'cheer') {
      this.phase = 'judging';
      this.judgeStep = 0;
      this.judgeTimer = 0.25;
      const playerSlot = this.contestants[1];
      if (playerSlot) {
        playerSlot.hop = 1.0;
        this.spawnSparkles(playerSlot.pedX, playerSlot.pedTopY - 36);
        this.calloutTxt
          .setText(t('contest_showoff_callout'))
          .setPosition(playerSlot.pedX, playerSlot.pedTopY - Math.max(66, playerSlot.sprite.displayHeight + 12))
          .setAlpha(1)
          .setVisible(true);
        this.calloutTimer = 1.0;
      }
      for (const c of this.crowd) c.hop = 1.0;
      this.initData.onSfx('win');
      const compact = this.W < 620 || this.H < 460;
      this.drawActionButton(this.W / 2, this.stageBottom + (this.H - this.stageBottom) / 2, compact ? Math.min(248, this.W - 36) : 268, compact ? 42 : 50, compact);
      return;
    }

    if (this.phase === 'judging') {
      if (this.judgeStep < 3) {
        this.revealNextJudge();
      } else {
        this.enterResultPhase();
      }
    }
  }

  private revealNextJudge(): void {
    if (this.judgeStep >= 3) return;
    const j = this.judges[this.judgeStep];
    if (j) {
      j.revealed = true;
      j.revealAnim = 0;
    }
    this.judgeStep++;
    this.judgeTimer = 0.85;
    for (const c of this.crowd) c.hop = 0.6;
    this.initData.onSfx('bell');
    this.drawContestantPlaques();
    this.drawJudgePaddles();
    if (this.judgeStep >= 3) {
      this.judgeTimer = 0.95;
    }
  }

  private enterResultPhase(): void {
    if (this.phase === 'result') return;
    this.phase = 'result';
    for (let i = 0; i < 3; i++) {
      this.judges[i].revealed = true;
      this.judges[i].revealAnim = 1;
    }
    this.judgeStep = 3;
    this.drawContestantPlaques();
    this.drawJudgePaddles();
    this.drawSpotlight();
    this.actionBtnBg.clear().setVisible(false);
    this.actionBtnTxt.setVisible(false);
    this.actionBtnZone.setVisible(false);

    if (!this.confettiFired && (this.plan.outcome === 'gold' || this.plan.outcome === 'silver')) {
      this.confettiFired = true;
      this.spawnConfetti();
      this.initData.onSfx('win');
    } else {
      this.initData.onSfx('bell');
    }
    for (const c of this.crowd) c.hop = 1.0;
    this.showResultOverlay();
  }

  private spawnSparkles(x: number, y: number): void {
    for (const p of this.sparkles) {
      p.active = true;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.3;
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 68;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 28;
      p.obj.setPosition(x, y).setAlpha(1).setVisible(true);
    }
  }

  private spawnConfetti(): void {
    for (const p of this.confetti) {
      p.active = true;
      p.life = 0;
      p.maxLife = 1.6 + Math.random() * 1.1;
      p.vx = (Math.random() - 0.5) * 180;
      p.vy = -(90 + Math.random() * 140);
      p.obj.setPosition(this.W * 0.5 + (Math.random() - 0.5) * 260, this.H * 0.36).setAlpha(1).setVisible(true);
    }
  }

  private updatePool(pool: ConfettiDot[], dt: number, gravity: number): void {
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

  private showResultOverlay(): void {
    this.resultContainer?.destroy(true);
    const W = this.W;
    const H = this.H;
    const compact = W < 560 || H < 440;
    const cw = Math.min(456, W - 28);
    const ch = Math.min(316, H - 24);
    const c = this.add.container(W / 2, H / 2).setDepth(210);

    const dim = this.add.rectangle(0, 0, W, H, 0x261607, 0.54).setInteractive();
    const card = this.add.graphics();
    card.fillStyle(0xfff9ea, 1);
    card.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 16);
    card.lineStyle(3.5, 0x8b5624, 1);
    card.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 16);

    const outcomeTitle =
      this.plan.outcome === 'gold'
        ? t('contest_result_gold')
        : this.plan.outcome === 'silver'
          ? t('contest_result_silver')
          : t('contest_result_try_again');
    const titleColor = this.plan.outcome === 'gold' ? '#b86800' : this.plan.outcome === 'silver' ? '#45677b' : '#6b4928';

    const titleTxt = this.add
      .text(0, -ch / 2 + (compact ? 26 : 32), outcomeTitle, {
        fontFamily: FONT_UI,
        fontSize: compact ? '19px' : '23px',
        fontStyle: 'bold',
        color: titleColor,
      })
      .setOrigin(0.5);

    const unit = isThai() ? 'บาท' : 'THB';
    const bonusName = this.plan.bonusItem ? t(`contest_bonus_${this.plan.bonusItem}`) : '';
    const rewardLine =
      this.plan.prize > 0
        ? bonusName
          ? t('contest_reward_with_bonus', { money: this.plan.prize.toLocaleString(), unit, bonus: bonusName })
          : t('contest_reward_money', { money: this.plan.prize.toLocaleString(), unit })
        : t('contest_retry_hint');

    const subTxt = this.add
      .text(0, -ch / 2 + (compact ? 49 : 59), rewardLine, {
        fontFamily: FONT_UI,
        fontSize: compact ? '12px' : '14px',
        fontStyle: 'bold',
        color: this.plan.prize > 0 ? '#2e7d32' : '#7a5634',
        align: 'center',
        wordWrap: { width: cw - 32 },
      })
      .setOrigin(0.5);

    const sorted = [...this.contestants].sort((a, b) => b.total - a.total);
    const rows: Phaser.GameObjects.GameObject[] = [dim, card, titleTxt, subTxt];
    const rowStartY = -ch / 2 + (compact ? 88 : 104);
    const rowStep = compact ? 38 : 44;
    const rowW = cw - 36;

    for (let i = 0; i < sorted.length; i++) {
      const r = sorted[i];
      const ry = rowStartY + i * rowStep;
      const rh = compact ? 32 : 36;
      card.fillStyle(r.isPlayer ? 0xfff0be : 0xf7ecd4, 1);
      card.fillRoundedRect(-rowW / 2, ry - rh / 2, rowW, rh, 8);
      card.lineStyle(r.isPlayer ? 2 : 1, r.isPlayer ? 0xd98600 : 0xc4a478, 1);
      card.strokeRoundedRect(-rowW / 2, ry - rh / 2, rowW, rh, 8);

      const rankTxt = this.add
        .text(-rowW / 2 + 18, ry, `#${i + 1}`, {
          fontFamily: FONT_UI,
          fontSize: compact ? '13px' : '15px',
          fontStyle: 'bold',
          color: i === 0 ? '#b86800' : '#5e4226',
        })
        .setOrigin(0, 0.5);

      const nameTxt = this.add
        .text(-rowW / 2 + 52, ry, `${r.name} (${r.ownerLabel})`, {
          fontFamily: FONT_UI,
          fontSize: compact ? '12px' : '14px',
          fontStyle: r.isPlayer ? 'bold' : 'normal',
          color: '#42280f',
        })
        .setOrigin(0, 0.5);

      const totTxt = this.add
        .text(rowW / 2 - 14, ry, `${r.total.toFixed(1)} / 30`, {
          fontFamily: FONT_UI,
          fontSize: compact ? '12px' : '14px',
          fontStyle: 'bold',
          color: r.isPlayer ? '#a65a00' : '#6b4d2e',
        })
        .setOrigin(1, 0.5);

      rows.push(rankTxt, nameTxt, totTxt);
    }

    // Back to Village Plaza button
    const btnY = ch / 2 - (compact ? 30 : 36);
    const bw = Math.min(220, cw - 48);
    const bh = compact ? 36 : 42;
    const btnG = this.add.graphics();
    btnG.fillStyle(0x4f8a2b, 1);
    btnG.fillRoundedRect(-bw / 2, btnY - bh / 2, bw, bh, 10);
    const btnTxt = this.add
      .text(0, btnY, t('contest_back_plaza'), {
        fontFamily: FONT_UI,
        fontSize: compact ? '13px' : '15px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    const btnZone = this.add.zone(0, btnY, bw, bh).setInteractive({ useHandCursor: true });
    btnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      this.initData.onExit();
    });
    rows.push(btnG, btnTxt, btnZone);

    c.add(rows);
    this.resultContainer = c;
  }

  override update(time: number, dms: number): void {
    const dt = Math.min(0.05, dms / 1000);
    const nowSec = time / 1000;
    this.elapsed += dt;

    // Swaying festive Thai temple-fair bunting overhead above crowd
    const bg = this.buntingGfx;
    bg.clear();
    const flagColors = [0xe53935, 0xffca28, 0x26a69a, 0xff8a65, 0xfff8e1];
    const compact = this.W < 620 || this.H < 460;
    const topY = Math.max(46, this.stageTop - (compact ? 58 : 96));
    bg.lineStyle(1.5, 0x7a542d, 0.8);
    bg.lineBetween(0, topY, this.W, topY);
    for (let x = 14, idx = 0; x < this.W; x += 28, idx++) {
      const sway = Math.sin(nowSec * 3.0 + idx * 0.55) * 2.2;
      bg.fillStyle(flagColors[idx % flagColors.length], 0.92);
      bg.fillTriangle(x - 10, topY, x + 10, topY, x + sway, topY + 13);
    }

    // Crowd cheering hop
    for (const c of this.crowd) {
      if (c.hop > 0) c.hop = Math.max(0, c.hop - dt * 1.9);
      const bob = Math.abs(Math.sin(nowSec * (3.8 + c.hop * 6) + c.phase)) * (2 + c.hop * 8);
      c.sprite.y = c.baseY - bob;
    }

    // Contestants gentle idle & showoff hop
    for (const c of this.contestants) {
      if (c.hop > 0) c.hop = Math.max(0, c.hop - dt * 2.0);
      const idle = Math.sin(nowSec * 2.6 + c.pedX * 0.02) * 1.5;
      const jump = Math.sin(c.hop * Math.PI) * 18;
      c.sprite.y = c.pedTopY - 2 - jump + idle;
    }

    // Animate judge paddles rising smoothly
    let paddleMoved = false;
    for (const j of this.judges) {
      if (j.revealed && j.revealAnim < 1) {
        j.revealAnim = Math.min(1, j.revealAnim + dt * 5.2);
        paddleMoved = true;
      }
    }
    if (paddleMoved) this.drawJudgePaddles();

    // Auto-step judges during judging beat
    if (this.phase === 'judging') {
      this.judgeTimer -= dt;
      if (this.judgeTimer <= 0) {
        if (this.judgeStep < 3) this.revealNextJudge();
        else this.enterResultPhase();
      }
    }

    if (this.calloutTimer > 0) {
      this.calloutTimer = Math.max(0, this.calloutTimer - dt);
      this.calloutTxt.y -= dt * 22;
      this.calloutTxt.setAlpha(Math.min(1, this.calloutTimer * 2.2));
      if (this.calloutTimer <= 0) this.calloutTxt.setVisible(false);
    }

    this.updatePool(this.sparkles, dt, 60);
    this.updatePool(this.confetti, dt, 180);
  }

  /** Dev/QA deterministic state controller for live screenshot inspection. */
  qaSetPhase(target: 'cheer' | 'judging' | 'result'): void {
    if (target === 'cheer') {
      this.phase = 'cheer';
      this.judgeStep = 0;
      this.resultContainer?.destroy(true);
      this.resultContainer = null;
      for (const j of this.judges) { j.revealed = false; j.revealAnim = 0; }
      this.layoutAll();
      return;
    }
    if (target === 'judging') {
      this.phase = 'judging';
      this.resultContainer?.destroy(true);
      this.resultContainer = null;
      this.judgeStep = 3;
      this.judgeTimer = 99; // hold steady for QA screenshot!
      for (const j of this.judges) { j.revealed = true; j.revealAnim = 1; }
      this.layoutAll();
      return;
    }
    this.enterResultPhase();
  }

  qaState(): { category: string; phase: string; outcome: string; judgeStep: number; playerTotal: number } {
    return {
      category: this.plan.category,
      phase: this.phase,
      outcome: this.plan.outcome,
      judgeStep: this.judgeStep,
      playerTotal: this.plan.playerTotal,
    };
  }
}
