/* Living World Ambiance, Shop Signboards, Lantern Glows, Scaffold, Butterflies, Birds & Speech Bubbles (Phase 5.0).
 * Ports v4.36 game8.js:178-194,348-357 + world.js:292-317,1080-1106,1385-1393 + game4.js:71-116,157-183 + game12.js:90-94. */
import Phaser from 'phaser';
import { addImg, getFrameSize, hasFrame } from '../../assets';
import { buildingStatus, CARP_JOBS, contestDay, isChickenFestDay, isFestivalDay, NPCS, ROOM_NPC, type GameState, type ShopRoom } from '../../core';
import { isThai, t } from '../../i18n';
import { isWater, nearestWalkable, roomAt, TS, type WorldMap } from './map';

const SHOP_SIGNS: Array<[string, number, number]> = [
  ['shop',       36,  6.5],
  ['clinic',     43,  6.5],
  ['smithy',     49,  6.5],
  ['restaurant', 36, 17.5],
  ['tent',       42, 17.5],
  ['hut',        59, 15.5],
  ['carpenter',  29, 16.5],
  ['rancher',    22, 16.5],
];

const LANTERN_ANCHORS: Array<[number, number]> = [
  [5, 4.5], [13, 4.5], [26, 5.5], [36, 6.2], [43, 6.2], [49, 6.2],
  [36, 17.2], [42, 17.2], [59, 15.2], [29, 16.2], [22, 16.2],
  [40, 11], [44, 11], [48, 17.2], [66, 24.5], [36, 24.5],
  [72, 3.8], [9, 8.2], [19, 15.2],
];

function shopOpenDaysLabel(room: string, thai: boolean): string {
  const npcId = ROOM_NPC[room as ShopRoom];
  if (!npcId || npcId === 'pha') return thai ? 'เปิดทุกวัน' : 'Open Daily';
  const hol = NPCS[npcId].holiday;
  if (hol === 6) return thai ? 'จ–ส' : 'Mon–Sat';
  if (hol === 0) return thai ? 'อ–อา' : 'Tue–Sun';
  const offTh: Record<number, string> = { 1: 'หยุด อ.', 2: 'หยุด พ.', 3: 'หยุด พฤ.', 4: 'หยุด ศ.', 5: 'หยุด ส.' };
  const offEn: Record<number, string> = { 1: 'Off Tue', 2: 'Off Wed', 3: 'Off Thu', 4: 'Off Fri', 5: 'Off Sat' };
  return (thai ? offTh[hol] : offEn[hol]) ?? (thai ? 'เปิดทุกวัน' : 'Open Daily');
}

interface SignEntry {
  room: string;
  board: Phaser.GameObjects.Image;
  txt: Phaser.GameObjects.Text;
  hrs: Phaser.GameObjects.Text;
  days: Phaser.GameObjects.Text;
  lastKey: string;
}

const BIRD_TARGET_WORLD_H = 8.4; // ~0.52 tile (true sparrow proportion; 96px sprite -> scale ~0.0875)

interface CritterFly {
  sp: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hx: number;
  hy: number;
  ph: number;
  spd: number;
  flee: boolean;
}

interface BirdCritter {
  sp: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hx: number;
  hy: number;
  baseScale: number;
  ph: number;
  facing: 1 | -1; // 1 = right (native critter_bird art faces right), -1 = left
  state: 'perch' | 'hop' | 'peck' | 'flee' | 'respawn';
  stateTimer: number;
  hopStartX: number;
  hopTargetX: number;
  hopDur: number;
  fleeDir: 1 | -1;
  alpha: number;
}

export class WorldAmbiance {
  private signs: SignEntry[] = [];
  private lanterns: Phaser.GameObjects.Ellipse[] = [];
  private festBunting: Phaser.GameObjects.Graphics | null = null;
  private scaffold: Phaser.GameObjects.Image | null = null;
  private butterflies: CritterFly[] = [];
  private birds: BirdCritter[] = [];
  private promptText: Phaser.GameObjects.Text | null = null;
  private signClock = 0;

  constructor(private scene: Phaser.Scene, private map: WorldMap) {}

  getSignsCount(): number {
    return this.signs.length;
  }

  build(): void {
    this.destroyAll();
    this.buildSigns();
    this.buildLanterns();
    this.buildFestivalDecor();
    this.buildScaffold();
    this.buildCritters();
    this.promptText = this.scene.add
      .text(0, 0, '', {
        fontFamily: 'Mitr, sans-serif',
        fontSize: '18px',
        color: '#3a2214',
        backgroundColor: 'rgba(255,248,230,0.92)',
        padding: { x: 8, y: 4 },
        resolution: 2,
      })
      .setOrigin(0.5, 1)
      .setScale(0.32)
      .setDepth(145500)
      .setVisible(false);
    this.promptText.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }

  private buildSigns(): void {
    if (!hasFrame(this.scene, 'sign_shop')) return;
    const srcBoard = getFrameSize(this.scene, 'sign_shop');
    const bwScale = 26 / Math.max(1, srcBoard?.width || 128);

    for (const [room, dx, dy] of SHOP_SIGNS) {
      const x = (dx + 1.85) * TS;
      const y = (dy + 0.1) * TS;
      const baseDepth = (dy + 0.5) * TS - 1.5;
      const board = addImg(this.scene, x, y, 'sign_shop').setOrigin(0.5, 1).setScale(bwScale).setDepth(baseDepth);
      const rawTitle = t(`signs.${room}.title`);
      const name = room === 'rancher'
        ? (isThai() ? 'ร้านปศุสัตว์ลุงเสก' : "Uncle Sek's Ranch")
        : rawTitle.startsWith('signs.') ? room : rawTitle;
      // 3-line wood-engraved dark walnut ink layout cleanly centered inside wood plank
      const txt = this.scene.add
        .text(x, y - board.displayHeight * 0.57, name, {
          fontFamily: 'Mitr, sans-serif',
          fontSize: '19px',
          fontStyle: 'bold',
          color: '#3a1e0c',
          align: 'center',
          padding: { x: 4, y: 5 },
          resolution: 3,
          shadow: { offsetX: 0, offsetY: 1.5, color: 'rgba(244, 218, 178, 0.45)', blur: 0, fill: true },
        })
        .setOrigin(0.5)
        .setAlpha(0.93)
        .setDepth(baseDepth + 0.2);
      txt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const maxW = board.displayWidth * 0.84;
      const baseTitleScale = 0.175;
      txt.setScale(txt.width * baseTitleScale > maxW && txt.width > 0 ? maxW / txt.width : baseTitleScale);

      const hrs = this.scene.add
        .text(x, y - board.displayHeight * 0.37, '', {
          fontFamily: 'Mitr, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#4e2d18',
          align: 'center',
          padding: { x: 3, y: 4 },
          resolution: 3,
          shadow: { offsetX: 0, offsetY: 1, color: 'rgba(244, 218, 178, 0.4)', blur: 0, fill: true },
        })
        .setOrigin(0.5)
        .setAlpha(0.9)
        .setScale(0.145)
        .setDepth(baseDepth + 0.2);
      hrs.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);

      const days = this.scene.add
        .text(x, y - board.displayHeight * 0.18, '', {
          fontFamily: 'Mitr, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#5c3822',
          align: 'center',
          padding: { x: 3, y: 4 },
          resolution: 3,
          shadow: { offsetX: 0, offsetY: 1, color: 'rgba(244, 218, 178, 0.38)', blur: 0, fill: true },
        })
        .setOrigin(0.5)
        .setAlpha(0.9)
        .setScale(0.155)
        .setDepth(baseDepth + 0.2);
      days.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);

      this.signs.push({ room, board, txt, hrs, days, lastKey: '' });
    }
  }

  private buildLanterns(): void {
    // R5-P2 #23 fix: subtle warm night lantern halos (ONLY visible after dusk 18:00..06:00)
    for (const [lx, ly] of LANTERN_ANCHORS) {
      const glow = this.scene.add
        .ellipse(lx * TS + 8, ly * TS + 4, 24, 18, 0xffd27a, 0.24)
        .setBlendMode('ADD')
        .setDepth(135000)
        .setVisible(false);
      this.lanterns.push(glow);
    }
  }

  private buildFestivalDecor(): void {
    // R5-P2 #23 fix: festive colorful village-square bunting flags shown on festival/contest days
    const g = this.scene.add.graphics().setDepth(136000).setVisible(false);
    const colors = [0xff6b9d, 0xffd84a, 0x5fd0ff, 0x7be07b, 0xff9b54];
    const spans: Array<[number, number, number, number]> = [
      [35 * TS, 9.2 * TS, 42 * TS, 9.2 * TS],
      [42 * TS, 9.2 * TS, 49 * TS, 9.2 * TS],
      [35 * TS, 13.6 * TS, 42 * TS, 13.6 * TS],
      [42 * TS, 13.6 * TS, 49 * TS, 13.6 * TS],
    ];
    for (const [x1, y1, x2, y2] of spans) {
      g.lineStyle(1, 0x7a4e2a, 0.85);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.strokePath();
      const count = 8;
      for (let i = 0; i < count; i++) {
        const fx = x1 + ((x2 - x1) * (i + 0.5)) / count;
        const fy = y1 + Math.sin((i / count) * Math.PI) * 3;
        g.fillStyle(colors[i % colors.length], 0.92);
        g.fillTriangle(fx - 4, fy, fx + 4, fy, fx, fy + 7);
      }
    }
    this.festBunting = g;
  }

  private buildScaffold(): void {
    if (!hasFrame(this.scene, 'p_scaffold')) return;
    const src = getFrameSize(this.scene, 'p_scaffold');
    const sc = 32 / Math.max(1, src?.width || 128);
    this.scaffold = addImg(this.scene, 0, 0, 'p_scaffold')
      .setOrigin(0.5, 1)
      .setScale(sc)
      .setVisible(false);
  }

  private buildCritters(): void {
    const bKey = hasFrame(this.scene, 'critter_butterfly') ? 'critter_butterfly' : null;
    if (bKey) {
      const spots: Array<[number, number]> = [[9, 13], [15, 15], [31, 12], [44, 14], [54, 12], [63, 19], [28, 25]];
      spots.forEach(([sx, sy], i) => {
        const sp = addImg(this.scene, sx * TS, sy * TS, bKey).setScale(0.075).setDepth(120000);
        this.butterflies.push({ sp, x: sx * TS, y: sy * TS, hx: sx * TS, hy: sy * TS, ph: i * 1.3, spd: 1 + (i % 3) * 0.25, flee: false });
      });
    }
    const birdKey = hasFrame(this.scene, 'critter_bird') ? 'critter_bird' : null;
    if (birdKey) {
      const bSpots: Array<[number, number]> = [[20, 12], [35, 11], [46, 13], [61, 18], [12, 26], [30, 29]];
      bSpots.forEach(([sx, sy], i) => {
        const [bx, by] = isWater(this.map, sx, sy) ? nearestWalkable(this.map, sx, sy) : [sx, sy];
        const sp = addImg(this.scene, bx * TS, by * TS, birdKey).setOrigin(0.5, 1).setDepth(by * TS);
        const srcH = Math.max(1, getFrameSize(this.scene, birdKey)?.height || 96);
        const baseScale = BIRD_TARGET_WORLD_H / srcH;
        const facing: 1 | -1 = i % 2 === 0 ? 1 : -1;
        sp.setScale(baseScale).setFlipX(facing < 0);
        this.birds.push({
          sp,
          x: bx * TS,
          y: by * TS,
          hx: bx * TS,
          hy: by * TS,
          baseScale,
          ph: i * 1.15,
          facing,
          state: 'perch',
          stateTimer: 1.2 + (i % 3) * 0.7,
          hopStartX: bx * TS,
          hopTargetX: bx * TS,
          hopDur: 0.26,
          fleeDir: facing,
          alpha: 1,
        });
      });
    }
  }

  refreshSigns(s: GameState, room: string, isShopOnDuty?: (shopRoom: string) => boolean): void {
    const isOut = room === 'out';
    for (const sg of this.signs) {
      sg.board.setVisible(isOut);
      sg.txt.setVisible(isOut);
      sg.hrs.setVisible(isOut);
      sg.days.setVisible(isOut);
      if (!isOut) continue;
      const st = buildingStatus(s, sg.room);
      const isOpen = st.open && (!isShopOnDuty || isShopOnDuty(sg.room));
      const thai = isThai();
      const key = `${st.state}|${isOpen}|${st.openH}|${st.closeH}|${thai}`;
      if (sg.lastKey === key) continue;
      sg.lastKey = key;
      const rawTitle = t(`signs.${sg.room}.title`);
      const name = sg.room === 'rancher'
        ? (thai ? 'ร้านปศุสัตว์ลุงเสก' : "Uncle Sek's Ranch")
        : rawTitle.startsWith('signs.') ? sg.room : rawTitle;
      sg.txt.setText(name);
      sg.txt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const maxW = sg.board.displayWidth * 0.84;
      const baseTitleScale = 0.175;
      sg.txt.setScale(sg.txt.width * baseTitleScale > maxW && sg.txt.width > 0 ? maxW / sg.txt.width : baseTitleScale);

      const hrSpan = `${String(st.openH).padStart(2, '0')}:00 - ${String(st.closeH).padStart(2, '0')}:00`;
      const dayLbl = shopOpenDaysLabel(sg.room, thai);
      if (isOpen) {
        sg.board.clearTint();
        sg.txt.setAlpha(0.93);
        sg.hrs.setColor('#4e2d18').setAlpha(0.9).setText(hrSpan);
        sg.days.setColor('#5c3822').setAlpha(0.88).setText(dayLbl);
      } else {
        sg.board.setTint(0xd8cbb9);
        sg.txt.setAlpha(0.76);
        sg.hrs.setColor('#66402a').setAlpha(0.82).setText(hrSpan);
        sg.days.setColor('#7e3226').setAlpha(0.88).setText(`${dayLbl} · ${thai ? 'ปิด' : 'Closed'}`);
      }
      const maxHrW = sg.board.displayWidth * 0.84;
      const baseHrScale = 0.145;
      sg.hrs.setScale(sg.hrs.width * baseHrScale > maxHrW && sg.hrs.width > 0 ? maxHrW / sg.hrs.width : baseHrScale);
      sg.hrs.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);

      const maxDayW = sg.board.displayWidth * 0.82;
      const baseDayScale = 0.155;
      sg.days.setScale(sg.days.width * baseDayScale > maxDayW && sg.days.width > 0 ? maxDayW / sg.days.width : baseDayScale);
      sg.days.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }

  update(
    dt: number,
    nowMs: number,
    s: GameState,
    room: string,
    px: number,
    py: number,
    promptLabel: string,
    isShopOnDuty?: (shopRoom: string) => boolean,
  ): void {
    const isOut = room === 'out';
    this.signClock += dt;
    if (this.signClock >= 0.45) {
      this.signClock = 0;
      this.refreshSigns(s, room, isShopOnDuty);
    }

    // Warm night lanterns (R5-P2 #23)
    const minOfDay = ((s.time.min % 1440) + 1440) % 1440;
    const hour = minOfDay / 60;
    const isNight = hour >= 18 || hour < 6;
    const tSec = nowMs / 1000;
    for (let i = 0; i < this.lanterns.length; i++) {
      const l = this.lanterns[i];
      l.setVisible(isOut && isNight);
      if (isOut && isNight) {
        l.setAlpha(0.19 + Math.sin(tSec * 2.4 + i) * 0.05);
      }
    }

    // Festival bunting in village square on festival/contest days (R5-P2 #23)
    if (this.festBunting) {
      const hasFest = isFestivalDay(s) || isChickenFestDay(s) || contestDay(s, 'cow') || contestDay(s, 'sheep');
      this.festBunting.setVisible(isOut && hasFest);
    }

    // Carpenter scaffold when job active
    if (this.scaffold) {
      const job = s.p43.job;
      if (job && CARP_JOBS[job.id]) {
        const [jx, jy] = CARP_JOBS[job.id].site;
        this.scaffold
          .setPosition((jx - 1) * TS + 8, (jy + 1) * TS)
          .setDepth((jy + 1) * TS - 1)
          .setVisible(room === roomAt(this.map, jx, jy));
      } else {
        this.scaffold.setVisible(false);
      }
    }

    // Butterflies (R5-P2 #22: hidden during rain, storm, snow, and night!)
    const showButterflies = isOut && s.weather.today === 'sunny' && hour >= 6 && hour < 18;
    for (const b of this.butterflies) {
      b.sp.setVisible(showButterflies);
      if (!showButterflies) continue;
      b.x = b.hx + Math.sin(tSec * b.spd + b.ph) * 20;
      b.y = b.hy + Math.cos(tSec * b.spd * 1.4 + b.ph) * 10;
      b.sp.setPosition(b.x, b.y).setAngle(Math.sin(tSec * 6 + b.ph) * 12).setScale(0.065 + Math.abs(Math.sin(tSec * 12 + b.ph)) * 0.02, 0.075);
    }

    // Birds: hidden during rain, storm, and night; animated perch/hop/peck/flee/respawn in fair daytime
    const showBirds = isOut && s.weather.today !== 'rain' && s.weather.today !== 'storm' && hour >= 6 && hour < 18;
    for (const bd of this.birds) {
      if (!showBirds) {
        bd.sp.setVisible(false);
        if (bd.state === 'flee' || bd.state === 'respawn') {
          bd.x = bd.hx;
          bd.y = bd.hy;
          bd.state = 'perch';
          bd.stateTimer = 1.6;
          bd.alpha = 1;
        }
        continue;
      }
      bd.sp.setVisible(true);
      const dist = Math.hypot(px - bd.x, py - bd.y);
      if (dist < 32 && bd.state !== 'flee' && bd.state !== 'respawn') {
        bd.state = 'flee';
        bd.fleeDir = bd.x >= px ? 1 : -1;
        bd.facing = bd.fleeDir;
        bd.alpha = 1;
      }

      let drawY = bd.y;
      let sx = bd.baseScale;
      let sy = bd.baseScale;
      let angle = 0;

      if (bd.state === 'flee') {
        bd.x += 58 * dt * bd.fleeDir;
        bd.y -= 46 * dt;
        const flap = Math.sin(tSec * 28 + bd.ph);
        drawY = bd.y + flap * 1.4;
        sx = bd.baseScale * (1.06 - Math.abs(flap) * 0.08);
        sy = bd.baseScale * (0.76 + Math.abs(flap) * 0.34);
        angle = -bd.fleeDir * (14 + flap * 8);
        const fleeDist = Math.hypot(bd.x - bd.hx, bd.y - bd.hy);
        bd.alpha = fleeDist > 105 ? Math.max(0, 1 - (fleeDist - 105) / 50) : 1;
        if (fleeDist > 155) {
          bd.state = 'respawn';
          bd.stateTimer = 4.5;
          bd.x = bd.hx;
          bd.y = bd.hy;
          bd.alpha = 0;
        }
      } else if (bd.state === 'respawn') {
        bd.stateTimer -= dt;
        if (bd.stateTimer <= 0 && Math.hypot(px - bd.hx, py - bd.hy) > 56) {
          bd.alpha = Math.min(1, bd.alpha + dt * 2.2);
          if (bd.alpha >= 1) {
            bd.state = 'perch';
            bd.stateTimer = 1.8 + Math.random() * 1.8;
          }
        }
      } else if (bd.state === 'hop') {
        bd.stateTimer -= dt;
        const u = Math.max(0, Math.min(1, 1 - bd.stateTimer / bd.hopDur));
        bd.x = bd.hopStartX + (bd.hopTargetX - bd.hopStartX) * u;
        const arc = Math.sin(u * Math.PI);
        drawY = bd.y - arc * 4.5;
        sx = bd.baseScale * (1 - arc * 0.08);
        sy = bd.baseScale * (1 + arc * 0.12);
        angle = bd.facing * (u - 0.5) * 10;
        if (bd.stateTimer <= 0) {
          bd.x = bd.hopTargetX;
          bd.state = 'perch';
          bd.stateTimer = 1.6 + Math.random() * 2.2;
        }
      } else if (bd.state === 'peck') {
        bd.stateTimer -= dt;
        const u = Math.max(0, Math.min(1, 1 - bd.stateTimer / 0.56));
        const pulse = Math.max(0, Math.sin(u * Math.PI * 2));
        angle = bd.facing * pulse * 18;
        sx = bd.baseScale * (1 + pulse * 0.05);
        sy = bd.baseScale * (1 - pulse * 0.07);
        if (bd.stateTimer <= 0) {
          bd.state = 'perch';
          bd.stateTimer = 1.5 + Math.random() * 2.1;
        }
      } else {
        // 'perch': subtle breathing + periodic transition to hop, peck, or look around
        const breath = Math.sin(tSec * 3.4 + bd.ph);
        sx = bd.baseScale * (1 - breath * 0.02);
        sy = bd.baseScale * (1 + breath * 0.025);
        bd.stateTimer -= dt;
        if (bd.stateTimer <= 0) {
          const r = Math.random();
          if (r < 0.45) {
            const step = (5 + Math.random() * 5) * (Math.random() < 0.5 ? 1 : -1);
            const nextX = Math.max(bd.hx - 14, Math.min(bd.hx + 14, bd.x + step));
            bd.facing = nextX >= bd.x ? 1 : -1;
            bd.hopStartX = bd.x;
            bd.hopTargetX = nextX;
            bd.hopDur = 0.26;
            bd.state = 'hop';
            bd.stateTimer = bd.hopDur;
          } else if (r < 0.8) {
            bd.state = 'peck';
            bd.stateTimer = 0.56;
          } else {
            bd.facing = bd.facing === 1 ? -1 : 1;
            bd.stateTimer = 1.4 + Math.random() * 1.8;
          }
        }
      }

      bd.sp
        .setPosition(bd.x, drawY)
        .setScale(sx, sy)
        .setFlipX(bd.facing < 0)
        .setAngle(angle)
        .setAlpha(bd.alpha)
        .setDepth(bd.state === 'flee' ? 140000 : bd.y);
    }

    // Floating contextual prompt
    if (this.promptText) {
      if (promptLabel) {
        this.promptText.setText(promptLabel).setPosition(px, py - 32 - Math.sin(tSec * 4) * 1.5).setVisible(true);
      } else {
        this.promptText.setVisible(false);
      }
    }
  }

  destroyAll(): void {
    for (const sg of this.signs) {
      sg.board.destroy();
      sg.txt.destroy();
      sg.hrs.destroy();
      sg.days.destroy();
    }
    this.signs = [];
    for (const e of this.lanterns) e.destroy();
    this.lanterns = [];
    if (this.festBunting) { this.festBunting.destroy(); this.festBunting = null; }
    if (this.scaffold) { this.scaffold.destroy(); this.scaffold = null; }
    for (const b of this.butterflies) b.sp.destroy();
    this.butterflies = [];
    for (const bd of this.birds) bd.sp.destroy();
    this.birds = [];
    if (this.promptText) { this.promptText.destroy(); this.promptText = null; }
  }
}
