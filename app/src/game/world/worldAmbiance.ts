/* Living World Ambiance, Shop Signboards, Lantern Glows, Scaffold, Butterflies, Birds & Speech Bubbles (Phase 5.0).
 * Ports v4.36 game8.js:178-194,348-357 + world.js:292-317,1080-1106,1385-1393 + game4.js:71-116,157-183 + game12.js:90-94. */
import Phaser from 'phaser';
import { addImg, getFrameSize, hasFrame } from '../../assets';
import { buildingStatus, CARP_JOBS, contestDay, isChickenFestDay, isFestivalDay, todayFestival, weekdayOf, type GameState, type PrestigeId } from '../../core';
import { isThai, t } from '../../i18n';
import { isWater, nearestWalkable, roomAt, TS, type WorldMap } from './map';
import { THAI_NATURE_SCALE, isThaiNatureKey } from './thaiNature';

const SHOP_SIGNS: Array<[string, number, number]> = [
  ['shop',       35.9,  6.5],
  ['clinic',     42.9,  6.5],
  ['smithy',     48.9,  6.5],
  ['restaurant', 36.0, 17.5],
  ['tent',       42.55, 17.5],
  ['hut',        59.0, 15.5],
  ['carpenter',  28.95, 16.5],
  ['rancher',    21.95, 16.5],
];

const LANTERN_ANCHORS: Array<[number, number]> = [
  [5, 4.5], [13, 4.5], [26, 5.5], [36, 6.2], [43, 6.2], [49, 6.2],
  [36, 17.2], [42, 17.2], [59, 15.2], [29, 16.2], [22, 16.2],
  [72, 3.8], [42.5, 11.2], [38.5, 17.2],
];

interface SignEntry {
  room: string;
  board: Phaser.GameObjects.Image;
  txt: Phaser.GameObjects.Text;
  lastKey: string;
}

const COMPACT_SIGN_NAMES: Readonly<Record<string, readonly [string, string]>> = {
  shop:       ['ร้านของ\nยายผา', "Grandma Pha's\nShop"],
  clinic:     ['คลินิก\nหมอแพร', "Dr. Prae's\nClinic"],
  smithy:     ['โรงตีเหล็ก\nเพชร', "Petch's\nSmithy"],
  restaurant: ['ร้านอาหาร\nมะปราง', "Maprang's\nKitchen"],
  tent:       ['กระโจม\nหมอดูจันทร์', "Jan's\nFortune Tent"],
  hut:        ['กระท่อม\nประมงต้น', "Ton's\nFishing Hut"],
  carpenter:  ['ร้านช่างไม้\nแก้ว', "Kaew's\nCarpentry"],
  rancher:    ['ร้านปศุสัตว์\nลุงเสก', "Uncle Sek's\nRanch"],
};

function signDisplayName(room: string, thai: boolean): string {
  const pair = COMPACT_SIGN_NAMES[room];
  if (pair) return thai ? pair[0] : pair[1];
  const raw = t(`signs.${room}.title`);
  return raw.startsWith('signs.') ? room : raw;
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

interface RestorationProp {
  project: PrestigeId;
  weekendOnly?: boolean;
  sp: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
}

export class WorldAmbiance {
  private signs: SignEntry[] = [];
  private lanterns: Phaser.GameObjects.Image[] = [];
  private restorationProps: RestorationProp[] = [];
  private festBunting: Phaser.GameObjects.Graphics | null = null;
  private festStage: Phaser.GameObjects.Graphics | null = null;
  private festBannerBg: Phaser.GameObjects.Graphics | null = null;
  private festBannerTxt: Phaser.GameObjects.Text | null = null;
  private lastFestBannerKey = '';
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
    this.buildRestorationProps();
    this.buildFestivalDecor();
    this.buildScaffold();
    this.buildCritters();
    this.promptText = this.scene.add
      .text(0, 0, '', {
        fontFamily: '"Chakra Petch", Mitr, sans-serif',
        fontSize: '18px',
        color: '#3a2214',
        backgroundColor: 'rgba(255,248,230,0.94)',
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
    // Standing twin-post wooden shop signboard (~17.6 world px wide; plank centered at 0.59h above legs)
    const bwScale = 17.6 / Math.max(1, srcBoard?.width || 128);

    for (const [room, dx, dy] of SHOP_SIGNS) {
      const x = (dx + 1.85) * TS;
      // Stand flush on the building's ground base line (dy + 0.5 = building y0 + 3) so legs never float in mid-air
      const y = (dy + 0.5) * TS;
      const baseDepth = y + 0.5;
      const board = addImg(this.scene, x, y, 'sign_shop').setOrigin(0.5, 1).setScale(bwScale).setDepth(baseDepth);
      const name = signDisplayName(room, isThai());
      // Soft non-bold wood-stained shop name centered on the standing plank (no heavy dark outline)
      const txt = this.scene.add
        .text(x, y - board.displayHeight * 0.60, name, {
          fontFamily: '"Chakra Petch", Mitr, sans-serif',
          fontSize: '20px',
          color: '#52341f',
          align: 'center',
          lineSpacing: -3,
          padding: { x: 4, y: 4 },
          resolution: 2,
          shadow: { offsetX: 0, offsetY: 0.7, color: 'rgba(255, 240, 212, 0.36)', blur: 0, fill: true },
        })
        .setOrigin(0.5)
        .setAlpha(0.88)
        .setDepth(baseDepth + 0.2);
      txt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const maxW = board.displayWidth * 0.80;
      const maxH = board.displayHeight * 0.48;
      const fitScale = Math.min(
        0.158,
        txt.width > 0 ? maxW / txt.width : 0.158,
        txt.height > 0 ? maxH / txt.height : 0.158
      );
      txt.setScale(fitScale);

      this.signs.push({ room, board, txt, lastKey: '' });
    }
  }

  private ensureWarmLightTexture(): string {
    const key = '__kf_warm_light_64';
    if (!this.scene.textures.exists(key)) {
      const tex = this.scene.textures.createCanvas(key, 64, 64);
      const ctx = tex?.getContext();
      if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
        g.addColorStop(0.0, 'rgba(255, 232, 160, 0.96)');
        g.addColorStop(0.38, 'rgba(255, 186, 82, 0.46)');
        g.addColorStop(0.75, 'rgba(255, 146, 48, 0.12)');
        g.addColorStop(1.0, 'rgba(255, 130, 36, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        tex?.refresh();
      }
    }
    return key;
  }

  private buildLanterns(): void {
    // Phase 2 (v5.4.0): Warm additive point lights (single shared 64x64 radial amber glow texture; hidden in daytime)
    const texKey = this.ensureWarmLightTexture();
    for (let i = 0; i < LANTERN_ANCHORS.length; i++) {
      const [lx, ly] = LANTERN_ANCHORS[i];
      const radius = i < 11 ? 54 : 44;
      const glow = this.scene.add
        .image(lx * TS + 8, ly * TS + 4, texKey)
        .setDisplaySize(radius, radius * 0.82)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(135000)
        .setAlpha(0)
        .setVisible(false);
      this.lanterns.push(glow);
    }
  }

  private buildRestorationProps(): void {
    // Phase 5 (v6.0.0): Each Village Restoration project visibly enriches the outdoor countryside
    const specs: ReadonlyArray<{ project: PrestigeId; key: string; tx: number; ty: number; weekendOnly?: boolean }> = [
      // 1) Riverside Weekend Market (prestige_festival): market stalls by the village bridge on Sat/Sun & festivals
      { project: 'prestige_festival', key: 'thai_market_stall', tx: 50.5, ty: 10.6, weekendOnly: true },
      { project: 'prestige_festival', key: 'thai_market_stall', tx: 50.5, ty: 14.4, weekendOnly: true },
      // 2) Village Botanical Garden (prestige_garden): blooming herbs & blossoms framing Grand Rain Tree Plaza
      { project: 'prestige_garden', key: 'thai_herb_pots', tx: 39.2, ty: 10.6 },
      { project: 'prestige_garden', key: 'thai_herb_pots', tx: 45.2, ty: 10.6 },
      { project: 'prestige_garden', key: 'bushFlower', tx: 39.2, ty: 13.4 },
      { project: 'prestige_garden', key: 'bushFlower', tx: 45.2, ty: 13.4 },
      // 3) Restored Village Bridge & Walkways (prestige_monument): decorative planters flanking the river bridge
      { project: 'prestige_monument', key: 'flowerPot', tx: 53.0, ty: 10.2 },
      { project: 'prestige_monument', key: 'flowerPot', tx: 53.0, ty: 13.2 },
      // 4) Restored Phosop Shrine (prestige_fountain): extra marigold garlands framing the shrine steps
      { project: 'prestige_fountain', key: 'thai_garland_stand', tx: 63.5, ty: 26.2 },
      { project: 'prestige_fountain', key: 'thai_garland_stand', tx: 69.5, ty: 26.2 },
      // 5) Mae Ploy's Homestay (prestige_estate): cozy welcome herb & flower planters along homestead path
      { project: 'prestige_estate', key: 'flowerPot', tx: 3.8, ty: 7.4 },
      { project: 'prestige_estate', key: 'flowerPot', tx: 7.2, ty: 7.4 },
    ];
    for (const spec of specs) {
      if (!hasFrame(this.scene, spec.key)) continue;
      const x = spec.tx * TS + 8;
      const y = spec.ty * TS + TS;
      const sc = isThaiNatureKey(spec.key) ? THAI_NATURE_SCALE[spec.key] : 0.28;
      const sp = addImg(this.scene, x, y, spec.key).setOrigin(0.5, 1).setScale(sc).setDepth(y).setVisible(false);
      const sw = Math.max(10, sp.displayWidth * 0.65);
      const shadow = this.scene.add.ellipse(x, y - 2, sw, 4.4, 0x241936, 0.22).setDepth(y - 2).setVisible(false);
      this.restorationProps.push({ project: spec.project, weekendOnly: spec.weekendOnly, sp, shadow });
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

    // v6.7.0: Festive Village Contest Stage podium & red carpet at central plaza (44..45, 9 — clear of bamboo bench!)
    const st = this.scene.add.graphics().setDepth(8.8 * TS).setVisible(false);
    const sx = 44 * TS;
    const sy = 8.85 * TS;
    const sw = 2 * TS;
    const sh = 1.4 * TS;
    // Soft ground shadow
    st.fillStyle(0x2d1b0e, 0.24);
    st.fillRoundedRect(sx - 2, sy + 2, sw + 4, sh + 2, 4);
    // Wooden teak stage platform
    st.fillStyle(0x9b6431, 1);
    st.fillRoundedRect(sx - 2, sy, sw + 4, sh, 3.5);
    st.fillStyle(0xc88d4f, 1);
    st.fillRoundedRect(sx, sy + 1.5, sw, sh - 4.5, 2.5);
    // Red velvet contest carpet runner & golden trim
    st.fillStyle(0xc6352b, 0.96);
    st.fillRoundedRect(sx + 5, sy + 2.5, sw - 10, sh - 5.5, 2);
    st.lineStyle(1, 0xffd54f, 0.95);
    st.strokeRoundedRect(sx + 5, sy + 2.5, sw - 10, sh - 5.5, 2);
    // Mini gold trophy emblem on podium desk
    st.fillStyle(0xffd54f, 1);
    st.fillCircle(sx + sw / 2, sy + 7.5, 2.6);
    st.fillRect(sx + sw / 2 - 1.5, sy + 9.5, 3, 2);
    this.festStage = st;

    this.festBannerBg = this.scene.add.graphics().setDepth(149100).setVisible(false);
    this.festBannerTxt = this.scene.add
      .text(sx + sw / 2, sy - 9, '', {
        fontFamily: '"Prompt", "Kanit", sans-serif',
        fontSize: '18px',
        color: '#5a2b04',
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setScale(0.28)
      .setResolution(2)
      .setDepth(149101)
      .setVisible(false);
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
      if (!isOut) continue;
      const st = buildingStatus(s, sg.room);
      const isOpen = st.open && (!isShopOnDuty || isShopOnDuty(sg.room));
      const thai = isThai();
      const key = `${st.state}|${isOpen}|${thai}`;
      if (sg.lastKey === key) continue;
      sg.lastKey = key;
      const name = signDisplayName(sg.room, thai);
      sg.txt.setText(name);
      sg.txt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const maxW = sg.board.displayWidth * 0.80;
      const maxH = sg.board.displayHeight * 0.48;
      const fitScale = Math.min(
        0.158,
        sg.txt.width > 0 ? maxW / sg.txt.width : 0.158,
        sg.txt.height > 0 ? maxH / sg.txt.height : 0.158
      );
      sg.txt.setScale(fitScale);

      if (isOpen) {
        sg.board.clearTint();
        sg.txt.setAlpha(0.88);
      } else {
        sg.board.setTint(0xd8cbb9);
        sg.txt.setAlpha(0.68);
      }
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

    // Warm additive night point lights (ramping 17:30 -> 19:30, fading 05:00 -> 06:30, hidden in daytime)
    const minOfDay = ((s.time.min % 1440) + 1440) % 1440;
    const hour = minOfDay / 60;
    const lightRamp =
      hour >= 17.5
        ? Math.min(1, (hour - 17.5) / 2.0)
        : hour < 6.5
          ? hour < 5.0
            ? 1
            : Math.max(0, (6.5 - hour) / 1.5)
          : 0;
    const showLights = isOut && lightRamp > 0.01;
    const tSec = nowMs / 1000;
    for (let i = 0; i < this.lanterns.length; i++) {
      const l = this.lanterns[i];
      if (l.visible !== showLights) l.setVisible(showLights);
      if (showLights) {
        const flicker = 0.36 + Math.sin(tSec * 2.3 + i * 1.17) * 0.05;
        l.setAlpha(flicker * lightRamp);
      }
    }

    // Festival bunting in village square on festival/contest days & restored weekend market days
    const wd = weekdayOf(s.time.day);
    const isWeekend = wd === 5 || wd === 6;
    const hasFest = isFestivalDay(s) || isChickenFestDay(s) || contestDay(s, 'cow') || contestDay(s, 'sheep');
    const prestige = s.p50?.prestige;
    if (this.festBunting) {
      this.festBunting.setVisible(isOut && (hasFest || (Boolean(prestige?.prestige_festival) && isWeekend)));
    }
    const festInfo = hasFest ? todayFestival(s) : null;
    if (this.festStage) {
      this.festStage.setVisible(isOut && !!festInfo);
    }
    if (this.festBannerBg && this.festBannerTxt) {
      const showBanner = isOut && !!festInfo;
      if (!showBanner) {
        if (this.lastFestBannerKey !== '') {
          this.lastFestBannerKey = '';
          this.festBannerBg.setVisible(false);
          this.festBannerTxt.setVisible(false);
        }
      } else {
        const cat = festInfo.key.replace(/^fest_/, '');
        const titleKey = `contest_title_${cat}`;
        const festLabel = t(titleKey) !== titleKey ? t(titleKey) : t(`p42.${festInfo.key}`);
        const msg = `${festLabel} - ${t('contest_plaza_tap')}`;
        const key = `${msg}|${isThai() ? 'th' : 'en'}`;
        if (key !== this.lastFestBannerKey) {
          this.lastFestBannerKey = key;
          const cx = 45 * TS;
          const cy = 8.05 * TS;
          this.festBannerTxt.setText(msg).setPosition(cx, cy).setVisible(true);
          const w = Math.max(30, this.festBannerTxt.displayWidth + 8);
          const h = Math.max(9.5, this.festBannerTxt.displayHeight + 4.4);
          this.festBannerBg.clear();
          this.festBannerBg.fillStyle(0x2d1b0e, 0.24);
          this.festBannerBg.fillRoundedRect(cx - w / 2 + 0.6, cy - h / 2 + 0.9, w, h, 3);
          this.festBannerBg.fillStyle(0xfff6d8, 0.97);
          this.festBannerBg.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 3);
          this.festBannerBg.lineStyle(0.95, 0xd98600, 0.98);
          this.festBannerBg.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 3);
          this.festBannerBg.setVisible(true);
        }
      }
    }
    for (let i = 0; i < this.restorationProps.length; i++) {
      const rp = this.restorationProps[i];
      const built = Boolean(prestige?.[rp.project]);
      const show = isOut && built && (!rp.weekendOnly || isWeekend || hasFest);
      if (rp.sp.visible !== show) {
        rp.sp.setVisible(show);
        rp.shadow.setVisible(show);
      }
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
    }
    this.signs = [];
    for (const e of this.lanterns) e.destroy();
    this.lanterns = [];
    for (const rp of this.restorationProps) {
      rp.sp.destroy();
      rp.shadow.destroy();
    }
    this.restorationProps = [];
    if (this.festBunting) { this.festBunting.destroy(); this.festBunting = null; }
    if (this.festStage) { this.festStage.destroy(); this.festStage = null; }
    if (this.festBannerBg) { this.festBannerBg.destroy(); this.festBannerBg = null; }
    if (this.festBannerTxt) { this.festBannerTxt.destroy(); this.festBannerTxt = null; }
    if (this.scaffold) { this.scaffold.destroy(); this.scaffold = null; }
    for (const b of this.butterflies) b.sp.destroy();
    this.butterflies = [];
    for (const bd of this.birds) bd.sp.destroy();
    this.birds = [];
    if (this.promptText) { this.promptText.destroy(); this.promptText = null; }
  }
}
