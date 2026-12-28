/* Action Animations, Tool Swing Sprites, Particles, HitStop, Rock Shake & Fishing Visuals (Phase 5.0).
 * Ports v4.36 world.js:1406-1520 & 1631-1750 + game4.js:16-58 into a lean reusable module. */
import Phaser from 'phaser';
import { addImg, getFrameSize, hasFrame } from '../../assets';
import { TS } from './map';

export interface ToolAnimTelemetry {
  active: boolean;
  tex: string;
  lastKind: string;
  count: number;
  fxCount: number;
}

export interface FishingVisTelemetry {
  active: boolean;
  phase: 'idle' | 'wait' | 'bite' | 'reel';
  hasBobber: boolean;
  hasAlert: boolean;
}

const TOOL_TEX_MAP: Record<string, string> = {
  hoe: 'tool_hoe',
  can: 'tool_can',
  seed: 'tool_seed',
  feed: 'tool_feed',
  medicine: 'tool_medicine',
  broom: 'tool_broom',
  rod: 'tool_rod',
  hammer: 'tool_hammer',
  pick: 'tool_hammer',
  axe: 'icon_axe',
  bell: 'tool_bell',
  pail: 'ri_pail',
  shears: 'ri_shears',
  brush: 'ri_brush',
  pet: 'tool_hand',
  forage: 'tool_hand',
  carry: 'tool_hand',
  food_pet: 'icon_pet_food_dog',
};

export class ActionFxManager {
  public busyUntil = 0;
  private animCount = 0;
  private fxCount = 0;
  private activeTool = false;
  private lastTex = '';
  private lastKind = '';
  private dustTimer = 0;
  private steamTimer = 0;
  private sprinklerTimer = 0;
  private hitStopTimer: number | null = null;
  private toolFallbackTimer: number | null = null;

  // In-world fishing state
  private fishActive = false;
  private fishPhase: 'idle' | 'wait' | 'bite' | 'reel' = 'idle';
  private fishGfx: Phaser.GameObjects.Graphics | null = null;
  private fishAlert: Phaser.GameObjects.Text | null = null;
  private fishBob = { x: 0, y: 0 };
  private fishTime = 0;

  constructor(private scene: Phaser.Scene) {}

  destroy(): void {
    if (this.hitStopTimer !== null) {
      window.clearTimeout(this.hitStopTimer);
      this.hitStopTimer = null;
      if (this.scene?.time) this.scene.time.timeScale = 1;
      this.scene?.physics?.world?.resume();
    }
    if (this.toolFallbackTimer !== null) {
      window.clearTimeout(this.toolFallbackTimer);
      this.toolFallbackTimer = null;
    }
    this.activeTool = false;
    this.stopFishingVisual();
  }

  getToolTelemetry(): ToolAnimTelemetry {
    return {
      active: this.activeTool,
      tex: this.lastTex,
      lastKind: this.lastKind,
      count: this.animCount,
      fxCount: this.fxCount,
    };
  }

  getFishingTelemetry(): FishingVisTelemetry {
    return {
      active: this.fishActive,
      phase: this.fishPhase,
      hasBobber: this.fishActive,
      hasAlert: !!(this.fishActive && this.fishAlert?.visible),
    };
  }

  private ensureParticleDot(key: string, color: string): string {
    if (hasFrame(this.scene, key)) return key;
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(4, 4, 3.5, 0, Math.PI * 2);
      g.fill();
    }
    this.scene.textures.addCanvas(key, c);
    return key;
  }

  fxBurst(key: string, x: number, y: number, count = 4, scale = 0.25): void {
    const useKey = hasFrame(this.scene, key) ? key : this.ensureParticleDot('fx_dot_w', '#fff4d6');
    this.fxCount += count;
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const dist = 6 + Math.random() * 10;
      const sp = addImg(this.scene, x, y, useKey)
        .setScale(scale)
        .setDepth(145000);
      this.scene.tweens.add({
        targets: sp,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist - 6,
        alpha: 0,
        scale: scale * 0.4,
        duration: 340 + Math.random() * 180,
        ease: 'Quad.easeOut',
        onComplete: () => sp.destroy(),
      });
    }
  }

  spawnHeart(x: number, y: number): void {
    const key = hasFrame(this.scene, 'fx_heart')
      ? 'fx_heart'
      : hasFrame(this.scene, 'heart')
        ? 'heart'
        : this.ensureParticleDot('fx_dot_heart', '#ff6f9a');
    this.fxCount++;
    const h = addImg(this.scene, x, y, key).setScale(0.28).setDepth(146000);
    this.scene.tweens.add({
      targets: h,
      y: y - 14,
      alpha: 0,
      scale: 0.36,
      duration: 820,
      ease: 'Cubic.easeOut',
      onComplete: () => h.destroy(),
    });
  }

  /** Phase 5.4.0 Compact diegetic micro-label above world entities (scaled to ~3.6 world px so zoomed camera keeps it dainty). */
  spawnFloatingText(x: number, y: number, text: string, color = '#fff8ee'): void {
    this.fxCount++;
    const label = this.scene.add
      .text(x, y, text, {
        fontFamily: '"Chakra Petch", Mitr, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#3a2214',
        strokeThickness: 3.5,
        resolution: 2,
      })
      .setOrigin(0.5, 1)
      .setScale(0.20)
      .setDepth(146800);
    label.texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.scene.tweens.add({
      targets: label,
      y: y - 11,
      alpha: 0,
      duration: 720,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private resolveItemPopTex(itemKey: string): string {
    const base = itemKey.replace(/_[SABC]$/, '');
    const candidates = [
      itemKey,
      `${itemKey}_2`,
      `icon_${itemKey}`,
      `icon_${base}`,
      `i_${itemKey}`,
      `i_${base}`,
      `forage_${itemKey}`,
      ...(itemKey === 'egg' || itemKey.startsWith('egg:') ? ['eggC', 'i_egg_C', 'eggG'] : []),
      ...(itemKey === 'log' ? ['icon_log'] : []),
    ];
    for (const c of candidates) {
      if (hasFrame(this.scene, c)) return c;
    }
    return this.ensureParticleDot('fx_dot_item', '#ffe28a');
  }

  /** Phase 5.4.0 Parabolic item-pop arc zooming into player on harvest/collect. */
  spawnItemPop(x: number, y: number, texKey: string, targetX: number, targetY: number): void {
    const key = this.resolveItemPopTex(texKey);
    this.fxCount++;
    const src = getFrameSize(this.scene, key);
    const sc = Math.min(0.42, 11 / Math.max(1, src?.width || 24));
    const sp = addImg(this.scene, x, y, key).setScale(sc).setDepth(146200);
    this.scene.tweens.add({
      targets: sp,
      y: y - 14,
      duration: 150,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!sp.active) return;
        this.scene.tweens.add({
          targets: sp,
          x: targetX,
          y: targetY - 8,
          scale: sc * 0.45,
          alpha: 0.25,
          duration: 210,
          ease: 'Cubic.easeIn',
          onComplete: () => sp.destroy(),
        });
      },
    });
  }

  /** Phase 5.4.0 Material-specific chips (soil, wood, stone, water, feather). */
  materialBurst(mat: 'soil' | 'wood' | 'stone' | 'water' | 'feather', x: number, y: number, count = 5): void {
    const map: Record<typeof mat, [string, string]> = {
      soil: ['fx_mat_soil', '#8c5a32'],
      wood: ['fx_mat_wood', '#c68d4b'],
      stone: ['fx_mat_stone', '#b8c4d4'],
      water: ['fx_mat_water', '#72d2ff'],
      feather: ['fx_mat_feather', '#fff5dc'],
    };
    const [key, color] = map[mat];
    const dotKey = this.ensureParticleDot(key, color);
    this.fxCount += count;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const dist = 7 + Math.random() * 11;
      const sc = mat === 'feather' ? 0.55 : 0.45 + Math.random() * 0.3;
      const sp = this.scene.add.image(x, y, dotKey).setScale(sc).setDepth(145600);
      this.scene.tweens.add({
        targets: sp,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist + (mat === 'feather' ? -4 : 5),
        alpha: 0,
        scale: sc * 0.35,
        duration: mat === 'feather' ? 560 : 320 + Math.random() * 120,
        ease: mat === 'feather' ? 'Sine.easeOut' : 'Quad.easeOut',
        onComplete: () => sp.destroy(),
      });
    }
  }

  /** Brief cream translucent motion smear arc on heavy tool impact. */
  private spawnSmearArc(x: number, y: number, face: { x: number; y: number }): void {
    const g = this.scene.add.graphics().setDepth(145900);
    g.lineStyle(2.5, 0xfff5dc, 0.72);
    const startA = face.x < 0 ? Math.PI * 0.75 : face.y < 0 ? -Math.PI * 0.85 : -Math.PI * 0.25;
    g.beginPath();
    g.arc(x, y, 10, startA, startA + Math.PI * 0.65, false);
    g.strokePath();
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 95,
      ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    });
  }

  /** Cozy grooming bubble + sparkle effect when brushing cows & sheep. */
  playBrushFx(x: number, y: number): void {
    const bubbleKey = this.ensureParticleDot('fx_dot_bubble', '#e6f7ff');
    this.fxBurst('fx_sparkle', x, y - 4, 6, 0.22);
    this.fxCount += 7;
    for (let i = 0; i < 7; i++) {
      const ox = (Math.random() - 0.5) * 20;
      const oy = (Math.random() - 0.5) * 10;
      const sc = 0.55 + Math.random() * 0.55;
      const b = this.scene.add
        .image(x + ox, y + oy, bubbleKey)
        .setScale(sc)
        .setAlpha(0.88)
        .setDepth(145500);
      this.scene.tweens.add({
        targets: b,
        x: x + ox + (Math.random() - 0.5) * 10,
        y: y + oy - 12 - Math.random() * 10,
        alpha: 0,
        scale: sc * 1.45,
        duration: 460 + Math.random() * 240,
        ease: 'Sine.easeOut',
        onComplete: () => b.destroy(),
      });
    }
  }

  hitStop(ms = 90): void {
    if (this.hitStopTimer !== null) return;
    this.scene.physics?.world?.pause();
    const origScale = this.scene.time.timeScale;
    this.scene.time.timeScale = 0.08;
    this.hitStopTimer = window.setTimeout(() => {
      this.scene.time.timeScale = origScale || 1;
      this.scene.physics?.world?.resume();
      this.hitStopTimer = null;
    }, ms);
  }

  shake(duration = 110, intensity = 0.0038): void {
    this.scene.cameras.main.shake(duration, intensity);
  }

  rockHitFx(rockSprite: Phaser.GameObjects.Image | null, x: number, y: number, broken: boolean): void {
    if (broken) {
      this.hitStop(90);
      this.shake(140, 0.0042);
      this.fxBurst('fx_dust', x, y - 4, 6, 0.24);
      this.fxBurst('fx_sparkle', x, y - 6, 5, 0.22);
      return;
    }
    this.shake(110, 0.0032);
    this.fxBurst('fx_sparkle', x, y - 6, 4, 0.18);
    if (rockSprite && rockSprite.active) {
      const bx = rockSprite.x;
      this.scene.tweens.add({
        targets: rockSprite,
        x: bx + 1.8,
        duration: 42,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          if (rockSprite.active) rockSprite.setX(bx);
        },
      });
    }
  }

  playActionAnim(
    kind: string,
    player: Phaser.GameObjects.Image,
    face: { x: number; y: number },
    tx?: number,
    ty?: number,
    nowMs = performance.now()
  ): void {
    this.animCount++;
    this.lastKind = kind;
    this.activeTool = true;
    this.busyUntil = nowMs + 340;

    // Player squash / stretch / lean
    const baseSX = Math.abs(player.scaleX) || 0.29;
    const baseSY = Math.abs(player.scaleY) || 0.29;
    const signX = face.x < 0 ? -1 : 1;
    this.scene.tweens.add({
      targets: player,
      scaleX: baseSX * 1.12,
      scaleY: baseSY * 0.88,
      angle: signX * (kind === 'hoe' || kind === 'hammer' || kind === 'axe' ? 6 : 3),
      duration: 95,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (player.active) {
          player.setAngle(0);
        }
      },
    });

    const texKey = TOOL_TEX_MAP[kind] ?? 'tool_hand';
    this.lastTex = texKey;
    const px = player.x + face.x * 8;
    const py = player.y - 10 + face.y * 5;
    const targetX = tx !== undefined ? tx * TS + 8 : player.x + face.x * 16;
    const targetY = ty !== undefined ? ty * TS + 10 : player.y + face.y * 12;

    if (hasFrame(this.scene, texKey)) {
      const src = getFrameSize(this.scene, texKey);
      // R6-A03-05 fix: larger readable tool swing (18px world width) & 4-directional swing orientation
      const sc = 18 / Math.max(1, src?.width || 48);
      const facingVert = Math.abs(face.y) > Math.abs(face.x);
      const toolSp = addImg(this.scene, px, py, texKey)
        .setOrigin(0.5, 0.85)
        .setScale(sc)
        .setFlipX(face.x < 0)
        .setDepth(face.y < 0 ? player.depth - 1 : Math.max(player.depth, targetY) + 5);

      if (kind === 'hoe' || kind === 'hammer' || kind === 'pick' || kind === 'axe') {
        const startAng = facingVert ? (face.y < 0 ? -125 : -42) : face.x < 0 ? 82 : -82;
        const windAng = startAng + (face.x < 0 ? 12 : -12);
        const endAng = facingVert ? (face.y < 0 ? -22 : 58) : face.x < 0 ? -72 : 72;
        toolSp.setAngle(startAng);
        // Step 1: Anticipation (45ms pull-back) -> Step 2: Impact swing + Smear Arc + HitStop -> Step 3: Follow-through fade
        this.scene.tweens.add({
          targets: toolSp,
          angle: windAng,
          duration: 45,
          ease: 'Quad.easeOut',
          onComplete: () => {
            if (!toolSp.active) return;
            this.scene.tweens.add({
              targets: toolSp,
              angle: endAng,
              x: px + face.x * 6,
              y: py + (facingVert ? face.y * 6 : 4),
              duration: 115,
              ease: 'Cubic.easeIn',
              onComplete: () => {
                this.spawnSmearArc(targetX, targetY - 4, face);
                this.hitStop(38);
                if (!toolSp.active) { this.activeTool = false; return; }
                this.scene.tweens.add({
                  targets: toolSp,
                  alpha: 0,
                  duration: 95,
                  onComplete: () => {
                    toolSp.destroy();
                    this.activeTool = false;
                  },
                });
              },
            });
          },
        });
      } else if (kind === 'can') {
        toolSp.setAngle(face.x < 0 ? 10 : -10);
        this.scene.tweens.add({
          targets: toolSp,
          angle: face.x < 0 ? -42 : 42,
          duration: 210,
          yoyo: true,
          onComplete: () => {
            toolSp.destroy();
            this.activeTool = false;
          },
        });
      } else if (kind === 'brush') {
        toolSp.setPosition(targetX - 5, targetY - 8).setAngle(-22);
        this.scene.tweens.add({
          targets: toolSp,
          x: targetX + 5,
          angle: 22,
          duration: 105,
          yoyo: true,
          repeat: 2,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            this.scene.tweens.add({
              targets: toolSp,
              alpha: 0,
              duration: 90,
              onComplete: () => {
                toolSp.destroy();
                this.activeTool = false;
              },
            });
          },
        });
      } else if (kind === 'broom' || kind === 'bell') {
        toolSp.setAngle(-35);
        this.scene.tweens.add({
          targets: toolSp,
          angle: 35,
          duration: 110,
          yoyo: true,
          repeat: 1,
          onComplete: () => {
            toolSp.destroy();
            this.activeTool = false;
          },
        });
      } else {
        this.scene.tweens.add({
          targets: toolSp,
          y: py - 7,
          alpha: 0,
          duration: 260,
          ease: 'Quad.easeOut',
          onComplete: () => {
            toolSp.destroy();
            this.activeTool = false;
          },
        });
      }
    } else {
      if (this.toolFallbackTimer !== null) window.clearTimeout(this.toolFallbackTimer);
      this.toolFallbackTimer = window.setTimeout(() => {
        this.toolFallbackTimer = null;
        this.activeTool = false;
      }, 220);
    }

    // Kind-specific material particles & camera feedback
    if (kind === 'hoe') {
      this.shake(75, 0.0022);
      this.materialBurst('soil', targetX, targetY, 6);
    } else if (kind === 'axe') {
      this.shake(105, 0.0034);
      this.materialBurst('wood', targetX, targetY - 3, 6);
    } else if (kind === 'hammer' || kind === 'pick') {
      this.shake(110, 0.0036);
      this.materialBurst('stone', targetX, targetY - 4, 6);
    } else if (kind === 'can') {
      this.materialBurst('water', targetX, targetY - 2, 6);
    } else if (kind === 'seed' || kind === 'feed' || kind === 'food_pet') {
      this.fxBurst('fx_sparkle', targetX, targetY - 2, 4, 0.16);
    } else if (kind === 'broom') {
      this.materialBurst('soil', targetX, targetY, 4);
      this.fxBurst('fx_dust', targetX, targetY, 3, 0.16);
    } else if (kind === 'pet' || kind === 'carry' || kind === 'medicine') {
      this.spawnHeart(targetX, targetY - 12);
      if (kind === 'carry') this.materialBurst('feather', targetX, targetY - 8, 3);
    } else if (kind === 'rod') {
      this.materialBurst('water', targetX, targetY, 5);
    }
  }

  emitSprintDust(dt: number, x: number, y: number, active: boolean): void {
    if (!active) { this.dustTimer = 0; return; }
    this.dustTimer -= dt;
    if (this.dustTimer > 0) return;
    this.dustTimer = 0.14;
    const key = hasFrame(this.scene, 'fx_dust') ? 'fx_dust' : this.ensureParticleDot('fx_dot_dust', '#e9dec4');
    const sp = addImg(this.scene, x + (Math.random() - 0.5) * 6, y - 1, key).setScale(0.16).setAlpha(0.7).setDepth(y - 2);
    this.scene.tweens.add({
      targets: sp,
      y: y - 7,
      alpha: 0,
      scale: 0.26,
      duration: 380,
      onComplete: () => sp.destroy(),
    });
  }

  emitStoveSteam(dt: number, x: number, y: number, active: boolean): void {
    if (!active) { this.steamTimer = 0; return; }
    this.steamTimer -= dt;
    if (this.steamTimer > 0) return;
    this.steamTimer = 0.35;
    const key = this.ensureParticleDot('fx_dot_steam', 'rgba(255,255,255,0.75)');
    const sp = addImg(this.scene, x + (Math.random() - 0.5) * 6, y, key).setScale(0.7).setAlpha(0.55).setDepth(144000);
    this.scene.tweens.add({
      targets: sp,
      y: y - 14,
      x: x + (Math.random() - 0.5) * 8,
      alpha: 0,
      scale: 1.5,
      duration: 950,
      onComplete: () => sp.destroy(),
    });
  }

  /** R6-A03-02 fix: gentle animated water-spray droplets around owned sprinkler outdoors. */
  emitSprinklerSpray(dt: number, x: number, y: number, active: boolean): void {
    if (!active) { this.sprinklerTimer = 0; return; }
    this.sprinklerTimer -= dt;
    if (this.sprinklerTimer > 0) return;
    this.sprinklerTimer = 0.28;
    const key = this.ensureParticleDot('fx_dot_water', '#78d8ff');
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + (performance.now() / 600);
      const sp = addImg(this.scene, x, y - 8, key).setScale(0.55).setAlpha(0.85).setDepth(y + 4);
      this.scene.tweens.add({
        targets: sp,
        x: x + Math.cos(ang) * 16,
        y: y - 4 + Math.sin(ang) * 10,
        alpha: 0,
        scale: 0.25,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => sp.destroy(),
      });
    }
  }

  // ---------- In-World Fishing Visual (bamboo rod, bezier line, bobber, ripples, '!') ----------
  startFishingVisual(px: number, py: number, face: { x: number; y: number }): void {
    this.stopFishingVisual();
    this.fishActive = true;
    this.fishPhase = 'wait';
    this.fishTime = 0;
    this.fishBob = { x: px + face.x * 28, y: py - 4 + face.y * 24 };
    this.fishGfx = this.scene.add.graphics().setDepth(144500);
    this.fishAlert = this.scene.add
      .text(px, py - 30, '!', {
        fontFamily: 'Mitr, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ff3d6e',
        stroke: '#ffffff',
        strokeThickness: 3,
        resolution: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(146500)
      .setVisible(false);
    this.fxBurst('fx_splash', this.fishBob.x, this.fishBob.y, 5, 0.2);
  }

  setFishingState(phase: 'wait' | 'bite' | 'reel'): void {
    this.fishPhase = phase;
    if (this.fishAlert) {
      this.fishAlert.setVisible(phase === 'bite');
      if (phase === 'bite') {
        this.fishAlert.setPosition(this.fishBob.x, this.fishBob.y - 10);
        this.shake(75, 0.0022);
        this.fxBurst('fx_splash', this.fishBob.x, this.fishBob.y, 6, 0.24);
      }
    }
  }

  updateFishingVisual(dt: number, px: number, py: number, face: { x: number; y: number }): void {
    if (!this.fishActive || !this.fishGfx) return;
    this.fishTime += dt;
    const tipX = px + face.x * 15;
    const tipY = py - 17 + face.y * 4 + (this.fishPhase === 'bite' ? Math.sin(this.fishTime * 28) * 1.8 : 0);
    const bobDip = this.fishPhase === 'bite' ? 3 + Math.sin(this.fishTime * 24) * 2.2 : Math.sin(this.fishTime * 4) * 0.9;
    const bx = this.fishBob.x + (this.fishPhase === 'reel' ? Math.sin(this.fishTime * 18) * 2.5 : 0);
    const by = this.fishBob.y + bobDip;

    const g = this.fishGfx;
    g.clear();
    // Bamboo rod anchored cleanly at player hands (P3 fix: no floating detached handle)
    const handX = px + face.x * 2;
    const handY = py - 11 + face.y * 2;
    g.lineStyle(2.2, 0x8a5b2c, 1);
    g.beginPath();
    g.moveTo(handX, handY);
    g.lineTo(tipX, tipY);
    g.strokePath();
    // Curved fishing line
    const midX = (tipX + bx) / 2;
    const midY = Math.max(tipY, by) + (this.fishPhase === 'reel' ? -2 : 4);
    g.lineStyle(0.9, 0xf2fbff, 0.9);
    g.beginPath();
    g.moveTo(tipX, tipY);
    g.lineTo(midX, midY);
    g.lineTo(bx, by);
    g.strokePath();
    // Water ripple
    const rip = 4 + ((this.fishTime * 10) % 7);
    g.lineStyle(0.9, 0xffffff, Math.max(0, 1 - (rip - 4) / 7) * 0.75);
    g.strokeEllipse(this.fishBob.x, this.fishBob.y, rip * 2, rip * 0.9);
    // Red/white bobber
    g.fillStyle(0xff4f6d, 1);
    g.fillCircle(bx, by - 1, 2.5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(bx, by + 0.5, 1.8);

    if (this.fishAlert?.visible) {
      this.fishAlert.setPosition(bx, by - 8 - Math.abs(Math.sin(this.fishTime * 12)) * 3);
    }
  }

  stopFishingVisual(): void {
    this.fishActive = false;
    this.fishPhase = 'idle';
    if (this.fishGfx) { this.fishGfx.destroy(); this.fishGfx = null; }
    if (this.fishAlert) { this.fishAlert.destroy(); this.fishAlert = null; }
  }
}
